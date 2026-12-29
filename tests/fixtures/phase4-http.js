// Loopback only. The real API handlers, Supabase JS client and embedding
// endpoint exchange HTTP requests. Only the PostgREST transport is simulated.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { createApiApp } from '@laterbox/api'
import { embeddingEndpoint } from '@laterbox/worker'
import { createServer as createViteServer } from 'vite'

export async function verifyHttp(db, provider, owner, other) {
  const secret = randomUUID()
  const credentials = new Map([[owner, randomUUID()], [other, randomUUID()]])
  const embed = embeddingEndpoint(provider, secret)
  let offline = false
  let calls = 0

  // Fixed SQL and positional parameters keep the test server restricted
  // to these four read-only calls on the synthetic library.
  const rpc = {
    ai_processing_scope: p => ['select * from ai_processing_scope($1,$2)', [p.source_table,p.save_id]],
    ai_search: p => ['select * from ai_search($1,$2,$3,$4)',
      [JSON.stringify(p.query_embedding),p.section,p.collection_key,p.item_filter]],
    ai_answer_passages: p => ['select * from ai_answer_passages($1)', [p.terms]],
    ai_sources_current: p => ['select ai_sources_current($1,$2,$3) as ok',
      [p.account,p.expected_version,JSON.stringify(p.refs)]],
  }
  const server = createServer(async (req, res) => {
    try {
      if (req.url === '/embed') {
        calls++
        if (offline) return res.writeHead(503).end()
        return await embed(req, res)
      }
      const name = req.url.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1]
      if (!Object.hasOwn(rpc, name)) return res.writeHead(404).end()
      const account = [...credentials].find(([,token]) => req.headers.authorization === 'Bearer ' + token)?.[0]
      if (!account) return res.writeHead(401).end()
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const [query, args] = rpc[name](JSON.parse(Buffer.concat(chunks).toString('utf8')))
      const rows = await db.transaction(async tx => {
        await tx.query("select set_config('app.uid',$1,true)", [account])
        return (await tx.query(query,args)).rows
      })
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(name === 'ai_sources_current' ? rows[0].ok : rows))
    } catch (error) {
      console.error('Fixture request failed', req.url, error.message)
      res.writeHead(500).end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const upstream = 'http://127.0.0.1:' + server.address().port
  const api = createApiApp({ config: {
    host: '127.0.0.1', port: 0,
    supabaseUrl: upstream, supabasePublishableKey: 'fixture',
    embedUrl: upstream + '/embed', embedSecret: secret,
  } })
  const previousTarget = process.env.LATERBOX_API_ORIGIN
  let web
  try {
    process.env.LATERBOX_API_ORIGIN = await api.listen({ host: '127.0.0.1', port: 0 })
    web = await createViteServer({
      configFile: fileURLToPath(new URL('../../vite.config.js', import.meta.url)),
      logLevel: 'error', server: { host: '127.0.0.1', port: 0 },
    })
    await web.listen()
    const url = 'http://127.0.0.1:' + web.httpServer.address().port
    const capture = await fetch(url + '/capture?extension', { headers: { accept: 'text/html' } })
    assert.equal(capture.status, 200)
    assert.match(await capture.text(), /id="root"/)
    const preview = await fetch(url + '/api/preview', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    })
    assert.equal(preview.status, 422)
    assert.deepEqual(await preview.json(), {})
    async function post(path, body, status, account = owner) {
      const response = await fetch(url + '/api/' + path, {
        method: 'POST', signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + credentials.get(account) },
        body: JSON.stringify({ owner, consentVersion: 1, ...body }),
      })
      assert.equal(response.status, status, path)
      assert.equal(response.headers.get('cache-control'), 'no-store')
      return response.json()
    }
    const query = { query: 'undo the last git commit', view: 'box', filter: 'All' }
    const ask = { question: 'What should I bring to the review?' }
    assert.deepEqual(await post('search', query, 403, other), { hits: [] })
    assert.deepEqual(await post('ask', ask, 403, other), { answer: null })
    assert.equal(calls, 0)
    assert.equal((await post('search', query, 200)).hits[0].excerpt, 'git reset --soft HEAD~1')
    const answer = (await post('ask', ask, 200)).answer
    assert.equal(answer.status, 'supported')
    assert.ok(answer.claims.every(claim => claim.citations.some(hit => hit.excerpt.includes(claim.text))))
    offline = true
    assert.deepEqual(await post('search', query, 503), { hits: [] })
    assert.deepEqual(await post('ask', ask, 503), { answer: null })
    offline = false
    assert.equal((await post('ask', { question: 'Who booked the room?' }, 200)).answer.status, 'missing')
    console.log('Same-origin Vite → Fastify → worker HTTP passed: scoped search, citations, account mismatch, outage and recovery.')
  } finally {
    if (previousTarget === undefined) delete process.env.LATERBOX_API_ORIGIN
    else process.env.LATERBOX_API_ORIGIN = previousTarget
    await web?.close()
    await api.close()
    server.close()
    server.closeAllConnections()
  }
}
