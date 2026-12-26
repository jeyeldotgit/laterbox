import { createClient } from '@supabase/supabase-js'
import { withProcessingConsent } from '../utils/ai/privacy.js'
import { askMyBox } from './ai-answers.js'
import { searchLibrary } from './ai-search.js'

export async function readBody(req, limit = 8192) {
  if (req.body && typeof req.body === 'object') return req.body
  let raw = req.body ?? ''
  if (!raw) {
    req.setEncoding('utf8')
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > limit) throw new RangeError('Oversized request')
    }
  }
  return JSON.parse(raw)
}

function session(config, authorization) {
  return createClient(config.VITE_SUPABASE_URL, config.VITE_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: authorization } },
  })
}

// Only the short query reaches the embedding process. The account token and
// private results stay between this route and the session-scoped database.
export function queryProvider(config) {
  return {
    async embed([query], signal) {
      if (!config.AI_EMBED_SECRET) throw new Error('Embedding service not configured')
      const url = new URL(config.AI_EMBED_URL)
      if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname))
        throw new Error('Expected HTTPS')
      const response = await fetch(url, {
        method: 'POST', signal, redirect: 'error',
        headers: { Authorization: 'Bearer ' + config.AI_EMBED_SECRET, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      })
      if (!response.ok) throw new Error('Embedding unavailable')
      return response.json()
    },
  }
}

export function makeSearchApi(config, connect, provider) {
  return makeQueryApi('hits', searchLibrary, config, connect, provider)
}

export function makeAskApi(config, connect, provider) {
  return makeQueryApi('answer', askMyBox, config, connect, provider)
}

function makeQueryApi(field, run, config, connect = session, provider = queryProvider(config)) {
  return async function search(req, res) {
    function reply(status, result = field === 'hits' ? [] : null) {
      res.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ [field]: result }))
    }
    if (req.method !== 'POST') return reply(405)
    const auth = req.headers.authorization
    if (!/^Bearer [^\s]+$/.test(auth ?? '')) return reply(401)
    let body
    try {
      body = await readBody(req)
    } catch {
      return reply(400)
    }
    if (typeof body?.owner !== 'string' || !Number.isSafeInteger(body.consentVersion)) return reply(400)
    try {
      const client = connect(config, auth)
      // ai_processing_scope uses auth.uid() from the authenticated request.
      const result = await withProcessingConsent(client, body.owner, null, () =>
        run(client, provider, body, AbortSignal.timeout(8000)), body.consentVersion)
      if (!result) return reply(403)
      const hits = field === 'hits' ? result : result.claims.flatMap(claim => claim.citations)
      if (hits.length) {
        const { data, error } = await client.rpc('ai_sources_current', {
          account: body.owner, expected_version: body.consentVersion, refs: hits.map(hit => hit.ref),
        })
        if (error) throw error
        if (data !== true) return reply(409)
      }
      reply(200, result)
    } catch (error) {
      reply(error?.status === 400 ? 400 : 503)
    }
  }
}
