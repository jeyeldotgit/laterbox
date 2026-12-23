// Compare local calendar dates so DST transitions don't shift the daily pick.
export function localDayNumber(value) {
  const date = new Date(value)
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
}

// Daily Box supplies eligible suggestions after removing reminders and dismissals.
export function pickTimeCapsule(candidates, now) {
  const today = localDayNumber(now)
  if (today % 3 !== 0) return

  const history = candidates.filter(
    (item) => item.created_at && today - localDayNumber(item.created_at) >= 30,
  )
  if (!history.length) return

  // Rotate through a stable order even if the library's display order changes.
  history.sort((a, b) =>
    Date.parse(a.created_at) - Date.parse(b.created_at) ||
    (a.type + a.id).localeCompare(b.type + b.id),
  )
  return history[(today / 3) % history.length]
}
