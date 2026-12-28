import assert from 'node:assert/strict'
import test from 'node:test'
import { ask, embed, search } from '../../../packages/contracts/fixtures/wire.mjs'
import { createApiApp } from '../dist/app.js'
import { createQueryEmbed } from '../dist/query.js'

function openApi(t, options = {}) {
  const calls = []
  const signals = []
  const scope = { owner_id: search.request.owner, consent_version: search.request.consentVersion }
  let scopeCalls = 0
  let deleted = false
  const app = createApiApp({ remoteSignal: options.remoteSignal, query: {
    connect(_config, authorization) {
      assert.equal(authorization, 'Bearer test-session')
      return {
        rpc(name, params) {
          calls.push([name, params])
          return { abortSignal(signal) {
            signals.push(signal)
            if (name === 'ai_processing_scope') {
              scopeCalls++
              return { maybeSingle: async () => options.invalidSession
                ? { error: { code: 'PGRST301', message: 'Invalid session' }, data: null }
                : { data: options.denied || (options.withdrawn && scopeCalls > 1) ? null : scope } }
            }
            if (name === 'ai_sources_current') return { data: !deleted }
            if (name === 'ai_search' && options.stalledRpc) return options.stalledRpc(signal)
            if (name === 'ai_search' && options.deleteDuringRequest) deleted = true
            return { data: search.success.hits }
          } }
        },
      }
    },
    async embed(query, signal) {
      calls.push(['embed', query])
      signals.push(signal)
      assert.equal(signal.aborted, false)
      if (options.outage) throw new Error('Worker unavailable')
      if (options.stalledEmbed) return options.stalledEmbed(signal)
      return embed.success[0]
    },
  } })
  t.after(() => app.close())
  return { app, calls, signals }
}

function expectReply(response, status, body) {
  assert.equal(response.statusCode, status)
  assert.equal(response.headers['content-type'], 'application/json')
  assert.equal(response.headers['cache-control'], 'no-store')
  assert.deepEqual(response.json(), body)
}

const auth = { authorization: 'Bearer test-session' }

test('search approves consent before retrieval and checks source revisions before releasing hits', async t => {
  const { app, calls } = openApi(t)
  const response = await app.inject({
    method: 'POST', url: '/api/search', payload: JSON.stringify(search.collectionRequest),
    headers: { ...auth, 'content-type': 'text/plain' },
  })
  expectReply(response, 200, search.success)
  assert.deepEqual(calls, [
    ['ai_processing_scope', { source_table: null, save_id: null }],
    ['embed', search.request.query],
    ['ai_search', { query_embedding: embed.success[0], section: 'collection', collection_key: search.collectionRequest.collectionId, item_filter: 'note' }],
    ['ai_processing_scope', { source_table: null, save_id: null }],
    ['ai_sources_current', {
      account: search.request.owner, expected_version: search.request.consentVersion,
      refs: search.success.hits.map(hit => hit.ref),
    }],
  ])
})

test('asks retrieve lexical passages and preserve the extractive answer envelope', async t => {
  const { app, calls } = openApi(t)
  const response = await app.inject({ method: 'POST', url: '/api/ask', payload: ask.request, headers: auth })
  expectReply(response, 200, ask.success)
  assert.ok(calls.some(([name]) => name === 'ai_answer_passages'))
})

test('method, bearer and body checks return the route-specific empty envelopes', async t => {
  const { app, calls } = openApi(t)
  for (const [path, failure] of [['search', search.empty], ['ask', ask.failure]]) {
    const url = `/api/${path}`
    const payload = '{'
    const headers = { ...auth, 'content-type': 'application/json' }
    expectReply(await app.inject({ method: 'PUT', url, payload }), 405, failure)
    expectReply(await app.inject({ method: 'POST', url, payload }), 401, failure)
    expectReply(await app.inject({ method: 'POST', url, payload, headers }), 400, failure)
    expectReply(await app.inject({ method: 'POST', url, payload: JSON.stringify({ extra: 'a'.repeat(8192) }), headers }), 400, failure)
  }
  assert.deepEqual(calls, [])
})

test('denied consent precedes query validation and withdrawal or stale sources suppress results', async t => {
  const denied = openApi(t, { denied: true })
  expectReply(await denied.app.inject({
    method: 'POST', url: '/api/search', payload: { ...search.request, query: ' ' }, headers: auth,
  }), 403, search.empty)
  assert.deepEqual(denied.calls.map(([name]) => name), ['ai_processing_scope'])

  for (const [options, status] of [[{ withdrawn: true }, 403], [{ deleteDuringRequest: true }, 409], [{ outage: true }, 503]]) {
    const { app } = openApi(t, options)
    expectReply(await app.inject({ method: 'POST', url: '/api/ask', payload: ask.request, headers: auth }), status, ask.failure)
  }
})

test('a session rejected by Supabase stops before inference or source reads', async t => {
  const { app, calls } = openApi(t, { invalidSession: true })
  const response = await app.inject({ method: 'POST', url: '/api/search', payload: search.request, headers: auth })
  expectReply(response, 403, search.empty)
  assert.deepEqual(calls.map(([name]) => name), ['ai_processing_scope'])
})

test('worker and Supabase timeouts return 503 within the same remote deadline', async t => {
  for (const [stage, path, payload, failure, expectedCalls] of [
    ['stalledEmbed', 'search', search.request, search.empty, ['ai_processing_scope', 'embed']],
    ['stalledRpc', 'ask', ask.request, ask.failure, ['ai_processing_scope', 'embed', 'ai_search']],
  ]) {
    const deadline = new AbortController()
    const timeout = new DOMException('Timed out', 'TimeoutError')
    const { app, calls, signals } = openApi(t, {
      remoteSignal: () => deadline.signal,
      [stage]: signal => new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => {
          // PostgREST resolves to an error result for an aborted RPC. Fetch rejects on abort.
          if (stage === 'stalledRpc') resolve({ data: null, error: signal.reason })
          else reject(signal.reason)
        }, { once: true })
        queueMicrotask(() => deadline.abort(timeout))
      }),
    })
    expectReply(await app.inject({ method: 'POST', url: `/api/${path}`, payload, headers: auth }), 503, failure)
    assert.deepEqual(calls.map(([name]) => name), expectedCalls)
    assert.ok(signals.every(signal => signal === deadline.signal))
  }
})

test('the worker client sends only the query and server bearer and validates the returned vector', async () => {
  const signal = new AbortController().signal
  const config = { embedUrl: 'https://worker.example.test/embed', embedSecret: 'test-worker-secret' }
  const queryEmbed = createQueryEmbed(config, async (url, init) => {
    assert.equal(url, config.embedUrl)
    assert.deepEqual(init, {
      method: 'POST', signal, redirect: 'error',
      headers: { Authorization: 'Bearer test-worker-secret', 'Content-Type': 'application/json' },
      body: JSON.stringify(embed.request),
    })
    return Response.json(embed.success)
  })
  assert.deepEqual(await queryEmbed(embed.request.query, signal), embed.success[0])
  const badVector = createQueryEmbed(config, async () => Response.json([[0]]))
  await assert.rejects(badVector(embed.request.query, signal))
})
