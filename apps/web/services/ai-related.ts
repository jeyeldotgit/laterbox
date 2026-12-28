import type { SaveRef } from '@laterbox/contracts'
import { supabase } from './supabase'

export async function loadRelated(owner: string, table: SaveRef['table'], id: string | number, signal: AbortSignal) {
  if (!supabase) throw new Error('Account required')
  const { data, error } = await supabase.rpc('ai_related', {
    account: owner, source_table: table, save_id: String(id),
  }).abortSignal(signal)
  if (error) throw error
  return data
}
