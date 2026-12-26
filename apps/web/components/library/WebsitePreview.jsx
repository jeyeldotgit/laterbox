import { useEffect, useRef, useState } from 'react'
import { preview } from '../../hooks/usePreview'
import { coverSource } from '../../utils/linkPreview'
import '../../styles/website-preview.css'

export default function WebsitePreview({ url, meta, compact = false }) {
  const [failed, setFailed] = useState([])
  const [refreshed, setRefreshed] = useState(null)
  const fallback = useRef(null)
  const source = coverSource(url, meta, refreshed, failed)
  const host = new URL(url).hostname.replace(/^www\./, '')

  useEffect(() => {
    // Pending saves are already being fetched by useLibrary. Repair older cards
    // only as they approach the viewport, without overwriting saved metadata.
    if (source || !meta || meta.pending || refreshed || !fallback.current) return
    let active = true
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      preview(url).then((data) => {
        if (active) setRefreshed(data)
      })
    }, { rootMargin: '250px' })
    observer.observe(fallback.current)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [url, source, meta, refreshed])

  if (source) return (
    <img
      key={source}
      src={source}
      referrerPolicy="no-referrer"
      alt=""
      loading="lazy"
      onError={() => setFailed((previous) => [...previous, source])}
    />
  )
  if (compact) return (
    <span ref={fallback} className="site-initial" aria-hidden="true">{host[0].toUpperCase()}</span>
  )
  return (
    <span ref={fallback} className="site-excerpt" aria-hidden="true">
      <strong>{meta?.title || refreshed?.title || host}</strong>
      <span>{meta?.description || refreshed?.description || new URL(url).pathname}</span>
    </span>
  )
}
