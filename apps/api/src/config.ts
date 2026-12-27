export interface ApiConfig {
  host: string
  port: number
  supabaseUrl?: string
  supabasePublishableKey?: string
  embedUrl?: string
  embedSecret?: string
}

function parseHttpUrl(name: string, value: string | undefined): URL | undefined {
  if (!value?.trim()) return

  const url = URL.parse(value)
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error(`${name} must be an HTTP or HTTPS URL without credentials`)
  }
  return url
}

export function parseEmbedUrl(value: string | undefined): URL | undefined {
  const url = parseHttpUrl('AI_EMBED_URL', value)
  if (url && url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error('AI_EMBED_URL must use HTTPS outside loopback')
  }
  return url
}

export function readApiConfig(env: NodeJS.ProcessEnv): ApiConfig {
  const portText = env.PORT?.trim() || '8788'
  const port = Number(portText)
  if (!/^\d+$/.test(portText) || port > 65535) {
    throw new Error('PORT must be a number from 0 to 65535')
  }

  const supabaseUrl = parseHttpUrl('VITE_SUPABASE_URL', env.VITE_SUPABASE_URL)
  const embedUrl = parseEmbedUrl(env.AI_EMBED_URL)

  return {
    host: env.HOST?.trim() || '127.0.0.1',
    port,
    supabaseUrl: supabaseUrl ? env.VITE_SUPABASE_URL?.trim() : undefined,
    supabasePublishableKey: env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || undefined,
    embedUrl: embedUrl?.href,
    embedSecret: env.AI_EMBED_SECRET || undefined,
  }
}
