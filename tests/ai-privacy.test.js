import assert from 'node:assert/strict'
import test from 'node:test'
import { withProcessingConsent } from '../utils/ai/privacy.js'

const save = { table: 'bookmarks', id: '12' }

function session() {
  return {
    scope: { owner_id: 'a', consent_version: 1 },
    calls: [],
    rpc(name, args) {
      assert.equal(name, 'ai_processing_scope')
      this.calls.push(args)
      return { maybeSingle: async () => ({ data: this.scope }) }
    },
  }
}

test('device-only and incomplete save requests stay local', async () => {
  const client = session()
  for (const [owner, ref] of [[null, save], ['a', {}], ['a', undefined]]) {
    assert.equal(await withProcessingConsent(client, owner, ref, assert.fail), null)
  }
  assert.deepEqual(client.calls, [])
})

test('denied saves and mismatched sessions cannot dispatch', async () => {
  const client = session()
  assert.equal(await withProcessingConsent(client, 'b', save, assert.fail), null)
  client.scope = null
  assert.equal(await withProcessingConsent(client, 'a', save, assert.fail), null)
})

test('recheck permissions before returning a save result or an account query', async () => {
  for (const ref of [save, null]) {
    const client = session()
    const params = { source_table: ref?.table ?? null, save_id: ref?.id ?? null }
    assert.equal(await withProcessingConsent(client, 'a', ref, () => 'answer'), 'answer')
    assert.deepEqual(client.calls, [params, params])
  }
})

test('discard results after withdrawal, quick re-enable or account switch', async () => {
  for (const changed of [null, { owner_id: 'a', consent_version: 3 }, { owner_id: 'b', consent_version: 1 }]) {
    const client = session()
    const result = await withProcessingConsent(client, 'a', save, async () => {
      client.scope = changed
      return 'stale'
    })
    assert.equal(result, null)
  }
})
