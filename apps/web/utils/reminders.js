export function tomorrow(now) {
  const date = new Date(now)
  date.setDate(date.getDate() + 1)
  date.setHours(9, 0, 0, 0)
  return date
}

export function weekend(now) {
  const date = new Date(now)
  date.setHours(9, 0, 0, 0)
  if (date <= now) date.setDate(date.getDate() + 1)
  if (date.getDay() !== 0) date.setDate(date.getDate() + 6 - date.getDay())
  return date
}

export function localInput(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function parseLocal(value) {
  const date = new Date(value)
  // Reject nonexistent wall times during a spring-forward transition.
  return Number.isFinite(date.getTime()) && localInput(date) === value ? date : null
}

export function dueReminders(links, now) {
  return links
    .filter((item) => !item.archived && item.reminder_at && Date.parse(item.reminder_at) <= now)
    .sort((a, b) => Date.parse(a.reminder_at) - Date.parse(b.reminder_at))
}
