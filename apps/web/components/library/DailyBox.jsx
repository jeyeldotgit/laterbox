import { useEffect, useState } from 'react'
import { dailyPicks, hidePick, pickId } from '../../utils/dailyBox'
import { itemTitle } from '../../utils/items'
import Icon from '../Icon'
import CardReader from './CardReader'
import TimeCapsule from './TimeCapsule'
import { displayTime, saveReminder } from './Reminders'

function readHidden(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || {}
  } catch {
    return {}
  }
}

function Caption({ item, kind, reminders }) {
  if (reminders) return (
    <>
      {kind === 'due' && 'Due now · '}
      <time dateTime={item.reminder_at}>{displayTime(item.reminder_at)}</time>
    </>
  )
  if (kind === 'capsule') return <TimeCapsule item={item} />
  if (kind === 'due') return 'Due now'
  return <>Saved {new Date(item.created_at).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
  })}</>
}

export default function DailyBox({ links, user, open, markOpened, busy, now, reminders, change }) {
  const key = 'laterbox:daily:hidden:' + (user?.id || 'local')
  const [hidden, setHidden] = useState(() => readHidden(key))
  const [lastHidden, setLastHidden] = useState(null)
  const [expanded, setExpanded] = useState(null)
  const [reader, setReader] = useState(null)
  useEffect(() => {
    function sync(event) {
      if (event.key === key || event.key === null) {
        setHidden(readHidden(key))
        setLastHidden(null)
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])

  function updateHidden(next, id) {
    setHidden(next)
    setLastHidden(id)
    setExpanded(null)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Keep the dismissal for this session even if device storage is full.
    }
  }

  function view(item) {
    if (['note', 'image', 'pdf'].includes(item.type) || item.media) setReader(item)
    else open('link', item)
  }

  const picks = reminders ? links
    .filter(item => item.reminder_at)
    .sort((a, b) => Date.parse(a.reminder_at) - Date.parse(b.reminder_at))
    .map(item => ({ item, kind: Date.parse(item.reminder_at) <= now ? 'due' : 'scheduled' }))
    : dailyPicks(links, now, hidden)

  return (
    <>
      {!picks.length && (
        <p className="revisit-message">
          {reminders ? 'No reminders scheduled.' : 'No picks right now. Check back tomorrow or when a reminder is due.'}
        </p>
      )}
      <ul className="revisit-list">
        {picks.map(({ item, kind }) => {
          const id = pickId(item)
          const title = itemTitle(item) || item.type
          const due = kind === 'due'
          const excerpt = item.notes || item.body || item.meta?.description
          return (
            <li key={id}>
              <button className="revisit-row" aria-expanded={expanded === id}
                onClick={() => setExpanded(expanded === id ? null : id)}>
                <span className={'revisit-icon ' + kind}>
                  <Icon name={item.reminder_at ? 'bell' : kind === 'capsule' ? 'restore' : item.url ? 'book' : item.type} />
                </span>
                <span className="revisit-copy">
                  <strong>{title}</strong>
                  <small>
                    <Caption {...{ item, kind, reminders }} />
                    {' · '}{item.url ? new URL(item.url).hostname : item.type}
                  </small>
                </span>
                <Icon name="down" />
              </button>
              {expanded === id && (
                <div className="revisit-detail">
                  {excerpt && excerpt !== title && <p className="line-clamp-3">{excerpt}</p>}
                  <div className="revisit-actions">
                    {item.url ? (
                      <a href={item.url} target="_blank" rel="noreferrer"
                        onClick={e => markOpened(item, e)} onAuxClick={e => markOpened(item, e)}>
                        Open link <Icon name="arrow" />
                      </a>
                    ) : <button onClick={() => view(item)}>Open {item.type}</button>}
                    {due && (
                      <button className="revisit-primary" disabled={busy}
                        onClick={() => saveReminder(change, item, null)}>
                        <Icon name="check" /> Done
                      </button>
                    )}
                    <button disabled={busy} onClick={() => open('reminder', item)}>
                      {due ? 'Snooze' : reminders ? 'Reschedule' : 'Set reminder'}
                    </button>
                    {!reminders && (
                      <button onClick={() => updateHidden(hidePick(hidden, item, now), id)}>
                        Hide for a week
                      </button>
                    )}
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {lastHidden && (
        <div className="revisit-actions revisit-message" role="status">
          Hidden for a week. {hidden[lastHidden]?.reminder && 'Reminder still active.'}
          <button onClick={() => {
            const next = { ...hidden }
            delete next[lastHidden]
            updateHidden(next, null)
          }}>Undo</button>
        </div>
      )}
      {reader && <CardReader item={reader} owner={user?.id} edit={() => open('link', reader)}
        close={() => setReader(null)} initialPage={1} />}
    </>
  )
}
