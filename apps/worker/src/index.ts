import { createClient } from '@supabase/supabase-js'
import { readWorkerEnvironment } from './environment.js'
import { runNextJob } from './queue.js'
import { runWorkerService } from './service.js'
import type { JobHandlers } from './queue.js'
import type { WorkerProvider } from './provider.js'

export { readWorkerEnvironment } from './environment.js'
export type { WorkerEnvironment } from './environment.js'
export type { MediaResult, SuggestionChoice, SuggestionInput, WorkerProvider } from './provider.js'
export { runNextJob, runQueue } from './queue.js'
export { embeddingEndpoint } from './embed.js'
export { runWorkerService } from './service.js'
export type { JobHandlers, JobOperation, LeasedJob, QueueClient, QueueOutcome } from './queue.js'

export function createWorkerClient(url: string, serviceRoleKey: string) {
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

interface WorkerOptions {
  createHandlers: (client: ReturnType<typeof createWorkerClient>) => JobHandlers
  provider: Pick<WorkerProvider, 'embed'>
  signal: AbortSignal
  environment?: NodeJS.ProcessEnv
  shutdownGraceMs?: number
}

export async function startWorker({
  createHandlers, provider, signal, environment = process.env, shutdownGraceMs,
}: WorkerOptions): Promise<void> {
  const { supabaseUrl, serviceRoleKey, host, port, embedSecret } = readWorkerEnvironment(environment)
  const client = createWorkerClient(supabaseUrl, serviceRoleKey)
  const handlers = createHandlers(client)
  if (!Object.values(handlers).some(handler => typeof handler === 'function')) {
    throw new Error('Configure job handlers before starting the worker.')
  }
  await runWorkerService({
    host, port, embedSecret, provider, signal, shutdownGraceMs,
    runJob: forcedShutdown => runNextJob(client, handlers, undefined, forcedShutdown),
  })
}
