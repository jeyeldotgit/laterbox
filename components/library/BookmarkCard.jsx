import { useState } from 'react'
import CardReader from './CardReader'
import Icon from '../Icon'
import WebsitePreview from './WebsitePreview'
import { Thumbnail } from './LinkInfo'
import { CollectionIcon } from './Navigation'
import SavedImage from './SavedImage'
import { duration, fileSize } from '../../utils/attachments'
import { itemTitle } from '../../utils/items'
import CardActions, { celebrate } from './CardActions'
import VoicePlayer from './VoicePlayer'
import PdfPreview from './PdfPreview'
import '../../styles/living-cards.css'

const labels = {
  note: 'Note',
  image: 'Image',
  link: 'Link',
  checklist: 'Checklist',
  voice: 'Voice memo',
  pdf: 'PDF',
}

function Progress({ rows }) {
  const count = rows.filter((row) => row.checked).length
  return (
    <span className="card-progress">
      <span aria-live="polite">
        {count} of {rows.length} done
      </span>
      <span>
        <i style={{ width: (100 * count) / rows.length + '%' }} />
      </span>
    </span>
  )
}

function Checklist({ item, update, edit, busy }) {
  const { rows } = item
  async function toggle(row, target) {
    const next = rows.map((r) => (r.id === row.id ? { ...r, checked: !r.checked } : r))
    if ((await update({ rows: next })) && next.every((r) => r.checked)) celebrate(target)
  }
  return (
    <>
      <h3>
        <button className="card-open" onClick={edit}>
          Checklist
        </button>
      </h3>
      <div className="card-rows">
        {rows.slice(0, 3).map((row) => (
          <label key={row.id} className="check-row">
            <input
              type="checkbox"
              checked={row.checked}
              disabled={busy}
              onChange={(e) => toggle(row, e.currentTarget)}
            />
            <span className="truncate">{row.text}</span>
          </label>
        ))}
        {rows.length > 3 && <button onClick={edit}>+ {rows.length - 3} more</button>}
      </div>
    </>
  )
}

function NoteArt() {
  return (
    <svg
      aria-hidden="true"
      className="note-art"
      viewBox="0 0 100 79"
      fill="none"
      stroke="#171412"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M49 6Q53 3 60 26L86 26Q92 27 68 45L76 71Q76 76 51 59L28 72Q21 76 32 45L12 30Q7 25 40 26Z"
        fill="#fffdf8"
      />
      <path d="M43 35v5M58 35v5M42 47q8 12 17 0M14 15l9 5M23 6l6 9M83 52l10 5M82 60l5 6" />
    </svg>
  )
}

function Shelf({ item, owner, edit, linkProps, group, excerpt }) {
  const { type } = item
  const meta = item.url
    ? new URL(item.url).hostname
    : type === 'pdf'
      ? fileSize(item.size_bytes)
      : type === 'voice'
        ? duration(item.duration_ms)
        : group?.name
  const content = (
    <>
      <strong>{itemTitle(item)}</strong>
      {excerpt && <small>{excerpt}</small>}
      <small>
        {labels[type]}
        {meta && ' · ' + meta}
        {item.read && ' · Read'}
        {item.tags.length > 0 && ' · #' + item.tags.join(' #')}
      </small>
      {type === 'checklist' && <Progress rows={item.rows} />}
    </>
  )
  return (
    <>
      {type === 'voice' ? (
        <VoicePlayer item={item} owner={owner} shelf />
      ) : (
        <span className="shelf-icon">
          {item.url ? (
            <WebsitePreview key={item.url} url={item.url} meta={item.meta} compact />
          ) : type === 'image' ? (
            <SavedImage {...{ item, owner }} />
          ) : (
            <Icon name={type} />
          )}
        </span>
      )}
      {item.url ? (
        <a className="shelf-copy" {...linkProps}>
          {content}
        </a>
      ) : (
        <button className="shelf-copy" onClick={edit}>
          {content}
        </button>
      )}
    </>
  )
}

