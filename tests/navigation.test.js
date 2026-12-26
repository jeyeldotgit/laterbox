import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dropPatch, quickAccessKey } from '../utils/navigation.js'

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

test('keyboard shortcuts only run on deliberate presses outside editors', () => {
  const press = {
    altKey: true,
    shiftKey: true,
    code: 'KeyA',
    target: { closest: () => null },
  }
  assert.equal(quickAccessKey(press), 'capture')
  assert.equal(quickAccessKey({ ...press, code: 'KeyB' }), 'daily')
  for (const patch of [
    { code: 'KeyD' }, { shiftKey: false }, { altKey: false }, { ctrlKey: true },
    { metaKey: true }, { defaultPrevented: true }, { repeat: true }, { isComposing: true },
    { target: { isContentEditable: true } }, { target: { closest: () => ({}) } },
  ]) assert.equal(quickAccessKey({ ...press, ...patch }), undefined)
})

test('installed shortcuts use the session-aware launch route and keep sharing separate', () => {
  const manifest = JSON.parse(readFileSync(new URL('../apps/web/public/manifest.webmanifest', import.meta.url)))
  assert.deepEqual(manifest.shortcuts.map((entry) => entry.url), [
    '/extension?quick=capture',
    '/extension?quick=daily',
  ])
  assert.equal(manifest.share_target.action, '/capture')
})
