import { readWorkerEnvironment, startWorker } from './index.js'
import { createJobHandlers } from './handlers.js'
import { createLocalProvider } from './local-provider.js'
import { checkWorkerModels, workerModelDirectory } from './model-files.js'

readWorkerEnvironment(process.env)
const controller = new AbortController()
const stop = () => controller.abort()
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
try {
  const directory = workerModelDirectory()
  await checkWorkerModels(directory)
  const provider = createLocalProvider(directory)
  await startWorker({ provider, signal: controller.signal, createHandlers: client => createJobHandlers(client, provider) })
} finally {
  process.off('SIGINT', stop)
  process.off('SIGTERM', stop)
}
