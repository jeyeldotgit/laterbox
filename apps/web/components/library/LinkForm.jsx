import { singleAddress, looksLikeList, checklistRows } from '../../utils/items'
import { prepareAttachment } from '../../services/attachments'
import { attachmentTypes, imageTypes, formats, duration } from '../../utils/attachments'
import { useRecorder } from '../../hooks/useRecorder'
import AttachmentPreview from './AttachmentPreview'
import SavedImage from './SavedImage'
import ChecklistEditor from './ChecklistEditor'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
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
        autoFocus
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
  incoming,
  shortcut,
  initialGroup,
  groupId,
  collections,
  links,
  change,
  onSave,
  busy,
  finishing,
  error,
  setError,
  dirty,
  user,
}) {
  const initial = item?.url || item?.body || incoming?.text || ''
  const [text, setText] = useState(initial)
  const [title, setTitle] = useState(item?.title || incoming?.title || '')
  const [notes, setNotes] = useState(item?.notes || incoming?.notes || '')
  const [tags, setTags] = useState(item?.tags.join(', ') || '')
  const [showTags, setShowTags] = useState(false)
  const [initialRows] = useState(() =>
    item?.type === 'checklist' ? item.rows : shortcut === 'checklist' ? checklistRows('') : null,
  )
  const [rows, setRows] = useState(initialRows)
  const [manualNote, setManualNote] = useState(!!incoming?.note || shortcut === 'note')
  const [attachment, setAttachment] = useState(incoming?.attachment || null)
  const [draftId] = useState(() => crypto.randomUUID())
  const recorder = useRecorder(setAttachment, setError)
  const [pickerOpen, setPickerOpen] = useState(shortcut === 'attach')
  const [processing, setProcessing] = useState(false)
  const picker = useRef(null)
  const editor = useRef(null)
  const url =
    !rows && !attachment && !manualNote && (!item || item.url) ? singleAddress(text) : null
  const type = item?.type || attachment?.type || (rows ? 'checklist' : url ? 'link' : 'note')
  const hasFile = ['image', 'pdf', 'voice'].includes(type)
  const unchanged = url === item?.url
  const draft = useDraft(unchanged ? null : url)
  const validRows = rows?.filter((row) => row.text.trim())
  const valid = rows
    ? validRows.length
    : hasFile
      ? attachment || item.asset
      : type === 'link'
        ? url
        : text.trim()
  const canConvert = !item && !attachment && !rows
  const suggested = canConvert && looksLikeList(text)
  const locked = busy || processing || finishing
  const recording = !!recorder.status

  useLayoutEffect(() => {
    if (CSS.supports('field-sizing', 'content')) return
    for (const field of editor.current.querySelectorAll('textarea')) {
      field.style.height = 'auto'
      field.style.height = field.scrollHeight + 'px'
    }
  }, [text, notes, attachment, rows, recording, pickerOpen, showTags, manualNote])

  useEffect(() => {
    dirty.current = !!(
      incoming ||
      recording ||
      attachment ||
      text !== initial ||
      rows !== initialRows ||
      title !== (item?.title || incoming?.title || '') ||
      notes !== (item?.notes || incoming?.notes || '') ||
      tags !== (item?.tags.join(', ') || '') ||
      groupId !== initialGroup
    )
  }, [
    dirty,
    initialRows,
    incoming,
    recording,
    attachment,
    text,
    initial,
    rows,
    item,
    title,
    notes,
    tags,
    groupId,
    initialGroup,
  ])

  async function attach(files) {
    if (locked || recording || !files.length) return
    if (files.length !== 1) return setError('Add one file at a time.')
    if (!hasFile && (item || text || rows))
      return setError('Save or clear your draft before attaching a file.')
    setProcessing(true)
    setError('')
    try {
      const next = await prepareAttachment(files[0])
      if ((item && next.type !== item.type) || type === 'voice')
        return setError('Add a different file type as a new item.')
      setAttachment(next)
      setPickerOpen(false)
    } catch (err) {
      setError(
        err.name === 'Error' ? err.message : 'Could not read this file. Try a different file.',
      )
    } finally {
      setProcessing(false)
    }
  }

  async function submit(e) {
    e.preventDefault()
    if (!valid || locked || recording) return
    const group = collections.find((entry) => entry.id === groupId)
    const fields = { tags: parseTags(tags), collection_id: group?.id || null }
    if (type === 'link') {
      Object.assign(fields, { url, title: title.trim(), notes: notes.trim() })
      if (!unchanged) fields.meta = draft
    } else if (rows) fields.rows = validRows
    else {
      fields.body = text
      if (attachment) {
        fields.filename = attachment.original.name || 'Image'
        if (type !== 'image') fields.size_bytes = attachment.original.size
        if (type === 'voice') fields.duration_ms = attachment.duration_ms
      }
    }
    const table = type === 'link' ? 'bookmarks' : 'items'
    const saved = item
      ? await change(table, 'update', item, fields, attachment)
      : await change(
          table,
          'add',
          type === 'link'
            ? { ...fields, read: false }
            : { ...fields, type, id: draftId, created_at: new Date().toISOString() },
          null,
          attachment,
        )
    if (saved) onSave(table, saved, type)
  }

  function toggleChecklist() {
    if (!rows) {
      setPickerOpen(false)
      setRows(checklistRows(text))
      setError('')
      return
    }
    const original = checklistRows(text)
    const changed =
      rows.length !== original.length ||
      rows.some((row, i) => row.text !== original[i].text || row.checked !== original[i].checked)
    if (!changed || confirm('Discard checklist edits and restore the original text?')) setRows(null)
  }

  function paste(e) {
    if (e.clipboardData.files.length && e.target.hasAttribute('data-focus')) {
      e.preventDefault()
      attach(e.clipboardData.files)
    }
  }
  return (
    <form
      ref={editor}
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
          {incoming && (
            <p className="capture-destination">
              Saving to {user ? user.email || 'your account' : 'this device only'}
            </p>
          )}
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
            accept={(item?.type === 'image'
              ? imageTypes
              : item?.type === 'pdf'
                ? ['application/pdf']
                : attachmentTypes
            ).join(',')}
            aria-label="Choose attachment"
            onChange={(e) => {
              attach(Array.from(e.target.files))
              e.target.value = ''
            }}
          />
          {type === 'image' ? (
            <SavedImage owner={user?.id} item={item} file={attachment?.original} full />
          ) : hasFile ? (
            <AttachmentPreview {...{ item, attachment }} owner={user?.id} />
          ) : recording ? (
            <div className="attachment-preview">
              <strong role="status">
                <Icon name="voice" />
                {recorder.status}
              </strong>
              {recorder.status === 'Recording' && (
                <>
                  <div className="memo-time">
                    {duration(recorder.elapsed)}
                    <span aria-hidden="true">
                      {Array.from({ length: 26 }, (_, i) => (
                        <i
                          key={i}
                          style={{
                            animationDelay: -i * 0.17 + 's',
                            height: 7 + Math.abs(Math.sin(i * 3.7)) * 18,
                          }}
                        />
                      ))}
                    </span>
                  </div>
                  <button type="button" onClick={recorder.stop}>
                    Stop recording
                  </button>
                </>
              )}
              <button type="button" onClick={recorder.discard}>
                Discard
              </button>
            </div>
          ) : rows ? (
            <ChecklistEditor {...{ rows, setRows }} />
          ) : (
            <textarea
              data-focus
              aria-label={item?.url ? 'URL' : 'Note or link'}
              rows={1}
              className={url || pickerOpen || showTags ? 'quick-text short' : 'quick-text'}
              placeholder="Something worth keeping?"
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setPickerOpen(false)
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

          {suggested && (
            <button type="button" className="suggested" onClick={toggleChecklist}>
              <Icon name="checklist" />
              Make checklist
            </button>
          )}
          {attachment && (
            <button
              type="button"
              onClick={() => {
                if (!item && type === 'voice') setText('')
                setAttachment(null)
                setPickerOpen(false)
                setError('')
              }}
            >
              {item ? 'Undo' : type === 'voice' ? 'Discard' : 'Remove'}
            </button>
          )}
          {hasFile && (
            <textarea
              rows={1}
              aria-label={type === 'voice' ? 'Memo title' : 'Caption'}
              placeholder={type === 'voice' ? 'Memo title' : 'Add a caption…'}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          )}
          {url && (
            <textarea
              rows={1}
              aria-label="Note"
              placeholder="What caught your eye?"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          )}
          {!recording && pickerOpen && (hasFile || !text.trim()) && !rows && (
            <div className="attachment-picker">
              <span>
                {item
                  ? type === 'pdf'
                    ? 'PDF · 10 MB max'
                    : 'JPEG, PNG or WebP · 10 MB max'
                  : formats}
              </span>
              <button autoFocus type="button" onClick={() => picker.current.click()}>
                Choose file
              </button>
            </div>
          )}

          {showTags && !recording && <TagEditor {...{ links, tags, setTags }} />}
          {(processing || busy) && (
            <p className="sr-only" role="status">
              {processing ? 'Preparing…' : 'Saving…'}
            </p>
          )}
        </fieldset>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="save-bar">
        <Tool
          name="attach"
          label={hasFile ? 'Replace' : 'Attach'}
          active={pickerOpen}
          disabled={
            locked || recording || !(type === 'image' || type === 'pdf' || (canConvert && !text))
          }
          action={() => {
            setPickerOpen(!pickerOpen)
            setShowTags(false)
          }}
        />
        <Tool
          name="checklist"
          label={rows ? 'Undo checklist' : 'Checklist'}
          active={!!rows}
          disabled={locked || recording || !!item || !!attachment || !!url}
          action={toggleChecklist}
        />
        <Tool
          name="voice"
          label="Record voice memo"
          active={recording}
          disabled={locked || recording || !canConvert || !!text}
          action={() => {
            setPickerOpen(false)
            recorder.start()
          }}
        />
        <Tool
          name="tag"
          label="Add tags"
          active={showTags}
          marked={!!tags}
          disabled={locked || recording}
          action={() => {
            setPickerOpen(false)
            setShowTags(!showTags)
          }}
        />
        <span className="save-hint">
          {valid && !recording ? (/Mac/.test(navigator.platform) ? '⌘ ↵' : 'Ctrl ↵') : null}
        </span>
        <button
          className="capture-send"
          aria-label={item ? 'Save changes' : 'Save'}
          title={item ? 'Save changes' : 'Save'}
          disabled={!valid || locked || recording}
        >
          {busy || processing ? '…' : <Icon name={item || finishing ? 'check' : 'send'} />}
        </button>
      </div>
    </form>
  )
}

function Tool({ name, label, active, disabled, action, marked }) {
  return (
    <button
      type="button"
      className={'capture-tool' + (marked ? ' marked' : '')}
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={action}
    >
      <Icon name={name} />
    </button>
  )
}
