import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useDraft } from '../../hooks/usePreview'
import { normalize, parseTags } from '../../utils/links'
import LinkInfo from './LinkInfo'

export default function LinkForm({
  item,
  collectionId,
  defaultCollection,
  collections,
  change,
  close,
  busy,
  setError,
  base,
}) {
  const [address, setAddress] = useState(item?.url || '')
  const url = normalize(address)
  const unchanged = url === item?.url
  const draft = useDraft(unchanged ? null : url)
  const navigate = useNavigate()

  async function submit(event) {
    event.preventDefault()
    if (!url) return setError('Enter a web address like example.com.')
    const form = new FormData(event.currentTarget)
    const tags = parseTags(form.get('tags'))
    const fields = {
      url,
      tags,
      title: form.get('title').trim(),
      notes: form.get('notes').trim(),
      collection_id: form.get('collection') || null,
    }
    if (!unchanged) fields.meta = draft
    const saved = item
      ? await change('bookmarks', 'update', item, fields)
      : await change('bookmarks', 'add', { ...fields, read: false })
    if (saved) {
      close()
      if (!item) navigate(fields.collection_id ? base + '/collections/' + fields.collection_id : base)
    }
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid gap-4">
        <label>
          URL
          <input
            required
            autoFocus
            inputMode="url"
            autoComplete="off"
            placeholder="Paste a link here…"
            value={address}
            onChange={(event) => {
              setAddress(event.target.value)
              setError('')
            }}
          />
        </label>
        {url && !unchanged && (
          <a href={url} target="_blank" rel="noreferrer" aria-live="polite" className="draft">
            <LinkInfo item={{ url, meta: draft }} />
          </a>
        )}
        <label>
          Title
          <input
            name="title"
            defaultValue={item?.title}
            placeholder={(unchanged ? item?.meta : draft)?.title || 'Use page title'}
          />
        </label>
        <label>
          Collection
          <select name="collection" defaultValue={item ? item.collection_id || '' : collectionId || defaultCollection || ''}>
            <option value="">No collection</option>
            {collections.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tags
          <input name="tags" defaultValue={item?.tags.join(', ')} placeholder="Separate with commas" />
        </label>
        <label>
          Notes
          <textarea
            aria-label="Notes"
            name="notes"
            defaultValue={item?.notes}
            placeholder="Why save this?"
            rows="2"
          />
        </label>
        <button className="btn primary">{item ? 'Save changes' : 'Save link'}</button>
      </fieldset>
    </form>
  )
}
