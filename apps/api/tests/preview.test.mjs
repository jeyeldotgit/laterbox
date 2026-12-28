import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import test from 'node:test'
import { createApiApp } from '../dist/app.js'

const url = 'https://example.com/preview'
const address = { address: '8.8.8.8', family: 4 }

function mockPage(statusCode, headers, html = '') {
  return Object.assign(Readable.from([Buffer.from(html)]), { statusCode, headers })
}

function assertFailure(response) {
  assert.equal(response.statusCode, 422)
  assert.equal(response.headers['content-type'], 'application/json')
  assert.equal(response.headers['cache-control'], 'no-store')
  assert.deepEqual(response.json(), {})
}

test('Fastify preview checks redirects and preserves metadata and headers', async t => {
  const hosts = []
  const requested = []
  const app = createApiApp({
    previewTransport: {
      async resolve(host) {
        hosts.push(host)
        return address
      },
      async request(destination, pinnedAddress, signal) {
        requested.push(signal)
        assert.equal(pinnedAddress, address)
        if (destination.href === url) return mockPage(302, { location: 'https://example.org/redirected' })
        return mockPage(200, { 'content-type': 'text/html' },
          `<title> Preview   title </title><meta name="description" content="A summary">
           <base href="/assets/"><meta property="og:image" content="cover.png">`)
      },
    },
  })
  t.after(() => app.close())

  const response = await app.inject({ method: 'POST', url: '/api/preview', payload: { url, text: '漢'.repeat(4000) } })
  assert.equal(response.statusCode, 200)
  assert.equal(response.headers['content-type'], 'application/json')
  assert.equal(response.headers['cache-control'], 'no-store')
  assert.deepEqual(response.json(), { title: 'Preview title', description: 'A summary', image: 'https://example.org/assets/cover.png' })
  assert.deepEqual(hosts, ['example.com', 'example.org'])
  assert.equal(requested[0], requested[1])
})

test('Fastify preview uses the existing failure envelope for bad requests', async t => {
  const app = createApiApp({
    previewTransport: {
      resolve() { assert.fail('Invalid requests should not resolve a URL') },
      request() { assert.fail('Invalid requests should not reach the transport') },
    },
  })
  t.after(() => app.close())

  for (const input of [
    { method: 'GET' },
    { method: 'POST', payload: 'not-json', headers: { 'content-type': 'application/json' } },
    { method: 'POST', payload: '{}', headers: { 'content-type': 'text/plain' } },
    { method: 'POST', payload: '{}', headers: { 'content-type': 'application/octet-stream' } },
    { method: 'POST', payload: { url: 42 } },
    { method: 'POST', payload: { url, text: 'a'.repeat(10_000) } },
    { method: 'POST', payload: { url, text: '漢'.repeat(10_001) } },
  ]) assertFailure(await app.inject({ url: '/api/preview', ...input }))
})

test('Fastify preview fails on rejected redirect, non-HTML, and transport timeout', async t => {
  const replyTypes = [
    () => mockPage(302, { location: 'file:///example' }),
    () => mockPage(200, { 'content-type': 'application/json' }),
    () => { throw new DOMException('Timed out', 'TimeoutError') },
  ]
  let calls = 0
  const app = createApiApp({
    previewTransport: {
      async resolve() { return address },
      async request() { return replyTypes[calls++]() },
    },
  })
  t.after(() => app.close())
  for (const _ of replyTypes) assertFailure(await app.inject({ method: 'POST', url: '/api/preview', payload: { url } }))
  assert.equal(calls, replyTypes.length)
})

test('Fastify preview expires while DNS resolution is pending', async t => {
  const deadline = new AbortController()
  let finishLookup
  let requests = 0
  const app = createApiApp({
    remoteSignal: () => deadline.signal,
    previewTransport: {
      resolve() {
        queueMicrotask(() => deadline.abort(new DOMException('Timed out', 'TimeoutError')))
        return new Promise(resolve => { finishLookup = resolve })
      },
      async request() {
        requests++
        return mockPage(200, { 'content-type': 'text/html' })
      },
    },
  })
  t.after(() => app.close())

  assertFailure(await app.inject({ method: 'POST', url: '/api/preview', payload: { url } }))
  finishLookup(address)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(requests, 0)
})
