import Fastify, { type FastifyPluginAsync } from 'fastify'
import { readApiConfig, type ApiConfig } from './config.js'
import type { PreviewTransport } from './metadata.js'
import { previewRoute } from './preview-route.js'
import { queryRoute } from './query-route.js'
import type { QueryDependencies } from './query.js'

export { readApiConfig, type ApiConfig } from './config.js'

export const apiBodyLimits = {
  preview: 10_000,
  search: 8_192,
  ask: 8_192,
} as const

interface ApiRouteOptions {
  config: ApiConfig
}

export interface ApiAppOptions {
  config?: ApiConfig
  logger?: boolean
  routes?: FastifyPluginAsync<ApiRouteOptions>
  previewTransport?: PreviewTransport
  query?: QueryDependencies
}

export function createApiApp({ config = readApiConfig({}), logger = false, routes, previewTransport, query }: ApiAppOptions = {}) {
  const app = Fastify({ bodyLimit: apiBodyLimits.preview, logger })

  app.get('/health', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store')
    return { status: 'ok' }
  })

  app.register(previewRoute, { characterLimit: apiBodyLimits.preview, transport: previewTransport })
  app.register(queryRoute, { ...query, config, route: 'search', characterLimit: apiBodyLimits.search })
  app.register(queryRoute, { ...query, config, route: 'ask', characterLimit: apiBodyLimits.ask })
  if (routes) app.register(routes, { config })
  return app
}
