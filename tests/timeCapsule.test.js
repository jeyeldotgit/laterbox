import test from 'node:test'
import assert from 'node:assert/strict'
import { pickTimeCapsule } from '../utils/timeCapsule.js'

const march = (day, hour = 0) => new Date(2026, 2, day, hour).getTime()
const save = (id, day) => ({
  type: 'note',
  id,
  created_at: new Date(2026, 0, day, 23, 59).toISOString(),
})

test('short or missing history skips Time Capsule on a capsule day', () => {
  assert.equal(pickTimeCapsule([], march(2)), undefined)
  assert.equal(
    pickTimeCapsule([save('recent', 32), {}, { created_at: null }, { created_at: 'invalid' }], march(2)),
    undefined,
  )
  const old = save('old', 31)
  assert.equal(pickTimeCapsule([old], march(2)), old)
})

test('the same save stays featured all day and rotates every third local day', () => {
  const items = [save('a', 1), save('b', 1), save('c', 10)]
  const first = pickTimeCapsule(items, march(2))
  assert.ok(items.includes(first))
  assert.equal(pickTimeCapsule([...items].reverse(), march(2, 23)), first)
  assert.equal(pickTimeCapsule(items, march(3)), undefined)
  assert.equal(pickTimeCapsule(items, march(4)), undefined)
  const rotation = [2, 5, 8].map((day) => pickTimeCapsule(items, march(day)))
  assert.deepEqual(new Set(rotation), new Set(items))
})
