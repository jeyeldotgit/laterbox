import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useDraft } from '../../hooks/usePreview'
import { normalize, parseTags } from '../../utils/links'
import Icon from '../Icon'
import { CollectionIcon } from './Navigation'
import LinkPreview from './LinkPreview'
import '../../styles/link-form.css'

function TagEditor({ links, tags, setTags }) {
  const selected = parseTags(tags)
  const recent = [...new Set(links.flatMap((link) => link.tags))]
    .filter((tag) => !selected.includes(tag))
    .slice(0, 5)
  return (
    <>
      <input
        aria-label="Tags"
        autoFocus
        value={tags}
        onChange={(event) => setTags(event.target.value)}
        placeholder="Separate tags with commas"
      />
      {recent.length > 0 && (
        <div className="tag-suggestions">
          {recent.map((tag) => (
            <button key={tag} type="button" onClick={() => setTags([...selected, tag].join(', '))}>
              <Icon name="plus" />
              {tag}
            </button>
          ))}
        </div>
      )}
    </>
  )
}

export default function LinkForm({
  item,
  collectionId,
  defaultCollection,
  collections,
  links,
  change,
  close,
  busy,
  error,
  setError,
  base,
}) {
  const [address, setAddress] = useState(item?.url || '')
  const [title, setTitle] = useState(item?.title || '')
  const [notes, setNotes] = useState(item?.notes || '')
  const [tags, setTags] = useState(item?.tags.join(', ') || '')
  const [groupId, setGroupId] = useState(item ? item.collection_id : collectionId || defaultCollection)
  const [panel, setPanel] = useState('')
  const input = useRef(null)
  const url = normalize(address)
  const unchanged = url === item?.url
  const draft = useDraft(unchanged ? null : url)
  const navigate = useNavigate()
  const group = collections.find((entry) => entry.id === groupId)
  const tagCount = parseTags(tags).length
  const options = [
    ['collection', 'folder', group?.name || 'Collection'],
    ['tags', 'tag', tagCount ? 'Tags (' + tagCount + ')' : 'Tags'],
    ['notes', 'note', notes.trim() ? 'Edit note' : 'Note'],
  ]

  function updateAddress(value) {
    setAddress(value)
    setError('')
  }

  async function paste() {
    try {
      const text = await navigator.clipboard.readText()
      if (!normalize(text)) return setError('Copy a web address first, or type one here.')
      updateAddress(text.trim())
    } catch {
      setError('Paste the address directly into the URL field.')
    } finally {
      input.current?.focus()
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (!url) {
      input.current.focus()
      return setError('Enter a web address like example.com.')
    }
    const fields = {
      url,
      tags: parseTags(tags),
      title: title.trim(),
      notes: notes.trim(),
      collection_id: group?.id || null,
    }
    if (!unchanged) fields.meta = draft
    const saved = item
      ? await change('bookmarks', 'update', item, fields)
      : await change('bookmarks', 'add', { ...fields, read: false })
    if (saved) {
      close()
      if (!item) navigate(group ? base + '/collections/' + group.id : base)
    }
  }

  return (
    <form className="link-editor" onSubmit={submit}>
      <fieldset disabled={busy}>
        <LinkPreview url={url} meta={unchanged ? item?.meta : draft} title={title} setTitle={setTitle} />
        <div className="address-bar">
          <Icon name="link" />
          <input
            ref={input}
            aria-label="URL"
            autoFocus
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="Paste a link here…"
            value={address}
            onChange={(event) => updateAddress(event.target.value)}
          />
          {address ? (
            <button
              type="button"
              aria-label="Clear URL"
              onClick={() => {
                updateAddress('')
                input.current.focus()
              }}
            >
              <Icon name="close" />
            </button>
          ) : (
            <button type="button" className="paste" onClick={paste}>
              Paste
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="link-options">
          {options.map(([key, icon, label]) => (
            <button
              key={key}
              type="button"
              aria-expanded={panel === key}
              title={label}
              onClick={() => setPanel(panel === key ? '' : key)}
            >
              {key === 'collection' && group ? <CollectionIcon group={group} /> : <Icon name={icon} />}
              <span>{label}</span>
            </button>
          ))}
        </div>
        {panel && (
          <div key={panel} className="link-details">
            {panel === 'collection' && (
              <>
                <select
                  autoFocus
                  aria-label="Collection"
                  value={group?.id || ''}
                  onChange={(event) => setGroupId(event.target.value)}
                >
                  <option value="">No collection</option>
                  {collections.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </select>
                {!collections.length && <p>Create a collection in My Box to organize links here.</p>}
              </>
            )}
            {panel === 'tags' && <TagEditor {...{ links, tags, setTags }} />}
            {panel === 'notes' && (
              <textarea
                autoFocus
                aria-label="Notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="What caught your eye?"
                rows={3}
              />
            )}
          </div>
        )}
        <button className="btn primary" disabled={!address.trim() || busy}>
          <Icon name={item ? 'check' : 'box'} />
          {busy ? 'Saving…' : item ? 'Save changes' : 'Save link'}
        </button>
      </fieldset>
    </form>
  )
}
