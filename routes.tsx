import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import Home from './pages/Home'
import Library from './pages/Library'
const workspace = () => import('./components/library/Workspace')

const libraryRoutes: RouteObject[] = [
  { index: true, element: <Library view="box" /> },
  { path: 'favorites', element: <Library view="favorites" /> },
  { path: 'archive', element: <Library view="archive" /> },
  { path: 'collections/:collectionId', element: <Library view="collection" /> },
]

export const router = createBrowserRouter([
  { path: '/', Component: Home },
  {
    path: '/local',
    lazy: { Component: async () => (await workspace()).LocalWorkspace },
    children: libraryRoutes,
  },
  { path: '*', element: <Navigate replace to="/" /> },
])
