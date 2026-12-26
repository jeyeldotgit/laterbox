import { createBrowserRouter, Navigate, useSearchParams, type RouteObject } from 'react-router'
import { useSession } from './hooks/session'
import Home from './pages/Home'
import Library from './pages/Library'
const workspace = () => import('./components/library/Workspace')

function ExtensionDestination() {
  const user = useSession()
  const [params] = useSearchParams()
  const quickAccess = params.get('quick')
  const state = quickAccess === 'daily' || quickAccess === 'capture' ? { quickAccess } : null
  return <Navigate replace to={user ? '/box' : '/local'} state={state} />
}

const libraryRoutes: RouteObject[] = [
  { path: 'settings', lazy: { Component: async () => (await import('./pages/Settings')).default } },
  { index: true, element: <Library view="box" /> },
  { path: 'favorites', element: <Library view="favorites" /> },
  { path: 'archive', element: <Library view="archive" /> },
  { path: 'collections/:collectionId', element: <Library view="collection" /> },
]

export const router = createBrowserRouter([
  { path: '/', Component: Home },
  { path: '/onboarding', lazy: { Component: async () => (await import('./pages/Onboarding')).default } },
  { path: '/extension', Component: ExtensionDestination },
  { path: '/capture', lazy: { Component: async () => (await import('./pages/Capture')).default } },
  { path: '/auth', lazy: { Component: async () => (await import('./pages/Auth')).default } },
  { path: '/login', element: <Navigate replace to="/auth" /> },
  { path: '/signup', element: <Navigate replace to="/auth" /> },
  {
    path: '/box',
    lazy: { Component: async () => (await workspace()).AccountWorkspace },
    children: libraryRoutes,
  },
  {
    path: '/local',
    lazy: { Component: async () => (await workspace()).LocalWorkspace },
    children: libraryRoutes,
  },
  { path: '*', element: <Navigate replace to="/" /> },
])
