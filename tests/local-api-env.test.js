import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadLocalApiEnv } from '../scripts/local-api-env.js'

test('local Fastify loads the same mode files and overrides as Vite', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'laterbox-api-env-'))
  t.after(() => rm(directory, { recursive: true, force: true }))

  const keys = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'AI_EMBED_URL', 'AI_EMBED_SECRET', 'HOST', 'PORT']
  const previous = new Map(keys.map(key => [key, process.env[key]]))
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
  for (const key of keys) delete process.env[key]

  await Promise.all([
    writeFile(join(directory, '.env'), 'PORT=8788\n'),
    writeFile(join(directory, '.env.local'), [
      'VITE_SUPABASE_URL=https://local.example',
      'VITE_SUPABASE_PUBLISHABLE_KEY=fixture-key',
      'AI_EMBED_SECRET=fixture-secret',
      'PORT=8789',
      'VITE_AI_PROVIDER_NAME=fixture',
    ].join('\n')),
    writeFile(join(directory, '.env.development.local'), 'AI_EMBED_URL=http://127.0.0.1:8790/embed\nPORT=8791\n'),
    writeFile(join(directory, '.env.production.local'), 'VITE_SUPABASE_URL=https://preview.example\n'),
  ])

  assert.deepEqual(loadLocalApiEnv('development', directory), {
    PORT: '8791',
    VITE_SUPABASE_URL: 'https://local.example',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'fixture-key',
    AI_EMBED_SECRET: 'fixture-secret',
    AI_EMBED_URL: 'http://127.0.0.1:8790/embed',
  })
  process.env.PORT = '8792'
  assert.deepEqual(loadLocalApiEnv('production', directory), {
    PORT: '8792',
    VITE_SUPABASE_URL: 'https://preview.example',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'fixture-key',
    AI_EMBED_SECRET: 'fixture-secret',
  })
})
