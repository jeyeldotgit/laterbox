import InstallApp from './InstallApp'
import { useExtension } from '../../hooks/useExtension'
import { InstallGuide } from '../onboarding/ExtensionOffer'
import BoxScene from '../onboarding/BoxScene'
import '../../styles/onboarding.css'

export default function Extension() {
  const { installed, mobile } = useExtension()
  return (
    <div className="settings-extension">
      <BoxScene step={4} choices={[]} />
      <div>
        <h2>{installed ? 'Extension installed' : 'Save with one click'}</h2>
        <p>
          {mobile
            ? 'Open these settings in Chrome or Edge on your computer to install Laterbox.'
            : 'Click the toolbar icon to save a link. Right-click selected text, an image or the page to review a new draft or screenshot.'}
        </p>
        {!mobile && !installed && <InstallGuide />}
        <InstallApp />
        <section className="mt-8">
          <h2>Quick access</h2>
          <p>
            On supported devices, press and hold or right-click the installed Laterbox icon
            to open Quick Capture or Daily Box.
          </p>
          {!mobile && (
            <p>
              In your library, press <kbd>Alt + Shift + A</kbd> to add a save or{' '}
              <kbd>Alt + Shift + B</kbd> for today’s picks.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
