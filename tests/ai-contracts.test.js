import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { saveRef } from '../utils/ai/contracts.js'
import {
  answer, deviceLibrary, extraction, fakeProvider, hits, library, lifecycle, media,
  otherLibrary, questions, suggestions,
} from './fixtures/ai.js'

test('save references preserve bigint IDs and distinguish edits from deletions', () => {
  const [created, edited, deleted] = lifecycle
  assert.equal(created.ref.id, '7')
  assert.notEqual(created.ref.revision, edited.ref.revision)
  assert.deepEqual(deleted.ref, edited.ref)
  const id = '9223372036854775807'
  assert.equal(saveRef('bookmarks', id, created.ref.revision).id, id)
  for (const bad of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '9223372036854775808', '07']) {
    assert.throws(() => saveRef('bookmarks', bad, created.ref.revision), TypeError)
  }
  assert.throws(() => saveRef('items', id, created.ref.revision), TypeError)
  assert.throws(() => saveRef('collections', extraction.ref.id, created.ref.revision), TypeError)
  assert.throws(() => saveRef('items', extraction.ref.id, null), TypeError)
})

test('sample account references resolve locally even with colliding save IDs', () => {
  for (const other of [otherLibrary, deviceLibrary]) {
    assert.notEqual(other.owner, library.owner)
    assert.equal(other.links[0].id, extraction.ref.id)
    assert.notDeepEqual(other.links[0], library.links[0])
  }
  for (const hit of hits)
    assert.ok(library.links.some(row => row.id === hit.ref.id))
  for (const suggestion of suggestions)
    assert.ok(suggestion.kind === 'tag'
      ? library.links.some(row => row.tags.includes(suggestion.value))
      : library.collections.some(collection => collection.id === suggestion.value))
  for (const claim of answer.claims) {
    assert.ok(claim.citations.length)
    for (const citation of claim.citations) assert.ok(questions[0].passages.includes(citation))
  }
})

test('media fixtures include decodable container signatures and expected outcomes', async () => {
  const headers = { png: 'PNG', ogg: 'OggS', wav: 'RIFF' }
  for (const { file, text, error } of media) {
    const bytes = await readFile(new URL('./fixtures/ai/' + file, import.meta.url))
    const extension = file.split('.').pop()
    assert.ok(bytes.subarray(0, 4).includes(headers[extension]), file)
    if (extension === 'wav') assert.equal(error, 'unsupported')
    else assert.equal(typeof text, 'string')
  }
})

test('fake provider simulates payload and transport failures without shared state', async () => {
  const call = fakeProvider('success')
  const result = await call()
  assert.deepEqual(result, extraction)
  result.ref.id = 'modified'
  assert.notEqual((await call()).ref.id, result.ref.id)
  assert.equal((await fakeProvider('empty')()).text, '')
  assert.notEqual(typeof (await fakeProvider('invalid')()).text, 'string')
  await assert.rejects(fakeProvider('timeout')(), { name: 'TimeoutError' })
  await assert.rejects(fakeProvider('rate-limit')(), { status: 429 })
})
