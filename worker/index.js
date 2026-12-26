import { execFileSync } from 'node:child_process'
import { access } from 'node:fs/promises'
import { createServer } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { createWorkerClient, runNextJob } from '../server/ai-worker.js'
import { mediaHandlers } from '../server/ai-media.js'
import { embeddingHandler } from '../server/ai-search.js'
import { createSuggestionHandler } from '../server/ai-suggestions.js'
import { embeddingEndpoint } from './query.js'
import { provider } from './provider.js'

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, AI_EMBED_SECRET, HOST, PORT } = process.env
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !AI_EMBED_SECRET)
  throw new Error('Missing worker configuration. See worker/.env.example.')
// Fail before leasing real saves if local inference has not been set up.
execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
for (const path of ['eng.traineddata.gz', 'tgl.traineddata.gz',
  'Xenova/whisper-tiny.en/onnx/encoder_model_quantized.onnx',
  'Xenova/whisper-tiny.en/onnx/decoder_model_merged_quantized.onnx',
  'Xenova/all-MiniLM-L6-v2/onnx/model_quantized.onnx']) {
  await access(new URL('./models/' + path, import.meta.url))
}
const client = createWorkerClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
const handlers = {
  ...mediaHandlers(client, provider),
  embed: embeddingHandler(client, provider),
  suggest: createSuggestionHandler(client, provider),
}

createServer(embeddingEndpoint(provider, AI_EMBED_SECRET)).listen(Number(PORT || 8787), HOST || '127.0.0.1')
while (true) {
  try {
    const outcome = await runNextJob(client, handlers)
    if (outcome === 'idle') await sleep(5000)
    else console.info('Job outcome', outcome)
  } catch {
    // Unfinished leases expire automatically. Never log the source or credentials.
    console.error('Worker request failed. Check database configuration and connectivity.')
    await sleep(10000)
  }
}
