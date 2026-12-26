import Avatar from '../settings/Avatar'
import { defaults, saveSettings } from '../../services/settings'
import { useTheme } from '../../hooks/useTheme'
import { useState, useEffect, useLayoutEffect } from 'react'
import { Link, Navigate, Outlet, useParams, useLocation, useNavigate } from 'react-router'
import { useSession } from '../../hooks/session'
import { useProfile } from '../../hooks/useProfile'
import { ExtensionReminder } from '../onboarding/ExtensionOffer'
import { useMediaText } from '../../hooks/useMediaText'
import { useLibrary } from '../../hooks/useLibrary'
import { supabase } from '../../services/supabase'
import { deviceLibrary } from '../../services/library'
import { quickAccessKey } from '../../utils/navigation'
import { pendingImports } from '../../utils/items'
import { cardFeedback, reactToSave } from './navigationMotion'
import Brand from '../Brand'
import Icon from '../Icon'
import Navigation, { AccountAction } from './Navigation'
import CaptureDialog from './CaptureDialog'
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
  const { profile, failed, setProfile } = useProfile(user)
  if (!profile && !failed) return <div className="p-10 text-center">Loading My Box…</div>
  if (failed && user)
    return (
      <div className="profile-retry">
        <img src="/box.svg" alt="" width="58" />
        <p role="alert">Couldn’t load your profile. Check your connection and try again.</p>
        <button className="btn primary" onClick={() => location.reload()}>
          Retry
        </button>
        <button onClick={() => supabase.auth.signOut({ scope: 'local' })}>Log out</button>
      </div>
    )
  if (user && profile?.onboarding_step < 5) return <Navigate replace to="/onboarding" />
  return (
    <Shell
      user={user}
      signedIn={signedIn}
      profile={{ ...defaults, ...profile }}
      setProfile={setProfile}
    />
  )
}

