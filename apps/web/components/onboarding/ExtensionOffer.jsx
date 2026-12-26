import { useState } from 'react'
import { useExtension } from '../../hooks/useExtension'
import { dismissReminder } from '../../services/onboarding'
import extensionZip from '../../extension/laterbox.zip?url'
import '../../styles/extension-offer.css'

export function InstallGuide({ finish }) {
  const [open, setOpen] = useState(false)
  if (!open)
    return (
      <button type="button" className="btn primary" onClick={() => setOpen(true)}>
        Install extension
      </button>
    )
  return (
    <>
      <div className="install-guide">
        <ol>
          <li>
            <a href={extensionZip} download="laterbox.zip">
              Download Laterbox
            </a>{' '}
            and unzip the folder.
          </li>
          <li>
            Open{' '}
            <code>
              {navigator.userAgent.includes('Edg/') ? 'edge://extensions' : 'chrome://extensions'}
            </code>{' '}
            and turn on <b>Developer mode</b>.
          </li>
          <li>
            Choose <b>Load unpacked</b>, select the unzipped folder, then pin Laterbox.
          </li>
        </ol>
        <p>Refresh this page to check the installation.</p>
      </div>
      {finish && (
        <button className="btn primary" onClick={() => finish({})}>
          Continue
        </button>
      )}
    </>
  )
}

export function ExtensionStep({ finish }) {
  const { installed, mobile } = useExtension()
  if (installed)
    return (
      <>
        <h1>
          Already <b>installed!</b>
        </h1>
        <p>Click the Laterbox icon in your toolbar to save the page you’re on.</p>
        <button className="btn primary" onClick={() => finish({})}>
          Continue
        </button>
      </>
    )
  return (
    <>
      <h1>
        One click.
        <br />
        <b>Saved for later.</b>
      </h1>
      {mobile ? (
        <>
          <p>
            On your computer, save the current tab straight to My Box with the Laterbox extension for
            Chrome and Edge.
          </p>
          <button className="btn primary" onClick={() => finish({ remind: true })}>
            Got it
          </button>
        </>
      ) : (
        <>
          <p>
            Save the current tab and add tags without leaving the page. Available for Chrome and Edge.
          </p>
          <InstallGuide finish={finish} />
          <button className="pass" onClick={() => finish({})}>
            Maybe later
          </button>
        </>
      )}
    </>
  )
}

export function ExtensionReminder({ user }) {
  const { installed, mobile } = useExtension()
  const [dismissed, setDismissed] = useState(false)
  const [failed, setFailed] = useState(false)
  if (installed || mobile || dismissed) return null
  async function dismiss() {
    try {
      await dismissReminder(user)
      setDismissed(true)
    } catch {
      setFailed(true)
    }
  }
  return (
    <aside className="extension-reminder">
      <strong>Save tabs in one click with Laterbox for Chrome and Edge.</strong>
      <InstallGuide />
      <button onClick={dismiss}>Dismiss</button>
      {failed && <p role="alert">Couldn’t dismiss the reminder. Try again.</p>}
    </aside>
  )
}
