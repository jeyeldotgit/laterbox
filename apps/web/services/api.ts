import {
  askResponseSchema,
  previewResponseSchema,
  searchResponseSchema,
  type AskRequest,
  type PreviewRequest,
  type SearchRequest,
} from '@laterbox/contracts'
import { supabase } from './supabase.js'

type RequestBody = AskRequest | SearchRequest | PreviewRequest

function postJson(path: '/api/ask' | '/api/search' | '/api/preview', body: RequestBody, signal: AbortSignal, token?: string) {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (token) headers.set('Authorization', `Bearer ${token}`)
  return fetch(path, { method: 'POST', headers, body: JSON.stringify(body), signal })
}

async function requestLibrary(path: '/api/ask' | '/api/search', request: AskRequest | SearchRequest, signal: AbortSignal): Promise<unknown> {
  const session = await supabase?.auth.getSession()
  if (!session || session.error || session.data.session?.user.id !== request.owner) throw new Error('Account changed')

  const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(15000)])
  const response = await postJson(path, request, requestSignal, session.data.session.access_token)
  if (response.status === 409) throw Object.assign(new Error('Source changed'), { status: 409 })
  if (!response.ok) throw new Error('Semantic search unavailable')
  return response.json()
}

export async function askMyBox(request: AskRequest, signal: AbortSignal) {
  const body = await requestLibrary('/api/ask', request, signal)
  return askResponseSchema.parse(body).answer
}

export async function semanticSearch(request: SearchRequest, signal: AbortSignal) {
  const body = await requestLibrary('/api/search', request, signal)
  const result = searchResponseSchema.safeParse(body)
  return result.success ? result.data.hits : []
}

export async function fetchPreview(request: PreviewRequest) {
  const response = await postJson('/api/preview', request, AbortSignal.timeout(10000))
  return response.ok ? previewResponseSchema.parse(await response.json()) : null
}
