import test from 'node:test'
import assert from 'node:assert/strict'
import { dropPatch } from '../utils/navigation.js'

test('dropping a card changes only its destination fields', () => {
  const card = { collection_id: 'travel', favorite: true, archived: false }
  assert.deepEqual(dropPatch(card, 'archive'), { archived: true })
  assert.deepEqual(dropPatch(card, 'ideas'), { collection_id: 'ideas' })
  assert.deepEqual(dropPatch(card, 'box'), { collection_id: null })
  assert.equal(dropPatch(card, 'favorites'), null)
  assert.equal(dropPatch(card, 'travel'), null)
  assert.equal(dropPatch({}, 'box'), null)
})

test('dropping an archived card onto a visible destination restores it', () => {
  const archived = { collection_id: 'travel', archived: true }
  assert.deepEqual(dropPatch(archived, 'favorites'), { favorite: true, archived: false })
  assert.deepEqual(dropPatch(archived, 'travel'), { collection_id: 'travel', archived: false })
  assert.deepEqual(dropPatch(archived, 'box'), { collection_id: null, archived: false })
  assert.equal(dropPatch(archived, 'archive'), null)
})
