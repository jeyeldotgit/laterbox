import { searchFields } from '../items.js'

// A hit is a reference, never a replacement for the active account's save.
export function resolveHit(links, hit) {
  const ref = hit?.ref
  if (!ref?.id || !ref.revision || !hit.excerpt?.trim()) return null
  const item = links.find(row => !row.archived && String(row.id) === ref.id &&
    (row.url ? 'bookmarks' : 'items') === ref.table)
  if (!item || (item.media && item.media.revision !== ref.revision)) return null
  const text = searchFields(item).filter(Boolean).join('\n')
  return text.includes(hit.excerpt) ? item : null
}

export function answerIsCurrent(links, answer) {
  if (answer?.status === 'missing') return true
  return ['supported', 'conflicting'].includes(answer?.status) && !!answer.claims?.length &&
    answer.claims.every(claim => claim.citations?.length &&
      claim.citations.every(hit => resolveHit(links, hit)))
}
