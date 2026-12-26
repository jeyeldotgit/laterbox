import { supabase } from './supabase.js'

export async function loadRelated(owner, table, id, signal) {
  const { data, error } = await supabase.rpc('ai_related', {
    account: owner, source_table: table, save_id: String(id),
  }).abortSignal(signal)
  if (error) throw error
  return data
}
