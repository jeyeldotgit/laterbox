import { previewRequestSchema } from '@laterbox/contracts'
import type { FastifyPluginAsync, FastifyReply } from 'fastify'
import { fetchPreview, type PreviewTransport } from './metadata.js'

interface PreviewRouteOptions {
  characterLimit: number
  transport?: PreviewTransport
  remoteSignal: () => AbortSignal
}

function previewReply(reply: FastifyReply, body: object) {
  return reply.header('Cache-Control', 'no-store').type('application/json').send(Buffer.from(JSON.stringify(body)))
}

function rejectPreview(reply: FastifyReply) {
  return previewReply(reply.code(422), {})
}

export const previewRoute: FastifyPluginAsync<PreviewRouteOptions> = async (app, { characterLimit, transport, remoteSignal }) => {
  // A UTF-8 encoded code unit can take three bytes. Keep the legacy UTF-16
  // string limit without rejecting valid multibyte bodies at a smaller byte limit.
  const bodyLimit = characterLimit * 3
  app.removeContentTypeParser('application/json')
  app.addContentTypeParser('application/json', { parseAs: 'string', bodyLimit }, (_request, body, done) => {
    if (typeof body !== 'string' || body.length > characterLimit) return done(new Error('Invalid preview body'))
    try {
      done(null, JSON.parse(body))
    } catch (error) {
      done(error instanceof Error ? error : new Error('Invalid JSON'))
    }
  })

  app.setErrorHandler((_error, _request, reply) => rejectPreview(reply))
  app.all('/api/preview', { bodyLimit, exposeHeadRoute: false }, async (request, reply) => {
    if (request.method !== 'POST' || request.headers['content-type']?.split(';')[0] !== 'application/json') {
      return rejectPreview(reply)
    }
    const parsed = previewRequestSchema.safeParse(request.body)
    if (!parsed.success) return rejectPreview(reply)
    const metadata = await fetchPreview(parsed.data.url, transport, remoteSignal())
    return previewReply(reply, metadata)
  })
}
