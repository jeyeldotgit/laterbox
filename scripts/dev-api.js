import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { loadLocalApiEnv } from './local-api-env.js'

const { values: { mode } } = parseArgs({
  options: { mode: { type: 'string', default: 'development' } },
})
const root = fileURLToPath(new URL('../', import.meta.url))

Object.assign(process.env, loadLocalApiEnv(mode, root))
await import('../apps/api/dist/server.js')
