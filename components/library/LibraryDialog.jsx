import OrganizationSuggestions from './OrganizationSuggestions'
import { itemTitle } from '../../utils/items'
import { useEffect, useRef, useState } from 'react'
import { pickUnread } from '../../utils/links'
import Icon from '../Icon'
import { ReminderForm } from './Reminders'
import CollectionForm from './CollectionForm'
import LinkInfo from './LinkInfo'
import { NavLink } from 'react-router'
import { NavArt } from './NavArt'
import '../../styles/collection-sheet.css'

function CollectionGrid({ collections, links, base, close }) {
  const counts = new Map()
  for (const { archived, collection_id: id } of links) {
    if (id && !archived) counts.set(id, (counts.get(id) || 0) + 1)
  }
  return (
    <>
      {collections.length ? (
        <nav className="collection-grid" aria-label="Choose a collection">
          {collections.map((group, index) => {
            const count = counts.get(group.id) || 0
            return (
              <NavLink
                key={group.id}
                to={base + '/collections/' + group.id}
                onClick={close}
                title={group.name}
                aria-label={group.name}
                aria-describedby={'count-' + group.id}
                style={{ '--folder': group.color, animationDelay: Math.min(index, 8) * 42 + 'ms' }}
              >
                <NavArt {...group} />
                <strong>{group.name}</strong>
                <small id={'count-' + group.id}>
                  {count} {count === 1 ? 'item' : 'items'}
                </small>
                <Icon name="check" />
              </NavLink>
            )
          })}
        </nav>
      ) : (
        <p>Keep related saves together in your first collection.</p>
      )}
    </>
  )
}

function Surprise({ links, busy, change, close, markOpened }) {
  const [url, setUrl] = useState(() => pickUnread(links)?.url)
  const item = links.find((link) => link.url === url && !link.archived && !link.read)
  if (!item)
    return <p>No unread links in My Box. Save something new or mark a link unread to try again.</p>
  const canShuffle = links.some((link) => !link.read && !link.archived && link.url !== url)
  return (
    <>
      <a
        key={url}
        onClick={(event) => markOpened(item, event)}
        onAuxClick={(event) => markOpened(item, event)}
        href={url}
        target="_blank"
        rel="noreferrer"
        className="bookmark block"
      >
        <LinkInfo item={item} />
      </a>
      <div className="flex flex-wrap gap-4 mt-6">
        <a
          key={url}
          onClick={(event) => markOpened(item, event)}
          onAuxClick={(event) => markOpened(item, event)}
          href={url}
          target="_blank"
          rel="noreferrer"
          className="btn primary"
        >
          Open link <Icon name="arrow" />
        </a>
        {canShuffle && (
          <button onClick={() => setUrl(pickUnread(links, url).url)}>
            <Icon name="dice" />
            Pick another
          </button>
        )}
        <button
          disabled={busy}
          onClick={async () => {
            if (await change('bookmarks', 'update', item, { read: true })) close()
          }}
        >
          Mark as read
        </button>
      </div>
    </>
  )
}

export default function LibraryDialog(props) {
  const { type, item, close, error, busy } = props
  const ref = useRef(null)
  const groups = type === 'groups'
  const drag = useRef(null)
  function dismiss() {
    if (busy) return
    if (!groups || matchMedia('(prefers-reduced-motion:reduce)').matches) return close()
    const sheet = ref.current
    sheet
      .animate([{ opacity: 1 }, { translate: '0 100%', opacity: 0 }], {
        duration: 185,
        easing: 'ease-in',
      })
      .finished.then(() => {
        if (sheet.isConnected) close()
      })
  }
  const titles = {
    collection: item ? 'Edit collection' : 'New collection',
    groups: 'Collections',
    reminder: item?.reminder_at ? 'Edit reminder' : 'Remind me',
    surprise: 'Surprise Me',
    suggestions: 'Suggested organization',
  }
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    dialog.querySelector('[data-focus]')?.focus()
    return () => dialog.close()
  }, [type])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      className={groups ? 'collection-sheet' : undefined}
      onClick={(event) => {
        if (!groups || event.target !== event.currentTarget) return
        const bounds = event.currentTarget.getBoundingClientRect()
        if (
          event.clientY < bounds.top ||
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY > bounds.bottom
        )
          dismiss()
      }}
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
    >
      <div
        className={groups ? 'collection-head' : 'flex justify-between items-center mb-6'}
        onPointerDown={(event) => {
          if (groups && !event.target.closest('button')) {
            drag.current = event.clientY
            event.currentTarget.setPointerCapture(event.pointerId)
          }
        }}
        onPointerMove={(event) => {
          if (drag.current !== null)
            ref.current.style.translate = '0 ' + Math.max(0, event.clientY - drag.current) + 'px'
        }}
        onPointerCancel={() => {
          drag.current = null
          ref.current.style.translate = ''
        }}
        onPointerUp={(event) => {
          if (drag.current !== null && event.clientY - drag.current > 65) dismiss()
          else ref.current.style.translate = ''
          drag.current = null
        }}
      >
        <h2 id="dialog-title">{titles[type]}</h2>
        {groups && (
          <button
            className="new-folder"
            title="New collection"
            aria-label="New collection"
            onClick={() => props.open('collection')}
          >
            <Icon name="plus" />
          </button>
        )}
        <button disabled={busy} aria-label="Close" onClick={dismiss}>
          <Icon name="close" />
        </button>
      </div>
      {type === 'suggestions' && (
        <>
          <strong className="break-all">{itemTitle(item)}</strong>
          <OrganizationSuggestions item={item} owner={props.user?.id} library={props} />
        </>
      )}
      {type === 'reminder' && <ReminderForm {...props} />}
      {groups && <CollectionGrid {...props} />}
      {type === 'collection' && <CollectionForm {...props} />}
      {type === 'surprise' && (
        <Surprise {...props} links={props.links.filter((item) => item.url)} />
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>
  )
}
