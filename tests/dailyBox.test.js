import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyPicks, hidePick } from '../utils/dailyBox.js'

const now = new Date(2026, 2, 2, 10).getTime()
const old = { type: 'note', id: 'a', created_at: '2026-02-25T12:00:00' }
const due = { ...old, id: 'b', reminder_at: new Date(now).toISOString() }
const earlier = { ...due, id: 'c', reminder_at: new Date(now - 60000).toISOString() }
const capsule = { ...old, id: 'd', created_at: '2025-12-01T12:00:00' }

test('due first, ordered, capped at three with a reserved capsule when possible', () => {
  const rows = [old, due, capsule, earlier]
  assert.deepEqual(dailyPicks(rows, now), [
    { item: earlier, kind: 'due' },
    { item: due, kind: 'due' },
    { item: capsule, kind: 'capsule' },
  ])
  const full = dailyPicks([...rows, { ...due, id: 'e' }, { ...due, id: 'f' }], now)
  assert.equal(full.length, 3)
  assert.ok(full.every((pick) => pick.kind === 'due'))
  assert.equal(dailyPicks([capsule], now).length, 1)
})

test('empty library, same-day saves, snoozed items, archived and completed items stay out', () => {
  assert.deepEqual(dailyPicks([], now), [])
  const rows = [
    { ...old, created_at: new Date(now - 60000).toISOString() },
    { ...due, reminder_at: new Date(now + 1).toISOString() },
    { ...earlier, archived: true },
    { ...capsule, type: 'checklist', rows: [{ checked: true }] },
  ]
  assert.deepEqual(dailyPicks(rows, now), [])
  assert.equal(dailyPicks(rows, now + 1)[0].item, rows[1])
})

test('hiding is local to a pick, survives JSON, expires after a week and respects a new due time', () => {
  const hidden = JSON.parse(JSON.stringify(hidePick({}, due, now)))
  assert.deepEqual(dailyPicks([due, old], now, hidden), [{ item: old, kind: 'older' }])
  const updated = { ...due, reminder_at: new Date(now + 1000).toISOString() }
  assert.equal(dailyPicks([updated], now + 1000, hidden).length, 1)
  assert.equal(dailyPicks([due], new Date(2026, 2, 9, 9).getTime(), hidden).length, 0)
  assert.equal(dailyPicks([due], new Date(2026, 2, 9, 10).getTime(), hidden).length, 1)
})

test('older saves rotate at local midnight and stay stable on refresh', () => {
  const rows = Array.from({ length: 6 }, (_, id) => ({ ...old, id }))
  const picks = dailyPicks(rows, now)
  assert.equal(picks.length, 3)
  assert.deepEqual(dailyPicks(rows, new Date(2026, 2, 2, 23, 59)), picks)
  assert.notDeepEqual(dailyPicks(rows, new Date(2026, 2, 3)), picks)
})
