import { singleAddress, looksLikeList, checklistRows } from '../../utils/items'
import { prepareImage, imageTypes } from '../../services/images'
import SavedImage from './SavedImage'
import ChecklistEditor from './ChecklistEditor'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useDraft } from '../../hooks/usePreview'
import { parseTags } from '../../utils/links'
import Icon from '../Icon'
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
        id="item-tags"
        aria-label="Tags"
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
  initialGroup,
  groupId,
  setGroupId,
  collections,
  links,
  change,
  close,
  busy,
  error,
  setError,
  base,
  dirty,
  user,
}) {
  const initial = item?.url || item?.body || ''
  const [text, setText] = useState(initial)
  const [title, setTitle] = useState(item?.title || '')
  const [notes, setNotes] = useState(item?.notes || '')
  const [tags, setTags] = useState(item?.tags.join(', ') || '')
  const [more, setMore] = useState(false)
  const [rows, setRows] = useState(item?.type === 'checklist' ? item.rows : null)
  const [manualNote, setManualNote] = useState(false)
  const [image, setImage] = useState(null)
  const [processing, setProcessing] = useState(false)
  const picker = useRef(null)
  const navigate = useNavigate()
  const url = !rows && !image && !manualNote && (!item || item.url) ? singleAddress(text) : null
  const type = item?.type || (image ? 'image' : rows ? 'checklist' : url ? 'link' : 'note')
  const unchanged = url === item?.url
  const draft = useDraft(unchanged ? null : url)
  const validRows = rows?.filter((row) => row.text.trim())
  const valid = rows
    ? validRows.length
    : type === 'image'
      ? image || item.asset
      : type === 'link'
        ? url
        : text.trim()
  const canConvert = !item && !image && !rows
  const suggested = canConvert && looksLikeList(text)
  const locked = busy || processing

  useEffect(() => {
    dirty.current = !!(
      image ||
      text !== initial ||
      rows !== (item?.type === 'checklist' ? item.rows : null) ||
      title !== (item?.title || '') ||
      notes !== (item?.notes || '') ||
      tags !== (item?.tags.join(', ') || '') ||
      groupId !== initialGroup
    )
  }, [dirty, image, text, initial, rows, item, title, notes, tags, groupId, initialGroup])

  async function attach(files) {
    if (locked || !files.length) return
    if (files.length !== 1) return setError('Add one image at a time.')
    if (type !== 'image' && (item || text || rows))
      return setError('Save or clear your draft before adding an image.')
    setProcessing(true)
    setError('')
    try {
      setImage(await prepareImage(files[0]))
    } catch (err) {
      setError(
        err.name === 'Error' ? err.message : 'Could not read this image. Try a different file.',
      )
    } finally {
      setProcessing(false)
    }
  }

  async function submit(e) {
    e.preventDefault()
    if (!valid || locked) return
    const group = collections.find((entry) => entry.id === groupId)
    const fields = { tags: parseTags(tags), collection_id: group?.id || null }
    if (type === 'link') {
      Object.assign(fields, { url, title: title.trim(), notes: notes.trim() })
      if (!unchanged) fields.meta = draft
    } else if (rows) fields.rows = validRows
    else {
      fields.body = text
      if (image) fields.filename = image.original.name || 'Image'
    }
    const table = type === 'link' ? 'bookmarks' : 'items'
    const saved = item
      ? await change(table, 'update', item, fields, image)
      : await change(
          table,
          'add',
          type === 'link'
            ? { ...fields, read: false }
            : { ...fields, type, id: crypto.randomUUID(), created_at: new Date().toISOString() },
          null,
          image,
        )
    if (saved) {
      close()
      if (!item) navigate(group ? base + '/collections/' + group.id : base)
    }
  }

  function paste(e) {
    if (e.clipboardData.files.length && e.target.hasAttribute('data-focus')) {
      e.preventDefault()
      attach(e.clipboardData.files)
    }
  }
  return (
    <form
      className="link-editor"
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault()
          e.currentTarget.requestSubmit()
        }
      }}
      onPaste={paste}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault()
          attach(e.dataTransfer.files)
        }
      }}
    >
      <div className="composer-body">
        <fieldset disabled={locked}>
          {type === 'image' && (
            <span className="sr-only" role="status">
              Image ready
            </span>
          )}
          <input
            hidden
            className="image-picker"
            type="file"
            ref={picker}
            accept={imageTypes.join(',')}
            aria-label="Choose image"
            onChange={(e) => {
              attach(Array.from(e.target.files))
              e.target.value = ''
            }}
          />
          {type === 'image' ? (
            <SavedImage owner={user?.id} item={item} file={image?.original} full />
          ) : rows ? (
            <ChecklistEditor {...{ rows, setRows }} />
          ) : (
            <textarea
              data-focus
              aria-label={item?.url ? 'URL' : 'Note or link'}
              rows={url ? 2 : item ? 10 : 5}
              placeholder="Write a note or paste a link…"
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                if (!e.target.value) {
                  setManualNote(false)
                  if (!item) {
                    setTitle('')
                    setNotes('')
                  }
                }
                setError('')
              }}
            />
          )}
          {url && (
            <div className="mt-4">
              <LinkPreview
                url={url}
                meta={unchanged ? item?.meta : draft}
                title={title}
                setTitle={setTitle}
              />
              {!item && (
                <button type="button" onClick={() => setManualNote(true)}>
                  Keep as note
                </button>
              )}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="link-options">
            {(type === 'image' || (canConvert && !text)) && (
              <button type="button" onClick={() => picker.current.click()}>
                <Icon name="image" />
                {type === 'image' ? 'Replace' : 'Image'}
              </button>
            )}
            {image && (
              <button
                type="button"
                onClick={() => {
                  setImage(null)
                  setError('')
                }}
              >
                {item ? 'Undo' : 'Remove'}
              </button>
            )}
            {canConvert && !url && (
              <button
                type="button"
                className={suggested ? 'suggested' : ''}
                onClick={() => {
                  setRows(checklistRows(text))
                  setError('')
                }}
              >
                <Icon name="checklist" />
                {suggested ? 'Make checklist' : 'Checklist'}
              </button>
            )}
            {rows && !item && (
              <button
                type="button"
                onClick={() => {
                  const original = checklistRows(text)
                  if (
                    rows.some(
                      (row, i) =>
                        row.text !== original[i]?.text || row.checked !== original[i]?.checked,
                    ) ||
                    rows.length !== original.length
                  ) {
                    if (!confirm('Discard checklist edits and restore the original text?')) return
                  }
                  setRows(null)
                }}
              >
                Undo checklist
              </button>
            )}
            <button type="button" aria-expanded={more} onClick={() => setMore(!more)}>
              <Icon name="more" />
              More
            </button>
          </div>
          {more && (
            <div className="link-details grid gap-3">
              {type === 'image' && (
                <label>
                  Caption
                  <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} />
                </label>
              )}
              {type === 'link' && (
                <label>
                  Note
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="What caught your eye?"
                  />
                </label>
              )}
              <label>
                Collection
                <select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                  <option value="">No collection</option>
                  {collections.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.name}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <label htmlFor="item-tags">Tags</label>
                <TagEditor {...{ links, tags, setTags }} />
              </div>
            </div>
          )}
        </fieldset>
      </div>
      <div className="save-bar">
        <button className="btn primary" disabled={!valid || locked}>
          <Icon name={item ? 'check' : 'box'} />
          {processing ? 'Preparing…' : busy ? 'Saving…' : item ? 'Save changes' : 'Save'}
        </button>
      </div>
    </form>
  )
}
