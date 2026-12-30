import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const repository = fileURLToPath(new URL('../', import.meta.url))
const directory = await mkdtemp(join(tmpdir(), 'laterbox-browser-build-'))
const publicKey = 'laterbox_browser_publishable_fixture'
const serverValues = {
  SUPABASE_SERVICE_ROLE_KEY: 'laterbox_private_service_role_fixture',
  AI_EMBED_SECRET: 'laterbox_private_embed_secret_fixture',
  AI_EMBED_URL: 'https://laterbox-private-embed-fixture.invalid/embed',
}

try {
  // Isolate configuration from the developer's real root and workspace dotenv files.
  await mkdir(join(directory, 'apps'))
  await cp(join(repository, 'apps/web'), join(directory, 'apps/web'), {
    recursive: true,
    filter: source => !/^(?:\.env(?:\..*)?|node_modules|dist|unpacked)$/.test(basename(source)),
  })
  await cp(join(repository, 'vite.config.js'), join(directory, 'vite.config.js'))
  await cp(join(repository, 'package.json'), join(directory, 'package.json'))
  await symlink(join(repository, 'node_modules'), join(directory, 'node_modules'), 'junction')

  Object.assign(process.env, serverValues, {
    VITE_SUPABASE_URL: 'https://fixture.example',
    VITE_SUPABASE_PUBLISHABLE_KEY: publicKey,
  })

  const result = await build({
    configFile: join(directory, 'vite.config.js'),
    logLevel: 'error',
    build: { write: false },
  })
  const bundles = Array.isArray(result) ? result : [result]
  const chunks = bundles.flatMap(bundle => bundle.output).filter(output => output.type === 'chunk')
  const code = chunks.map(chunk => chunk.code).join('\n')
  const workerModule = /\/(?:apps\/worker|worker|node_modules\/(?:@huggingface\/transformers|onnxruntime-node|sharp|tesseract\.js|@tesseract\.js-data))\//
  assert.ok(code.includes(publicKey), 'public environment fixture reached the browser build')
  for (const value of Object.values(serverValues)) {
    assert.ok(!code.includes(value), 'server environment fixture must stay outside browser JS')
  }
  for (const chunk of chunks) {
    const modules = Object.keys(chunk.modules).map(id => id.replaceAll('\\', '/'))
    assert.deepEqual(modules.filter(id => workerModule.test(id)), [], 'browser chunk includes worker modules')
  }
  console.log('Browser build includes public configuration and excludes worker modules and server environment values.')
} finally {
  await rm(directory, { recursive: true, force: true })
}
