import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/bricolage-grotesque'
import '../../styles/style.css'
import './preview.css'
import Preview from './Preview'

if (import.meta.env.DEV) createRoot(document.getElementById('root')).render(<Preview />)
