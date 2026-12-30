import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router'
import { loadSuggestions } from '../../services/ai-suggestions'
import { itemTitle } from '../../utils/items'
import { pickId } from '../../utils/dailyBox'
import Icon from '../Icon'
import '../../styles/ai-suggestions.css'

const pageSize = 5

// The suggestions RPC is scoped to one save. Only query the visible page.
export function Organize({ links, owner }) {
  const [page, setPage] = useState(0)
  const current = Math.min(page, Math.max(0, Math.ceil(links.length / pageSize) - 1))
  const start = current * pageSize
  const saves = links.slice(start, start + pageSize)
  return (
    <>
      <div className="organize-page">
        {saves.map(item => (
          <OrganizationSuggestions key={pickId(item)} item={item} owner={owner} overview />
        ))}
        <p className="revisit-message">No suggestions for these saves.</p>
      </div>
      {links.length > pageSize && (
        <div className="revisit-actions revisit-message">
          <button disabled={!current} onClick={() => setPage(current - 1)}>Previous</button>
          <span>{start + 1}–{start + saves.length} of {links.length} saves</span>
          <button disabled={start + pageSize >= links.length} onClick={() => setPage(current + 1)}>Next</button>
        </div>
      )}
    </>
  )
}

export default function OrganizationSuggestions({ item, owner, library, overview }) {
  const context = useOutletContext()
  const { change, busy, profile } = library ?? context
  const [options, setOptions] = useState(null)
  const [message, setMessage] = useState('')
  const [reload, setReload] = useState(0)
  const table = item.url ? 'bookmarks' : 'items'
  const enabled = owner && profile.ai_processing && !item.archived
  useEffect(() => {
    if (!enabled) return
    let active = true
    loadSuggestions(owner, table, item.id).then(
      rows => { if (active) setOptions(rows) },
      () => {
        if (!active) return
        setOptions([])
        if (overview) setMessage('Couldn’t load suggestions.')
        else if (library) setMessage('Couldn’t load suggestions. Reopen this dialog to retry.')
      },
    )
    return () => { active = false }
  }, [owner, enabled, table, item, reload])

  async function decide(option, accept) {
    setMessage('')
    const saved = await change(table, 'suggestion', item, { id: option.id, accept })
    if (!saved) {
      setMessage('Couldn’t save that choice. Check the latest suggestions and try again.')
    } else {
      // Accepting changes the source revision and invalidates sibling choices.
      setOptions(accept ? [] : options.filter(row => row.id !== option.id))
      setMessage(!accept ? 'Suggestion dismissed.' : option.kind === 'tag'
        ? '#' + option.label + ' added.' : 'Moved to ' + option.label + '.')
    }
    setReload(count => count + 1)
  }

  if (overview && enabled && (options?.length || !options || message)) {
    return (
      <section className="organize-save">
        <span className="revisit-icon"><Icon name={item.url ? 'book' : item.type} /></span>
        <div className="revisit-copy">
          <strong>{itemTitle(item) || item.type}</strong>
          {!options && <small>Checking suggestions…</small>}
          {options?.map(option => (
            <div className="revisit-actions" key={option.id}>
              <span>{option.kind === 'tag' ? 'Add #' : 'Move to '}{option.label}</span>
              <button disabled={busy} className="revisit-primary" onClick={() => decide(option, true)}>Accept</button>
              <button disabled={busy} onClick={() => decide(option, false)}>Dismiss</button>
            </div>
          ))}
          {message && <small role="status">{message}</small>}
        </div>
      </section>
    )
  }

  if (!enabled || (!library && !options?.length && !message)) return null
  return (
    <section className="ai-suggestions">
      {!library && <strong>Suggested organization</strong>}
      {library && !options?.length && !message && (
        <p>{options ? 'No suggestions right now.' : 'Checking suggestions…'}</p>
      )}
      {options?.map(option => (
        <div key={option.id}>
          <span>{option.kind === 'tag' ? '#' : 'Move to '}{option.label}</span>
          <button type="button" disabled={busy} onClick={() => decide(option, true)}>Accept</button>
          <button type="button" disabled={busy} onClick={() => decide(option, false)}>Dismiss</button>
        </div>
      ))}
      {message && <p role="status">{message}</p>}
    </section>
  )
}
