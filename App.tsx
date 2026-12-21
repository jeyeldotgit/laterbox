import { useEffect, useState } from 'react'
import { RouterProvider } from 'react-router/dom'
import type { User } from '@supabase/supabase-js'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/bricolage-grotesque'
import './styles/style.css'
import { SessionContext } from './hooks/session'
import { supabase } from './services/supabase'
import { router } from './routes'

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(supabase ? undefined : null)
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_, session) => setUser(session?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  if (user === undefined)
    return (
      <div className="text-center py-20">
        <img className="mx-auto w-12" src="/box.svg" alt="Loading Laterbox" />
      </div>
    )
  return (
    <SessionContext.Provider value={user}>
      <RouterProvider router={router} />
    </SessionContext.Provider>
  )
}
