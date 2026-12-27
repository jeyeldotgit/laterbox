import { spawn } from 'node:child_process'
import { env, pipeline } from '@huggingface/transformers'
import sharp from 'sharp'
import { createWorker } from 'tesseract.js'
import type { SuggestionInput, WorkerProvider } from './provider.js'

const options = { dtype: 'q8', session_options: { intraOpNumThreads: 2 } } as const
const loadEncoder = () => pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', options)
const loadSpeech = () => pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', options)

export function createLocalProvider(modelDirectory: string): WorkerProvider {
  env.allowRemoteModels = false
  env.localModelPath = modelDirectory
  let encoder: ReturnType<typeof loadEncoder> | undefined
  let speech: ReturnType<typeof loadSpeech> | undefined

  async function embed(texts: string[], signal: AbortSignal): Promise<number[][]> {
    signal.throwIfAborted()
    encoder ??= loadEncoder()
    const encode = await encoder
    signal.throwIfAborted()
    return (await encode(texts, { pooling: 'mean', normalize: true })).tolist()
  }

  async function suggest({ text, choices }: SuggestionInput, signal: AbortSignal) {
    const [source] = await embed([text.slice(0, 1000)], signal)
    const ranked: (SuggestionInput['choices'][number] & { score: number })[] = []
    for (let start = 0; start < choices.length; start += 16) {
      const batch = choices.slice(start, start + 16)
      const vectors = await embed(batch.map(choice => choice.label), signal)
      vectors.forEach((v, i) => {
        const score = v.reduce((sum, x, j) => sum + x * source[j], 0)
        if (score >= 0.35) ranked.push({ ...batch[i], score })
      })
    }
    return ranked.sort((a, b) => b.score - a.score)
  }

  async function ocr(blob: Blob, signal: AbortSignal) {
    signal.throwIfAborted()
    // Normalize WebP and camera rotation. Bound decoded pixels before OCR.
    const image = await sharp(Buffer.from(await blob.arrayBuffer()), { limitInputPixels: 50000000 })
      .rotate().resize(3500, 3500, { fit: 'inside', withoutEnlargement: true }).png().toBuffer()
    signal.throwIfAborted()
    const reader = await createWorker('eng+tgl', 1, {
      langPath: modelDirectory, cacheMethod: 'none',
      // Let the rejected recognize promise reach the job runner instead of
      // throwing from the worker's asynchronous event callback.
      errorHandler() {},
    })
    const abort = () => { void reader.terminate().catch(() => {}) }
    try {
      signal.throwIfAborted()
      signal.addEventListener('abort', abort, { once: true })
      const { data } = await reader.recognize(image)
      return { text: data.text, confidence: data.confidence / 100 }
    } finally {
      signal.removeEventListener('abort', abort)
      await reader.terminate()
    }
  }

  async function decode(blob: Blob, signal: AbortSignal): Promise<Float32Array> {
    const input = Buffer.from(await blob.arrayBuffer())
    signal.throwIfAborted()
    return new Promise((resolve, reject) => {
      const decoder = spawn('ffmpeg', ['-loglevel', 'error', '-protocol_whitelist', 'pipe',
        '-format_whitelist', 'ogg,matroska,webm,mov,mp4,m4a,3gp,3g2,mj2', '-i', 'pipe:0',
        '-vn', '-ac', '1', '-ar', '16000', '-t', '601', '-f', 'f32le', 'pipe:1'],
        { signal, stdio: ['pipe','pipe','ignore'], env: { PATH: process.env.PATH } })
      const chunks: Buffer[] = []
      decoder.on('error', reject)
      decoder.stdout.on('data', chunk => chunks.push(chunk))
      decoder.stdin.on('error', reject)
      decoder.stdin.end(input)
      decoder.on('close', code => {
        const bytes = Buffer.concat(chunks)
        if (code || !bytes.length || bytes.length > 600 * 16000 * 4)
          return reject(Object.assign(new Error('Unsupported audio'), { status: 422 }))
        resolve(new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4))
      })
    })
  }

  async function transcribe(blob: Blob, signal: AbortSignal) {
    const samples = await decode(blob, signal)
    const parts = []
    // Skip silent windows before inference. Silence can produce phantom words.
    for (let start = 0; start < samples.length; start += 16000 * 28) {
      signal.throwIfAborted()
      const segment = samples.subarray(start, start + 16000 * 28)
      if (!segment.some(x => Math.abs(x) > 0.005)) continue
      speech ??= loadSpeech()
      const recognize = await speech
      signal.throwIfAborted()
      const result = await recognize(segment)
      const segments = Array.isArray(result) ? result : [result]
      parts.push(...segments.map(segment => segment.text.trim()))
    }
    return { text: parts.join(' ') }
  }

  return { embed, suggest, ocr, transcribe }
}
