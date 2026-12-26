import { useState, useEffect } from 'react'
import Icon from '../Icon'

export default function InstallApp() {
  const [prompt, setPrompt] = useState(window.laterboxInstall)
  useEffect(() => {
    const update = () => setPrompt(window.laterboxInstall)
    window.addEventListener('laterbox:install', update)
    return () => window.removeEventListener('laterbox:install', update)
  }, [])
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return null
  return (
    <section className="mt-8">
      <h2>Install Laterbox</h2>
      <p>
        {prompt
          ? 'Open your box from your home screen.'
          : 'Choose Install app or Add to Home Screen in your browser menu when available.'}{' '}
        On supported devices, share links, text, images and PDFs directly to Laterbox.
      </p>
      {prompt && (
        <button
          className="btn primary mt-4"
          onClick={async () => {
            await prompt.prompt()
            window.laterboxInstall = null
            setPrompt(null)
          }}
        >
          <Icon name="download" />
          Install app
        </button>
      )}
    </section>
  )
}
