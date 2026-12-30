import assert from 'node:assert/strict'
import test from 'node:test'
import { embeddingHandler } from '@laterbox/worker/handlers'
import { createApiApp } from '@laterbox/api'
import { searchItems } from '@laterbox/library'
import { resolveHit } from '../utils/ai/sources.js'
import { createDatabase } from './fixtures/database.js'

const owner = '11111111-1111-1111-1111-111111111111'
const command = 'git reset --soft HEAD~1'
const description = 'undo the last commit'
const corrected = 'npm run build:extension'
const buildQuery = 'compile the browser add-on'

// Use deterministic topic vectors so the test checks the actual ranking,
// passage lifecycle and UI merge without downloading a model in CI.
const provider = {
  async embed(texts) {
    return texts.map(text => {
      const axis = /git|commit/.test(text) ? 0 : 1
      return Array.from({ length: 384 }, (_, i) => Number(i === axis))
    })
  },
}

test('I2 · corrections and deletions invalidate hybrid search and related saves together', async t => {
  const db = await createDatabase()
  t.after(() => db.close())
  const sql = async (query, args = []) => (await db.query(query, args)).rows
  await db.exec("set role authenticated; set app.uid = '" + owner + "'; update profiles set ai_processing = true")
  const [{ id: git }] = await sql("insert into items(type,body) values('note',$1) returning id", [command])
  const [{ id: build }] = await sql("insert into items(type,body) values('note','Extension build guide') returning id")
  const [{ id: photo }] = await sql(`insert into items(type,asset,filename)
    values('image',gen_random_uuid(),'terminal.png') returning id`)

  const client = {
    from(table) {
      assert.equal(table, 'items')
      const filters = {}
      return {
        select() { return this },
        eq(key, value) { filters[key] = value; return this },
        async single() {
          const [data] = await sql('select * from items where user_id=$1 and id=$2 and archived=$3',
            [filters.user_id, filters.id, filters.archived])
          return { data }
        },
      }
    },
    async rpc(name, params) {
      if (name === 'ai_search') {
        return { data: await sql('select * from ai_search($1,$2,$3,$4)',
          [JSON.stringify(params.query_embedding), params.section, params.collection_key, params.item_filter]) }
      }
      assert.ok(['ai_job_current', 'ai_media_text'].includes(name))
      const [{ data }] = await sql('select ' + name + '($1,$2) as data', [params.job_id,params.token])
      return { data }
    },
  }
  const embed = embeddingHandler(client, provider)
  async function index(count) {
    await db.exec('set role service_role')
    for (let i = 0; i < count; i++) {
      const [{ job }] = await sql("select claim_ai_job(array['embed']) as job")
      const { passages } = await embed(job, new AbortController().signal)
      const [{ ok }] = await sql('select finish_embed_job($1,$2,$3) as ok',
        [job.id, job.lease, JSON.stringify(passages)])
      assert.equal(ok, true)
    }
    await db.exec('set role authenticated')
  }

  const app = createApiApp({ query: {
    connect: () => ({ rpc(name, params) {
      if (name === 'ai_processing_scope') return { abortSignal: () => ({
        async maybeSingle() { return { data: (await sql('select * from ai_processing_scope(null,null)'))[0] } },
      }) }
      if (name === 'ai_sources_current') return { abortSignal: async () => {
        const [{ ok }] = await sql('select ai_sources_current($1,$2,$3) as ok', [
          params.account, params.expected_version, JSON.stringify(params.refs),
        ])
        return { data: ok }
      } }
      return { abortSignal: () => client.rpc(name, params) }
    } }),
    embed: async query => (await provider.embed([query]))[0],
  } })
  t.after(() => app.close())
  async function search(query) {
    const response = await app.inject({
      method: 'POST', url: '/api/search', headers: { authorization: 'Bearer fixture' },
      payload: { owner, consentVersion: 1, query, view: 'box', filter: 'All' },
    })
    assert.equal(response.statusCode, 200)
    return response.json().hits
  }
  const related = id => sql("select * from ai_related(auth.uid(),'items',$1)", [id])
  const links = () => sql(`select i.*, to_jsonb(m) as media, coalesce(m."correctedText",m.text) as "extractedText"
    from items i left join ai_media_page(auth.uid()) m on m.id=i.id::text`)
  const merge = async (query, hits) => searchItems(await links(), 'All', query, 'Newest first', hits)
  const ids = rows => rows.map(row => row.item.id).sort()

  await db.exec('set role service_role')
  const [{ job }] = await sql("select claim_ai_job(array['ocr']) as job")
  await sql("select finish_ai_job($1,$2,'succeeded',$3)", [job.id,job.lease,command])
  await index(3)

  const oldHits = await search(description)
  assert.deepEqual(ids(await merge(description, oldHits)), [git, photo].sort())
  assert.deepEqual(ids(await merge(command, await search(command))), [git, photo].sort())
  const [oldRelated] = await related(git)
  assert.equal(resolveHit(await links(), oldRelated).id, photo)
  assert.ok(oldRelated.excerpt.includes(command))

  // A job may still be queued when the next search or a late response arrives.
  const [{ ok }] = await sql('select correct_ai_media(auth.uid(),$1,$2,$3) as ok',
    [photo, job.ref.revision, corrected])
  assert.equal(ok, true)
  assert.deepEqual(ids(await merge(command, oldHits)), [git])
  assert.deepEqual(ids(await merge(description, oldHits)), [git])
  assert.deepEqual(ids(await merge(corrected, [])), [photo])
  assert.equal(resolveHit(await links(), oldRelated), null)
  assert.deepEqual(await related(git), [])
  assert.deepEqual(await related(photo), [])
  assert.deepEqual((await search(description)).map(hit => hit.ref.id), [git])

  await index(1)
  const newHits = await search(buildQuery)
  assert.deepEqual(ids(await merge(buildQuery, newHits)), [build, photo].sort())
  const [newRelated] = await related(build)
  assert.equal(resolveHit(await links(), newRelated).id, photo)
  assert.ok(newRelated.excerpt.includes(corrected))
  assert.notEqual(newRelated.ref.revision, oldRelated.ref.revision)
  assert.deepEqual((await related(photo)).map(hit => hit.ref.id), [build])
  assert.deepEqual(await related(git), [])
  assert.deepEqual((await search(description)).map(hit => hit.ref.id), [git])

  await sql('delete from items where id=$1', [photo])
  assert.equal(resolveHit(await links(), newRelated), null)
  assert.deepEqual(ids(await merge(buildQuery, newHits)), [build])
  assert.deepEqual((await search(buildQuery)).map(hit => hit.ref.id), [build])
  assert.deepEqual(await related(build), [])
  assert.deepEqual(await related(photo), [])
})
