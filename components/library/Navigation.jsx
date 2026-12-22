import Brand from '../Brand'
import Avatar from '../settings/Avatar'
import { NavLink } from 'react-router'
import Icon from '../Icon'

export function CollectionIcon({ group }) {
  return (
    <span className="collection-icon" style={{ background: group.color }}>
      <Icon name={group.icon} />
    </span>
  )
}

export function CollectionList({ collections, base, open, close }) {
  return (
    <>
      <div className="collection-label">
        <strong>Collections</strong>
        <button aria-label="New collection" title="New collection" onClick={() => open('collection')}>
          <Icon name="plus" />
        </button>
      </div>
      {collections.map((group) => (
        <NavLink
          key={group.id}
          title={group.name}
          onClick={close}
          to={base + '/collections/' + group.id}
        >
          <CollectionIcon group={group} />
          <span className="truncate">{group.name}</span>
        </NavLink>
      ))}
      {!collections.length && (
        <button className="new-group" onClick={() => open('collection')}>
          Create collection
        </button>
      )}
    </>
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
  close,
  collapsed,
  toggle,
  profile,
  user,
  signedIn,
  logout,
}) {
  const active = links.filter((item) => !item.archived)
  const sections = [
    ['My Box', 'box', base, active.length],
    ['Favorites', 'star', base + '/favorites', active.filter((item) => item.favorite).length],
    ['Archive', 'archive', base + '/archive', links.length - active.length],
  ]
  function entry([name, icon, path, count]) {
    return (
      <NavLink key={path} to={path} end title={name} aria-label={name}>
        <Icon name={icon} />
        <span>{name}</span>
        <small>{count}</small>
      </NavLink>
    )
  }
  return (
    <>
      <nav className="rail" aria-label="Library">
        <div className="rail-heading">
          <Brand to={base} />
          <button
            className="collapse-btn"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={toggle}
          >
            <Icon name="panel" />
          </button>
        </div>
        {sections.map(entry)}
        <CollectionList {...{ base, collections, open, close }} />
        <div className="rail-footer">
          <NavLink to={base + '/settings'} title="Profile & Settings" aria-label="Profile & Settings">
            <Icon name="settings" />
            <span>Settings</span>
          </NavLink>
          <div className="rail-identity">
            <Avatar kind={profile.avatar} photo={user?.user_metadata?.avatar_url} />
            <div className="min-w-0">
              <strong className="block truncate">
                {profile.display_name || user?.email?.split('@')[0] || 'Guest'}
              </strong>
              <small className="block truncate" title={user?.email}>
                {user?.email || 'This device only'}
              </small>
            </div>
          </div>
          <AccountAction {...{ user, signedIn, logout }} />
        </div>
      </nav>
      <nav className="dock" aria-label="Mobile library">
        {entry(sections[0])}
        {entry(sections[1])}
        <button className="add" aria-label="Add link" onClick={() => open('link')}>
          <Icon name="plus" />
        </button>
        {entry(sections[2])}
        <button onClick={() => open('groups')}>
          <Icon name="folder" />
          Collections
        </button>
      </nav>
    </>
  )
}
