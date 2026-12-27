import { timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { embedRequestSchema } from '@laterbox/contracts'
import type { WorkerProvider } from './provider.js'

const maxActiveRequests = 4
const maxBodyLength = 8192
const embeddingTimeoutMs = 8000

async function readBody(request: IncomingMessage): Promise<unknown> {
  request.setEncoding('utf8')
  let raw = ''
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    raw += chunk
    if (raw.length > maxBodyLength) throw new RangeError('Oversized request')
  }
  return JSON.parse(raw)
}

export function embeddingEndpoint(
  provider: Pick<WorkerProvider, 'embed'>,
  secret: string,
  stopping?: AbortSignal,
  forcedShutdown?: AbortSignal,
) {
  const expected = Buffer.from('Bearer ' + secret)
  let active = 0

  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    function end(status: number, result?: number[][]) {
      if (response.destroyed) return
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify(result))
    }

    if (request.method !== 'POST' || request.url !== '/embed') return end(404)
    const token = Buffer.from(request.headers.authorization || '')
    if (!secret || token.length !== expected.length || !timingSafeEqual(token, expected)) return end(401)
    if (stopping?.aborted) return end(503)
    if (active >= maxActiveRequests) return end(429)

    const disconnected = new AbortController()
    const onClose = () => disconnected.abort()
    response.once('close', onClose)
    active++
    try {
      const body = await readBody(request)
      if (body === null) return end(503)
      const parsed = embedRequestSchema.safeParse(body)
      if (!parsed.success) return end(400)

      const signals = [disconnected.signal, AbortSignal.timeout(embeddingTimeoutMs)]
      if (forcedShutdown) signals.push(forcedShutdown)
      const signal = AbortSignal.any(signals)
      signal.throwIfAborted()
      const result = await provider.embed([parsed.data.query], signal)
      signal.throwIfAborted()
      end(200, result)
    } catch {
      end(503)
      request.resume()
    } finally {
      active--
      response.off('close', onClose)
    }
  }
}
