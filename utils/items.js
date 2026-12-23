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

export function matches(item, filter, query) {
  if (filter === 'Unread' || filter === 'Read') {
    if (!item.url || !!item.read !== (filter === 'Read')) return false
  } else if (filter !== 'All' && item.type !== filter) return false
  return [
    item.url,
    item.title,
    item.notes,
    item.meta?.title,
    item.meta?.description,
    item.body,
    item.filename,
    ...item.tags,
    ...(item.rows || []).map((row) => row.text),
  ]
    .join(' ')
    .toLowerCase()
    .includes(query.trim().toLowerCase())
}

export function visibleItems(section, filter, query, order) {
  const visible = section.filter((item) => matches(item, filter, query))
  if (order === 'Oldest first') visible.reverse()
  if (order === 'Alphabetical') {
    visible.sort((a, b) =>
      itemTitle(a).localeCompare(itemTitle(b), undefined, { sensitivity: 'base', numeric: true }),
    )
  }
  // Stable sorting preserves the selected order within each group.
  return visible.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
}

export function pendingImports(device, account) {
  const keys = new Set(account.map((item) => item.url || item.id))
  return device.filter((item) => !keys.has(item.url || item.id))
}
