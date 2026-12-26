import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router'
import { loadSuggestions } from '../../services/ai-suggestions'
import '../../styles/ai-suggestions.css'

export default function OrganizationSuggestions({ item, owner, library }) {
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
        if (library) setMessage('Couldn’t load suggestions. Reopen this dialog to retry.')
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
