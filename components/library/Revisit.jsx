import { useEffect, useState } from 'react'
import { DueReminders } from './Reminders'

export default function Revisit({ user, links, ...actions }) {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const tick = () => setNow(Date.now())
    const midnight = new Date(now).setHours(24, 0, 0, 0)
    const next = links.reduce((soonest, item) => {
      const time = Date.parse(item.reminder_at)
      return !item.archived && time > now ? Math.min(soonest, time) : soonest
    }, midnight)
    const timer = setTimeout(tick, Math.min(next - Date.now(), 60000))
    window.addEventListener('focus', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [links, now])

  return <DueReminders links={links} now={now} {...actions} />
}
