import { supabase } from './supabase'

export async function loadSuggestions(owner, table, id) {
  const { data, error } = await supabase.rpc('ai_suggestions', {
    source_table: table,
    save_id: String(id),
    account: owner,
  })
  if (error) throw error
  return data
}

export async function resolveSuggestion(owner, table, item, { id, accept }) {
  if (!owner) throw new Error('Account required')
  const { data, error } = await supabase.rpc('resolve_ai_suggestion', {
    source_table: table,
    save_id: String(item.id),
    suggestion_id: id,
    accept,
  })
  if (error) throw error
  if (!data) throw new Error('Suggestion no longer available')
}
