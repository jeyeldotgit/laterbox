import test from 'node:test'
import assert from 'node:assert/strict'
import { dueReminders, localInput, parseLocal, tomorrow, weekend } from '../utils/reminders.js'

test('weekend picks the next Saturday or Sunday at 9 AM, including today if still ahead', () => {
  for (const [start, expected] of [
    ['2026-03-06T23:59', '2026-03-07'],
    ['2026-03-07T08:59', '2026-03-07'],
    ['2026-03-07T09:00', '2026-03-08'],
    ['2026-03-08T09:00', '2026-03-14'],
  ]) {
    assert.equal(localInput(weekend(new Date(start))), expected + 'T09:00')
  }
  assert.equal(localInput(tomorrow(new Date('2026-12-31T23:59'))), '2027-01-01T09:00')
})

test('presets follow local calendar days and saved instants survive time zone changes', () => {
  const original = process.env.TZ
  try {
    process.env.TZ = 'America/New_York'
    assert.equal(parseLocal('2026-03-08T02:30'), null)
    assert.equal(parseLocal(''), null)
    const date = tomorrow(new Date('2026-03-07T09:00'))
    assert.equal(date.toISOString(), '2026-03-08T13:00:00.000Z')
    const saved = parseLocal(localInput(date)).toISOString()
    process.env.TZ = 'Asia/Manila'
    assert.equal(localInput(new Date(saved)), '2026-03-08T21:00')
  } finally {
    if (original === undefined) delete process.env.TZ
    else process.env.TZ = original
  }
})

test('all due saves stay accessible in order, excluding snoozed, archived and cleared reminders', () => {
  const now = Date.parse('2026-03-02T09:00Z')
  const rows = [0, -2, -1, -3, 1].map((id) => ({
    id, reminder_at: new Date(now + id * 60000).toISOString(),
  }))
  assert.deepEqual(dueReminders([], now), [])
  assert.deepEqual(dueReminders(rows, now).map(row => row.id), [-3, -2, -1, 0])
  rows[0].reminder_at = null
  rows[1].archived = true
  rows[2].reminder_at = new Date(now + 3600000).toISOString()
  rows.splice(3, 1)
  assert.deepEqual(dueReminders(rows, now), [])
  assert.deepEqual(dueReminders(rows, now + 3600000).map(row => row.id), [1, -1])
})
