import { useEffect, useState } from 'react'
import { readAsset } from '../../services/attachments'
import Icon from '../Icon'

export default function SavedImage({ owner, item, file, full = false }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let active = true
    let url
    setSrc('')
    const source = file
      ? Promise.resolve(file)
      : readAsset(owner, item.asset, full ? 'original' : 'thumb')
    source
      .then((blob) => {
        if (!active) return
        url = URL.createObjectURL(blob)
        setSrc(url)
      })
      .catch(() => {
        if (active) setSrc(null)
      })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [owner, item?.asset, file, full])
  if (src === null) return <span role="alert">Couldn’t load image.</span>
  if (!src) return <Icon name="image" />
  const image = <img src={src} alt={file?.name || item.body || item.filename} />
  return full ? (
    <a
      className="full-image"
      aria-label="Open full image"
      href={src}
      target="_blank"
      rel="noreferrer"
    >
      {image}
    </a>
  ) : (
    image
  )
}
