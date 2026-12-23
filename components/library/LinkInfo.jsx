import { useState } from 'react'
import Icon from '../Icon'

export function Thumbnail({ item, host }) {
  const [failed, setFailed] = useState(null)
  const source = item.meta?.image
  return (
    <div className="thumbnail">
      {source && source !== failed ? (
        <img
          src={source}
          referrerPolicy="no-referrer"
          alt=""
          loading="lazy"
          onError={() => setFailed(source)}
        />
      ) : (
        <Icon name="link" />
      )}
      {host && <span className="host-label">{host}</span>}
    </div>
  )
}

export default function LinkInfo({ item }) {
  const host = new URL(item.url).hostname.replace(/^www\./, '')
  return (
    <>
      <Thumbnail item={item} />
      <div className="info min-w-0">
        <div className="flex justify-between gap-2 items-center">
          <span className="truncate font-bold text-sm">{host}</span>
          <Icon name="arrow" />
        </div>
        <h3>{item.title || item.meta?.title || host}</h3>
        <p>{item.meta ? item.meta.description || item.url : 'Fetching preview…'}</p>
      </div>
    </>
  )
}
