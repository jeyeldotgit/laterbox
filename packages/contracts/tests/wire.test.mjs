import assert from 'node:assert/strict'
import test from 'node:test'
import {
  askRequestSchema,
  askResponseSchema,
  claimJobRequestSchema,
  claimJobResponseSchema,
  embedRequestSchema,
  embedResponseSchema,
  finishAiJobRequestSchema,
  finishAiSuggestionsRequestSchema,
  finishEmbedJobRequestSchema,
  jobLeaseSchema,
  previewFailureSchema,
  previewRequestSchema,
  previewResponseSchema,
  queryScopeSchema,
  saveRefSchema,
  searchRequestSchema,
  searchResponseSchema,
} from '@laterbox/contracts'
import { ask, embed, preview, queue, search } from '../fixtures/wire.mjs'

test('preview and query schemas preserve valid data and response envelopes', () => {
  const examples = [
    [previewRequestSchema, preview.request],
    [previewResponseSchema, preview.success],
    [previewResponseSchema, preview.withoutImage],
    [previewFailureSchema, preview.failure.body],
    [searchRequestSchema, search.request],
    [searchRequestSchema, search.collectionRequest],
    [searchResponseSchema, search.success],
    [searchResponseSchema, search.empty],
    [askRequestSchema, ask.request],
    [askResponseSchema, ask.success],
    [askResponseSchema, ask.missing],
    [askResponseSchema, ask.failure],
  ]
  for (const [schema, fixture] of examples) assert.deepEqual(schema.parse(fixture), fixture)
  assert.equal(previewRequestSchema.safeParse(preview.invalidRequest).success, false)
})

test('query parsing retains the legacy checks performed by each layer', () => {
  const scope = { ...search.request, owner: '', consentVersion: -1, query: null }
  assert.deepEqual(queryScopeSchema.parse(scope), scope)
  assert.equal(searchRequestSchema.safeParse(scope).success, false)
  assert.equal(queryScopeSchema.safeParse({ ...scope, consentVersion: 2 ** 53 }).success, false)

  // RPC validation of a collection ID follows the handler's presence check.
  const collection = { ...search.collectionRequest, collectionId: 'not-yet-validated' }
  assert.deepEqual(searchRequestSchema.parse(collection), collection)
  assert.equal(searchRequestSchema.safeParse({ ...collection, collectionId: '' }).success, false)

  const input = { query: '  ' + 'x'.repeat(510) }
  assert.deepEqual(embedRequestSchema.parse(input), input)
  assert.equal(embedRequestSchema.safeParse({ query: input.query + 'x' }).success, false)
  assert.equal(embedRequestSchema.safeParse(embed.invalidRequest).success, false)
})

test('query vectors require a single finite, nonzero, 384-value vector', () => {
  assert.deepEqual(embedResponseSchema.parse(embed.success), embed.success)
  for (const value of [[], [[1]], [Array(384).fill(0)], [Array(384).fill(Infinity)]]) {
    assert.equal(embedResponseSchema.safeParse(value).success, false)
  }
})

test('wire references preserve decimal bigint IDs and UUID fields', () => {
  const ref = search.success.hits[0].ref
  assert.deepEqual(saveRefSchema.parse(ref), ref)
  assert.equal(saveRefSchema.parse({ ...ref, id: '9223372036854775807' }).id, '9223372036854775807')
  for (const id of [17, '017', '9223372036854775808', 'not-a-number']) {
    assert.equal(saveRefSchema.safeParse({ ...ref, id }).success, false)
  }
  assert.deepEqual(saveRefSchema.parse(queue.claim.ref), queue.claim.ref)
  assert.equal(saveRefSchema.safeParse({ ...queue.claim.ref, revision: '' }).success, false)
})

test('queue schemas preserve lease and writer shapes', () => {
  for (const [schema, fixture] of [
    [claimJobRequestSchema, queue.request],
    [claimJobResponseSchema, queue.claim],
    [claimJobResponseSchema, queue.idle],
    [jobLeaseSchema, queue.currentRequest],
    [finishAiJobRequestSchema, queue.finishOcr],
    [finishAiJobRequestSchema, queue.retry],
    [finishEmbedJobRequestSchema, queue.finishEmbed],
    [finishAiSuggestionsRequestSchema, queue.finishSuggestions],
  ]) assert.deepEqual(schema.parse(fixture), fixture)

  assert.equal(claimJobResponseSchema.safeParse({ ...queue.claim, state: 'queued' }).success, false)
  const passage = { ...queue.finishEmbed.passages[0], excerpt: '𐐀'.repeat(480) }
  assert.equal(finishEmbedJobRequestSchema.safeParse({ ...queue.finishEmbed, passages: [passage] }).success, true)
  assert.equal(finishAiJobRequestSchema.safeParse({ ...queue.finishOcr, result_text: null }).success, false)
})
