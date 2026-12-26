// Loopback only. The real API handlers, Supabase JS client and embedding
// endpoint exchange HTTP requests. Only the PostgREST transport is simulated.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { makeAskApi, makeSearchApi, readBody } from '../../server/search-api.js'
import { embeddingEndpoint } from '../../worker/query.js'

export async function verifyHttp(db, provider, owner, other) {
  const secret = randomUUID()
  const credentials = new Map([[owner, randomUUID()], [other, randomUUID()]])
  const embed = embeddingEndpoint(provider, secret)
  const routes = new Map()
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
      if (routes.has(req.url)) return await routes.get(req.url)(req, res)
      const name = req.url.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1]
      if (!Object.hasOwn(rpc, name)) return res.writeHead(404).end()
      const account = [...credentials].find(([,token]) => req.headers.authorization === 'Bearer ' + token)?.[0]
      if (!account) return res.writeHead(401).end()
      const [query, args] = rpc[name](await readBody(req, 65536))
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
  try {
    const url = 'http://127.0.0.1:' + server.address().port
    const config = {
      VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: 'fixture',
      AI_EMBED_URL: url + '/embed', AI_EMBED_SECRET: secret,
    }
    routes.set('/api/search', makeSearchApi(config))
    routes.set('/api/ask', makeAskApi(config))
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
    console.log('HTTP passed: scoped search, citations, account mismatch, outage and recovery.')
  } finally {
    server.close()
    server.closeAllConnections()
  }
}
