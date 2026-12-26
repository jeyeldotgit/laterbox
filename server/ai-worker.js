import { createClient } from '@supabase/supabase-js'

// Construct only in a trusted worker. Provider credentials belong in the
// handler closure, never in the queue, browser bundle or job result.
export function createWorkerClient(url, serviceKey) {
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

async function rpc(client, name, params) {
  const { data, error } = await client.rpc(name, params)
  if (error) throw error
  return data
}

async function execute(handler, job, timeoutMs) {
  const controller = new AbortController()
  let timer
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort()
        reject(new Error('Provider timeout'))
      }, timeoutMs)
    })
    const result = await Promise.race([handler(job, controller.signal), deadline])
    if (job.operation === 'embed' && Array.isArray(result?.passages))
      return { outcome: 'succeeded', writer: 'finish_embed_job', params: { passages: result.passages } }
    if (job.operation === 'suggest' && Array.isArray(result?.suggestions))
      return { outcome: 'succeeded', writer: 'finish_ai_suggestions', params: { choices: result.suggestions } }
    if (typeof result?.text !== 'string') return { outcome: 'failed', result_text: null }
    return { outcome: 'succeeded', result_text: result.text }
  } catch (error) {
    const permanent = error?.status >= 400 && error.status < 500 && ![408, 429].includes(error.status)
    return { outcome: permanent ? 'failed' : 'retry', result_text: null }
  } finally {
    clearTimeout(timer)
  }
}

// One invocation handles at most one lease. Each writer atomically checks
// the lease again before publishing its results.
export async function runNextJob(client, handlers, timeoutMs = 60000) {
  const operations = ['ocr', 'transcribe', 'embed', 'suggest'].filter(op => typeof handlers[op] === 'function')
  if (!operations.length) return 'idle'
  const job = await rpc(client, 'claim_ai_job', { operations })
  if (!job) return 'idle'
  const claim = { job_id: job.id, token: job.lease }
  if (!await rpc(client, 'ai_job_current', claim)) return 'discarded'
  const result = await execute(handlers[job.operation], job, timeoutMs)
  const accepted = await rpc(client, result.writer ?? 'finish_ai_job', { ...claim, ...(result.params ?? result) })
  return accepted ? result.outcome : 'discarded'
}
