import { createApiApp, readApiConfig } from './app.js'

const config = readApiConfig(process.env)
const app = createApiApp({ config, logger: true })

async function shutdown() {
  process.off('SIGINT', shutdown)
  process.off('SIGTERM', shutdown)

  try {
    await app.close()
  } catch (error) {
    app.log.error(error, 'Could not close API')
    process.exitCode = 1
  }
}

try {
  await app.listen({ host: config.host, port: config.port })
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
} catch (error) {
  app.log.error(error, 'Could not start API')
  await app.close()
  process.exitCode = 1
}
