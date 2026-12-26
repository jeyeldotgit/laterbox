import { createRoot } from 'react-dom/client'
import App from './App'

createRoot(document.getElementById('root')).render(<App />)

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
