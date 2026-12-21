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
            : 'Click the Laterbox icon in your toolbar to save the current tab. Add tags or choose a collection right there.'}
        </p>
        {!mobile && !installed && <InstallGuide />}
      </div>
    </div>
  )
}
