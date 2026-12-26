import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { mediaHandlers } from '../server/ai-media.js'
import { createSuggestionHandler } from '../server/ai-suggestions.js'
import { runNextJob } from '../server/ai-worker.js'
import { searchItems } from '../utils/items.js'
import { library, media } from './fixtures/ai.js'
import { createDatabase } from './fixtures/database.js'

test('I1: review media, decide suggestions, then capture and search after opt-out', async t => {
  const db = await createDatabase()
  t.after(() => db.close())
  const owner = '11111111-1111-1111-1111-111111111111'
  const sql = async (query, values) => (await db.query(query, values)).rows
  const asUser = () => db.exec("set role authenticated; set app.uid = '" + owner + "'")
  const [board, memo] = library.links
  const files = new Map()
  const choices = () => sql("select * from ai_suggestions('items',$1,auth.uid())", [board.id])
  const decide = async (id, accept) => (await sql(
    "select resolve_ai_suggestion('items',$1,$2,$3) as ok", [board.id, id, accept],
  ))[0].ok
  const page = () => sql('select * from ai_media_page(auth.uid())')
  const find = async query => {
    const extracted = new Map((await page()).map(row => [row.id, row.correctedText ?? row.text]))
    const items = await sql('select * from items')
    return searchItems(items.map(item => ({ ...item, extractedText: extracted.get(item.id) })),
      'All', query, 'Newest first').map(result => result.item)
  }

  await asUser()
  await db.exec(`
    insert into collections(name,icon,color) values ('Product design','box','#000000');
    update profiles set ai_processing=true;
  `)
  for (const item of [board, memo]) {
    const bytes = await readFile(new URL('./fixtures/ai/' + item.filename, import.meta.url))
    const blob = new Blob([bytes], { type: item.type === 'image' ? 'image/png' : 'audio/ogg' })
    files.set(owner + '/' + item.asset + '/original', blob)
    await sql(`insert into items(id,type,filename,asset,tags,size_bytes,duration_ms)
      values ($1,$2,$3,$4,$5,$6,$7)`,
    [item.id, item.type, item.filename, item.asset, item.tags, blob.size, item.duration_ms ?? null])
  }

  // Keep the real queue, worker and handlers. Substitute only the Supabase
  // transport, private object store and model outputs.
  const client = {
    async rpc(name, params) {
      const args = Object.keys(params).map((key, i) => key + ' => $' + (i + 1))
      const values = Object.entries(params).map(([key, value]) => key === 'choices' ? JSON.stringify(value) : value)
      const [row] = await sql('select ' + name + '(' + args.join(',') + ') as data', values)
      return row
    },
    from(table) {
      assert.equal(table, 'items')
      const filters = {}
      return {
        select() { return this },
        eq(key, value) { filters[key] = value; return this },
        async maybeSingle() {
          const [data] = await sql('select asset from items where user_id=$1 and id=$2 and type=$3 and archived=$4',
            [filters.user_id, filters.id, filters.type, filters.archived])
          return { data }
        },
      }
    },
    storage: { from: () => ({ download: path => ({ data: files.get(path) }) }) },
  }
  const inputs = []
  const provider = {
    ocr: async () => media.find(row => row.file === board.filename),
    transcribe: async () => media.find(row => row.file === memo.filename),
    suggest: async ({ text, choices }) => {
      inputs.push(text)
      return choices
    },
  }
  const extract = mediaHandlers(client, provider)
  const suggest = { suggest: createSuggestionHandler(client, provider) }
  async function run(handlers, expected = 'succeeded') {
    await db.exec("reset app.uid; set role service_role")
    assert.equal(await runNextJob(client, handlers), expected)
    await asUser()
  }
  await run(extract)
  await run(extract)
  await run(suggest)
  await run(suggest)
  assert.equal((await find('Friday at noon'))[0].asset, board.asset)
  assert.equal((await find('prototype to the design review'))[0].asset, memo.asset)

  const [stale] = await choices()
  const source = (await page()).find(row => row.id === board.id)
  const corrected = 'Design review on Wednesday afternoon'
  const [update] = await sql('select correct_ai_media(auth.uid(),$1,$2,$3) as ok',
    [board.id, source.revision, corrected])
  assert.equal(update.ok, true)
  assert.equal(await decide(stale.id, true), false)
  await run(suggest)
  assert.ok(inputs.at(-1).includes(corrected))
  assert.ok(!inputs.at(-1).includes('Friday'))
  assert.deepEqual(await find('Friday at noon'), [])

  const [collection, tag] = await choices()
  assert.equal(collection.kind, 'collection')
  assert.equal(tag.value, 'design')
  assert.equal(await decide(collection.id, false), true)
  assert.deepEqual(await choices(), [tag])
  assert.deepEqual((await find(corrected))[0].tags, board.tags)
  assert.equal(await decide(tag.id, true), true)
  const [saved] = await find(corrected)
  assert.deepEqual(saved.tags, [...board.tags, tag.value])
  assert.equal(saved.collection_id, null)
  assert.equal(saved.asset, board.asset)
  await run(extract, 'idle')

  await db.exec(`
    update profiles set ai_processing=false;
    insert into items(type,body) values ('note','Post-opt-out capture');
    insert into items(type,filename,asset) values ('image','offline.png',gen_random_uuid());
  `)
  assert.deepEqual(await page(), [])
  assert.deepEqual(await choices(), [])
  assert.deepEqual(await find(corrected), [])
  assert.equal((await find('post-opt-out'))[0].type, 'note')
  assert.equal((await find('offline.png'))[0].type, 'image')
  const [original] = await find(board.filename)
  assert.equal(original.asset, board.asset)
  assert.deepEqual(original.tags, saved.tags)
  await run({ ...extract, ...suggest, embed: assert.fail }, 'idle')
})
