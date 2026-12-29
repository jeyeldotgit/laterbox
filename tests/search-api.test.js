import assert from 'node:assert/strict'
import test from 'node:test'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { createApiApp } from '@laterbox/api'
import { embeddingEndpoint } from '@laterbox/worker'

async function invoke(app, body, authorization = 'Bearer mock', url = '/api/search') {
  const response = await app.inject({ payload: body, url, method: 'POST', headers: { authorization } })
  assert.equal(response.headers['cache-control'], 'no-store')
  return { status: response.statusCode, result: response.json() }
}

async function invokeEmbed(handler, query, authorization) {
  const request = Readable.from([JSON.stringify({ query })])
  Object.assign(request, { url: '/embed', method: 'POST', headers: { authorization } })
  const response = new EventEmitter()
  response.writeHead = (status, headers) => {
    response.status = status
    assert.equal(headers['Cache-Control'], 'no-store')
  }
  response.end = body => { response.result = body && JSON.parse(body) }
  await handler(request, response)
  return { status: response.status, result: response.result }
}

const request = { owner: 'a', consentVersion: 1, query: 'design review', view: 'box', filter: 'All' }

test('query endpoint checks session and consent before inference and again before returning hits', async t => {
  const hit = {
    ref: { table: 'bookmarks', id: '17', revision: '11111111-1111-1111-1111-111111111111' },
    title: 'Fixture', excerpt: 'Design review', score: 0.9,
  }
  let permission = { owner_id: 'a', consent_version: 1 }
  let calls = 0
  const connect = (_, token) => {
    assert.equal(token, 'Bearer mock')
    return { rpc(name, params) {
      if (name === 'ai_processing_scope') return { abortSignal: () => ({ maybeSingle: () => ({ data: permission }) }) }
      if (name === 'ai_sources_current') {
        assert.deepEqual(params, { account: 'a', expected_version: 1, refs: [hit.ref] })
        return { abortSignal: () => ({ data: true }) }
      }
      assert.equal(name, 'ai_search')
      return { abortSignal: () => ({ data: [hit] }) }
    } }
  }
  const route = createApiApp({ query: { connect,
    async embed(query) {
      calls++
      if (query === 'withdrawn') permission = null
      if (query === 'offline') throw new Error('unavailable')
      return Array(384).fill(0.01)
    },
  } })
  t.after(() => route.close())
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
  const post = (query, key = 'private') => invokeEmbed(route, query, 'Bearer ' + key)
  assert.equal((await post('abc','invalid')).status, 401)
  assert.equal((await post('')).status, 400)
  assert.deepEqual(await post('abc'), { status: 200, result: ['abc'] })
})

test('Ask My Box denies mismatched accounts and stale consent, and hides withdrawn answers', async t => {
  let permission = { owner_id: 'a', consent_version: 1 }
  let calls = 0
  const route = createApiApp({ query: { connect: () => ({
    rpc(name) {
      if (name === 'ai_processing_scope') return { abortSignal: () => ({ maybeSingle: () => ({ data: permission }) }) }
      if (name === 'ai_answer_passages') permission = null
      return { abortSignal: () => ({ data: [] }) }
    },
  }),
    async embed(text) {
      calls++
      if (text === 'offline') throw new Error('No provider')
      return Array(384).fill(0.1)
    },
  } })
  t.after(() => route.close())
  const ask = (body, authorization) => invoke(route, body, authorization, '/api/ask')
  const body = { owner: 'a', consentVersion: 1, question: 'When is the review?' }
  assert.equal((await ask(body, '')).status, 401)
  assert.equal((await ask({ ...body, owner: 'b' })).status, 403)
  assert.equal((await ask({ ...body, consentVersion: 2 })).status, 403)
  assert.equal(calls, 0)
  assert.equal((await ask({ ...body, question: 'offline' })).status, 503)
  assert.deepEqual(await ask(body), { status: 403, result: { answer: null } })
})
