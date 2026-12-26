import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchLibrary, persist, importDevice, retryCleanup } from '../services/library'
import { preview } from './usePreview'

function changeError(err) {
  if (err.code === 'PGRST204') {
    if (/pinned/.test(err.message)) return 'Account pins need database migration 008.'
    if (/reminder_at/.test(err.message)) return 'Account reminders need database migration 007.'
    if (/duration_ms|size_bytes/.test(err.message))
      return 'PDFs and voice memos need database migration 006. Your draft is still here.'
  }
  if (err.name === 'QuotaExceededError') return 'Device storage is full. Free up space and try again.'
  if (err.code === '23505') return 'Already saved in your box.'
  return 'Could not save changes. Please try again.'
}

export function useLibrary(owner) {
  const [library, setLibrary] = useState({ links: [], collections: [] })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [issue, setIssue] = useState('')
  const version = useRef(0)

  const refresh = useCallback(async () => {
    const request = ++version.current
    try {
      const rows = await fetchLibrary(owner)
      if (request === version.current) {
        setLibrary(rows)
        if (!rows.legacy) retryCleanup(owner, rows.links).catch(console.error)
        setIssue(
          rows.legacy
            ? 'New item types need database migration 005. Existing links are available.'
            : '',
        )
      }
    } catch {
      if (request === version.current)
        setIssue('Could not refresh My Box. Check your connection and database setup.')
    } finally {
      if (request === version.current) setLoading(false)
    }
  }, [owner])

  useEffect(() => {
    refresh()
    window.addEventListener('focus', refresh)
    window.addEventListener('laterbox:changed', refresh)
    const timer = setInterval(() => {
      if (owner && !document.hidden) refresh()
    }, 30000)
    return () => {
      version.current++
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('laterbox:changed', refresh)
    }
  }, [owner, refresh])

  const missing = library.links.find((link) => link.url && (!link.meta || link.meta.pending))
  useEffect(() => {
    if (!missing) return
    let active = true
    preview(missing.url).then(async (meta) => {
      if (!active) return
      try {
        const title = meta.title || missing.meta?.title
        await persist(owner, 'bookmarks', 'update', missing, { meta: { ...meta, title } })
        if (active) await refresh()
      } catch {
        if (active) setError('Could not save the link preview.')
      }
    })
    return () => {
      active = false
    }
  }, [owner, missing?.id, missing?.url, refresh])

  async function change(table, operation, item, patch, attachment) {
    if (busy) return false
    if (library.legacy && table === 'items') {
      setError('Apply database migration 005 to save notes, images and checklists.')
      return false
    }
    setBusy(true)
    setError('')
    try {
      let saved
      if (operation === 'import') await importDevice(owner, item, patch)
      else saved = await persist(owner, table, operation, item, patch, attachment)
      await refresh()
      return saved || true
    } catch (err) {
      if (operation === 'import') await refresh()
      setError(changeError(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  return { ...library, loading, issue, refresh, change, busy, error, setError }
}
