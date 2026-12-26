import assert from 'node:assert/strict'
import test from 'node:test'
import { createDatabase } from './fixtures/database.js'

test('processing requires consent and a save belonging to the current account', async (t) => {
  const db = await createDatabase()
  t.after(() => db.close())
  const owner = '11111111-1111-1111-1111-111111111111'
  const other = '22222222-2222-2222-2222-222222222222'
  const scope = async (table, id) => (await db.query(
    'select consent_version::int from ai_processing_scope($1, $2)', [table, id],
  )).rows

  await db.exec(`set role authenticated; set app.uid = '${owner}'`)
  const { rows: [bookmark] } = await db.query(
    "insert into bookmarks(url) values ('https://example.com/privacy') returning id::text",
  )
  await db.exec("insert into items(type, body, id) values ('note', 'Private', auth.uid())")
  assert.deepEqual(await scope('bookmarks', bookmark.id), [])
  await db.exec('update profiles set ai_processing = true')
  assert.deepEqual(await scope('bookmarks', bookmark.id), [{ consent_version: 1 }])
  assert.deepEqual(await scope('items', owner), [{ consent_version: 1 }])
  assert.deepEqual(await scope('collections', owner), [])
  assert.deepEqual(await scope('items', null), [])
  await db.exec('update profiles set ai_processing = false')
  assert.deepEqual(await scope(null, null), [])
  await db.exec('update profiles set ai_processing = true, ai_consent_version = 1')
  assert.deepEqual(await scope(null, null), [{ consent_version: 3 }])

  await db.exec(`set app.uid = '${other}'; update profiles set ai_processing = true`)
  assert.deepEqual(await scope('bookmarks', bookmark.id), [])
  assert.deepEqual(await scope('items', owner), [])
  const { rows } = await db.query('select ai_processing_enabled($1) as enabled', [owner])
  assert.deepEqual(rows, [{ enabled: false }])
})
