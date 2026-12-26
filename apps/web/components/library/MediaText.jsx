import { useState } from 'react'
import { correctMedia } from '../../services/ai-media'

export default function MediaText({ item, owner, refreshMedia }) {
  const { media, type } = item
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const text = media.correctedText ?? media.text
  const voice = type === 'voice'

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (await correctMedia(owner, item, draft.trim())) {
        setDraft(null)
        refreshMedia()
      } else {
        setError('This save has changed. Reopen it before correcting the text.')
      }
    } catch {
      setError('Couldn’t save this correction. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="mt-5 grid gap-2 border-t pt-4">
      <strong>{voice ? 'Transcript' : 'Text in this image'}</strong>
      {media.state === 'failed' ? (
        <p>Couldn’t extract text. You can still open the original.</p>
      ) : media.state !== 'succeeded' ? (
        <p role="status">{voice ? 'Transcribing…' : 'Reading the image…'}</p>
      ) : draft === null ? (
        <>
          <p>{text || (voice ? 'No speech detected.' : 'No readable text detected.')}</p>
          <button className="justify-self-start underline" onClick={() => setDraft(text)}>
            {text ? 'Correct text' : 'Add text'}
          </button>
        </>
      ) : (
        <form onSubmit={save} className="grid gap-3">
          <textarea
            aria-label="Extracted text"
            rows={5}
            maxLength={100000}
            className="w-full rounded-lg border p-3"
            disabled={saving}
            value={draft}
            onChange={e => setDraft(e.target.value)}
          />
          {error && <p role="alert">{error}</p>}
          <div className="flex gap-4">
            <button className="btn dark" disabled={saving || draft.trim() === text}>Save correction</button>
            <button type="button" disabled={saving} onClick={() => { setDraft(null); setError('') }}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
