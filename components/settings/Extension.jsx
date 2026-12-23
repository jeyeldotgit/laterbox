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
      </div>
    </div>
  )
}