function GridPreview({ item, owner, edit, linkProps, busy, update, readPdf }) {
  const { type } = item
  if (type === 'pdf') return <PdfPreview key={item.asset} {...{ item, owner, readPdf }} />
  if (type === 'checklist') return <Checklist {...{ item, edit, busy, update }} />
  if (item.url)
    return (
      <>
        <a className="link-body" {...linkProps}>
          <Thumbnail item={item} host={new URL(item.url).hostname.replace(/^www\./, '')} />
          <h3>{itemTitle(item)}</h3>
        </a>
        {item.notes && <p className="annotation line-clamp-2">{item.notes}</p>}
      </>
    )
  return (
    <>
      {type === 'image' && (
        <div className="thumbnail">
          <SavedImage {...{ item, owner }} />
        </div>
      )}
      {type === 'voice' && (
        <div className="voice-label">
          <Icon name="voice" />
          Voice memo
        </div>
      )}
      <h3>
        <button className="card-open" onClick={edit}>
          {itemTitle(item)}
        </button>
      </h3>
      {type === 'note' && (
        <>
          <p className="note-excerpt">{item.body.trim().split('\n').slice(1).join('\n')}</p>
          <NoteArt />
        </>
      )}
      {type === 'voice' && <VoicePlayer key={item.asset} {...{ item, owner }} />}
    </>
  )
}

export default function BookmarkCard({
  excerpt,
  item,
  owner,
  group,
  change,
  open,
  busy,
  markOpened,
  shelf,
}) {
  const { type } = item
  const [reader, setReader] = useState(null)
  const edit = () => open('link', item)
  const preview = ['image', 'note', 'pdf'].includes(type) || item.media ? () => setReader({ page: 1 }) : edit
  const update = (patch) => change(item.url ? 'bookmarks' : 'items', 'update', item, patch)
  const follow = (event) => markOpened(item, event)
  const linkProps = {
    href: item.url,
    target: '_blank',
    rel: 'noreferrer',
    onClick: follow,
    onAuxClick: follow,
  }
  async function star(e) {
    const button = e.currentTarget
    if ((await update({ favorite: !item.favorite })) && !item.favorite) celebrate(button)
  }
  const favorite = (
    <button
      className="favorite"
      aria-label="Favorite"
      aria-pressed={!!item.favorite}
      disabled={busy}
      onClick={star}
    >
      <Icon name="star" fill={item.favorite ? '#ffd25e' : 'none'} />
    </button>
  )
  const actions = (
    <CardActions {...{ item, busy, change, update, edit, shelf, open }}
      details={() => setReader({ page: 1 })} />
  )
  return (
    <li
      data-card={item.type + item.id}
      draggable={!busy}
      onDragStart={(event) => {
        if (
          !matchMedia('(min-width: 901px)').matches ||
          event.target.closest('input, textarea, dialog')
        )
          return
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('application/x-laterbox-card', item.type + item.id)
      }}
      className={'bookmark living-card kind-' + type}
    >
      {item.pinned && (
        <span className="card-pin" role="img" aria-label="Pinned" title="Pinned">
          <Icon name="pin" />
        </span>
      )}
      {shelf ? (
        <>
          <Shelf {...{ item, owner, linkProps, group, excerpt }} edit={preview} />
          {favorite}
          {actions}
        </>
      ) : (
        <>
          <GridPreview
            {...{ item, owner, linkProps, busy, update }}
            edit={preview}
            readPdf={setReader}
          />
          {favorite}
          {excerpt && <p className="mt-2 line-clamp-3 text-sm wrap-anywhere">{excerpt}</p>}
          <div className="card-bottom">
            {(group || item.tags.length > 0) && (
              <div className="card-meta">
                {group && (
                  <span>
                    <CollectionIcon group={group} />
                    {group.name}
                  </span>
                )}
                {item.tags.map((tag) => (
                  <span key={tag}>#{tag}</span>
                ))}
              </div>
            )}
            {item.url && (
              <>
                <button
                  className="read-toggle"
                  aria-pressed={!!item.read}
                  disabled={busy}
                  onClick={() => update({ read: !item.read })}
                >
                  <span>{item.read && <Icon name="check" />}</span>
                  {item.read ? 'Mark unread' : 'Mark as read'}
                </button>
                <a {...linkProps} className="visit" aria-label="Open link">
                  <Icon name="arrow" />
                </a>
              </>
            )}
            {type === 'checklist' && <Progress rows={item.rows} />}
            {actions}
          </div>
        </>
      )}
      {reader !== null && (
        <CardReader
          {...{ item, owner, edit }}
          close={() => setReader(null)}
          initialPage={reader.page}
          file={reader.file}
        />
      )}
    </li>
  )
}