function Shell({ user, signedIn, profile, setProfile }) {
  useTheme(profile.theme)
  const { pathname, state } = useLocation()
  const navigate = useNavigate()
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  const inSettings = pathname.endsWith('/settings')
  const [saving, setSaving] = useState(false)
  const base = user ? '/box' : '/local'
  const library = useLibrary(user?.id)
  const { links, loading, issue, busy, change, error, setError } = library
  const { enriched, refreshMedia } = useMediaText(profile.ai_processing && user?.id, links)
  const { collectionId } = useParams()
  const [sidebar, setSidebar] = useState(
    () => localStorage.getItem('laterbox-sidebar') || 'expanded',
  )
  const collapsed = sidebar !== 'expanded'
  function setSidebarMode(mode) {
    localStorage.setItem('laterbox-sidebar', mode)
    setSidebar(mode)
  }
  function toggleSidebar() {
    setSidebarMode(collapsed ? 'expanded' : 'compact')
  }
  const [receipt, setReceipt] = useState(null)
  useLayoutEffect(() => {
    if (!receipt) return
    const timeout = setTimeout(() => setReceipt(null), 4500)
    return () => clearTimeout(timeout)
  }, [receipt])
  const toast = receipt && (
    <div className="capture-toast" role="status">
      <Icon name="check" />
      <span>Saved to {receipt.name}</span>
      {receipt.saved.id && (
        <button
          disabled={busy}
          onClick={async () => {
            if (await change(receipt.table, 'delete', receipt.saved)) setReceipt(null)
          }}
        >
          Undo
        </button>
      )}
    </div>
  )
  const [dialog, setDialog] = useState(null)
  useLayoutEffect(() => {
    if (loading) return
    if (state?.quickAccess === 'capture') {
      setDialog({ type: 'link' })
      navigate(pathname, { replace: true, state: null })
    } else if (state?.incoming) {
      if (state.owner === (user?.id || null)) setDialog({ type: 'link', incoming: state.incoming })
      else setError('Your account changed. Share again to choose a destination.')
      navigate(pathname, { replace: true, state: null })
    }
  }, [loading, state, pathname, navigate, user?.id, setError])
  useEffect(() => {
    if (loading || dialog || busy || inSettings) return
    function handleKey(event) {
      const quickAccess = quickAccessKey(event)
      if (!quickAccess || document.querySelector(':is(dialog[open], :popover-open, .shortcut-backdrop)'))
        return
      event.preventDefault()
      setError('')
      setReceipt(null)
      if (quickAccess === 'capture') setDialog({ type: 'link' })
      else navigate(base, { state: { quickAccess }, replace: pathname === base })
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [base, pathname, navigate, loading, dialog, busy, inSettings, setError])
  const [device] = useState(deviceLibrary)
  const [imported, setImported] = useState(false)
  const imports = user && !imported ? pendingImports(device.links, links) : []

  function open(type, item, shortcut) {
    setError('')
    setReceipt(null)
    setDialog({ type, item, shortcut })
  }
  function close() {
    if (receipt && dialog?.type === 'link') {
      const dest = receipt.saved.collection_id
      requestAnimationFrame(() => {
        reactToSave('box')
        reactToSave('add')
        if (dest) reactToSave(dest)
      })
    }
    setDialog(null)
    setError('')
  }
  async function logout(scope = 'local') {
    if (scope === 'global' && !confirm('Log out of Laterbox on all devices?')) return
    const { error } = await supabase.auth.signOut({ scope })
    if (error) setError(error.message)
  }

  async function updateSettings(patch, topics, createGroups) {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const updated = await saveSettings(user, patch, topics, createGroups)
      setProfile(updated)
      if (createGroups) await library.refresh()
      return true
    } catch {
      setError('Could not save settings. Please try again.')
      return false
    } finally {
      setSaving(false)
    }
  }
  function markOpened(item, event) {
    if (event.button > 1 || !profile.auto_read || item.read) return
    change('bookmarks', 'update', item, { read: true })
  }
  const defaultCollection = library.collections.find(
    (group) => group.id === profile.default_collection_id,
  )?.id
  const context = {
    ...library,
    links: enriched,
    refreshMedia,
    async change(table, operation, item, patch, attachment) {
      const feedback =
        operation === 'update' && table !== 'collections' ? cardFeedback(item, patch) : null
      const saved = await change(table, operation, item, patch, attachment)
      if (saved) feedback?.()
      return saved
    },
    base,
    open,
    close,
    collectionId,
    defaultCollection,
    profile,
    user,
    signedIn,
    logout,
    updateSettings,
    saving,
    markOpened,
  }
  return (
    <div className={'library' + (collapsed ? ' compact' : '')}>
      <header className="flex items-center justify-between">
        <Brand to={base} />
        <button aria-label="Account menu" popoverTarget="mobile-account">
          <Avatar kind={profile.avatar} photo={user?.user_metadata?.avatar_url} />
        </button>
        <nav
          id="mobile-account"
          className="mobile-account"
          aria-label="Account"
          popover="auto"
          onClick={(event) => event.currentTarget.hidePopover()}
        >
          <Link to={base + '/settings'}>
            <Icon name="settings" />
            Profile &amp; Settings
          </Link>
          <AccountAction {...{ user, signedIn, logout }} />
        </nav>
      </header>
      <div className="workspace">
        <Navigation
          {...context}
          groupsOpen={dialog?.type === 'groups'}
          sidebar={sidebar}
          setSidebarMode={setSidebarMode}
          collapsed={collapsed}
          toggle={toggleSidebar}
        />
        <main>
          {!inSettings && profile.extension_reminder && <ExtensionReminder user={user} />}
          {issue && (
            <p role="alert">
              {issue} <button onClick={library.refresh}>Retry</button>
            </p>
          )}
          {!dialog && error && <p role="alert">{error}</p>}
          {!inSettings && !loading && !issue && imports.length > 0 && (
            <div className="import-prompt mb-7 flex flex-wrap gap-4 items-center justify-between p-4 rounded-xl border-2 bg-[#cff45e]">
              <span>
                Copy {imports.length} device-only {imports.length === 1 ? 'item' : 'items'} to{' '}
                <strong className="break-all">{user.email}</strong>?
              </span>
              <button
                disabled={busy}
                className="btn dark"
                onClick={async () => {
                  if (await change('bookmarks', 'import', imports, device.collections))
                    setImported(true)
                }}
              >
                Import items
              </button>
            </div>
          )}
          {loading ? <p>Loading your box…</p> : <Outlet context={context} />}
        </main>
      </div>
      {dialog?.type === 'link' ? (
        <CaptureDialog {...context} {...dialog} toast={toast} onSaved={setReceipt} />
      ) : dialog ? (
        <LibraryDialog key={dialog.type} {...context} {...dialog} />
      ) : (
        toast
      )}
    </div>
  )
}
