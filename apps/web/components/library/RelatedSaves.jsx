import { useEffect, useState } from 'react'
import { resolveHit } from '../../utils/ai/sources.js'
import { loadRelated } from '../../services/ai-related.js'

export default function RelatedSaves({ item, owner, profile, links, onOpen }) {
  const [result, setResult] = useState(null)
  const table = item?.url ? 'bookmarks' : 'items'
  const id = item?.id
  const enabled = owner && profile.ai_processing && id && !item.archived
  const key = enabled ? JSON.stringify([owner, profile.ai_consent_version, table, id]) : null

  // Refresh with the library, including after corrections and account changes.
  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    loadRelated(owner, table, id, controller.signal).then(
      hits => { if (!controller.signal.aborted) setResult({ key, links, hits }) },
      () => { if (!controller.signal.aborted) setResult(null) },
    )
    return () => controller.abort()
  }, [key, owner, table, id, links])

  if (!key || result?.key !== key || result.links !== links) return null
  const hits = result.hits.filter(hit => resolveHit(links, hit))
  if (!hits.length) return null
  return (
    <section className="mt-5 grid gap-2 border-t pt-4" aria-label="Related saves">
      <strong>Related saves</strong>
      {hits.map(hit => (
        <button
          type="button"
          key={hit.ref.table + '/' + hit.ref.id}
          className="rounded-xl border p-3 text-left wrap-anywhere hover:underline"
          onClick={() => onOpen(hit)}
        >
          <strong className="line-clamp-1">{hit.title}</strong>
          {hit.title !== hit.excerpt && (
            <span className="line-clamp-2 text-sm">{hit.excerpt}</span>
          )}
        </button>
      ))}
    </section>
  )
}
