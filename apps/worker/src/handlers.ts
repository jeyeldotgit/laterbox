import type { SupabaseClient } from '@supabase/supabase-js'
import { embeddingVectorSchema } from '@laterbox/contracts'
import { buildPassages } from '@laterbox/library'
import type { SuggestionChoice, SuggestionInput, WorkerProvider } from './provider.js'
import type { JobHandlers, LeasedJob } from './queue.js'

const formats = {
  ocr: ['image/png', 'image/jpeg', 'image/webp'],
  transcribe: ['audio/ogg', 'audio/mp4', 'audio/webm'],
}

function invalid(message: string): never {
  throw Object.assign(new Error(message), { status: 422 })
}

function claimFor(job: LeasedJob) {
  return { job_id: job.id, token: job.lease }
}

export function mediaHandlers(client: SupabaseClient, provider: Pick<WorkerProvider, 'ocr' | 'transcribe'>) {
  const processMedia = async (operation: 'ocr' | 'transcribe', job: LeasedJob, signal: AbortSignal) => {
    const { owner, ref } = job
    if (ref.table !== 'items') invalid('Expected an attachment')
    const { data: item, error } = await client.from('items').select('asset')
      .eq('user_id', owner).eq('id', ref.id)
      .eq('type', operation === 'ocr' ? 'image' : 'voice')
      .eq('archived', false).maybeSingle()
    if (error) throw error
    if (!item?.asset) invalid('Missing attachment')
    signal.throwIfAborted()
    const { data: blob, error: downloadError } = await client.storage.from('inbox-images')
      .download(owner + '/' + item.asset + '/original')
    if (downloadError) throw downloadError
    if (!formats[operation].includes(blob.type.split(';')[0]) || !blob.size || blob.size > 10_485_760)
      invalid('Unsupported media')

    // The asset or lease can change during a private download.
    const current = await client.rpc('ai_job_current', claimFor(job))
    if (current.error) throw current.error
    if (!current.data) invalid('Expired lease')
    signal.throwIfAborted()
    const { text, confidence } = await provider[operation](blob, signal)
    if (typeof text !== 'string' || text.length > 100_000) invalid('Invalid media text')
    if (confidence != null && (!Number.isFinite(confidence) || confidence < 0.5 || confidence > 1))
      return { text: '' }
    const clean = text.trim()
    return { text: /[\p{L}\p{N}].*[\p{L}\p{N}]/su.test(clean) ? clean : '' }
  }

  return {
    ocr: (job: LeasedJob, signal: AbortSignal) => processMedia('ocr', job, signal),
    transcribe: (job: LeasedJob, signal: AbortSignal) => processMedia('transcribe', job, signal),
  }
}

export function embeddingHandler(client: SupabaseClient, provider: Pick<WorkerProvider, 'embed'>) {
  return async (job: LeasedJob, signal: AbortSignal) => {
    const { table, id } = job.ref
    const { data: item, error } = await client.from(table).select('*')
      .eq('user_id', job.owner).eq('id', id).eq('archived', false).single()
    if (error) throw error
    const claim = claimFor(job)
    if (item.type === 'image' || item.type === 'voice') {
      const text = await client.rpc('ai_media_text', claim)
      if (text.error) throw text.error
      item.extractedText = text.data
    }
    const excerpts = buildPassages(item)
    const passages: { excerpt: string; embedding: number[] }[] = []
    for (let start = 0; start < excerpts.length; start += 16) {
      const current = await client.rpc('ai_job_current', claim)
      if (!current.data || current.error) throw new Error('Inactive indexing job')
      signal.throwIfAborted()
      const batch = excerpts.slice(start, start + 16)
      const vectors = await provider.embed(batch, signal)
      if (!Array.isArray(vectors) || vectors.length !== batch.length ||
        vectors.some(vector => !embeddingVectorSchema.safeParse(vector).success || !vector.some(Boolean))) {
        throw new Error('Invalid search vectors')
      }
      batch.forEach((excerpt, index) => passages.push({ excerpt, embedding: vectors[index] }))
    }
    return { passages }
  }
}

export function validateSuggestions(proposed: SuggestionChoice[], choices: SuggestionChoice[]) {
  if (!Array.isArray(proposed)) throw new TypeError('Invalid suggestion response')
  const result: SuggestionChoice[] = []
  for (const candidate of proposed) {
    const match = choices.find(({ kind, value }) => kind === candidate?.kind && value === candidate?.value)
    if (!match || result.includes(match)) continue
    if (match.kind === 'collection' && result.some(option => option.kind === 'collection')) continue
    result.push(match)
    if (result.length === 3) break
  }
  return result
}

export function createSuggestionHandler(client: SupabaseClient, provider: Pick<WorkerProvider, 'suggest'>) {
  return async (job: LeasedJob, signal: AbortSignal) => {
    const claim = claimFor(job)
    const { data, error } = await client.rpc('ai_suggestion_input', claim)
    if (error) throw error
    const input = data as SuggestionInput | null
    if (!input?.text?.trim() || !input.choices?.length) return { suggestions: [] }
    const check = await client.rpc('ai_job_current', claim)
    if (check.error) throw check.error
    signal.throwIfAborted()
    if (!check.data) return { suggestions: [] }
    const proposed = await provider.suggest(input, signal)
    return { suggestions: validateSuggestions(proposed, input.choices) }
  }
}

export function createJobHandlers(client: SupabaseClient, provider: WorkerProvider): JobHandlers {
  return {
    ...mediaHandlers(client, provider),
    embed: embeddingHandler(client, provider),
    suggest: createSuggestionHandler(client, provider),
  }
}
