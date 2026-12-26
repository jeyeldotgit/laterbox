import { timingSafeEqual } from 'node:crypto'
import { readBody } from '../server/search-api.js'

export function embeddingEndpoint(provider, secret) {
  const expected = Buffer.from('Bearer ' + secret)
  let active = 0
  return async (req, res) => {
    const end = (status, result) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(result))
    }
    if (req.method !== 'POST' || req.url !== '/embed') return end(404)
    const token = Buffer.from(req.headers.authorization || '')
    if (!secret || token.length !== expected.length || !timingSafeEqual(token, expected)) return end(401)
    if (active >= 4) return end(429)
    active++
    try {
      const { query } = await readBody(req)
      if (typeof query !== 'string' || !query.trim() || query.length > 512) return end(400)
      end(200, await provider.embed([query], AbortSignal.timeout(8000)))
    } catch {
      end(503)
    } finally {
      active--
    }
  }
}
