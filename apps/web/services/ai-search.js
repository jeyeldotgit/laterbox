import { supabase } from './supabase.js'

async function requestLibrary(path, request, signal) {
  const { data, error } = await supabase.auth.getSession()
  if (error || data.session?.user.id !== request.owner) throw new Error('Account changed')
  const response = await fetch(path, {
    method: 'POST',
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    headers: {
      Authorization: 'Bearer ' + data.session.access_token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  })
  if (response.status === 409) throw Object.assign(new Error('Source changed'), { status: 409 })
  if (!response.ok) throw new Error('Semantic search unavailable')
  return response.json()
}

export async function askMyBox(request, signal) {
  const { answer } = await requestLibrary('/api/ask', request, signal)
  return answer
}

export async function semanticSearch(request, signal) {
  const { hits } = await requestLibrary('/api/search', request, signal)
  return Array.isArray(hits) ? hits : []
}
