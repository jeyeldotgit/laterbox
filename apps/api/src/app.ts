import Fastify, { type FastifyPluginAsync } from 'fastify'
import { readApiConfig, type ApiConfig } from './config.js'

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
}

export function createApiApp({ config = readApiConfig({}), logger = false, routes }: ApiAppOptions = {}) {
  const app = Fastify({ bodyLimit: apiBodyLimits.preview, logger })

  app.get('/health', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store')
    return { status: 'ok' }
  })

  if (routes) app.register(routes, { config })
  return app
}
