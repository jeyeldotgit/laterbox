import Fastify, { type FastifyPluginAsync } from 'fastify'
import { readApiConfig, type ApiConfig } from './config.js'
import type { PreviewTransport } from './metadata.js'
import { previewRoute } from './preview-route.js'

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
}

export function createApiApp({ config = readApiConfig({}), logger = false, routes, previewTransport }: ApiAppOptions = {}) {
  const app = Fastify({ bodyLimit: apiBodyLimits.preview, logger })

  app.get('/health', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store')
    return { status: 'ok' }
  })

  app.register(previewRoute, { characterLimit: apiBodyLimits.preview, transport: previewTransport })
  if (routes) app.register(routes, { config })
  return app
}
