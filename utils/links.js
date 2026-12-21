export function normalize(input) {
  const value = input.trim()
  const url = URL.parse(/^[a-z]+:/i.test(value) ? value : 'https://' + value)
  if (
    url &&
    ['http:', 'https:'].includes(url.protocol) &&
    url.hostname.includes('.') &&
    !url.username &&
    !url.password &&
    !url.hostname.endsWith('.')
  )
    return url.href
}

export const collectionIcons = [
  'folder',
  'book',
  'heart',
  'bolt',
  'play',
  'music',
  'code',
  'star',
  'palette',
  'food',
  'travel',
  'bag',
  'work',
]
export const colors = {
  Lime: '#cff45e',
  Tomato: '#ff866b',
  Sky: '#8fd6ff',
  Lavender: '#b9b0ff',
  Gold: '#ffd25e',
  Pink: '#ffb6db',
}

export function selectLinks(links, view, collectionId) {
  if (view === 'archive') return links.filter((item) => item.archived)
  const active = links.filter((item) => !item.archived)
  if (view === 'favorites') return active.filter((item) => item.favorite)
  if (view === 'collection') return active.filter((item) => item.collection_id === collectionId)
  return active
}

export function pickUnread(links, previous) {
  const candidates = links.filter((item) => !item.read && !item.archived && item.url !== previous)
  return candidates[Math.floor(Math.random() * candidates.length)]
}

export function parseTags(value) {
  return [
    ...new Set(
      value
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ]
}
