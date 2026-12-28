import { createRoot } from 'react-dom/client'
import App from './App'

interface InstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

declare global {
  interface Window {
    laterboxInstall?: InstallPromptEvent | null
  }

  interface WindowEventMap {
    beforeinstallprompt: InstallPromptEvent
  }
}

const root = document.getElementById('root')
if (!root) throw new Error('Missing Laterbox root element')
createRoot(root).render(<App />)

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/share-worker.js').catch(() => {
    console.warn('System sharing is unavailable. Use Add to paste or attach a file.')
  })
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  window.laterboxInstall = event
  window.dispatchEvent(new Event('laterbox:install'))
})
