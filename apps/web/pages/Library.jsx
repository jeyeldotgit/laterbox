import { useState } from 'react'
import { Link, useOutletContext, useLocation } from 'react-router'
import Icon from '../components/Icon'
import Revisit from '../components/library/Revisit'
import AskMyBox from '../components/library/AskMyBox'
import BookmarkCard from '../components/library/BookmarkCard'
import { CollectionIcon } from '../components/library/Navigation'
import { useSemanticSearch } from '../hooks/useSemanticSearch'
import { searchItems } from '../utils/items'
import { selectLinks } from '../utils/links'

export default function Library({ view }) {
  const context = useOutletContext()
  const { key } = useLocation()
  return <LibraryView key={key} view={view} {...context} />
}

function LibraryView({
  user,
  view,
  base,
  collectionId,
  collections,
  links,
  busy,
  change,
  open,
  profile,
  updateSettings,
  saving,
  markOpened,
}) {
  const shelf = profile.library_view === 'list'
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [order, setOrder] = useState(profile.sort_order)
  const groups = new Map(collections.map((group) => [group.id, group]))
  const group = groups.get(collectionId)
  const semantic = useSemanticSearch(
    profile.ai_processing && (!collectionId || group) ? user?.id : null,
    profile.ai_consent_version, query, view, collectionId, filter,
  )
  if (collectionId && !group) return <Link to={base}>Collection unavailable. Return to My Box</Link>
  const section = selectLinks(links, view, collectionId)
  const visible = searchItems(section, filter, query, order, semantic.hits)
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
    box: 'Add a link, note, checklist, file or voice memo for later.',
    favorites: 'Star a saved item to see it here.',
    archive: 'Archived items will appear here.',
    collection: 'Add something here or move a saved item into this collection.',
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
            Add
          </button>
        </div>
      </div>
      {view === 'box' && <Revisit {...{ user, links, open, busy, change, markOpened }} />}
      {section.length ? (
        <>
          <div className="tools">
            <div className="search-layout">
              <label className="search">
                <Icon name="search" />
                <input
                  type="search"
                  aria-label="Search items"
                  placeholder="Search your box"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <button
                className="layout-toggle"
                aria-label={shelf ? 'Switch to Grid' : 'Switch to Shelf'}
                title={shelf ? 'Switch to Grid' : 'Switch to Shelf'}
                disabled={saving}
                onClick={() => updateSettings({ library_view: shelf ? 'grid' : 'list' })}
              >
                <Icon name={shelf ? 'grid' : 'list'} />
              </button>
            </div>
            <label className="item-filter">
              <Icon name="box" />
              <select
                aria-label="Filter items"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="All">All ({section.length})</option>
                <option value="link">Links</option>
                <option value="note">Notes</option>
                <option value="image">Images</option>
                <option value="pdf">PDFs</option>
                <option value="voice">Voice memos</option>
                <option value="checklist">Checklists</option>
                <optgroup label="Links">
                  <option value="Unread">Unread</option>
                  <option value="Read">Read</option>
                </optgroup>
              </select>
            </label>
            <label>
              <Icon name="sort" />
              <select
                aria-label="Sort items"
                value={order}
                onChange={(event) => setOrder(event.target.value)}
              >
                <option>Newest first</option>
                <option>Oldest first</option>
                <option>Alphabetical</option>
              </select>
            </label>
          </div>
          {view === 'box' && user && profile.ai_processing && (
            <AskMyBox key={user.id + '/' + profile.ai_consent_version}
              owner={user.id} consentVersion={profile.ai_consent_version} links={links} open={open} />
          )}
          <div role="status" className="text-sm">
            {semantic.pending && 'Looking for related matches…'}
            {semantic.changed && 'A save changed during search. Showing keyword matches.'}
            {semantic.failed && 'Semantic search unavailable. Showing keyword matches.'}
          </div>
          {!semantic.pending && !visible.length && <p className="py-8 text-center">No matching items.</p>}
          <ul
            key={profile.library_view}
            className={shelf ? 'cards list-view' : 'cards living-grid'}
          >
            {visible.map(({ item, excerpt }) => (
              <BookmarkCard
                key={item.type + item.id}
                owner={user?.id}
                item={item}
                excerpt={excerpt}
                group={groups.get(item.collection_id)}
                {...{ busy, open, change, markOpened, shelf }}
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
