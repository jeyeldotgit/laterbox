import { loadEnv } from 'vite'

const apiVariables = new Set([
  'VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY',
  'AI_EMBED_URL', 'AI_EMBED_SECRET', 'HOST', 'PORT',
])

export function loadLocalApiEnv(mode, root) {
  const env = loadEnv(mode, root, [...apiVariables])
  return Object.fromEntries(Object.entries(env).filter(([key]) => apiVariables.has(key)))
}
