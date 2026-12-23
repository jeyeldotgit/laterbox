import { dueReminders } from './reminders.js'
import { localDayNumber, pickTimeCapsule } from './timeCapsule.js'

export const pickId = (item) => item.type + ':' + item.id

export function hidePick(hidden, item, now) {
  const recent = Object.entries(hidden).filter(([, entry]) => entry.until > now)
  const until = new Date(now)
  until.setDate(until.getDate() + 7)
  return {
    ...Object.fromEntries(recent),
    [pickId(item)]: { until: until.getTime(), reminder: item.reminder_at },
  }
}

export function dailyPicks(links, now, hidden = {}) {
  const today = new Date(now).setHours(0, 0, 0, 0)
  const eligible = links.filter((item) => {
    if (item.archived || (item.type === 'checklist' && item.rows.every((r) => r.checked)))
      return false
    const last = hidden[pickId(item)]
    // A new reminder can become due even during the seven-day break.
    return !(last?.until > now) || (item.reminder_at && item.reminder_at !== last.reminder)
  })
  const picks = dueReminders(eligible, now).slice(0, 3).map((item) => ({ item, kind: 'due' }))
  if (picks.length === 3) return picks

  // Never resurface a snoozed save before its new reminder time.
  const older = eligible.filter((item) => !item.reminder_at && Date.parse(item.created_at) < today)
  if (!older.length) return picks
  const capsule = pickTimeCapsule(older, now)
  if (capsule) picks.push({ item: capsule, kind: 'capsule' })

  // Rotate in library order at local midnight, with no random reshuffle on refresh.
  const start = localDayNumber(now) % older.length
  for (let i = 0; picks.length < 3 && i < older.length; i++) {
    const item = older[(start + i) % older.length]
    if (item !== capsule) picks.push({ item, kind: 'older' })
  }
  return picks
}
