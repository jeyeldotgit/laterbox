import { useEffect, useRef, useState } from 'react'
import { maxBytes, recordingTypes } from '../utils/attachments'

function release(session) {
  clearInterval(session.timer)
  session.stream?.getTracks().forEach((track) => track.stop())
}

export function useRecorder(onReady, setError) {
  const current = useRef(null)
  const [status, setStatus] = useState('')
  const [elapsed, setElapsed] = useState(0)

  function discard() {
    const session = current.current
    current.current = null
    if (session) release(session)
    setStatus('')
  }
  useEffect(
    () => () => {
      const session = current.current
      current.current = null
      if (session) release(session)
    },
    [],
  )

  function stop() {
    const recorder = current.current?.recorder
    if (recorder?.state === 'recording') {
      setStatus('Finishing…')
      recorder.stop()
    }
  }

  async function start() {
    if (current.current) return
    setError('')
    const mimeType =
      window.MediaRecorder && recordingTypes.find((type) => MediaRecorder.isTypeSupported(type))
    if (!mimeType || !navigator.mediaDevices?.getUserMedia)
      return setError(
        'Recording is unavailable here. Try a supported browser over HTTPS or write a note.',
      )
    const session = {}
    current.current = session
    setStatus('Waiting for microphone…')
    setElapsed(0)
    try {
      session.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (current.current !== session) return release(session)
      const recorder = new MediaRecorder(session.stream, { mimeType })
      session.recorder = recorder
      const chunks = []
      let size = 0
      recorder.ondataavailable = ({ data }) => {
        if (current.current !== session) return
        size += data.size
        chunks.push(data)
        if (size >= maxBytes * 0.95) stop()
      }
      recorder.onerror = () => {
        if (current.current !== session) return
        discard()
        setError('Recording stopped unexpectedly. Try again.')
      }
      recorder.onstop = () => {
        if (current.current !== session) return
        const ms = Math.max(1, Math.round(performance.now() - session.started))
        discard()
        if (!size || size > maxBytes)
          return setError('No usable audio. Try a shorter recording up to 10 MB.')
        const ext = mimeType === 'audio/mp4' ? 'm4a' : mimeType.split('/')[1]
        const timestamp = new Date().toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
        const original = new File(chunks, 'Memo ' + timestamp + '.' + ext, { type: mimeType })
        onReady({ type: 'voice', original, duration_ms: ms })
      }
      session.started = performance.now()
      recorder.start(500)
      setStatus('Recording')
      session.timer = setInterval(() => setElapsed(performance.now() - session.started), 250)
    } catch {
      if (current.current !== session) return
      discard()
      setError('Microphone unavailable. Allow microphone access and retry, or type a note.')
    }
  }
  return { status, elapsed, start, stop, discard }
}
