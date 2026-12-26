import test from 'node:test'
import assert from 'node:assert/strict'
import { runNextJob } from '../server/ai-worker.js'
import { createDatabase } from './fixtures/database.js'
import { suggestions } from './fixtures/ai.js'
import { createSuggestionHandler, validateSuggestions } from '../server/ai-suggestions.js'

test('provider can only select a known, eligible choice once', async () => {
  assert.deepEqual(validateSuggestions([
    null, { kind: 'tag', value: 'invented' },
    { ...suggestions[0], label: 'untrusted' }, ...suggestions,
  ], suggestions), suggestions)
  const client = {
    async rpc(name) {
      return { data: name === 'ai_suggestion_input' ? { text: 'review', choices: suggestions } : false }
    },
  }
  const handler = createSuggestionHandler(client, { suggest: assert.fail })
  assert.deepEqual(await handler({}, new AbortController().signal), { suggestions: [] })
})

test('suggestions are private, optional, revision-bound and checked against current choices', async t => {
  const db = await createDatabase()
  t.after(() => db.close())
  const owner = '11111111-1111-1111-1111-111111111111'
  const other = '22222222-2222-2222-2222-222222222222'
  const sql = async (query, args = []) => (await db.query(query, args)).rows
  const scalar = async (expression, args) => (await sql('select ' + expression + ' as val', args))[0].val
  const list = () => sql("select * from ai_suggestions('items',$1,$2)", [owner, owner])
  const resolve = (id, accept = true) =>
    scalar("resolve_ai_suggestion('items',$1,$2,$3)", [owner, id, accept])
  await db.exec(`
    insert into collections(user_id,id,name,icon,color)
      select user_id,user_id,'Design','box','#123456' from profiles;
    insert into bookmarks(user_id,url,tags)
      select user_id,'https://example.com',array[case when user_id = '${owner}' then 'design' else 'foreign' end]
      from profiles;
    insert into items(user_id,id,type,body,tags)
      values('${owner}','${owner}','note','Design review',array['meeting']);
    update profiles set ai_processing = true where user_id = '${owner}';
    update laterbox_ai.jobs set available_at = now() + interval '1 day' where source_table = 'bookmarks';
  `)
  async function generate() {
    await db.exec('set role service_role')
    const job = await scalar("claim_ai_job(array['suggest'])")
    const args = [job.id, job.lease]
    const data = await scalar('ai_suggestion_input($1,$2)', args)
    assert.deepEqual(data.choices.map(option => option.value), [owner, 'design'])
    const handler = createSuggestionHandler({
      async rpc(name) { return { data: await scalar(name + '($1,$2)', args) } },
    }, { suggest: async ({ choices }) => choices })
    const result = await handler(job, new AbortController().signal)
    const choices = [...result.suggestions, { kind: 'tag', value: 'foreign' }, { kind: 'tag', value: 'meeting' }]
    assert.equal(await scalar('finish_ai_suggestions($1,$2,$3)', [...args, JSON.stringify(choices)]), true)
    await db.exec("set role authenticated; set app.uid = '" + owner + "'")
    return list()
  }
  const [collection, tag] = await generate()
  assert.deepEqual(await sql("select * from ai_suggestions('items',$1,$2)", [owner, other]), [])
  assert.equal((await list()).length, 2)
  assert.deepEqual((await sql('select tags from items'))[0].tags, ['meeting'])
  await db.exec("set app.uid = '" + other + "'")
  assert.deepEqual(await list(), [])
  assert.equal(await resolve(tag.id), false)
  await db.exec("set app.uid = '" + owner + "'")
  assert.equal(await resolve(tag.id, false), true)
  assert.equal(await resolve(tag.id), false)
  assert.deepEqual((await sql('select tags from items'))[0].tags, ['meeting'])
  await db.exec('update profiles set ai_processing = false')
  assert.deepEqual(await list(), [])
  assert.equal(await resolve(collection.id), false)
  await db.exec(`
    update profiles set ai_processing = true;
    reset role;
    update laterbox_ai.jobs set available_at = now() + interval '1 day' where source_table = 'bookmarks';
    set role authenticated;
  `)
  const [beforeEdit] = await generate()
  await db.exec("update items set body = 'Edited save'")
  assert.equal(await resolve(beforeEdit.id), false)
  assert.equal(await resolve(collection.id), false)
  const [stale, next] = await generate()
  await db.exec('delete from collections')
  assert.equal(await resolve(stale.id), false)
  assert.deepEqual(await list(), [next])
  await db.exec(`
    reset role; create function pg_temp.fail_update() returns trigger language plpgsql as
    $$begin raise exception 'Simulated write failure'; end;$$;
    create trigger fail_update before update on items for each row execute function pg_temp.fail_update();
    set role authenticated;
  `)
  await assert.rejects(resolve(next.id), /Simulated write failure/)
  assert.deepEqual(await list(), [next])
  await db.exec('reset role; drop trigger fail_update on items; set role authenticated')
  assert.equal(await resolve(next.id), true)
  assert.deepEqual((await sql('select tags from items'))[0].tags, ['meeting', 'design'])
  assert.deepEqual(await list(), [])

  // A bookmark's bigint identifier must not be treated as an item UUID.
  await db.exec(`
    insert into collections(id,name,icon,color) values (auth.uid(),'Design','box','#123456');
    reset role;
    update laterbox_ai.jobs set available_at = now() + interval '1 day' where source_table = 'items';
    update laterbox_ai.jobs set available_at = now() where source_table = 'bookmarks';
    set role service_role;
  `)
  let bookmark
  const client = {
    async rpc(name, params) {
      const args = Object.entries(params).map(([key, value]) => key === 'choices' ? JSON.stringify(value) : value)
      const data = await scalar(name + '(' + args.map((_, i) => '$' + (i + 1)).join(',') + ')', args)
      if (name === 'claim_ai_job') bookmark = data
      return { data }
    },
  }
  const provider = {
    async suggest({text, choices}) {
      assert.ok(text.includes('https://example.com'))
      return choices
    },
  }
  assert.equal(await runNextJob(client, { suggest: createSuggestionHandler(client, provider) }), 'succeeded')
  assert.equal(bookmark.ref.table, 'bookmarks')
  await db.exec('set role authenticated')
  const [move] = await sql("select * from ai_suggestions('bookmarks',$1,$2)", [bookmark.ref.id, owner])
  assert.equal(await scalar("resolve_ai_suggestion('bookmarks',$1,$2,true)", [bookmark.ref.id, move.id]), true)
  assert.equal((await sql('select collection_id from bookmarks'))[0].collection_id, owner)
})
