import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import test from 'node:test'
import { embeddingEndpoint, runWorkerService } from '../dist/index.js'

function requestEmbed(endpoint, { token = 'test-secret', body = '{"query":"a query"}' } = {}) {
  const request = Readable.from([body])
  Object.assign(request, { method: 'POST', url: '/embed', headers: { authorization: `Bearer ${token}` } })
  const response = new EventEmitter()
  response.writeHead = (status, headers) => Object.assign(response, { status, headers })
  response.end = value => { response.body = value }
  return endpoint(request, response).then(() => response)
}

test('embedding preserves authentication, response shape and the four-request limit', async () => {
  let release
  const inFlight = new Promise(resolve => { release = resolve })
  const entered = []
  const endpoint = embeddingEndpoint({ embed: async (texts, signal) => {
    assert.deepEqual(texts, ['a query'])
    assert.equal(signal.aborted, false)
    entered.push(true)
    await inFlight
    return [[0.5]]
  } }, 'test-secret')

  assert.equal((await requestEmbed(endpoint, { token: 'invalid' })).status, 401)
  assert.equal((await requestEmbed(endpoint, { body: '{' })).status, 503)
  assert.equal((await requestEmbed(endpoint, { body: '{}' })).status, 400)
  const requests = Array.from({ length: 4 }, () => requestEmbed(endpoint))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(entered.length, 4)
  try {
    assert.equal((await requestEmbed(endpoint)).status, 429)
  } finally {
    release()
  }
  for (const response of await Promise.all(requests)) {
    assert.equal(response.status, 200)
    assert.equal(response.headers['Cache-Control'], 'no-store')
    assert.deepEqual(JSON.parse(response.body), [[0.5]])
  }
})

test('worker lets an active job finish and stops claiming when shutdown begins', async () => {
  const shutdown = new AbortController()
  let calls = 0
  await runWorkerService({
    signal: shutdown.signal, host: '127.0.0.1', port: 0,
    embedSecret: 'test-secret', provider: { embed: async () => [[]] },
    runJob: async forcedShutdown => {
      calls++
      shutdown.abort()
      await new Promise(resolve => setImmediate(resolve))
      assert.equal(forcedShutdown.aborted, false)
      return 'succeeded'
    },
  })
  assert.equal(calls, 1)
})

test('worker aborts active work at the shutdown deadline', async () => {
  const shutdown = new AbortController()
  let forced
  await runWorkerService({
    signal: shutdown.signal, host: '127.0.0.1', port: 0, shutdownGraceMs: 10,
    embedSecret: 'test-secret', provider: { embed: async () => [[]] },
    runJob: async signal => {
      forced = signal
      shutdown.abort()
      await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }))
      return 'discarded'
    },
  })
  assert.equal(forced.aborted, true)
})
