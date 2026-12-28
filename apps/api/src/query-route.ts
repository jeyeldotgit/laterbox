import { queryScopeSchema } from '@laterbox/contracts'
import type { FastifyPluginAsync, FastifyReply } from 'fastify'
import type { ApiConfig } from './config.js'
import {
  connectQuerySession, createQueryEmbed, hasProcessingConsent, InvalidQuery,
  queryOperations, sourcesAreCurrent, type QueryDependencies,
} from './query.js'

interface QueryRouteOptions extends QueryDependencies {
  config: ApiConfig
  route: keyof typeof queryOperations
  characterLimit: number
  remoteSignal: () => AbortSignal
}

function respond(reply: FastifyReply, status: number, body: object) {
  return reply.code(status).header('Cache-Control', 'no-store').type('application/json')
    .send(Buffer.from(JSON.stringify(body)))
}

export const queryRoute: FastifyPluginAsync<QueryRouteOptions> = async (app, {
  config, route, characterLimit, remoteSignal, connect = connectQuerySession, embed = createQueryEmbed(config),
}) => {
  const { failure, run } = queryOperations[route]
  // Preserve the legacy UTF-16 limit and accept JSON regardless of the declared media type.
  const bodyLimit = characterLimit * 3
  app.removeAllContentTypeParsers()
  app.addContentTypeParser('*', { parseAs: 'string', bodyLimit }, (_request, body, done) => {
    if (typeof body !== 'string' || body.length > characterLimit) return done(new InvalidQuery())
    try {
      done(null, JSON.parse(body))
    } catch {
      done(new InvalidQuery())
    }
  })

  app.setErrorHandler((_error, _request, reply) => respond(reply, 400, failure))
  app.all(`/api/${route}`, {
    bodyLimit,
    exposeHeadRoute: false,
    async onRequest(request, reply) {
      if (request.method !== 'POST') return respond(reply, 405, failure)
      if (!/^Bearer [^\s]+$/.test(request.headers.authorization ?? '')) return respond(reply, 401, failure)
    },
  }, async (request, reply) => {
    const scope = queryScopeSchema.safeParse(request.body)
    if (!scope.success) return respond(reply, 400, failure)

    try {
      const signal = remoteSignal()
      const client = connect(config, request.headers.authorization ?? '')
      if (!await hasProcessingConsent(client, scope.data, signal)) return respond(reply, 403, failure)
      const { hits, response } = await run(client, embed, scope.data, signal)
      if (!await hasProcessingConsent(client, scope.data, signal)) return respond(reply, 403, failure)
      if (!await sourcesAreCurrent(client, scope.data, hits, signal)) return respond(reply, 409, failure)
      return respond(reply, 200, response)
    } catch (error) {
      return respond(reply, error instanceof InvalidQuery ? 400 : 503, failure)
    }
  })
}
