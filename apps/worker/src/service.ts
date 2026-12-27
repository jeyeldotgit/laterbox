import { once } from 'node:events'
import { createServer, type Server } from 'node:http'
import { embeddingEndpoint } from './embed.js'
import type { WorkerProvider } from './provider.js'
import { runQueue, type QueueOutcome } from './queue.js'

interface WorkerServiceOptions {
  host: string
  port: number
  embedSecret: string
  provider: Pick<WorkerProvider, 'embed'>
  runJob: (forcedShutdown: AbortSignal) => Promise<QueueOutcome>
  signal: AbortSignal
  shutdownGraceMs?: number
}

async function drain(server: Server, queue: Promise<void>, forcedShutdown: AbortController, graceMs: number) {
  const connectionsClosed = new Promise<void>(resolve => server.close(() => resolve()))
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const deadline = new Promise<void>(resolve => {
      timer = setTimeout(() => {
        forcedShutdown.abort()
        server.closeAllConnections()
        resolve()
      }, graceMs)
    })
    await Promise.race([Promise.allSettled([queue, connectionsClosed]), deadline])
  } finally {
    clearTimeout(timer)
  }
}

export async function runWorkerService({
  host, port, embedSecret, provider, runJob, signal, shutdownGraceMs = 10_000,
}: WorkerServiceOptions): Promise<void> {
  if (signal.aborted) return

  let stop!: () => void
  const stopping = new Promise<void>(resolve => { stop = resolve })
  const forcedShutdown = new AbortController()
  const server = createServer(embeddingEndpoint(provider, embedSecret, signal, forcedShutdown.signal))
  signal.addEventListener('abort', stop, { once: true })
  try {
    await once(server.listen(port, host), 'listening')
    const queue = runQueue({ runJob: () => runJob(forcedShutdown.signal), signal })
    try {
      await Promise.race([stopping, queue])
    } finally {
      await drain(server, queue, forcedShutdown, shutdownGraceMs)
    }
  } finally {
    signal.removeEventListener('abort', stop)
  }
}
