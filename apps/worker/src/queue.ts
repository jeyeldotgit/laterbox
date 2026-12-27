import { setTimeout as sleep } from 'node:timers/promises'
import type { MediaResult, SuggestionChoice } from './provider.js'

const jobOperations = ['ocr', 'transcribe', 'embed', 'suggest'] as const
export type JobOperation = typeof jobOperations[number]

export interface LeasedJob {
  id: string
  owner: string
  lease: string
  operation: JobOperation
  state: 'running'
  ref: { table: 'bookmarks' | 'items'; id: string; revision: string }
}

interface JobLease {
  job_id: string
  token: string
}

interface Passage {
  excerpt: string
  embedding: number[]
}

type WriteOutcome = 'succeeded' | 'failed' | 'retry'
export type QueueOutcome = WriteOutcome | 'idle' | 'discarded'
interface HandlerResults {
  ocr: MediaResult
  transcribe: MediaResult
  embed: { passages: Passage[] }
  suggest: { suggestions: SuggestionChoice[] }
}

type JobHandler<Operation extends JobOperation = JobOperation> =
  (job: LeasedJob, signal: AbortSignal) => Promise<HandlerResults[Operation]>
export type JobHandlers = { [Operation in JobOperation]?: JobHandler<Operation> }

type JobCompletion =
  | { writer: 'finish_ai_job'; params: { outcome: WriteOutcome; result_text: string | null } }
  | { writer: 'finish_embed_job'; params: { passages: Passage[] } }
  | { writer: 'finish_ai_suggestions'; params: { choices: SuggestionChoice[] } }

interface QueueFunctions {
  claim_ai_job: { operations: JobOperation[] }
  ai_job_current: JobLease
  finish_ai_job: JobLease & Extract<JobCompletion, { writer: 'finish_ai_job' }>['params']
  finish_embed_job: JobLease & Extract<JobCompletion, { writer: 'finish_embed_job' }>['params']
  finish_ai_suggestions: JobLease & Extract<JobCompletion, { writer: 'finish_ai_suggestions' }>['params']
}

export interface QueueClient {
  rpc<Name extends keyof QueueFunctions>(name: Name, params: QueueFunctions[Name]): PromiseLike<{
    data: unknown
    error?: unknown
  }>
}

async function rpc<Name extends keyof QueueFunctions>(
  client: QueueClient,
  name: Name,
  params: QueueFunctions[Name],
) {
  const { data, error } = await client.rpc(name, params)
  if (error) throw error
  return data
}

function isLeasedJob(value: unknown): value is LeasedJob {
  if (!value || typeof value !== 'object') return false
  const job = value as Partial<LeasedJob>
  return typeof job.id === 'string' && typeof job.owner === 'string' &&
    typeof job.lease === 'string' && job.state === 'running' &&
    jobOperations.some(operation => operation === job.operation) &&
    (job.ref?.table === 'items' || job.ref?.table === 'bookmarks') &&
    typeof job.ref.id === 'string' && typeof job.ref.revision === 'string'
}

function mediaCompletion(outcome: WriteOutcome, resultText: string | null = null): JobCompletion {
  return { writer: 'finish_ai_job', params: { outcome, result_text: resultText } }
}

async function execute(handler: JobHandler, job: LeasedJob, timeoutMs: number, shutdown?: AbortSignal): Promise<JobCompletion> {
  const controller = new AbortController()
  const signal = shutdown ? AbortSignal.any([controller.signal, shutdown]) : controller.signal
  let timer: ReturnType<typeof setTimeout> | undefined
  let rejectShutdown: (() => void) | undefined
  try {
    signal.throwIfAborted()
    const deadline = new Promise<never>((_, reject) => {
      rejectShutdown = () => reject(shutdown?.reason)
      shutdown?.addEventListener('abort', rejectShutdown, { once: true })
      timer = setTimeout(() => {
        controller.abort()
        reject(new Error('Provider timeout'))
      }, timeoutMs)
    })
    const result = await Promise.race([handler(job, signal), deadline])
    if (!result || typeof result !== 'object') return mediaCompletion('failed')
    if (job.operation === 'embed') {
      return 'passages' in result && Array.isArray(result.passages)
        ? { writer: 'finish_embed_job', params: { passages: result.passages } }
        : mediaCompletion('failed')
    }
    if (job.operation === 'suggest') {
      return 'suggestions' in result && Array.isArray(result.suggestions)
        ? { writer: 'finish_ai_suggestions', params: { choices: result.suggestions } }
        : mediaCompletion('failed')
    }
    return 'text' in result && typeof result.text === 'string'
      ? mediaCompletion('succeeded', result.text)
      : mediaCompletion('failed')
  } catch (error) {
    const status = (typeof error === 'object' && error !== null && 'status' in error) ? error.status : undefined
    const permanent = typeof status === 'number' && status >= 400 && status < 500 && ![408, 429].includes(status)
    return mediaCompletion(permanent ? 'failed' : 'retry')
  } finally {
    clearTimeout(timer)
    if (rejectShutdown) shutdown?.removeEventListener('abort', rejectShutdown)
  }
}

export async function runNextJob(
  client: QueueClient, handlers: JobHandlers, timeoutMs = 60000, shutdown?: AbortSignal,
): Promise<QueueOutcome> {
  const operations = jobOperations.filter(operation => typeof handlers[operation] === 'function')
  if (operations.length === 0 || shutdown?.aborted) return 'idle'

  const job = await rpc(client, 'claim_ai_job', { operations })
  if (job === null) return 'idle'
  if (!isLeasedJob(job)) throw new Error('The queue returned an invalid job lease.')
  const handler = handlers[job.operation]
  if (typeof handler !== 'function') throw new Error('The queue returned an operation unavailable in this worker.')

  const lease = { job_id: job.id, token: job.lease }
  if (shutdown?.aborted || !await rpc(client, 'ai_job_current', lease)) return 'discarded'
  const result = await execute(handler, job, timeoutMs, shutdown)
  if (shutdown?.aborted) return 'discarded'
  const accepted = await rpc(client, result.writer, { ...lease, ...result.params })
  if (!accepted) return 'discarded'
  return result.writer === 'finish_ai_job' ? result.params.outcome : 'succeeded'
}

interface QueueLoopOptions {
  runJob: () => Promise<QueueOutcome>
  signal: AbortSignal
  pause?: (delayMs: number, signal: AbortSignal) => Promise<void>
  logger?: Pick<Console, 'info' | 'error'>
}

export async function runQueue({
  runJob,
  signal,
  pause = (delayMs, signal) => sleep(delayMs, undefined, { signal }),
  logger = console,
}: QueueLoopOptions): Promise<void> {
  while (!signal.aborted) {
    let delayMs: number
    try {
      const outcome = await runJob()
      if (outcome !== 'idle') {
        logger.info('Job outcome', outcome)
        continue
      }
      delayMs = 5000
    } catch {
      // Leave unfinished leases to expire. Avoid logging payloads or credentials.
      logger.error('Worker request failed. Check database configuration and connectivity.')
      delayMs = 10000
    }

    if (signal.aborted) return
    try {
      await pause(delayMs, signal)
    } catch (error) {
      if (!signal.aborted) throw error
    }
  }
}
