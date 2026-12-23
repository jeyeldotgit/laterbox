import Avatar from '../settings/Avatar'
import { Link, NavLink, useLocation } from 'react-router'
import { useState } from 'react'
import Icon from '../Icon'
import { Box, NavArt } from './NavArt'
import '../../styles/sidebar.css'
export function CollectionIcon({ group }) {
  return (
    <span className="collection-icon" style={{ background: group.color }}>
      <Icon name={group.icon} />
    </span>
  )
}
export function AccountAction({ user, signedIn, logout }) {
  if (user)
    return (
      <button title="Log out" aria-label="Log out" onClick={() => logout()}>
        <Icon name="logout" />
        <span>Log out</span>
      </button>
    )
  const label = signedIn ? 'My account' : 'Log in'
  return (
    <NavLink to={signedIn ? '/box' : '/auth'} end title={label} aria-label={label}>
      <Icon name="person" />
      <span>{label}</span>
    </NavLink>
  )
}

export default function Navigation({
  base,
  collections,
  links,
  open,
  profile,
  user,
  signedIn,
  logout,
  collapsed,
  toggle,
  sidebar,
  setSidebarMode,
  change,
  busy,
}) {
  const { pathname } = useLocation()
  const [hover, setHover] = useState(false)
  const [tip, setTip] = useState(null)
  const peek = sidebar === 'peek'
  const compact = collapsed && !(peek && hover)
  const counts = new Map()
  let archived = 0,
    favorites = 0
  for (const item of links) {
    if (item.archived) {
      archived++
      continue
    }
    if (item.favorite) favorites++
    if (item.collection_id)
      counts.set(item.collection_id, (counts.get(item.collection_id) || 0) + 1)
  }
  const sections = [
    { id: 'box', name: 'My Box', path: base, count: links.length - archived },
    { id: 'favorites', name: 'Favorites', path: base + '/favorites', count: favorites },
    { id: 'archive', name: 'Archive', path: base + '/archive', count: archived },
  ]
  const active = sections.findIndex((s) => s.path === pathname.replace(/\/$/, ''))
  const toggleName = collapsed ? 'Expand sidebar' : 'Collapse sidebar'
  function drop(event, id) {
    event.preventDefault()
    event.currentTarget.classList.remove('over')
    const key = event.dataTransfer.getData('application/x-laterbox-card')
    const item = links.find((row) => row.type + row.id === key)
    if (!item || busy) return
    const patch =
      id === 'favorites'
        ? { favorite: true }
        : id === 'archive'
          ? { archived: true }
          : id === 'box'
            ? { archived: false, collection_id: null }
            : { collection_id: id }
    if (item.archived && id !== 'archive') patch.archived = false
    if (Object.keys(patch).some((field) => item[field] !== patch[field]))
      change(item.url ? 'bookmarks' : 'items', 'update', item, patch)
  }
  function entry(group) {
    const { id, name, path, count } = group
    function showTip(event) {
      setTip({ name, count, y: event.currentTarget.getBoundingClientRect().top + 22 })
    }
    return (
      <NavLink
        end
        key={id}
        to={path}
        className="entry"
        aria-label={name}
        data-target={id}
        onMouseEnter={showTip}
        onMouseLeave={() => setTip(null)}
        onFocus={showTip}
        onBlur={() => setTip(null)}
        onClick={() => setTip(null)}
        onDragOver={(e) => {
          if (!busy && e.dataTransfer.types.includes('application/x-laterbox-card')) {
            e.preventDefault()
            e.currentTarget.classList.add('over')
          }
        }}
        onDragLeave={(e) => e.currentTarget.classList.remove('over')}
        onDrop={(e) => drop(e, id)}
      >
        <span className="symbol">
          <NavArt {...group} />
        </span>
        <span className="words">{name}</span>
        <small key={count}>{count}</small>
      </NavLink>
    )
  }
  function mobileEntry({ id, name, path, count }) {
    return (
      <NavLink end key={id} to={path} aria-label={name}>
        <Icon name={id === 'favorites' ? 'star' : id} />
        <span>{name}</span>
        <small>{count}</small>
      </NavLink>
    )
  }
  return (
    <>
      <nav
        className={'rail' + (compact ? ' skinny' : '') + (peek && hover ? ' peeking' : '')}
        aria-label="Library"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => {
          setHover(false)
          setTip(null)
        }}
      >
        <div className="rail-identity">
          <Link to={base} aria-label="Laterbox" className="home brand inline-flex items-center">
            <Box />
            <span>Laterbox</span>
          </Link>
          <button
            className="toggle"
            title={toggleName}
            aria-label={toggleName}
            aria-expanded={!compact}
            onClick={toggle}
          >
            <Icon name="panel" />
          </button>
        </div>
        <div className="primary-nav">
          <i
            className="selection"
            style={{
              transform: 'translateY(' + Math.max(active, 0) * 54 + 'px)',
              opacity: active < 0 ? 0 : 1,
            }}
          />
          {sections.map(entry)}
        </div>
        <div className="folder-label">
          <strong>Collections</strong>
          <button
            aria-label="New collection"
            title="New collection"
            onClick={() => open('collection')}
          >
            <Icon name="plus" />
          </button>
        </div>
        <div className="folders" onScroll={() => setTip(null)}>
          {collections.map((g) =>
            entry({ ...g, path: base + '/collections/' + g.id, count: counts.get(g.id) || 0 }),
          )}
          {!collections.length && !compact && (
            <button className="new-group" onClick={() => open('collection')}>
              Create collection
            </button>
          )}
        </div>
        <button
          className="person"
          aria-label="Account and sidebar settings"
          popoverTarget="sidebar-account"
        >
          <Avatar kind={profile.avatar} photo={user?.user_metadata?.avatar_url} />
          <strong>
            {profile.display_name || user?.email?.split('@')[0] || 'Guest'}
            <small className="truncate">{user?.email || 'This device only'}</small>
          </strong>
          <Icon name="settings" />
        </button>
        <div
          className="mobile-account"
          id="sidebar-account"
          popover="auto"
          onClick={(event) => event.currentTarget.hidePopover()}
        >
          <Link to={base + '/settings'}>
            <Icon name="settings" />
            Profile &amp; Settings
          </Link>
          <button aria-pressed={peek} onClick={() => setSidebarMode(peek ? 'compact' : 'peek')}>
            <Icon name="panel" />
            Peek on hover {peek && <Icon name="check" />}
          </button>
          <AccountAction {...{ user, signedIn, logout }} />
        </div>
        {compact && tip && (
          <div className="rail-hint" style={{ top: tip.y }}>
            {tip.name} · {tip.count}
          </div>
        )}
      </nav>
      <nav className="dock" aria-label="Mobile library">
        {mobileEntry(sections[0])}
        {mobileEntry(sections[1])}
        <button className="add" aria-label="Add" onClick={() => open('link')}>
          <Icon name="plus" />
        </button>
        {mobileEntry(sections[2])}
        <button onClick={() => open('groups')}>
          <Icon name="folder" />
          Collections
        </button>
      </nav>
    </>
  )
}
