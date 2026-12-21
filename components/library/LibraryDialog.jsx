import { useEffect, useRef, useState } from 'react'
import { pickUnread } from '../../utils/links'
import Icon from '../Icon'
import CollectionForm from './CollectionForm'
import LinkForm from './LinkForm'
import LinkInfo from './LinkInfo'
import { CollectionList } from './Navigation'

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
  const titles = {
    link: item ? 'Edit link' : 'Add link',
    collection: item ? 'Edit collection' : 'New collection',
    groups: 'Collections',
    surprise: 'Surprise Me',
  }
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    dialog.querySelector('.address-bar input')?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={type === 'link' ? 'link-dialog' : undefined}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="flex justify-between items-center mb-6">
        <h2 id="dialog-title">{titles[type]}</h2>
        <button disabled={busy} aria-label="Close" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      {type === 'groups' && (
        <nav className="group-list">
          <CollectionList {...props} />
        </nav>
      )}
      {type === 'link' && <LinkForm {...props} />}
      {type === 'collection' && <CollectionForm {...props} />}
      {type === 'surprise' && <Surprise {...props} />}
      {type !== 'link' && error && <p role="alert">{error}</p>}
    </dialog>
  )
}
