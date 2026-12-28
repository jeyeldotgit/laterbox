import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { embedResponseSchema } from '@laterbox/contracts'
import { createLocalProvider } from '../dist/local-provider.js'
import { workerModelDirectory } from '../dist/model-files.js'

const host = '127.0.0.1'
const directory = workerModelDirectory()
const fixtureKey = 'synthetic-service-key'
const embedSecret = randomUUID()
const note = { type: 'note', body: 'Design review on Friday at noon' }
const job = {
  id: randomUUID(), owner: randomUUID(), lease: randomUUID(), operation: 'embed', state: 'running',
  ref: { table: 'items', id: randomUUID(), revision: randomUUID() },
}

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, host, resolve)
  })
  return server.address().port
}

const availablePort = createServer()
const workerPort = await listen(availablePort)
await new Promise(resolve => availablePort.close(resolve))

let claimed = false
let completed = false
let fixtureFailure
const services = createServer(async (req, res) => {
  try {
    assert.equal(req.headers.authorization, `Bearer ${fixtureKey}`)
    const url = new URL(req.url, `http://${host}`)
    const pathname = url.pathname
    let response
    if (pathname === '/rest/v1/items') {
      assert.equal(url.searchParams.get('user_id'), `eq.${job.owner}`)
      assert.equal(url.searchParams.get('id'), `eq.${job.ref.id}`)
      assert.equal(url.searchParams.get('archived'), 'eq.false')
      response = note
    } else {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if (pathname === '/rest/v1/rpc/claim_ai_job') {
        assert.ok(input.operations.includes('embed'))
        response = claimed ? null : job
        claimed = true
      } else {
        assert.equal(input.job_id, job.id)
        assert.equal(input.token, job.lease)
        if (pathname === '/rest/v1/rpc/finish_embed_job') {
          assert.equal(completed, false)
          assert.equal(input.passages.length, 1)
          assert.equal(input.passages[0].excerpt, note.body)
          embedResponseSchema.parse([input.passages[0].embedding])
          completed = true
        } else {
          assert.equal(pathname, '/rest/v1/rpc/ai_job_current')
        }
        response = true
      }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(response))
  } catch (error) {
    fixtureFailure = error
    res.writeHead(500).end()
  }
})

const servicesPort = await listen(services)
const worker = spawn(process.execPath, [fileURLToPath(new URL('../dist/main.js', import.meta.url))], {
  env: {
    ...process.env, HOST: host, PORT: String(workerPort), WORKER_MODEL_PATH: directory,
    SUPABASE_URL: `http://${host}:${servicesPort}`, SUPABASE_SERVICE_ROLE_KEY: fixtureKey, AI_EMBED_SECRET: embedSecret,
  },
  stdio: ['ignore', 'inherit', 'inherit'],
})
const workerExited = once(worker, 'exit')

try {
  const deadline = AbortSignal.timeout(25000)
  while (!completed) {
    if (fixtureFailure) throw fixtureFailure
    assert.equal(worker.exitCode, null, 'standalone worker exited before completing the job')
    await delay(50, undefined, { signal: deadline })
  }
  const reply = await fetch(`http://${host}:${workerPort}/embed`, {
    method: 'POST', signal: deadline,
    headers: { Authorization: `Bearer ${embedSecret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'When is the design review?' }),
  })
  assert.equal(reply.status, 200)
  embedResponseSchema.parse(await reply.json())
  worker.kill('SIGTERM')
  const exit = await Promise.race([
    workerExited,
    delay(12000, null, { ref: false }),
  ])
  assert.deepEqual(exit, [0, null], 'standalone worker should exit gracefully within its shutdown window')

  const provider = createLocalProvider(directory)
  const media = async (filename, type) =>
    new Blob([await readFile(new URL(`../../../tests/fixtures/ai/${filename}`, import.meta.url))], { type })
  const image = await provider.ocr(await media('whiteboard.png', 'image/png'), AbortSignal.timeout(20000))
  const voice = await provider.transcribe(await media('memo.ogg', 'audio/ogg'), AbortSignal.timeout(20000))
  assert.match(image.text, /Friday at noon/i)
  assert.match(voice.text, /mobile prototype/i)
  console.log('Standalone worker verified a synthetic embedding job, authenticated HTTP inference, OCR, speech, and shutdown.')
} finally {
  if (worker.exitCode === null && worker.signalCode === null) worker.kill('SIGKILL')
  await workerExited.catch(() => {})
  services.closeAllConnections()
  await new Promise(resolve => services.close(resolve))
}
