import { useState } from 'react'
import { Link, Navigate, Outlet, useParams } from 'react-router'
import { useSession } from '../../hooks/session'
import { useProfile } from '../../hooks/useProfile'
import { ExtensionReminder } from '../onboarding/ExtensionOffer'
import { useLibrary } from '../../hooks/useLibrary'
import { supabase } from '../../services/supabase'
import { deviceLibrary } from '../../services/library'
import Brand from '../Brand'
import Navigation from './Navigation'
import LibraryDialog from './LibraryDialog'
import '../../styles/library.css'

export function AccountWorkspace() {
  return <Workspace local={false} />
}

export function LocalWorkspace() {
  return <Workspace local />
}

function Workspace({ local }) {
  const account = useSession()
  if (!local && !account) return <Navigate replace to="/auth" />
  const user = local ? null : account
  return <ProfileGate key={user?.id || 'local'} user={user} signedIn={!!account} />
}

function ProfileGate({ user, signedIn }) {
  const { profile, failed } = useProfile(user)
  if (!profile && !failed) return <div className="p-10 text-center">Loading My Box…</div>
  if (user && profile?.onboarding_step < 5) return <Navigate replace to="/onboarding" />
  return <Shell user={user} signedIn={signedIn} profile={profile} />
}

function Shell({ user, signedIn, profile }) {
  const base = user ? '/box' : '/local'
  const library = useLibrary(user?.id)
  const { links, loading, issue, busy, change, error, setError } = library
  const { collectionId } = useParams()
  const [collapsed, setCollapsed] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [device] = useState(deviceLibrary)
  const [imported, setImported] = useState(false)
  const imports =
    user && !imported ? device.links.filter((item) => !links.some((link) => link.url === item.url)) : []

  function open(type, item) {
    setError('')
    setDialog({ type, item })
  }
  function close() {
    setDialog(null)
    setError('')
  }
  async function logout() {
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) setError(error.message)
  }

  const context = { ...library, base, open, close, collectionId }
  return (
    <div className={'library' + (collapsed ? ' compact' : '')}>
      <header className="flex items-center justify-between">
        <Brand />
        {user ? (
          <div className="flex gap-4 items-center">
            <span className="hidden md:block truncate max-w-72">{user.email}</span>
            <button className="btn dark" onClick={logout}>
              Log out
            </button>
          </div>
        ) : (
          <Link to={signedIn ? '/box' : '/auth'} className="btn dark">
            {signedIn ? 'My account' : 'Log in'}
          </Link>
        )}
      </header>
      <div className="workspace">
        <Navigation {...context} collapsed={collapsed} toggle={() => setCollapsed(!collapsed)} />
        <main>
          {profile?.extension_reminder && <ExtensionReminder user={user} />}
          {issue && (
            <p role="alert">
              {issue} <button onClick={library.refresh}>Retry</button>
            </p>
          )}
          {!dialog && error && <p role="alert">{error}</p>}
          {!loading && !issue && imports.length > 0 && (
            <div className="mb-7 flex flex-wrap gap-4 items-center justify-between p-4 rounded-xl border-2 bg-[#cff45e]">
              <span>
                Copy {imports.length} device-only {imports.length === 1 ? 'link' : 'links'} to{' '}
                <strong className="break-all">{user.email}</strong>?
              </span>
              <button
                disabled={busy}
                className="btn dark"
                onClick={async () => {
                  if (await change('bookmarks', 'import', imports, device.collections)) setImported(true)
                }}
              >
                Import links
              </button>
            </div>
          )}
          {loading ? <p>Loading your box…</p> : <Outlet context={context} />}
          <p className="text-center py-10 text-sm break-all">
            {user ? 'Signed in as ' + user.email : 'Saved in this browser on this device.'}
          </p>
        </main>
      </div>
      {dialog && <LibraryDialog key={dialog.type} {...context} {...dialog} />}
    </div>
  )
}
