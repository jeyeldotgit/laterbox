import type { SaveRef } from '@laterbox/contracts'
import { supabase } from './supabase'

export async function loadSuggestions(owner: string, table: SaveRef['table'], id: string | number) {
  if (!supabase) throw new Error('Account required')
  const { data, error } = await supabase.rpc('ai_suggestions', {
    source_table: table,
    save_id: String(id),
    account: owner,
  })
  if (error) throw error
  return data
}

export async function resolveSuggestion(
  owner: string | null,
  table: SaveRef['table'],
  item: { id: string | number },
  { id, accept }: { id: string; accept: boolean },
) {
  if (!owner || !supabase) throw new Error('Account required')
  const { data, error } = await supabase.rpc('resolve_ai_suggestion', {
    source_table: table,
    save_id: String(item.id),
    suggestion_id: id,
    accept,
  })
  if (error) throw error
  if (!data) throw new Error('Suggestion no longer available')
}
