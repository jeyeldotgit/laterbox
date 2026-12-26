// References are only unique within an authenticated account. Never use a
// client-supplied reference as proof of ownership or permission to process.
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i

export function saveRef(table, id, revision) {
  if (table === 'bookmarks') {
    // Keep Postgres bigint IDs as strings on the wire.
    if (typeof id === 'number' && Number.isSafeInteger(id)) id = String(id)
    if (typeof id !== 'string' || !/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n)
      throw new TypeError('Invalid bookmark ID')
  } else if (table === 'items' && typeof id === 'string' && uuid.test(id)) {
    id = id.toLowerCase()
  } else throw new TypeError('Invalid save source or ID')
  if (typeof revision !== 'string' || !uuid.test(revision)) throw new TypeError('Invalid revision')
  return { table, id, revision: revision.toLowerCase() }
}

/**
 * @typedef {ReturnType<typeof saveRef>} SaveRef
 * @typedef {{ref: SaveRef, operation: 'ocr'|'transcribe'|'embed'|'suggest'}} JobRequest
 * @typedef {JobRequest & {state: 'queued'|'running'|'succeeded'|'failed'}} Job
 * @typedef {{ref: SaveRef, text: string, correctedText: string|null}} Extraction
 * @typedef {{kind: 'tag'|'collection', value: string, label: string}} Suggestion
 * @typedef {{ref: SaveRef, title: string, excerpt: string, score: number}} Hit
 * @typedef {{claims: Array<{text: string, citations: Hit[]}>}} Answer
 */
