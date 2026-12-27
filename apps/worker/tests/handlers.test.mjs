import assert from 'node:assert/strict'
import test from 'node:test'
import { createJobHandlers, mediaHandlers } from '../dist/handlers.js'
import { runNextJob } from '../dist/queue.js'

const lease = { job_id: 'job', token: 'lease' }
const makeJob = operation => ({
  id: lease.job_id, lease: lease.token, operation, owner: 'owner', state: 'running',
  ref: { table: 'items', id: 'asset-save', revision: 'revision' },
})

test('media reads the private original for the owner and rechecks the lease before OCR', async () => {
  let current = true
  let providerCalls = 0
  const blob = new Blob(['photo'], { type: 'image/png' })
  const filters = []
  const client = {
    from(table) {
      assert.equal(table, 'items')
      return {
        select() { return this },
        eq(...filter) { filters.push(filter); return this },
        maybeSingle: async () => ({ data: { asset: 'asset' } }),
      }
    },
    storage: { from(bucket) {
      assert.equal(bucket, 'inbox-images')
      return { download: async path => {
        assert.equal(path, 'owner/asset/original')
        return { data: blob }
      } }
    } },
    async rpc(name, params) {
      assert.equal(name, 'ai_job_current')
      assert.deepEqual(params, lease)
      return { data: current }
    },
  }
  const { ocr } = mediaHandlers(client, {
    async ocr(original) {
      providerCalls++
      assert.equal(original, blob)
      return { text: ' Text from a photo ', confidence: 0.95 }
    },
  })
  const job = makeJob('ocr')
  const { signal } = new AbortController()
  assert.deepEqual(await ocr(job, signal), { text: 'Text from a photo' })
  assert.deepEqual(filters, [['user_id', 'owner'], ['id', 'asset-save'], ['type', 'image'], ['archived', false]])
  current = false
  await assert.rejects(ocr(job, signal), { status: 422 })
  assert.equal(providerCalls, 1)
})

test('leased embedding and suggestions publish only operation-specific results', async () => {
  const expectedEmbedding = Array(384).fill(0.5)
  const known = { kind: 'tag', value: 'design', label: 'Design' }
  let operation = 'embed'
  const writes = []
  const client = {
    from() {
      return {
        select() { return this }, eq() { return this },
        single: async () => ({ data: { type: 'image', title: 'Photo' } }),
      }
    },
    async rpc(name, params) {
      if (name === 'claim_ai_job') return { data: makeJob(operation) }
      if (name === 'ai_media_text') return { data: 'Corrected photo text' }
      if (name === 'ai_suggestion_input') return { data: { text: 'Photo', choices: [known] } }
      if (name !== 'ai_job_current') writes.push([name, params])
      return { data: true }
    },
  }
  const handlers = createJobHandlers(client, {
    async embed(passages) {
      assert.deepEqual(passages, ['Photo\nCorrected photo text'])
      return [expectedEmbedding]
    },
    async suggest() {
      return [{ ...known, label: 'Untrusted label' }, known, { kind: 'tag', value: 'unknown', label: 'Unknown' }]
    },
  })
  assert.equal(await runNextJob(client, handlers), 'succeeded')
  operation = 'suggest'
  assert.equal(await runNextJob(client, handlers), 'succeeded')
  operation = 'embed'
  assert.equal(await runNextJob(client, { embed: async () => ({ text: 'wrong writer' }) }), 'failed')
  assert.deepEqual(writes, [
    ['finish_embed_job', { ...lease, passages: [{ excerpt: 'Photo\nCorrected photo text', embedding: expectedEmbedding }] }],
    ['finish_ai_suggestions', { ...lease, choices: [known] }],
    ['finish_ai_job', { ...lease, outcome: 'failed', result_text: null }],
  ])
})
