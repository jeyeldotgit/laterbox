import assert from 'node:assert/strict'
import test from 'node:test'
import { runNextJob } from '@laterbox/worker'
import { createDatabase } from './fixtures/database.js'
import { fakeProvider, extraction } from './fixtures/ai.js'

test('private queue handles opt-in, retries, edits and stale leases', async (t) => {
  const db = await createDatabase()
  t.after(() => db.close())
  const owner = '11111111-1111-1111-1111-111111111111'
  const scalar = async (sql, args = []) => (await db.query('select ' + sql + ' as value', args)).rows[0].value
  const count = (table) => scalar('(select count(*)::int from laterbox_ai.' + table + ')')
  const client = {
    async rpc(name, params) {
      const args = Object.keys(params).map((key, i) => key + ' => $' + (i + 1))
      await db.exec('set role service_role')
      try {
        return { data: await scalar(name + '(' + args.join(',') + ')', Object.values(params)) }
      } finally {
        await db.exec('reset role')
      }
    },
  }
  const image = "insert into items(user_id,type,asset) values ('" + owner + "','image',gen_random_uuid())"
  const expire = () => db.exec("update laterbox_ai.jobs set available_at = now() - interval '1 minute'")
  const success = { ocr: fakeProvider('success') }
  const claim = async () => (await client.rpc('claim_ai_job', { operations: ['ocr'] })).data

  await db.exec(image)
  assert.equal(await count('jobs'), 0)
  await db.exec("set role authenticated; set app.uid = '" + owner + "'")
  await assert.rejects(db.exec("select public.claim_ai_job(array['ocr'])"), /permission denied/)
  await assert.rejects(db.exec('select * from laterbox_ai.jobs'), /permission denied/)
  await db.exec('update profiles set ai_processing = true; reset role')
  assert.equal(await count('jobs'), 1)
  const first = await claim()
  assert.equal(await claim(), null)
  await expire()
  assert.equal(await runNextJob(client, success), 'succeeded')
  const late = await client.rpc('finish_ai_job', {
    job_id: first.id, token: first.lease, outcome: 'succeeded', result_text: 'obsolete',
  })
  assert.equal(late.data, false)
  assert.equal(await scalar('(select extracted_text from laterbox_ai.extractions)'), extraction.text)
  await db.exec("update items set pinned = true; update profiles set ai_processing = true where user_id = '" + owner + "'")
  assert.equal(await count('extractions'), 1)
  await db.exec("update items set asset = gen_random_uuid()")
  assert.equal(await count('extractions'), 0)
  assert.equal(await count('jobs'), 1)
  assert.equal(await runNextJob(client, {
    ocr: async job => {
      assert.notEqual(job.ref.revision, first.ref.revision)
      await db.exec('delete from items')
      return extraction
    },
  }), 'discarded')
  assert.equal(await count('jobs'), 0)

  await db.exec(image)
  for (const scenario of ['timeout', 'rate-limit', 'timeout']) {
    await expire()
    await runNextJob(client, { ocr: fakeProvider(scenario) })
    assert.equal(await claim(), null)
  }
  assert.equal(await scalar('(select state from laterbox_ai.jobs)'), 'failed')
  assert.equal(await scalar('(select count(*)::int from items)'), 1)
  await db.exec("update items set filename = 'retry.png'")
  assert.equal(await runNextJob(client, { ocr: () => new Promise(() => {}) }, 5), 'retry')
  await expire()
  assert.equal(await runNextJob(client, { ocr: fakeProvider('invalid') }), 'failed')
  await db.exec(image)
  assert.equal(await runNextJob(client, {
    ocr: async () => {
      await db.exec('update profiles set ai_processing = false')
      return extraction
    },
  }), 'discarded')
  assert.equal(await count('extractions'), 0)
  assert.equal(await count('jobs'), 0)

  await db.exec("update profiles set ai_processing = true where user_id = '" + owner + "'")
  await db.exec("update laterbox_ai.usage set attempts = 100")
  assert.equal(await claim(), null)
  await db.exec("update laterbox_ai.usage set day = day - 1")
  assert.ok(await claim())
})

test('a revoked lease never reaches a provider', async () => {
  const client = {
    async rpc(name) {
      if (name === 'claim_ai_job') return { data: {
        operation: 'ocr', id: 'job', lease: 'lease', owner: 'fixture-owner', state: 'running',
        ref: { table: 'items', id: 'fixture-item', revision: 'fixture-revision' },
      } }
      assert.equal(name, 'ai_job_current')
      return { data: false }
    },
  }
  assert.equal(await runNextJob(client, { ocr: assert.fail }), 'discarded')
})

test('backfill isolates overlapping IDs and only queues active saves', async (t) => {
  const db = await createDatabase()
  t.after(() => db.close())
  const operations = async () => (await db.query(
    'select operation from laterbox_ai.jobs order by operation',
  )).rows.map(row => row.operation)
  await db.exec(`
    insert into items(user_id, id, type, asset, size_bytes, duration_ms)
      select user_id, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'voice', gen_random_uuid(), 5000, 2000
      from profiles;
    insert into bookmarks(user_id,url) select user_id, 'https://example.com' from profiles;
    update profiles set ai_processing = true;
  `)
  assert.deepEqual(await operations(), ['embed','embed','suggest','suggest','transcribe','transcribe'])
  await db.exec(`
    set role authenticated;
    set app.uid = '11111111-1111-1111-1111-111111111111';
    update bookmarks set archived = true;
    delete from items;
    reset role;
  `)
  assert.deepEqual(await operations(), ['embed','suggest','transcribe'])
  const { rows } = await db.query('select distinct owner_id from laterbox_ai.jobs')
  assert.deepEqual(rows, [{ owner_id: '22222222-2222-2222-2222-222222222222' }])
})
