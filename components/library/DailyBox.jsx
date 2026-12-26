import { useEffect, useState } from 'react'
import { dailyPicks, hidePick, pickId } from '../../utils/dailyBox'
import { itemTitle } from '../../utils/items'
import Icon from '../Icon'
import CardReader from './CardReader'
import WebsitePreview from './WebsitePreview'
import TimeCapsule from './TimeCapsule'
import '../../styles/daily-box.css'

function readHidden(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || {}
  } catch {
    return {}
  }
}

function Pick({ item, kind, open, markOpened, hide, busy, view }) {
  const title = itemTitle(item) || item.type
  const due = kind === 'due'
  return (
    <li className={'daily-' + kind}>
      {item.url && (
        <span className="daily-cover">
          <WebsitePreview key={item.url} url={item.url} meta={item.meta} compact />
        </span>
      )}
      <div className="daily-caption">
        {kind === 'capsule' ? (
          <TimeCapsule item={item} />
        ) : due ? (
          <><Icon name="bell" /> Due now</>
        ) : (
          <>
            {!item.url && <Icon name={item.type} />}
            Saved {new Date(item.created_at).toLocaleDateString(undefined, {
              month: 'short', day: 'numeric', year: 'numeric',
            })}
          </>
        )}
      </div>
      {item.url ? (
        <a
          className="daily-title"
          href={item.url}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => markOpened(item, e)}
          onAuxClick={(e) => markOpened(item, e)}
          title={title}
        >
          {title}
        </a>
      ) : (
        <button className="daily-title" title={title} onClick={() => view(item)}>
          {title}
        </button>
      )}
      {due && (
        <button className="daily-snooze" disabled={busy} onClick={() => open('reminder', item)}>
          Snooze
        </button>
      )}
      <button
        className="daily-hide"
        aria-label={'Hide ' + title + ' from Daily Box for a week'}
        title={due ? 'Hide this pick for a week. The reminder stays in Due now.' : 'Hide for a week'}
        onClick={() => hide(item)}
      >
        <Icon name="close" />
      </button>
    </li>
  )
}

export default function DailyBox({ links, user, open, markOpened, busy, now, showEmpty }) {
  const key = 'laterbox:daily:hidden:' + (user?.id || 'local')
  const [hidden, setHidden] = useState(() => readHidden(key))
  const [collapsed, setCollapsed] = useState(false)
  const [reader, setReader] = useState(null)
  useEffect(() => {
    function sync(event) {
      if (event.key === key || event.key === null) setHidden(readHidden(key))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])

  function hide(item) {
    const next = hidePick(hidden, item, now)
    setHidden(next)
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
  const picks = dailyPicks(links, now, hidden)
  if (!picks.length && !showEmpty && !reader) return null
  return (
    <section id="daily-box" tabIndex={-1} className="daily-box" aria-label="Daily Box">
      <button className="daily-toggle" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
        <Icon name="sun" /> Daily Box
        <Icon name={collapsed ? 'next' : 'down'} />
      </button>
      {!collapsed && (picks.length ? (
        <ul>
          {picks.map((pick) => (
            <Pick key={pickId(pick.item)} {...pick} {...{ open, markOpened, hide, busy, view }} />
          ))}
        </ul>
      ) : (
        <p>No picks right now. Check back tomorrow or when a reminder is due.</p>
      ))}
      {reader && (
        <CardReader
          item={reader}
          owner={user?.id}
          edit={() => open('link', reader)}
          close={() => setReader(null)}
          initialPage={1}
        />
      )}
    </section>
  )
}
