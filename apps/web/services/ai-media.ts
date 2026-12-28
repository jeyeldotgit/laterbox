import { supabase, type MediaRow } from './supabase'

interface EditableMediaItem {
  id: string
  media: { revision: string }
}

export async function fetchMedia(owner?: string | null) {
  const media = new Map<string, Omit<MediaRow, 'id'>>()
  if (!owner) return media
  if (!supabase) throw new Error('Account required')
  let after = ''
  while (true) {
    const { data, error } = await supabase.rpc('ai_media_page', { account: owner, after_id: after })
    if (error) throw error
    for (const { id, ...row } of data) media.set(id, row)
    if (data.length < 200) return media
    after = data[data.length - 1].id
  }
}

export async function correctMedia(owner: string, item: EditableMediaItem, correction: string) {
  if (!supabase) throw new Error('Account required')
  const { data, error } = await supabase.rpc('correct_ai_media', {
    account: owner, item_id: item.id, expected_revision: item.media.revision, correction,
  })
  if (error) throw error
  return data
}
