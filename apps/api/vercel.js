import { finished } from 'node:stream/promises'
import { createApiApp, readApiConfig } from './dist/app.js'

const app = createApiApp({ config: readApiConfig(process.env) })
const ready = app.ready()

export default async function handleVercelRequest(request, response) {
  await ready
  // Fastify owns body parsing. Vercel's lazy request.body helper can consume the stream.
  const complete = finished(response, { readable: false, cleanup: true })
  app.server.emit('request', request, response)
  await complete
}
