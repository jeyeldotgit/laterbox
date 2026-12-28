import {
  askRequestSchema, embedResponseSchema, searchRequestSchema, searchResponseSchema,
  type Hit, type QueryScope, type SearchRequest,
} from '@laterbox/contracts'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { answerFromHits, missing, termsFor } from './answers.js'
import { parseEmbedUrl, type ApiConfig } from './config.js'

type QueryClient = Pick<SupabaseClient, 'rpc'>
type QueryEmbed = (query: string, signal: AbortSignal) => Promise<number[]>

export interface QueryDependencies {
  connect?: (config: ApiConfig, authorization: string) => QueryClient
  embed?: QueryEmbed
}

export function connectQuerySession(config: ApiConfig, authorization: string): QueryClient {
  if (!config.supabaseUrl || !config.supabasePublishableKey) throw new Error('Supabase is unavailable')
  return createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: authorization } },
  })
}

// Keep the caller's session and library results at the API boundary.
export function createQueryEmbed(config: ApiConfig, request = fetch): QueryEmbed {
  return async (query, signal) => {
    const url = parseEmbedUrl(config.embedUrl)
    if (!url || !config.embedSecret) throw new Error('Embedding service is unavailable')
    const response = await request(url.href, {
      method: 'POST', signal, redirect: 'error',
      headers: { Authorization: `Bearer ${config.embedSecret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    })
    if (!response.ok) throw new Error('Embedding service is unavailable')
    const [vector] = embedResponseSchema.parse(await response.json())
    return vector
  }
}

export async function hasProcessingConsent(client: QueryClient, scope: QueryScope, signal: AbortSignal): Promise<boolean> {
  signal.throwIfAborted()
  if (!scope.owner) return false
  const { data, error } = await client.rpc('ai_processing_scope', { source_table: null, save_id: null })
    .abortSignal(signal).maybeSingle()
  signal.throwIfAborted()
  return !error && typeof data === 'object' && data !== null &&
    'owner_id' in data && data.owner_id === scope.owner &&
    'consent_version' in data && data.consent_version === scope.consentVersion
}

export async function sourcesAreCurrent(client: QueryClient, scope: QueryScope, hits: Hit[], signal: AbortSignal): Promise<boolean> {
  signal.throwIfAborted()
  if (!hits.length) return true
  const { data, error } = await client.rpc('ai_sources_current', {
    account: scope.owner, expected_version: scope.consentVersion, refs: hits.map(hit => hit.ref),
  }).abortSignal(signal)
  signal.throwIfAborted()
  if (error) throw error
  return data === true
}

type SearchInput = Pick<SearchRequest, 'query' | 'view' | 'collectionId' | 'filter'>

async function search(client: QueryClient, embed: QueryEmbed, input: SearchInput, signal: AbortSignal) {
  const vector = await embed(input.query.trim(), signal)
  signal.throwIfAborted()
  const { data, error } = await client.rpc('ai_search', {
    query_embedding: vector, section: input.view,
    collection_key: input.view === 'collection' ? input.collectionId : null, item_filter: input.filter,
  }).abortSignal(signal)
  signal.throwIfAborted()
  if (error) throw error
  return searchResponseSchema.parse({ hits: data }).hits
}

export class InvalidQuery extends Error {}

export const queryOperations = {
  search: {
    failure: { hits: [] },
    async run(client: QueryClient, embed: QueryEmbed, body: QueryScope, signal: AbortSignal) {
      const parsed = searchRequestSchema.safeParse(body)
      if (!parsed.success) throw new InvalidQuery()
      const hits = await search(client, embed, parsed.data, signal)
      return { hits, response: { hits } }
    },
  },
  ask: {
    failure: { answer: null },
    async run(client: QueryClient, embed: QueryEmbed, body: QueryScope, signal: AbortSignal) {
      const parsed = askRequestSchema.safeParse(body)
      if (!parsed.success) throw new InvalidQuery()
      const { question } = parsed.data
      const terms = termsFor(question)
      if (!terms.length) return { hits: [], response: { answer: missing() } }
      const hits = await search(client, embed, { query: question, view: 'box', filter: 'All' }, signal)
      signal.throwIfAborted()
      const { data, error } = await client.rpc('ai_answer_passages', { terms: terms.slice(0, 16) }).abortSignal(signal)
      signal.throwIfAborted()
      if (error) throw error
      if (!Array.isArray(data)) throw new Error('Invalid answer passages')
      const answer = answerFromHits(question, [...data, ...hits])
      return { hits: answer.claims.flatMap(claim => claim.citations), response: { answer } }
    },
  },
}
