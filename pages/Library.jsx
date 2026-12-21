import { useState } from 'react'
import { Link, useOutletContext, useLocation } from 'react-router'
import Icon from '../components/Icon'
import BookmarkCard from '../components/library/BookmarkCard'
import { CollectionIcon } from '../components/library/Navigation'
import { selectLinks } from '../utils/links'

export default function Library({ view }) {
  const context = useOutletContext()
  const { key } = useLocation()
  return <LibraryView key={key} view={view} {...context} />
}

function LibraryView({
  view,
  base,
  collectionId,
  collections,
  links,
  busy,
  change,
  open,
  profile,
  markOpened,
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [order, setOrder] = useState(profile.sort_order)
  const groups = new Map(collections.map((group) => [group.id, group]))
  const group = groups.get(collectionId)
  if (collectionId && !group) return <Link to={base}>Collection unavailable. Return to My Box</Link>
  const section = selectLinks(links, view, collectionId)
  const visible = section.filter(
    (item) =>
      (filter === 'All' || item.read === (filter === 'Read')) &&
      [item.url, item.title, item.notes, item.meta?.title, item.meta?.description, ...item.tags]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  if (order === 'Oldest first') visible.reverse()
  if (order === 'Alphabetical') {
    const title = (item) => item.title || item.meta?.title || new URL(item.url).hostname
    visible.sort((a, b) =>
      title(a).localeCompare(title(b), undefined, { sensitivity: 'base', numeric: true }),
    )
  }
  const titles = {
    box: (
      <>
        My <b>Box</b>
      </>
    ),
    favorites: 'Favorites',
    archive: 'Archive',
    collection: group?.name,
  }
  const hints = {
    box: 'Add a link to save something for later.',
    favorites: 'Star a saved link to see it here.',
    archive: 'Archived links will appear here.',
    collection: 'Add a link or move one here with Edit link.',
  }

  return (
    <>
      <div className="box-heading">
        <h1>
          {group && <CollectionIcon group={group} />}
          <div>{titles[view]}</div>
          {group ? (
            <button
              title="Edit collection"
              aria-label="Edit collection"
              onClick={() => open('collection', group)}
            >
              <Icon name="edit" />
            </button>
          ) : (
            <svg className="rays" viewBox="0 0 40 46" aria-hidden="true">
              <path
                d="m12 19 10-16M21 27l16-9M23 39l13 2"
                stroke="#ff5a36"
                strokeWidth="6"
                strokeLinecap="round"
              />
            </svg>
          )}
        </h1>
        <div className="flex gap-4">
          <button className="btn surprise" onClick={() => open('surprise')}>
            <Icon name="dice" />
            Surprise Me
          </button>
          <button className="btn primary desktop-add" onClick={() => open('link')}>
            <Icon name="plus" />
            Add link
          </button>
        </div>
      </div>
      {section.length ? (
        <>
          <div className="tools">
            <label className="search">
              <Icon name="search" />
              <input
                type="search"
                aria-label="Search links"
                placeholder="Search links, tags or notes"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <div className="flex gap-2">
              {['All', 'Unread', 'Read'].map((name) => (
                <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>
                  {name}
                  {name === 'All' && ' (' + section.length + ')'}
                </button>
              ))}
            </div>
            <label>
              <Icon name="sort" />
              <select
                aria-label="Sort links"
                value={order}
                onChange={(event) => setOrder(event.target.value)}
              >
                <option>Newest first</option>
                <option>Oldest first</option>
                <option>Alphabetical</option>
              </select>
            </label>
          </div>
          {!visible.length && <p className="py-8 text-center">No matching links.</p>}
          <ul className={profile.library_view === 'list' ? 'cards list-view' : 'cards'}>
            {visible.map((item) => (
              <BookmarkCard
                key={item.url}
                item={item}
                group={groups.get(item.collection_id)}
                {...{ busy, open, change, markOpened }}
              />
            ))}
          </ul>
        </>
      ) : (
        <section className="empty text-center">
          <img src="/mascot.svg" alt="" className="mx-auto" />
          <h2>{view === 'box' ? 'Your box is empty' : 'Nothing here yet'}</h2>
          <p>{hints[view]}</p>
        </section>
      )}
    </>
  )
}
