import test from 'node:test'
import assert from 'node:assert/strict'
import { createApiApp } from '@laterbox/api'
import { searchItems } from '@laterbox/library'
import { createDatabase } from './fixtures/database.js'

const alice = '11111111-1111-1111-1111-111111111111'
const bob = '22222222-2222-2222-2222-222222222222'
const image = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const note = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
const vector = Array.from({length: 384}, (_, i) => Number(i === 0))
const labels = { [alice]: 'violet', [bob]: 'orange' }

test('release: overlapping IDs, stale sources, outages and withdrawals stay isolated across features', async t => {
  const db = await createDatabase()
  t.after(() => db.close())
  const sql = async (q, args = []) => (await db.query(q, args)).rows
  const scalar = async (expr, args) => (await sql('select ' + expr + ' as value', args))[0].value
  const login = id => db.exec("set role authenticated; set app.uid = '" + id + "'")
  const claim = operation => scalar('claim_ai_job(array[$1])', [operation])
  for (const [id, label] of Object.entries(labels)) {
    await login(id)
    await sql("insert into items(id,type,body) values($1,'note',$2)", [note, label + ' design meeting'])
    await sql("insert into items(id,type,asset) values($1,'image',gen_random_uuid())", [image])
    await sql("insert into collections(id,name,icon,color) values($1,$2,'box','#000000')", [image, label])
    await db.exec('update profiles set ai_processing=true')
  }
  await db.exec('set role service_role')
  for (let i = 0; i < 2; i++) {
    const job = await claim('ocr')
    const text = 'Bring the ' + labels[job.owner] + ' prototype to the review.'
    assert.ok(await scalar("finish_ai_job($1,$2,'succeeded',$3)", [job.id,job.lease,text]))
  }
  for (let i = 0; i < 4; i++) {
    const job = await claim('embed')
    const excerpt = job.ref.id === image ? await scalar('ai_media_text($1,$2)', [job.id, job.lease])
      : labels[job.owner] + ' design meeting'
    assert.ok(await scalar('finish_embed_job($1,$2,$3)', [job.id, job.lease, JSON.stringify([{excerpt, embedding:vector}])]))
    const suggestion = await claim('suggest')
    assert.ok(await scalar('finish_ai_suggestions($1,$2,$3)', [
      suggestion.id, suggestion.lease, JSON.stringify([{kind:'collection',value:image}]),
    ]))
  }

  // The authenticated role, never the requested owner, identifies the active session.
  let beforeValidation
  const connect = () => ({
    rpc(name, params) {
      if (name === 'ai_processing_scope') return { abortSignal: () => ({
        async maybeSingle() { return { data: (await sql('select * from ai_processing_scope(null,null)'))[0] } },
      }) }
      if (name === 'ai_search') return { abortSignal: () => sql('select * from ai_search($1,$2,$3,$4)', [
        JSON.stringify(params.query_embedding), params.section, params.collection_key, params.item_filter,
      ]).then(data => ({ data })) }
      if (name === 'ai_answer_passages')
        return { abortSignal: () => sql('select * from ai_answer_passages($1)', [params.terms]).then(data => ({ data })) }
      assert.equal(name, 'ai_sources_current')
      return { abortSignal: () => validate(params) }
    },
  })
  async function validate({account, expected_version, refs}) {
    await beforeValidation?.()
    return { data: await scalar('ai_sources_current($1,$2,$3)', [account, expected_version, JSON.stringify(refs)]) }
  }
  let calls = 0
  let offline = false
  const app = createApiApp({ query: { connect, async embed() {
    calls++
    if (offline) throw new Error('provider unavailable')
    return vector
  } } })
  t.after(() => app.close())
  const ask = 'ask'
  const search = 'search'
  async function post(route, owner, status = 200, question = 'What should I bring to the review?') {
    const response = await app.inject({
      method: 'POST', url: '/api/' + route, headers: { authorization: 'Bearer fixture' },
      payload: { owner, question, query: 'design', view: 'box', filter: 'All', consentVersion: 1 },
    })
    assert.equal(response.headers['cache-control'], 'no-store')
    assert.equal(response.statusCode, status)
    const result = response.json()
    if (status !== 200) assert.deepEqual(result, route === ask ? { answer: null } : { hits: [] })
    return result
  }
  const related = id => sql("select * from ai_related($1,'items',$2)", [id,image])
  const suggestions = id => sql("select * from ai_suggestions('items',$1,$2)", [image,id])
  const media = id => sql('select * from ai_media_page($1)', [id])
  let aliceChoice, aliceRefs
  for (const [id, other] of [[alice,bob],[bob,alice]]) {
    await login(id)
    const previous = calls
    await post(search, other, 403)
    await post(ask, other, 403)
    assert.equal(calls, previous)
    for (const read of [media, suggestions, related]) {
      assert.deepEqual(await read(other), [])
      const rows = await read(id)
      assert.equal(rows.length, 1)
      assert.ok(JSON.stringify(rows).includes(labels[id]))
      assert.ok(!JSON.stringify(rows).includes(labels[other]))
    }
    if (id === alice) aliceChoice = (await suggestions(id))[0].id
    else assert.equal(await scalar("resolve_ai_suggestion('items',$1,$2,true)", [image, aliceChoice]), false)
    const {hits} = await post(search, id)
    assert.equal(hits.length, 2)
    assert.ok(hits.every(h => h.excerpt.includes(labels[id])))
    const refs = hits.map(hit => hit.ref)
    const current = values => validate({account:id, expected_version:1, refs:values}).then(r => r.data)
    if (id === alice) aliceRefs = refs
    else assert.equal(await current(aliceRefs), false)
    assert.equal(await current([]), false)
    assert.equal(await current(Array(31).fill(refs[0])), false)
    assert.equal(await current([refs[0], {}]), false)
    const {answer} = await post(ask, id)
    assert.equal(answer.status, 'supported')
    assert.equal(answer.claims[0].text, 'Bring the ' + labels[id] + ' prototype to the review.')
    assert.ok(!JSON.stringify(answer).includes(labels[other]))
    const missing = await post(ask,id,200,'Who booked the room?')
    assert.deepEqual(missing.answer, {status:'missing', claims:[]})
  }

  offline = true
  await post(ask,bob,503)
  await post(search,bob,503)
  const library = await sql('select * from items')
  assert.equal(searchItems(library,'All','orange','Newest first').length, 1)
  assert.equal((await related(bob)).length, 1)
  offline = false

  beforeValidation = () => sql("update items set body='edited' where id=$1", [note])
  await post(search,bob,409)
  beforeValidation = () => sql('delete from items where id=$1',[image])
  await post(ask,bob,409)
  beforeValidation = null
  for (const read of [media, suggestions, related]) assert.deepEqual(await read(bob), [])
  assert.deepEqual((await post(search,bob)).hits, [])
  assert.equal((await post(ask,bob)).answer.status, 'missing')
  await login(alice)
  assert.equal((await post(ask,alice)).answer.status, 'supported')
  const count = calls
  await db.exec('update profiles set ai_processing=false')
  for (const read of [media, suggestions, related]) assert.deepEqual(await read(alice), [])
  await post(ask,alice,403)
  await db.exec('update profiles set ai_processing=true')
  await post(search,alice,403)
  assert.equal(calls,count)
})
