import type { Hit, SaveRef } from '@laterbox/contracts'
import { createClient } from '@supabase/supabase-js'

export interface MediaRow {
  id: string
  asset: string
  revision: string
  state: string
  text: string | null
  correctedText: string | null
}

interface SuggestionRow {
  id: string
  kind: 'tag' | 'collection'
  value: string
  label: string
}

type SaveScope = { account: string; source_table: SaveRef['table']; save_id: string }
type Rpc<Args, Returns> = { Args: Args; Returns: Returns }
type UntypedRow = Record<string, unknown>

// Type the AI boundaries migrated here. Existing JS services can use the
// remaining tables and RPCs while their schemas are migrated incrementally.
type BrowserDatabase = {
  public: {
    Tables: Record<string, { Row: UntypedRow; Insert: UntypedRow; Update: UntypedRow; Relationships: [] }>
    Views: Record<never, never>
    Functions: {
      ai_media_page: Rpc<{ account: string; after_id: string }, MediaRow[]>
      correct_ai_media: Rpc<{
        account: string; item_id: string; expected_revision: string; correction: string
      }, boolean>
      ai_related: Rpc<SaveScope, Hit[]>
      ai_suggestions: Rpc<SaveScope, SuggestionRow[]>
      resolve_ai_suggestion: Rpc<Omit<SaveScope, 'account'> & { suggestion_id: string; accept: boolean }, boolean>
    } & Record<string, Rpc<UntypedRow, unknown>>
  }
}

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const supabase =
  url && key
    ? createClient<BrowserDatabase>(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null
