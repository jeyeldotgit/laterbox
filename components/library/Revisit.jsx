import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import DailyBox from './DailyBox'
import { DueReminders } from './Reminders'

// Keep daily picks and the full reminder list on the same clock, even across midnight.
export default function Revisit({ user, links, ...actions }) {
  const [now, setNow] = useState(Date.now)
  const { state } = useLocation()
  const showPicks = state?.quickAccess === 'daily'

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

  useEffect(() => {
    if (!showPicks) return
    const picks = document.getElementById('daily-box')
    picks?.focus({ preventScroll: true })
    picks?.scrollIntoView({ block: 'nearest' })
  }, [showPicks])

  return (
    <>
      <DailyBox
        key={user?.id || 'local'}
        user={user}
        links={links}
        now={now}
        showEmpty={showPicks}
        {...actions}
      />
      <DueReminders links={links} now={now} {...actions} />
    </>
  )
}
