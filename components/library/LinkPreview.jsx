import { useState } from 'react'
import Icon from '../Icon'

export default function LinkPreview({ url, meta, title, setTitle }) {
  const [editing, setEditing] = useState(false)
  const [broken, setBroken] = useState('')
  if (!url)
    return (
      <div className="link-art" aria-hidden="true">
        <svg viewBox="0 0 400 130" fill="none" stroke="#171412" strokeWidth="2.5" strokeLinecap="round">
          <path d="M71 78C150 135 215 18 169 30S162 113 251 66" strokeDasharray="5 8" />
          <path d="m236 63 17 2-7 14" strokeWidth="4" />
          <path d="M114 12q2 15 14 16-12 2-14 16-2-14-14-16 12-1 14-16Z" fill="#cff45e" />
          <path d="M222 97q2 10 10 11-8 2-10 12-1-10-10-12 9-1 10-11Z" fill="#fff6e5" />
          <path d="m21 78-13 2m9-18-12-3m29-16-9-10" strokeWidth="3" />
        </svg>
        <div className="flying-link">
          <Icon name="link" />
        </div>
        <img src="/mascot.svg" alt="" />
      </div>
    )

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
