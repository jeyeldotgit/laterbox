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

export { itemTitle, matches, searchFields, searchItems, visibleItems } from '@laterbox/library'

export function pendingImports(device, account) {
  const keys = new Set(account.map((item) => item.url || item.id))
  return device.filter((item) => !keys.has(item.url || item.id))
}
