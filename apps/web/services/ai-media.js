import { supabase } from './supabase'

export async function fetchMedia(owner) {
  const media = new Map()
  if (!owner) return media
  let after = ''
  while (true) {
    const { data, error } = await supabase.rpc('ai_media_page', { account: owner, after_id: after })
    if (error) throw error
    for (const { id, ...row } of data) media.set(id, row)
    if (data.length < 200) return media
    after = data.at(-1).id
  }
}

export async function correctMedia(owner, item, correction) {
  const { data, error } = await supabase.rpc('correct_ai_media', {
    account: owner, item_id: item.id, expected_revision: item.media.revision, correction,
  })
  if (error) throw error
  return data
}
