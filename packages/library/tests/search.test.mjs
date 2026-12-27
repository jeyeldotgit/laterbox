import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPassages, matches, searchFields, searchItems, visibleItems } from '@laterbox/library'

test('indexed fields keep their existing order, including metadata and corrected text', () => {
  const item = {
    url: 'https://example.org', title: 'Title', notes: 'Notes',
    meta: { title: 'Metadata title', description: 'Description' }, body: 'Body', filename: 'File',
    tags: ['Tag 1', 'Tag 2'], rows: [{ text: 'Row 1' }, { text: 'Row 2' }], extractedText: 'Correction',
  }
  const fields = [
    'https://example.org', 'Title', 'Notes', 'Metadata title', 'Description', 'Body', 'File',
    'Tag 1', 'Tag 2', 'Row 1', 'Row 2', 'Correction',
  ]
  assert.deepEqual(searchFields(item), fields)
  assert.deepEqual(buildPassages(item), [fields.join('\n')])
  assert.deepEqual(buildPassages({ notes: null, rows: [], extractedText: '  ' }), [])
})

test('indexed excerpts stay bounded and overlap without splitting Unicode characters', () => {
  const body = '🍊'.repeat(479) + 'git reset --soft HEAD~1'
  const chunks = buildPassages({ body, tags: ['git'], rows: [{ text: 'review' }], extractedText: 'corrected' })
  assert.ok(chunks.every(chunk => Array.from(chunk).length <= 480))
  assert.ok(chunks.every(chunk => chunk.isWellFormed()))
  assert.ok(chunks.some(chunk => chunk.includes('git reset --soft HEAD~1')))
  assert.match(chunks.at(-1), /git\nreview\ncorrected$/)
  assert.equal(buildPassages({ body: 'x'.repeat(32000) }).length, 64)
})

test('keyword matching preserves literal punctuation, filters, pin groups, and sort order', () => {
  const saves = [
    { id: 'command', type: 'note', body: 'git log -S "a+b" -- src/main.js' },
    { id: 'other', type: 'note', body: 'git log -S "ab" -- src/main.js', pinned: true },
    { id: 'file', type: 'image', filename: 'main.js [v2]+.png', pinned: true },
    { id: 'url', type: 'link', url: 'https://example.org/main.js?q=a+b&v=2#L10' },
  ]
  const search = (query, filter = 'All', order = 'Newest first') =>
    visibleItems(saves, filter, query, order).map(item => item.id)

  assert.equal(matches(saves[0], 'note', '  git log -S "a+b"  '), true)
  assert.deepEqual(search('main.js [v2]+.png'), ['file'])
  assert.deepEqual(search('main.js?q=a b'), [])
  assert.deepEqual(search('MAIN.js'), ['other', 'file', 'command', 'url'])
  assert.deepEqual(search('main.js', 'All', 'Oldest first'), ['file', 'other', 'url', 'command'])
  assert.deepEqual(search('a+b', 'Unread'), ['url'])
})

test('semantic results preserve literal ranking and reject outdated or missing sources', () => {
  const literal = { id: 'literal', body: 'undo the last commit' }
  const related = { id: 'related', extractedText: 'git reset --soft HEAD~1', media: { revision: 'current' } }
  const hit = {
    ref: { table: 'items', id: related.id, revision: 'current' }, excerpt: related.extractedText, score: 0.8,
  }
  const search = (saves, hits = [hit]) => searchItems(saves, 'All', literal.body, 'Newest first', hits)
  assert.deepEqual(search([related, literal], [hit, { ...hit, score: 0.9 }]).map(result => result.score), [Infinity, 0.8])
  assert.deepEqual(search([{ ...related, extractedText: 'corrected' }]), [])
  assert.deepEqual(search([{ ...related, media: { revision: 'edited' } }]), [])
  assert.deepEqual(search([]), [])
})
