import { useEffect, useState } from 'react'

const pending = new Map()
export function preview(url) {
  if (!pending.has(url)) {
    const request = fetch('/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(10000),
    })
      .then((response) => response.json())
      .catch(() => ({}))
      .finally(() => pending.delete(url))
    pending.set(url, request)
  }
  return pending.get(url)
}

export function useDraft(url) {
  const [draft, setDraft] = useState(null)
  useEffect(() => {
    if (!url) return
    let active = true
    const timer = setTimeout(async () => {
      const data = await preview(url)
      if (active) setDraft({ url, data })
    }, 350)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [url])
  return draft && draft.url === url ? draft.data : null
}
