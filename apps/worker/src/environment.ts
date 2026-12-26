export interface WorkerEnvironment {
  supabaseUrl: string
  serviceRoleKey: string
  embedSecret: string
  host: string
  port: number
}

export function readWorkerEnvironment(values: NodeJS.ProcessEnv): WorkerEnvironment {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, AI_EMBED_SECRET, HOST, PORT } = values
  if (!SUPABASE_URL?.trim() || !SUPABASE_SERVICE_ROLE_KEY?.trim() || !AI_EMBED_SECRET?.trim()) {
    throw new Error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and AI_EMBED_SECRET for the worker.')
  }

  let url: URL
  try {
    url = new URL(SUPABASE_URL)
  } catch {
    throw new Error('SUPABASE_URL must be an HTTP or HTTPS URL.')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('SUPABASE_URL must be an HTTP or HTTPS URL.')
  }

  const port = Number(PORT || 8787)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('Worker PORT must be an integer between 0 and 65535.')
  }

  return {
    supabaseUrl: SUPABASE_URL,
    serviceRoleKey: SUPABASE_SERVICE_ROLE_KEY,
    embedSecret: AI_EMBED_SECRET,
    host: HOST || '127.0.0.1',
    port,
  }
}
