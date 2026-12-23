import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useSession } from '../hooks/session'
import { prepareAttachment } from '../services/attachments'
import { sharedText } from '../utils/shares'
import '../styles/capture.css'

async function mobileDraft() {
  const cache = await caches.open('laterbox-shares')
  const response = await cache.match(location.href)
  if (Date.now() - Number(new URL(location.href).searchParams.get('time')) > 600000) {
    await cache.delete(location.href)
    throw new Error('Share expired. Share again or use Add.')
  }
  if (!response) throw new Error('Share expired. Share again or use Add.')
  const form = await response.formData()
  await cache.delete(location.href)
  const { title, text, url, file } = Object.fromEntries(form)
  if (!file) return sharedText({ title, text, url })
  const attachment = await prepareAttachment(file)
  return { attachment, text: [title !== file.name && title, text, url].filter(Boolean).join('\n') }
}

async function extensionDraft({ selection, source, image, filename, warning }) {
  if (image) {
    if (!image.startsWith('data:image/png;base64,'))
      throw new Error('Unsupported image. Use Add to attach a file.')
    const blob = await (await fetch(image)).blob()
    const attachment = await prepareAttachment(new File([blob], filename, { type: blob.type }))
    return { attachment, text: '', warning }
  }
  if (selection) return { text: selection + '\n\n' + source, note: true }
  if (source) return { text: source, warning }
  throw new Error('Couldn’t capture this page. Paste a screenshot in Add.')
}

export default function Capture() {
  const user = useSession()
  const navigate = useNavigate()
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const fail = (err) => setError(err.message || 'Open Add to paste or attach a file.')
    if (params.has('share')) {
      mobileDraft().then(setDraft, fail)
      return
    }
    if (!params.has('extension')) {
      setError('Share one image or PDF up to 10 MB, or paste your content in Add.')
      return
    }
    function receive(event) {
      clearTimeout(timer)
      extensionDraft(event.detail).then(setDraft, fail)
    }
    const timer = setTimeout(
      () => setError('The extension couldn’t connect. Retry from the original tab.'),
      15000,
    )
    window.addEventListener('laterbox:capture', receive, { once: true })
    document.documentElement.dataset.captureReady = 'true'
    return () => {
      delete document.documentElement.dataset.captureReady
      clearTimeout(timer)
      window.removeEventListener('laterbox:capture', receive)
    }
  }, [])
  function review(base) {
    navigate(base, {
      replace: true,
      state: { incoming: draft, owner: base === '/box' ? user.id : null },
    })
  }
  return (
    <main className="capture-page">
      <section>
        <img src="/box.svg" alt="Laterbox" width="54" />
        <h1>{error ? 'Try again' : draft ? 'Where to save?' : 'Opening draft…'}</h1>
        {error && <p role="alert">{error}</p>}
        {draft && (
          <>
            <p>{draft.warning || 'Review your draft before saving.'}</p>
            {user && (
              <button className="btn primary" onClick={() => review('/box')}>
                My account <small>{user.email}</small>
              </button>
            )}
            <button className="btn" onClick={() => review('/local')}>
              This device only
            </button>
          </>
        )}
        <Link to={user ? '/box' : '/local'} replace>
          {error ? 'Open My Box' : 'Cancel'}
        </Link>
      </section>
    </main>
  )
}
