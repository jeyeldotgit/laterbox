import { createClient } from '@supabase/supabase-js'
import { readWorkerEnvironment } from './environment.js'
import { runNextJob, runQueue } from './queue.js'
import type { JobHandlers } from './queue.js'

export { readWorkerEnvironment } from './environment.js'
export type { WorkerEnvironment } from './environment.js'
export type { MediaResult, SuggestionChoice, SuggestionInput, WorkerProvider } from './provider.js'
export { runNextJob, runQueue } from './queue.js'
export type { JobHandlers, JobOperation, LeasedJob, QueueClient, QueueOutcome } from './queue.js'

export function createWorkerClient(url: string, serviceRoleKey: string) {
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

interface WorkerOptions {
  createHandlers: (client: ReturnType<typeof createWorkerClient>) => JobHandlers
  signal: AbortSignal
  environment?: NodeJS.ProcessEnv
}

export async function startWorker({ createHandlers, signal, environment = process.env }: WorkerOptions): Promise<void> {
  const { supabaseUrl, serviceRoleKey } = readWorkerEnvironment(environment)
  const client = createWorkerClient(supabaseUrl, serviceRoleKey)
  const handlers = createHandlers(client)
  if (!Object.values(handlers).some(handler => typeof handler === 'function')) {
    throw new Error('Configure job handlers before starting the worker.')
  }
  await runQueue({ runJob: () => runNextJob(client, handlers), signal })
}
