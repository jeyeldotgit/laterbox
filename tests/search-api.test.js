import assert from 'node:assert/strict'
import test from 'node:test'
import { makeAskApi, makeSearchApi } from '../server/search-api.js'
import { embeddingEndpoint } from '../worker/query.js'

async function invoke(handler, body, authorization = 'Bearer mock', url = '/api/search') {
  let status, result
  await handler({ body, url, method: 'POST', headers: { authorization } }, {
    writeHead(code, headers) {
      status = code
      assert.equal(headers['Cache-Control'], 'no-store')
    },
    end(value) { result = value && JSON.parse(value) },
  })
  return { status, result }
}

const request = { owner: 'a', consentVersion: 1, query: 'design review', view: 'box', filter: 'All' }

test('query endpoint checks session and consent before inference and again before returning hits', async () => {
  const hit = { ref: { table: 'bookmarks', id: '17', revision: 'test-revision' } }
  let permission = { owner_id: 'a', consent_version: 1 }
  let calls = 0
  const connect = (_, token) => {
    assert.equal(token, 'Bearer mock')
    return { rpc(name, params) {
      if (name === 'ai_processing_scope') return { maybeSingle: () => ({ data: permission }) }
      if (name === 'ai_sources_current') {
        assert.deepEqual(params, { account: 'a', expected_version: 1, refs: [hit.ref] })
        return { data: true }
      }
      assert.equal(name, 'ai_search')
      return { data: [hit] }
    } }
  }
  const route = makeSearchApi({}, connect, {
    async embed([query]) {
      calls++
      if (query === 'withdrawn') permission = null
      if (query === 'offline') throw new Error('unavailable')
      return [Array(384).fill(0.01)]
    },
  })
  assert.equal((await invoke(route, request, '')).status, 401)
  assert.equal((await invoke(route, { ...request, owner: 'b' })).status, 403)
  assert.equal((await invoke(route, { ...request, consentVersion: 0 })).status, 403)
  assert.equal((await invoke(route, { ...request, query: 'x'.repeat(513) })).status, 400)
  assert.equal(calls, 0)
  assert.deepEqual(await invoke(route, request), { status: 200, result: { hits: [hit] } })
  assert.equal((await invoke(route, { ...request, query: 'offline' })).status, 503)
  assert.deepEqual(await invoke(route, { ...request, query: 'withdrawn' }), { status: 403, result: { hits: [] } })
})

test('worker embedding requests require the server secret and a bounded query', async () => {
  const route = embeddingEndpoint({ embed: async texts => texts }, 'private')
  const post = (query, key = 'private') => invoke(route, { query }, 'Bearer ' + key, '/embed')
  assert.equal((await post('abc','invalid')).status, 401)
  assert.equal((await post('')).status, 400)
  assert.deepEqual(await post('abc'), { status: 200, result: ['abc'] })
})

test('Ask My Box denies mismatched accounts and stale consent, and hides withdrawn answers', async () => {
  let permission = { owner_id: 'a', consent_version: 1 }
  let calls = 0
  const route = makeAskApi({}, () => ({
    rpc(name) {
      if (name === 'ai_processing_scope') return { maybeSingle: () => ({ data: permission }) }
      if (name === 'ai_answer_passages') permission = null
      return { data: [] }
    },
  }), {
    async embed([text]) {
      calls++
      if (text === 'offline') throw new Error('No provider')
      return [Array(384).fill(0.1)]
    },
  })
  const body = { owner: 'a', consentVersion: 1, question: 'When is the review?' }
  assert.equal((await invoke(route, body, '')).status, 401)
  assert.equal((await invoke(route, { ...body, owner: 'b' })).status, 403)
  assert.equal((await invoke(route, { ...body, consentVersion: 2 })).status, 403)
  assert.equal(calls, 0)
  assert.equal((await invoke(route, { ...body, question: 'offline' })).status, 503)
  assert.deepEqual(await invoke(route, body), { status: 403, result: { answer: null } })
})
