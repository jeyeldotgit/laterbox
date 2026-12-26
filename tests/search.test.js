import test from 'node:test'
import assert from 'node:assert/strict'
import { visibleItems } from '../utils/items.js'

const library = [
  { id: 'command', type: 'note', body: 'git log -S "a+b" -- src/main.js', tags: [] },
  { id: 'other', type: 'note', body: 'git log -S "ab" -- src/main.js', tags: [], pinned: true },
  { id: 'file', type: 'image', filename: 'main.js [v2]+.png', tags: [], pinned: true },
  { id: 'url', type: 'link', url: 'https://example.org/main.js?q=a+b&v=2#L10', tags: [] },
]

function search(query, filter = 'All', order = 'Newest first') {
  return visibleItems(library, filter, query, order).map((item) => item.id)
}

test('literal punctuation and spacing survive keyword search', () => {
  assert.deepEqual(search('git log -S "a+b" -- src/main.js'), ['command'])
  assert.deepEqual(search('main.js [v2]+.png'), ['file'])
  assert.deepEqual(search('https://example.org/main.js?q=a+b&v=2#L10'), ['url'])
  assert.deepEqual(search('main.js?q=a b'), [])
})

test('only matching pins rise above results, preserving sort order within groups', () => {
  assert.deepEqual(search('MAIN.js'), ['other', 'file', 'command', 'url'])
  assert.deepEqual(search('main.js', 'All', 'Oldest first'), ['file', 'other', 'url', 'command'])
  assert.deepEqual(search('main.js', 'note'), ['other', 'command'])
  assert.deepEqual(search('a+b', 'note'), ['command'])
  assert.deepEqual(search('a+b', 'Unread'), ['url'])
})
