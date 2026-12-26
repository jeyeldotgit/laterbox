import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveHit, answerIsCurrent } from '../utils/ai/sources.js'
import { library, otherLibrary, hits } from './fixtures/ai.js'
import { answerFromHits } from '../server/ai-answers.js'

const links = library.links.map(item => {
  const hit = hits.find(h => h.ref.id === item.id)
  return item.asset && hit ? { ...item, extractedText: hit.excerpt, media: { revision: hit.ref.revision } } : item
})

test('citations resolve to the current image and memo, and expire with their sources', () => {
  const answer = answerFromHits('What should I bring to the review?', hits)
  assert.equal(answerIsCurrent(links, answer), true)
  assert.deepEqual(answer.claims.flatMap(c => c.citations.map(hit => resolveHit(links, hit).type)), ['image', 'voice'])
  assert.equal(answerIsCurrent(links.slice(1), answer), false)
  assert.equal(answerIsCurrent(otherLibrary.links, answer), false)
  for (const patch of [{ archived: true }, { media: { revision: 'new' } }, { extractedText: 'changed' }])
    assert.equal(answerIsCurrent([{ ...links[0], ...patch }, ...links.slice(1)], answer), false)
  assert.equal(resolveHit(links, { ...hits[0], ref: { ...hits[0].ref, table: 'bookmarks' } }), null)
})

test('bookmark IDs survive wire serialization and a deleted link cannot reopen', () => {
  const link = links.find(item => item.url)
  const hit = { ref: { table: 'bookmarks', id: String(link.id), revision: 'v1' }, excerpt: link.url }
  assert.equal(resolveHit(links, hit), link)
  assert.equal(resolveHit([], hit), null)
})
