import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/bricolage-grotesque'
import '../../styles/style.css'
import './preview.css'
import Preview from './Preview'

if (import.meta.env.DEV) {
  const root = document.getElementById('root')
  if (!root) throw new Error('Missing Phase 4 preview root element')
  createRoot(root).render(<Preview />)
}
