import { useState } from 'react'
import { itemTitle } from '../../utils/items'
import { dueReminders, localInput, parseLocal, tomorrow, weekend } from '../../utils/reminders'
import Icon from '../Icon'
import '../../styles/reminders.css'

function displayTime(date) {
  return new Date(date).toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  })
}

function saveReminder(change, item, date) {
  return change(item.url ? 'bookmarks' : 'items', 'update', item, {
    reminder_at: date?.toISOString() ?? null,
  })
}

export function ReminderForm({ item, user, change, busy, close }) {
  const [initial] = useState(() => new Date())
  const scheduled = item.reminder_at && new Date(item.reminder_at)
  const due = scheduled && scheduled <= initial
  const [date, setDate] = useState(() => {
    if (due) return new Date(initial.getTime() + 3600000)
    return scheduled || tomorrow(initial)
  })
  const [custom, setCustom] = useState(null)
  const selected = custom === null ? date : parseLocal(custom)
  const [invalid, setInvalid] = useState(false)

  async function submit(next) {
    if (next && next <= Date.now()) {
      setInvalid(true)
      return
    }
    if (await saveReminder(change, item, next)) close()
  }
  function select(next) {
    setCustom(null)
    setDate(next)
    setInvalid(false)
  }
  return (
    <form className="reminder-form" onSubmit={(event) => {
      event.preventDefault()
      if (selected) submit(selected)
    }}>
      <div>
        <strong className="line-clamp-2 break-words">{itemTitle(item) || item.type}</strong>
        {scheduled && <small>{due ? 'Due' : 'Scheduled'} · {displayTime(scheduled)}</small>}
      </div>
      <div className="reminder-presets">
        {due && (
          <button type="button" onClick={() => select(new Date(Date.now() + 3600000))}>
            In 1 hour
          </button>
        )}
        <button type="button" onClick={() => select(tomorrow(new Date()))}>Tomorrow</button>
        <button type="button" onClick={() => select(weekend(new Date()))}>This weekend</button>
      </div>
      <label>
        Local date and time
        <input
          type="datetime-local"
          required
          value={custom ?? localInput(date)}
          onChange={(event) => {
            setCustom(event.target.value)
            setInvalid(false)
          }}
        />
      </label>
      <div aria-live="polite">
        <strong>{selected ? displayTime(selected) : 'Choose a valid local time.'}</strong>
        <p>Check My Box when you open Laterbox. {user ? 'No push notifications.' : 'This reminder only appears on this device.'}</p>
        {invalid && <p role="alert">Choose a time in the future.</p>}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn primary" disabled={busy || !selected}>
          <Icon name="bell" />
          {due ? 'Snooze' : scheduled ? 'Reschedule' : 'Set reminder'}
        </button>
        {scheduled && (
          <button type="button" disabled={busy} onClick={() => submit(null)}>
            {due ? 'Dismiss' : 'Cancel reminder'}
          </button>
        )}
      </div>
    </form>
  )
}

export function DueReminders({ links, now, open, change, busy, markOpened }) {
  const [collapsed, setCollapsed] = useState(true)
  const due = dueReminders(links, now)
  if (!due.length) return null
  return (
    <section className="reminders" aria-label="Due reminders">
      <button aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
        <Icon name="bell" /> Due now ({due.length}) <Icon name={collapsed ? 'next' : 'down'} />
      </button>
      {!collapsed && (
        <ul>
          {due.map((item) => {
            const title = itemTitle(item) || item.type
            return (
              <li key={item.type + item.id}>
                <div>
                  {item.url ? (
                    <a href={item.url} target="_blank" rel="noreferrer" onClick={(e) => markOpened(item, e)}>
                      {title}
                    </a>
                  ) : (
                    <button onClick={() => open('link', item)}>{title}</button>
                  )}
                  <time dateTime={item.reminder_at}>{displayTime(item.reminder_at)}</time>
                </div>
                <button disabled={busy} onClick={() => open('reminder', item)}>Snooze</button>
                <button disabled={busy} onClick={() => saveReminder(change, item, null)}>Dismiss</button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
