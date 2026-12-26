import assert from 'node:assert/strict'
import test from 'node:test'
import { createDatabase } from './fixtures/database.js'
import { relatedCases } from './fixtures/ai.js'

const owner = '11111111-1111-1111-1111-111111111111'
const other = '22222222-2222-2222-2222-222222222222'

function vector(score) {
  const embedding = Array(384).fill(0)
  embedding[0] = score
  embedding[1] = Math.sqrt(1 - score ** 2)
  return embedding
}

test('related saves require a current, owned source and distinct, strong, active matches', async t => {
  const db = await createDatabase()
  t.after(() => db.close())
  const sql = async (query, args = []) => (await db.query(query, args)).rows
  const [duplicate, self, weak] = relatedCases
  const source = self.ref.id
  const memo = duplicate.expected[0].id
  const related = (id = source, table = 'items', account = owner) =>
    sql('select * from ai_related($1,$2,$3)', [account, table, id])
  await db.exec('update profiles set ai_processing = true')
  async function add(body, score, id = null, user = owner, bookmark = false) {
    await db.exec('reset role')
    const [item] = bookmark
      ? await sql("insert into bookmarks(user_id,url,title) values($1,'https://example.org',$2) returning id::text", [user,body])
      : await sql("insert into items(user_id,type,body,id) values($1,'note',$2,coalesce($3,gen_random_uuid())) returning id::text",
        [user,body,id])
    await db.exec('set role service_role')
    const [{ job }] = await sql("select claim_ai_job(array['embed']) as job")
    assert.equal(job.ref.id, item.id)
    const passage = { excerpt: body, embedding: vector(score) }
    const passages = id === memo ? [passage, passage] : [passage]
    const [{ ok }] = await sql('select finish_embed_job($1,$2,$3) as ok', [job.id, job.lease, JSON.stringify(passages)])
    assert.equal(ok, true)
    await db.exec("set role authenticated; set app.uid = '" + owner + "'")
    return item.id
  }

  await add(self.candidates[0].excerpt, 1, source)
  await add('Private', 1, source, other)
  await add('Other account match', 1, null, other)
  await add('Weak match', weak.candidates[0].score, weak.ref.id)
  await add('Below related cutoff', 0.44)
  await add(self.candidates[0].excerpt, 1)
  assert.deepEqual(await related(), [])
  await add(duplicate.candidates[0].excerpt, duplicate.candidates[0].score, memo)
  await add(duplicate.candidates[0].excerpt, 0.8)
  assert.deepEqual((await related()).map(hit => hit.ref.id), [memo])
  const link = await add('Design review link', 0.95, null, owner, true)
  const third = await add('Invitation', 0.7)
  const fourth = await add('Agenda', 0.6)
  assert.deepEqual((await related()).map(hit => hit.ref.id), [link, memo, third])
  assert.ok((await related(link,'bookmarks')).some(hit => hit.ref.id === source))
  assert.deepEqual(await related(source,'items',other), [])
  await db.exec("set app.uid = '" + other + "'")
  assert.deepEqual(await related(), [])
  await db.exec("set app.uid = '" + owner + "'")
  await sql('delete from bookmarks where id=$1', [link])
  await sql('update items set archived=true where id=$1', [third])
  assert.deepEqual((await related()).map(hit => hit.ref.id), [memo, fourth])
  await sql('update items set body=$1 where id=$2', ['Edited source', source])
  assert.deepEqual(await related(), [])
  await db.exec('update profiles set ai_processing = false')
  assert.deepEqual(await related(memo), [])
  await db.exec('set role anon')
  await assert.rejects(related(), /permission denied/)
})
