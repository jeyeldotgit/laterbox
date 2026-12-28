import assert from 'node:assert/strict'
import test from 'node:test'
import { createDatabase } from '../../../tests/fixtures/database.js'
import { runNextJob } from '../dist/queue.js'

const owner = '11111111-1111-1111-1111-111111111111'

test('worker discards expired deliveries and results completed after opt-out', async t => {
  const db = await createDatabase()
  t.after(() => db.close())
  const scalar = async (sql, values = []) => (await db.query(`select ${sql} as value`, values)).rows[0].value
  const statements = {
    claim_ai_job: ['public.claim_ai_job($1)', ({ operations }) => [operations]],
    ai_job_current: ['public.ai_job_current($1, $2)', ({ job_id, token }) => [job_id, token]],
    finish_ai_job: ['public.finish_ai_job($1, $2, $3, $4)', ({ job_id, token, outcome, result_text }) =>
      [job_id, token, outcome, result_text]],
  }
  const client = {
    async rpc(name, params) {
      const [statement, args] = statements[name]
      await db.exec('set role service_role')
      try {
        return { data: await scalar(statement, args(params)) }
      } finally {
        await db.exec('reset role')
      }
    },
  }
  await db.query('update profiles set ai_processing = true where user_id = $1', [owner])
  await db.query("insert into items(user_id,type,asset) values ($1,'image',gen_random_uuid())", [owner])

  const claim = async () => (await client.rpc('claim_ai_job', { operations: ['ocr'] })).data
  const first = await claim()
  assert.equal(await claim(), null, 'a job with an active lease cannot be claimed twice')
  await db.query("update laterbox_ai.jobs set available_at = now() - interval '1 second' where id = $1", [first.id])
  const staleClient = {
    rpc: (name, params) => name === 'claim_ai_job' ? { data: first } : client.rpc(name, params),
  }
  assert.equal(await runNextJob(staleClient, { ocr: assert.fail }), 'discarded')
  let current
  assert.equal(await runNextJob(client, { ocr: async job => {
    current = job
    assert.equal(job.id, first.id)
    assert.notEqual(job.lease, first.lease)
    return { text: 'Current extraction' }
  } }), 'succeeded')
  for (const delivery of [first, current]) {
    const duplicate = { rpc: (name, params) => name === 'claim_ai_job' ? { data: delivery } : client.rpc(name, params) }
    assert.equal(await runNextJob(duplicate, { ocr: assert.fail }), 'discarded')
  }
  assert.equal(await scalar('(select extracted_text from laterbox_ai.extractions)'), 'Current extraction')

  await db.query("insert into items(user_id,type,asset) values ($1,'image',gen_random_uuid())", [owner])
  assert.equal(await runNextJob(client, { ocr: async () => {
    await db.query('update profiles set ai_processing = false where user_id = $1', [owner])
    return { text: 'Late extraction' }
  } }), 'discarded')
  assert.equal(await scalar('(select count(*)::int from laterbox_ai.extractions)'), 0)
  assert.equal(await scalar('(select count(*)::int from laterbox_ai.jobs)'), 0)
  assert.equal(await runNextJob(client, { ocr: assert.fail }), 'idle')
})
