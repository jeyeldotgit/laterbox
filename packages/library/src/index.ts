export interface SearchableSave {
  url?: string | null
  title?: string | null
  notes?: string | null
  meta?: { title?: string | null; description?: string | null } | null
  body?: string | null
  filename?: string | null
  tags?: readonly string[] | null
  rows?: readonly { text?: string | null }[] | null
  extractedText?: string | null
  type?: string | null
  read?: boolean | null
}

export interface LibrarySave extends SearchableSave {
  id: string | number
  pinned?: boolean | null
  media?: { revision?: string | null } | null
}

export interface LibraryHit {
  ref: { table: 'bookmarks' | 'items'; id: string; revision?: string }
  excerpt: string
  score: number
}

export interface LibrarySearchResult<Save extends LibrarySave> {
  item: Save
  excerpt: string
  score: number
}

export function itemTitle(item: SearchableSave): string {
  return (
    item.title ||
    item.meta?.title ||
    item.body?.trim().split('\n')[0] ||
    item.filename ||
    item.rows?.[0]?.text ||
    (item.url ? new URL(item.url).hostname : '')
  )
}

function inFilter(item: SearchableSave, filter: string): boolean {
  if (filter === 'Unread' || filter === 'Read') {
    return Boolean(item.url) && Boolean(item.read) === (filter === 'Read')
  }
  return filter === 'All' || item.type === filter
}

export function searchFields(item: SearchableSave): Array<string | null | undefined> {
  return [
    item.url,
    item.title,
    item.notes,
    item.meta?.title,
    item.meta?.description,
    item.body,
    item.filename,
    ...(item.tags || []),
    ...(item.rows || []).map(row => row.text),
    item.extractedText,
  ]
}

export function matches(item: SearchableSave, filter: string, query: string): boolean {
  return inFilter(item, filter) && searchFields(item).join(' ').toLowerCase().includes(query.trim().toLowerCase())
}

export function searchItems<Save extends LibrarySave>(
  section: readonly Save[],
  filter: string,
  query: string,
  order: string,
  hits: readonly LibraryHit[] = [],
): LibrarySearchResult<Save>[] {
  const needle = query.trim().toLowerCase()
  const bySource = new Map<string, LibraryHit>()
  for (const hit of hits) {
    const key = hit.ref.table + '/' + hit.ref.id
    if (!bySource.has(key)) bySource.set(key, hit)
  }

  const results: LibrarySearchResult<Save>[] = []
  for (const item of section) {
    if (!inFilter(item, filter)) continue
    const hit = bySource.get((item.url ? 'bookmarks/' : 'items/') + item.id)
    const fields = needle ? searchFields(item) : []
    const text = fields.join(' ')
    const index = text.toLowerCase().indexOf(needle)

    if (index < 0) {
      // Reject semantic hits that refer to stale media or edited text.
      if (!hit || (item.media && item.media.revision !== hit.ref.revision) ||
        !fields.filter(Boolean).join('\n').includes(hit.excerpt)) continue
      results.push({ item, excerpt: hit.excerpt, score: hit.score })
      continue
    }

    const start = Math.max(0, index - 42)
    const end = index + Math.max(needle.length, 110)
    const excerpt = needle
      ? (start ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '')
      : ''
    results.push({ item, excerpt, score: Infinity })
  }

  if (order === 'Oldest first') results.reverse()
  if (order === 'Alphabetical') {
    results.sort((a, b) =>
      itemTitle(a.item).localeCompare(itemTitle(b.item), undefined, { sensitivity: 'base', numeric: true }),
    )
  }
  // Keep literal matches above semantic matches within each pin group.
  return results.sort((a, b) => Number(Boolean(b.item.pinned)) - Number(Boolean(a.item.pinned)) ||
    (a.score === b.score ? 0 : b.score - a.score))
}

export function visibleItems<Save extends LibrarySave>(
  section: readonly Save[], filter: string, query: string, order: string,
): Save[] {
  return searchItems(section, filter, query, order).map(result => result.item)
}

// Keep natural boundaries where possible, with overlap for phrases that span chunks.
export function buildPassages(item: SearchableSave): string[] {
  const chars = Array.from(searchFields(item).filter(Boolean).join('\n').trim())
  const chunks: string[] = []
  for (let start = 0; start < chars.length && chunks.length < 64;) {
    let end = Math.min(start + 480, chars.length)
    if (end < chars.length) {
      const boundary = chars.slice(start + 340, end).findLastIndex(char => /\s/.test(char))
      if (boundary >= 0) end = start + 340 + boundary
    }
    const excerpt = chars.slice(start, end).join('').trim()
    if (excerpt) chunks.push(excerpt)
    if (end === chars.length) break
    start = end - 48
  }
  return chunks
}
