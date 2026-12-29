import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPassages, searchItems } from '@laterbox/library'
import { embeddingHandler } from '@laterbox/worker/handlers'
import { searchLibrary } from '../server/ai-search.js'
import { createDatabase } from './fixtures/database.js'

const vector = (axis = 0) => Array.from({ length: 384 }, (_, i) => Number(axis === i))
const request = { query: 'undo the last commit', view: 'box', filter: 'All' }

test('passages retain links, code, checklist text and corrections across bounded chunks', () => {
  const chars = '🍊'.repeat(479)
  const chunks = buildPassages({
    body: chars + 'git reset --soft HEAD~1',
    rows: [{ text: 'review' }], extractedText: 'corrected', tags: ['git'],
  })
  assert.ok(chunks.every(s => Array.from(s).length <= 480))
  assert.ok(chunks.some(s => s.includes('git reset --soft HEAD~1')))
  assert.match(chunks.at(-1), /git\nreview\ncorrected/)
  assert.deepEqual(buildPassages({ url: 'https://example.org', meta: { title: 'Website' } }),
    ['https://example.org\nWebsite'])
})

test('ranked matches merge with literal matches, preserving pins and filters', () => {
  const notes = [
    { id: 'one', body: 'undo the last commit', type: 'note' },
    { id: 'two', body: 'git reset --soft HEAD~1', type: 'note' },
    { id: 'three', type: 'image', pinned: true, extractedText: request.query },
  ]
  const hits = notes.map(item => ({
    ref: { table: 'items', id: item.id }, score: 0.8, excerpt: item.body || item.extractedText,
  }))
  const search = (filter, rows = notes) => searchItems(rows, filter, request.query, 'Newest first', [...hits, ...hits])
  const merged = search('All')
  assert.deepEqual(merged.map(r => r.item.id), ['three','one','two'])
  assert.equal(merged[2].excerpt, notes[1].body)
  assert.deepEqual(search('note', notes.slice(1)).map(r => r.item.id), ['two'])
  assert.equal(search('All', [{ ...notes[1], body: 'edited' }]).length, 0)
  assert.equal(searchItems(notes, 'All', request.query, 'Newest first').length, 2)
})

test('the embed handler scopes source reads and uses effective media text', async () => {
  const db = {
    filters: {},
    from() { return this },
    select() { return this },
    eq(k, v) { this.filters[k] = v; return this },
    async single() { return { data: { type: 'image', filename: 'photo.png' } } },
    async rpc(name) { return { data: name === 'ai_media_text' ? 'corrected text' : true } },
  }
  const provider = { embed: async texts => texts.map(() => vector()) }
  const job = { ref: { table: 'items', id: 'photo' }, owner: 'me' }
  const result = await embeddingHandler(db, provider)(job, new AbortController().signal)
  assert.deepEqual(db.filters, { user_id: 'me', id: 'photo', archived: false })
  assert.deepEqual(result.passages, [{ excerpt: 'photo.png\ncorrected text', embedding: vector() }])
  await assert.rejects(searchLibrary(db, { embed: async () => [[0]] }, request), /Invalid search vectors/)
  await assert.rejects(searchLibrary(db, provider, { ...request, view: 'archive' }), /Invalid search/)
})

test('pgvector search ranks one passage per active save within the session and filters', async t => {
  const db = await createDatabase()
  t.after(() => db.close())
  const owner = '11111111-1111-1111-1111-111111111111'
  const other = '22222222-2222-2222-2222-222222222222'
  const id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  const sql = async (query, args = []) => (await db.query(query, args)).rows
  await db.exec(`
    insert into items(user_id,id,type,body) select user_id,'${id}','note','git reset --soft HEAD~1' from profiles;
    insert into bookmarks(user_id,url) values ('${owner}','https://example.org');
    update profiles set ai_processing = true;
    set role service_role;
  `)
  const publish = async () => {
    const [{ job }] = await sql("select claim_ai_job(array['embed']) as job")
    const passages = [
      { excerpt: 'Weak', embedding: vector(1) },
      { excerpt: job.owner === owner ? 'git reset --soft HEAD~1' : 'private save', embedding: vector() },
      { excerpt: 'Duplicate', embedding: vector() },
    ]
    if (job.ref.table === 'bookmarks') passages.splice(1)
    const [{ accepted }] = await sql('select finish_embed_job($1,$2,$3) as accepted',
      [job.id, job.lease, JSON.stringify(passages)])
    assert.equal(accepted, true)
  }
  for (let i = 0; i < 3; i++) await publish()
  const client = {
    async rpc(name, params) {
      return { data: await sql('select * from ai_search($1,$2,$3,$4)', [
        JSON.stringify(params.query_embedding), params.section, params.collection_key, params.item_filter,
      ]) }
    },
  }
  const search = params => searchLibrary(client, { embed: async () => [vector()] }, { ...request, ...params })
  await db.exec("set role authenticated; set app.uid = '" + owner + "'")
  const hits = await search()
  assert.equal(hits.length, 1)
  assert.equal(hits[0].excerpt, 'git reset --soft HEAD~1')
  assert.equal(hits[0].ref.id, id)
  assert.deepEqual(await search({ view: 'favorites' }), [])
  assert.deepEqual(await search({ filter: 'Unread' }), [])
  await db.exec("update items set body = 'changed'")
  assert.deepEqual(await search(), [])
  await db.exec("set app.uid = '" + other + "'")
  assert.equal((await search())[0].excerpt, 'private save')
  await db.exec('delete from items')
  assert.deepEqual(await search(), [])

  // Correcting a transcript must also invalidate the previous vector, even
  // if the underlying audio or image asset has not changed.
  await db.exec(`
    insert into items(id,type,asset) values ('${id}','image',gen_random_uuid());
    set role service_role;
  `)
  const [{ media }] = await sql("select claim_ai_job(array['ocr']) as media")
  await sql("select finish_ai_job($1,$2,'succeeded','original')", [media.id, media.lease])
  await db.exec("reset role; update laterbox_ai.jobs set available_at = now() + interval '1 day' where owner_id = '" + owner + "'; set role service_role")
  await publish()
  await db.exec('set role authenticated')
  assert.equal((await search()).length, 1)
  await sql("select correct_ai_media($1,$2,$3,'corrected')", [other, id, media.ref.revision])
  assert.deepEqual(await search(), [])
})
