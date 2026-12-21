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

export default function Navigation({ base, collections, links, open, close, collapsed, toggle }) {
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
        <button
          className="collapse-btn"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={toggle}
        >
          <Icon name="panel" />
        </button>
        {sections.map(entry)}
        <CollectionList {...{ base, collections, open, close }} />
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
