import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchMedia } from '../services/ai-media'

// Keep derived text out of capture, device storage and the original library.
export function useMediaText(owner, links) {
  const [result, setResult] = useState(null)
  const [version, setVersion] = useState(0)
  const refreshMedia = useCallback(() => setVersion(n => n + 1), [])
  useEffect(() => {
    if (!owner || !links.some(item => ['image', 'voice'].includes(item.type) && !item.archived)) {
      setResult(null)
      return
    }
    let active = true
    let timer
    async function load() {
      try {
        const rows = await fetchMedia(owner)
        if (!active) return
        setResult({ owner, rows })
        if (Array.from(rows.values()).some(row => ['queued', 'running'].includes(row.state)))
          timer = setTimeout(load, 6000)
      } catch {
        if (active) setResult(null)
      }
    }
    load()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [owner, links, version])

  const enriched = useMemo(() => {
    if (!owner || result?.owner !== owner) return links
    return links.map(item => {
      const media = !item.archived && ['image', 'voice'].includes(item.type) && result.rows.get(item.id)
      return media && media.asset === item.asset ? { ...item, media, extractedText: media.correctedText ?? media.text ?? '' } : item
    })
  }, [owner, links, result])
  return { enriched, refreshMedia }
}
