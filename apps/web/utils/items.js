import { normalize } from './links.js'

export function singleAddress(text) {
  const value = text.trim()
  if (!value || /\s/.test(value)) return
  const url = normalize(value)
  if (!url) return
  const host = new URL(url).hostname
  if (host.split('.').every((label) => /^[a-z0-9-]+$/i.test(label))) return url
}

const marker = /^\s*(?:(?:[-*+•]|\d+[.)])\s+)?\[([ xX])\]\s*|^\s*(?:[-*+•]|\d+[.)])\s+/

export function looksLikeList(text) {
  const lines = text.split('\n').filter((line) => line.trim())
  return lines.length > 1 && lines.every((line) => marker.test(line))
}

export function checklistRows(text) {
  const lines = text.split('\n').filter((line) => line.trim())
  return (lines.length ? lines : ['']).map((line) => ({
    id: crypto.randomUUID(),
    text: line.replace(marker, '').trim(),
    checked: line.match(marker)?.[1]?.toLowerCase() === 'x',
  }))
}

export function itemTitle(item) {
  return (
    item.title ||
    item.meta?.title ||
    item.body?.trim().split('\n')[0] ||
    item.filename ||
    item.rows?.[0]?.text ||
    (item.url ? new URL(item.url).hostname : '')
  )
}

function inFilter(item, filter) {
  if (filter === 'Unread' || filter === 'Read') {
    if (!item.url || !!item.read !== (filter === 'Read')) return false
  } else if (filter !== 'All' && item.type !== filter) return false
  return true
}

export function searchFields(item) {
  return [
    item.url,
    item.title,
    item.notes,
    item.meta?.title,
    item.meta?.description,
    item.body,
    item.filename,
    ...(item.tags || []),
    ...(item.rows || []).map((row) => row.text),
    item.extractedText,
  ]
}

export function matches(item, filter, query) {
  return inFilter(item, filter) && searchFields(item)
    .join(' ')
    .toLowerCase()
    .includes(query.trim().toLowerCase())
}

// Keep literal results first within each pin group. Match against current
// library rows so stale hits cannot resurrect deleted or filtered saves.
export function searchItems(section, filter, query, order, hits = []) {
  const needle = query.trim().toLowerCase()
  const bySource = new Map()
  for (const hit of hits) {
    const key = hit.ref.table + '/' + hit.ref.id
    if (!bySource.has(key)) bySource.set(key, hit)
  }
  const results = []
  for (const item of section) {
    if (!inFilter(item, filter)) continue
    const hit = bySource.get((item.url ? 'bookmarks/' : 'items/') + item.id)
    const fields = needle ? searchFields(item) : []
    const text = fields.join(' ')
    const index = text.toLowerCase().indexOf(needle)
    // Reject obsolete excerpts after an edit or correction, even for a query already in flight.
    if (index < 0 && (!hit || (item.media && item.media.revision !== hit.ref.revision) ||
      !fields.filter(Boolean).join('\n').includes(hit.excerpt))) continue
    const start = Math.max(0, index - 42)
    const end = index + Math.max(needle.length, 110)
    const excerpt = !needle ? '' : index < 0 ? hit.excerpt :
      (start ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '')
    results.push({ item, excerpt, score: index >= 0 ? Infinity : hit.score })
  }
  if (order === 'Oldest first') results.reverse()
  if (order === 'Alphabetical') {
    results.sort((a, b) =>
      itemTitle(a.item).localeCompare(itemTitle(b.item), undefined, { sensitivity: 'base', numeric: true }),
    )
  }
  return results.sort((a, b) => Number(!!b.item.pinned) - Number(!!a.item.pinned) ||
    (a.score === b.score ? 0 : b.score - a.score))
}

export function visibleItems(section, filter, query, order) {
  return searchItems(section, filter, query, order).map(result => result.item)
}

export function pendingImports(device, account) {
  const keys = new Set(account.map((item) => item.url || item.id))
  return device.filter((item) => !keys.has(item.url || item.id))
}
