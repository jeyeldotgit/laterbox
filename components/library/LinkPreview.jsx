import { useState } from 'react'
import Icon from '../Icon'

export default function LinkPreview({ url, meta, title, setTitle }) {
  const [editing, setEditing] = useState(false)
  const [broken, setBroken] = useState('')
  const host = new URL(url).hostname.replace(/^www\./, '')
  return (
    <div className="link-preview">
      <div className="preview-cover">
        {meta?.image && meta.image !== broken ? (
          <img
            src={meta.image}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBroken(meta.image)}
          />
        ) : (
          <Icon name="link" />
        )}
      </div>
      <div className="preview-copy">
        <a href={url} target="_blank" rel="noreferrer">
          <span>{host}</span>
          <Icon name="arrow" />
        </a>
        {editing ? (
          <input
            aria-label="Title"
            placeholder={meta?.title || host}
            value={title}
            autoFocus
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => setEditing(false)}
          />
        ) : (
          <button
            type="button"
            aria-label="Edit title"
            title="Edit title"
            onClick={() => setEditing(true)}
          >
            <span>{title || meta?.title || host}</span>
            <Icon name="edit" />
          </button>
        )}
        <p role="status">{meta ? meta.description || url : 'Fetching preview…'}</p>
      </div>
    </div>
  )
}
