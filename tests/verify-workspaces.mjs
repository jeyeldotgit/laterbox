// Exercise the real models and SQL together without signing in or uploading media.
import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createApiApp } from '@laterbox/api'
import { searchItems } from '@laterbox/library'
import { runNextJob } from '@laterbox/worker'
import { createJobHandlers } from '@laterbox/worker/handlers'
import { createLocalProvider } from '@laterbox/worker/local-provider'
import { checkWorkerModels, workerModelDirectory } from '@laterbox/worker/model-files'
import { resolveHit } from '../apps/web/utils/ai/sources.js'
import { media, questions } from './fixtures/ai.js'
import { createDatabase } from './fixtures/database.js'
import { verifyHttp } from './fixtures/phase4-http.js'

let directory = workerModelDirectory()
if (!process.env.WORKER_MODEL_PATH) {
  try {
    await access(directory)
  } catch (error) {
    const legacy = new URL('../worker/models/', import.meta.url)
    if (error.code !== 'ENOENT') throw error
    directory = await access(legacy).then(() => fileURLToPath(legacy), () => directory)
  }
}
await checkWorkerModels(directory)
const provider = createLocalProvider(directory)
const db = await createDatabase()
const owner = '11111111-1111-1111-1111-111111111111'
const other = '22222222-2222-2222-2222-222222222222'
const assets = new Map()
const samples = media.filter(sample => !sample.error)
const sql = async (query, args = []) => (await db.query(query, args)).rows
for (const sample of samples) {
  const voice = sample.operation === 'transcribe'
  const blob = new Blob([await readFile(new URL('./fixtures/ai/' + sample.file, import.meta.url))],
    { type: voice ? 'audio/ogg' : 'image/png' })
  const [row] = await sql(`insert into items(user_id,type,asset,filename,size_bytes,duration_ms)
    values ($1,$2,gen_random_uuid(),$3,$4,$5) returning asset`,
    [owner, voice ? 'voice' : 'image', sample.file, blob.size, voice ? 3381 : null])
  assets.set(owner + '/' + row.asset + '/original', blob)
}
await db.exec(`
  insert into items(user_id,type,body) values ('${owner}','note','git reset --soft HEAD~1');
  insert into items(user_id,type,body) values ('${owner}','note','Design review on Monday at noon');
  insert into collections(user_id,name,icon,color) values ('${owner}','Design review','box','#000000');
  update profiles set ai_processing = true where user_id = '${owner}';
  set role service_role;
`)

// Replace only Supabase's transport. Named arguments catch mismatches between
// the JavaScript worker and Postgres, including jsonb versus text[].
const client = {
  storage: { from: () => ({ download: path => ({ data: assets.get(path) }) }) },
  from(table) {
    assert.equal(table, 'items')
    const filters = {}
    return {
      select() { return this },
      eq(key,value) { filters[key] = value; return this },
      async single() {
        const [data] = await sql('select * from items where user_id=$1 and id=$2', [filters.user_id,filters.id])
        return { data }
      },
      maybeSingle() { return this.single() },
    }
  },
  async rpc(name, params) {
    const args = Object.keys(params).map((key,i) => key + ' => $' + (i + 1)).join(',')
    const values = Object.entries(params).map(([key,value]) =>
      ['passages','choices','query_embedding','refs'].includes(key) ? JSON.stringify(value) : value)
    const call = name + '(' + args + ')'
    if (['ai_search','ai_answer_passages'].includes(name)) return { data: await sql('select * from ' + call, values) }
    return { data: (await sql('select ' + call + ' as result', values))[0].result }
  },
}
const handlers = createJobHandlers(client, provider)
for (let i = 0; i < samples.length * 3 + 4; i++)
  assert.equal(await runNextJob(client, handlers), 'succeeded')
assert.equal(await runNextJob(client, handlers), 'idle')
await db.exec("set role authenticated; set app.uid = '" + owner + "'")
const rows = await sql('select filename,text from ai_media_page(auth.uid()) join items i on i.asset = ai_media_page.asset')
for (const {file,text} of samples) assert.equal(rows.find(r => r.filename === file)?.text, text, file)
const library = () => sql(`
  select i.*, to_jsonb(m) as media, coalesce(m."correctedText",m.text) as "extractedText"
  from items i left join ai_media_page(auth.uid()) m on i.id::text=m.id
`)
const keyword = async query => searchItems(await library(), 'All', query, 'Newest first')
const [photo] = await keyword('Friday at noon')
assert.equal(photo.item.filename, 'whiteboard.png')
const original = assets.get(owner + '/' + photo.item.asset + '/original')
assert.deepEqual(Buffer.from(await original.arrayBuffer()),
  await readFile(new URL('./fixtures/ai/whiteboard.png', import.meta.url)))
