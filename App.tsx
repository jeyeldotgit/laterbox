import { RouterProvider } from 'react-router/dom'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/bricolage-grotesque'
import './styles/style.css'
import { router } from './routes'

export default function App() {
  return <RouterProvider router={router} />
}
