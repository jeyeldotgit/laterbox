import { useEffect, useState } from 'react'

const recent = new Map()
const pending = new Map()
export function preview(url) {
  const cached = recent.get(url)
  if (cached?.expires > Date.now()) return Promise.resolve(cached.data)
  if (!pending.has(url)) {
    const request = fetch('/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(10000),
    })
      .then(async (response) => {
        if (!response.ok) return {}
        const data = await response.json()
        // Avoid re-fetching image-less pages when switching layouts.
        if (recent.size >= 100) recent.delete(recent.keys().next().value)
        recent.set(url, { data, expires: Date.now() + 300000 })
        return data
      })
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
