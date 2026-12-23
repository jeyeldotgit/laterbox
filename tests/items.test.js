import test from 'node:test'
import assert from 'node:assert/strict'
import {
  checklistRows,
  itemTitle,
  looksLikeList,
  matches,
  pendingImports,
  singleAddress,
  visibleItems,
} from '../utils/items.js'

test('only standalone addresses produce a preview', () => {
  assert.equal(singleAddress(' example.org '), 'https://example.org/')
  assert.equal(singleAddress('https://example.org/a?b=c'), 'https://example.org/a?b=c')
  for (const text of [
    'See https://example.org',
    'example.org\nexample.net',
    'console.log("test")',
    'file:///example.org',
    'https://example.org/page and notes',
  ]) {
    assert.equal(singleAddress(text), undefined)
  }
})

test('all nonempty lines must look like list rows before suggesting conversion', () => {
  assert.equal(looksLikeList('Notes\n- milk'), false)
  assert.equal(looksLikeList('a\nb'), false)
  const text = '- [x] Bread\n\n2. Eggs\n• Apples\n[ ] Milk'
  assert.equal(looksLikeList(text), true)
  const rows = checklistRows(text)
  assert.deepEqual(
    rows.map((row) => row.text),
    ['Bread', 'Eggs', 'Apples', 'Milk'],
  )
  assert.deepEqual(
    rows.map((row) => row.checked),
    [true, false, false, false],
  )
  assert.equal(new Set(rows.map((row) => row.id)).size, 4)
})

test('search, alphabetical titles and link-only read status', () => {
  const note = { type: 'note', body: '\nPlan\nReview schedule', tags: ['class'] }
  const photo = { type: 'image', filename: 'photo.png', body: 'Whiteboard', tags: [] }
  const list = { type: 'checklist', rows: checklistRows('Bread\nMilk'), tags: [] }
  const link = { type: 'link', url: 'https://example.org', notes: 'Lecture', tags: [], read: false }
  assert.deepEqual([note, photo, list, link].map(itemTitle), [
    'Plan',
    'Whiteboard',
    'Bread',
    'example.org',
  ])
  assert.ok(matches(note, 'note', 'SCHEDULE'))
  assert.ok(matches(photo, 'All', 'photo.png'))
  assert.ok(matches(list, 'checklist', 'milk'))
  assert.ok(matches(link, 'Unread', 'lecture'))
  assert.equal(matches(note, 'Unread', ''), false)
  assert.equal(matches(photo, 'note', ''), false)
})

test('partial imports deduplicate links by URL and other items by persistent ID', () => {
  const first = { type: 'note', id: 'a', body: 'same' }
  const second = { ...first, id: 'b' }
  const link = { url: 'https://example.org', id: 'c' }
  const device = [first, second, link]
  assert.deepEqual(pendingImports(device, [first, { ...link, id: 1 }]), [second])
  assert.deepEqual(pendingImports(device, device), [])
})

test('pins respect filters and preserve the selected order in both groups', () => {
  const items = [
    { type: 'note', body: 'Delta', tags: [] },
    { type: 'link', title: 'Charlie', url: 'https://example.org', tags: [], pinned: true },
    { type: 'note', body: 'Alpha', tags: [], pinned: false },
    { type: 'note', body: 'Beta', tags: [], pinned: true },
  ]
  const titles = (order, filter = 'All', query = '') =>
    visibleItems(items, filter, query, order).map(itemTitle)
  assert.deepEqual(titles('Newest first'), ['Charlie', 'Beta', 'Delta', 'Alpha'])
  assert.deepEqual(titles('Oldest first'), ['Beta', 'Charlie', 'Alpha', 'Delta'])
  assert.deepEqual(titles('Alphabetical'), ['Beta', 'Charlie', 'Alpha', 'Delta'])
  assert.deepEqual(titles('Newest first', 'note'), ['Beta', 'Delta', 'Alpha'])
  assert.deepEqual(titles('Newest first', 'All', 'ALP'), ['Alpha'])
  assert.deepEqual(titles('Newest first', 'Unread'), ['Charlie'])
  assert.deepEqual(items.map(itemTitle), ['Delta', 'Charlie', 'Alpha', 'Beta'])
  items[1].pinned = false
  assert.deepEqual(titles('Newest first'), ['Beta', 'Delta', 'Charlie', 'Alpha'])
})
