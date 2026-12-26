import { useEffect, useState } from 'react'
import { semanticSearch } from '../services/ai-search.js'

// Never delay keyword search or resend the same query on a library refresh.
export function useSemanticSearch(owner, consentVersion, query, view, collectionId, filter) {
  const [result, setResult] = useState(null)
  const text = query.trim()
  const key = owner && text && text.length <= 512 && view !== 'archive'
    ? JSON.stringify({ owner, consentVersion, query: text, view, collectionId, filter })
    : null
  useEffect(() => {
    setResult(null)
    if (!key) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const hits = await semanticSearch(JSON.parse(key), controller.signal)
        if (!controller.signal.aborted) setResult({ key, hits })
      } catch (error) {
        if (!controller.signal.aborted)
          setResult({ key, hits: [], changed: error.status === 409, failed: error.status !== 409 })
      }
    }, 400)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [key])
  if (!key) return { hits: [] }
  return result?.key === key ? result : { hits: [], pending: true }
}
