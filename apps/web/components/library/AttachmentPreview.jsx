import { useState, useEffect } from 'react'
import { readAsset } from '../../services/attachments'
import { duration, fileSize } from '../../utils/attachments'
import Icon from '../Icon'
import PdfPreview from './PdfPreview'

export default function AttachmentPreview({ item, attachment, owner, initialPage }) {
  const [pdf, setPdf] = useState(null)
  const [url, setUrl] = useState('')
  const [retry, setRetry] = useState(0)
  const type = item?.type || attachment.type
  const file = attachment?.original
  useEffect(() => {
    let active = true
    let src
    setUrl('')
    setPdf(null)
    const source = file ? Promise.resolve(file) : readAsset(owner, item.asset, 'original')
    source
      .then((blob) => {
        if (!active) return
        if (type === 'pdf') setPdf(blob)
        src = URL.createObjectURL(blob)
        setUrl(src)
      })
      .catch(() => {
        if (active) setUrl(null)
      })
    return () => {
      active = false
      if (src) URL.revokeObjectURL(src)
    }
  }, [file, item?.asset, owner, retry, type])
  return (
    <div className="attachment-preview">
      <strong>
        <Icon name={type} />
        {file?.name || item?.filename || 'Document'}
      </strong>
      {pdf && <PdfPreview key={url} blob={pdf} initialPage={initialPage} />}
      <p>
        {type === 'voice' && duration(attachment?.duration_ms || item.duration_ms) + ' · '}
        {fileSize(file?.size || item.size_bytes)}
      </p>
      {url === null ? (
        <button type="button" onClick={() => setRetry(retry + 1)}>
          Couldn’t load. Retry
        </button>
      ) : !url ? (
        <span role="status">Loading…</span>
      ) : type === 'voice' ? (
        <audio controls preload="metadata" src={url} aria-label="Play voice memo" />
      ) : (
        <a className="btn" href={url} target="_blank" rel="noreferrer">
          Open PDF <Icon name="arrow" />
        </a>
      )}
    </div>
  )
}
