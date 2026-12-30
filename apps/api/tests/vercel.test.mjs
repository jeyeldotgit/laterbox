import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import test from 'node:test'
import ask from '../../../api/ask.js'
import preview from '../../../api/preview.js'
import search from '../../../api/search.js'

test('Vercel functions forward raw Node requests to the Fastify routes', async t => {
  const handlers = new Map([['/api/ask', ask], ['/api/preview', preview], ['/api/search', search]])
  const server = createServer((request, response) => {
    const handler = handlers.get(request.url)
    if (!handler) return response.writeHead(404).end()
    // Match the lazy request body helper in Vercel without consuming any stream data.
    Object.defineProperty(request, 'body', { get() { throw new Error('Fastify must read the stream') } })
    handler(request, response).catch(error => response.destroy(error))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())))

  const origin = `http://127.0.0.1:${server.address().port}`
  const cases = [
    ['/api/preview', {}, 422, {}],
    ['/api/search', {}, 401, { hits: [] }],
    ['/api/search', { authorization: 'Bearer fixture' }, 400, { hits: [] }],
    ['/api/ask', {}, 401, { answer: null }],
    ['/api/ask', { authorization: 'Bearer fixture' }, 400, { answer: null }],
  ]
  for (const [path, headers, status, payload] of cases) {
    const response = await fetch(origin + path, {
      method: 'POST', headers: { 'content-type': 'application/json', ...headers },
      body: '{}', signal: AbortSignal.timeout(3000),
    })
    assert.equal(response.status, status)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await response.json(), payload)
  }
})
