import { searchFields } from '../utils/items.js'

// Keep natural boundaries where possible. A small overlap keeps phrases
// spanning two chunks searchable. Limit provider work for very long saves.
export function buildPassages(item) {
  const chars = Array.from(searchFields(item).filter(Boolean).join('\n').trim())
  const chunks = []
  for (let start = 0; start < chars.length && chunks.length < 64;) {
    let end = Math.min(start + 480, chars.length)
    if (end < chars.length) {
      const boundary = chars.slice(start + 340, end).findLastIndex(c => /\s/.test(c))
      if (boundary >= 0) end = start + 340 + boundary
    }
    const excerpt = chars.slice(start, end).join('').trim()
    if (excerpt) chunks.push(excerpt)
    if (end === chars.length) break
    start = end - 48
  }
  return chunks
}

async function embed(provider, texts, signal) {
  const vectors = await provider.embed(texts, signal)
  if (!Array.isArray(vectors) || vectors.length !== texts.length ||
    vectors.some(v => !Array.isArray(v) || v.length !== 384 || !v.every(Number.isFinite) || !v.some(Boolean)))
    throw new Error('Invalid search vectors')
  return vectors
}

export function embeddingHandler(client, provider) {
  return async (job, signal) => {
    const { table, id } = job.ref
    const { data: item, error } = await client.from(table).select('*')
      .eq('user_id', job.owner).eq('id', id).eq('archived', false).single()
    if (error) throw error
    const claim = { job_id: job.id, token: job.lease }
    if (['image','voice'].includes(item.type)) {
      const text = await client.rpc('ai_media_text', claim)
      if (text.error) throw text.error
      item.extractedText = text.data
    }
    const excerpts = buildPassages(item)
    const passages = []
    for (let i = 0; i < excerpts.length; i += 16) {
      const current = await client.rpc('ai_job_current', claim)
      if (!current.data || current.error) throw new Error('Inactive indexing job')
      signal?.throwIfAborted()
      const batch = excerpts.slice(i, i + 16)
      const vectors = await embed(provider, batch, signal)
      batch.forEach((excerpt, index) => passages.push({ excerpt, embedding: vectors[index] }))
    }
    return { passages }
  }
}

export async function searchLibrary(client, provider, { query, view, collectionId, filter }, signal) {
  if (typeof query !== 'string' || !query.trim() || query.length > 512 ||
      !['box','favorites','collection'].includes(view) ||
      (view === 'collection' && !collectionId) ||
      !['All','link','note','image','voice','pdf','checklist','Read','Unread'].includes(filter))
    throw Object.assign(new Error('Invalid search'), { status: 400 })
  const [vector] = await embed(provider, [query.trim()], signal)
  const { data, error } = await client.rpc('ai_search', {
    query_embedding: vector, section: view,
    collection_key: view === 'collection' ? collectionId : null, item_filter: filter,
  })
  if (error) throw error
  return data
}