assert.equal((await keyword('git reset --soft HEAD~1'))[0].item.type, 'note')
console.log('Capture passed: whiteboard phrase, original bytes, exact command and media noise filters.')

const connect = () => ({
  rpc(name, params) {
    return { abortSignal: () => name === 'ai_processing_scope'
      ? { async maybeSingle() {
        const [data] = await sql('select * from ai_processing_scope($1,$2)', [params.source_table, params.save_id])
        return { data }
      } }
      : client.rpc(name, params) }
  },
})
const app = createApiApp({ query: { connect, embed: async (query, signal) => (await provider.embed([query], signal))[0] } })
async function request(route, body, expectedStatus = 200) {
  const response = await app.inject({
    method: 'POST', url: '/api/' + route, headers: { authorization: 'Bearer fixture' },
    payload: { owner, consentVersion: 1, ...body },
  })
  assert.equal(response.statusCode, expectedStatus)
  return response.json()
}
async function search(query, expectedStatus) {
  return (await request('search', {query, view: 'box', filter: 'All'}, expectedStatus)).hits
}
assert.equal((await search('undo the last git commit'))[0].excerpt, 'git reset --soft HEAD~1')
const board = (await search('meeting to review a prototype')).find(row => row.title === 'whiteboard.png')
assert.ok(board)
const [choice] = await sql("select * from ai_suggestions('items',$1,auth.uid())",[board.ref.id])
assert.ok(choice)
const [{ dismissed }] = await sql("select resolve_ai_suggestion('items',$1,$2,false) as dismissed",
  [board.ref.id,choice.id])
assert.equal(dismissed, true)
assert.equal((await keyword('Friday at noon'))[0].item.collection_id, null)
const related = () => sql("select * from ai_related(auth.uid(),'items',$1)", [board.ref.id])
assert.ok((await related()).some(hit => hit.title === 'memo.ogg'))
for (const {question, expected} of questions) {
  const {answer} = await request('ask', {question})
  assert.equal(answer.status, expected, JSON.stringify(answer))
  for (const claim of answer.claims) {
    assert.ok(claim.citations.length)
    for (const hit of claim.citations) {
      assert.ok(hit.excerpt.includes(claim.text))
      assert.ok(resolveHit(await library(), hit))
    }
  }
}
await verifyHttp(db, provider, owner, other)

const correction = 'git reset --soft HEAD~1 to undo the last git commit'
const [{ corrected }] = await sql("select correct_ai_media(auth.uid(),$1,$2,$3) as corrected",
  [board.ref.id,board.ref.revision,correction])
assert.equal(corrected, true)
assert.equal(resolveHit(await library(), board), null)
assert.deepEqual(await keyword('Friday at noon'), [])
assert.deepEqual(await related(), [])
await db.exec('set role service_role')
for (let i = 0; i < 2; i++) assert.equal(await runNextJob(client, handlers), 'succeeded')
await db.exec('set role authenticated')
const git = (await search('undo the last git commit')).find(hit => hit.ref.id === board.ref.id)
assert.ok(git.excerpt.includes(correction))
assert.notEqual(git.ref.revision, board.ref.revision)
const [similar] = await related()
assert.equal(similar.excerpt, 'git reset --soft HEAD~1')
await sql('delete from items where id=$1', [board.ref.id])
assert.equal(resolveHit(await library(), git), null)
assert.ok((await search('undo the last git commit')).every(hit => hit.ref.id !== board.ref.id))
assert.deepEqual(await related(), [])
await db.exec("delete from items where type='voice'")
const missing = await request('ask', { question: questions[0].question })
assert.equal(missing.answer.status, 'missing')
await db.exec('update profiles set ai_processing=false')
assert.equal((await request('ask', {question: questions[0].question}, 403)).answer, null)
assert.deepEqual(await search('undo the last git commit', 403), [])
await db.exec("insert into items(type,body) values ('note','Keyword capture after opt-out')")
assert.equal((await keyword('capture after opt-out')).length, 1)
await db.exec('set role service_role')
assert.equal(await runNextJob(client, handlers), 'idle')
await app.close()
await db.close()
console.log('Verified real OCR, speech, noise filtering, suggestions, vector retrieval, related saves, cited answers and opt-out.')
