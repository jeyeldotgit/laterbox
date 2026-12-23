import WebsitePreview from './WebsitePreview'
import Icon from '../Icon'

export function Thumbnail({ item, host }) {
  return (
    <div className="thumbnail">
      <WebsitePreview key={item.url} url={item.url} meta={item.meta} />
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
