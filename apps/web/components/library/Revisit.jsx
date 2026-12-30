import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import DailyBox from './DailyBox'
import AskMyBox from './AskMyBox'
import { Organize } from './OrganizationSuggestions'
import Icon from '../Icon'
import '../../styles/daily-box.css'

const panels = [
  ['Daily Box', 'sun'],
  ['Ask My Box', 'box'],
  ['Organize', 'folder'],
  ['Reminders', 'bell'],
]

// Keep daily picks and the full reminder list on the same clock, even across midnight.
export default function Revisit({ user, profile, links, ...actions }) {
  const [now, setNow] = useState(Date.now)
  const [panel, setPanel] = useState('Daily Box')
  const { state } = useLocation()
  const showPicks = state?.quickAccess === 'daily'
  const [collapsed, setCollapsed] = useState(!links.length && !showPicks)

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

  const due = links.filter(item => Date.parse(item.reminder_at) <= now).length
  const daily = panel === 'Daily Box'
  const reminders = panel === 'Reminders'
  const ai = user && profile.ai_processing

  return (
    <section id="daily-box" tabIndex={-1} className="revisit" aria-label="Revisit saves">
      <div className="revisit-nav" role="group" aria-label="Library tools">
        {panels.map(([name, icon]) => (
          <button key={name} aria-pressed={panel === name && !collapsed}
            onClick={() => {
              setCollapsed(panel === name && !collapsed)
              setPanel(name)
            }}>
            <Icon name={icon} /> {name}
            {name === 'Reminders' && due > 0 && <span aria-label={due + ' due'}>{due}</span>}
          </button>
        ))}
      </div>
      {!collapsed && (
        <>
          <div className="revisit-heading">
            <h2>{panel}</h2>
            {daily && <span>{new Date(now).toLocaleDateString(undefined, {
              weekday: 'long', month: 'short', day: 'numeric',
            })}</span>}
          </div>
          <div className="revisit-sheet">
            {daily || reminders ? (
              <DailyBox key={panel} {...{ links, now, user, reminders, ...actions }} />
            ) : !ai ? (
              <p className="revisit-message">
                {user ? <>AI processing is off. <Link to="/box/settings">View settings</Link></> :
                  <>Only account saves can use {panel}. Device saves stay here. <Link to="/auth">Sign in</Link></>}
              </p>
            ) : panel === 'Ask My Box' ? (
              <AskMyBox key={profile.ai_consent_version} owner={user.id}
                consentVersion={profile.ai_consent_version} links={links} open={actions.open} />
            ) : (
              <Organize key={profile.ai_consent_version} links={links} owner={user.id} />
            )}
          </div>
          {daily && (
            <div className="revisit-footer">
              <button onClick={() => setPanel('Organize')}><Icon name="folder" /> Organize saves</button>
              <button onClick={() => setPanel('Reminders')}>
                <Icon name="bell" /> Reminders · {links.filter(item => item.reminder_at).length}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
