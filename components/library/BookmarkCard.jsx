import Icon from '../Icon'
import LinkInfo from './LinkInfo'
import { CollectionIcon } from './Navigation'

export default function BookmarkCard({ item, group, change, open, busy, markOpened }) {
  const update = (patch) => change('bookmarks', 'update', item, patch)
  const archiveAction = item.archived ? 'Restore' : 'Archive'
  return (
    <li className="bookmark flex flex-col">
      <a
        onClick={(event) => markOpened(item, event)}
        onAuxClick={(event) => markOpened(item, event)}
        href={item.url}
        target="_blank"
        rel="noreferrer"
      >
        <LinkInfo item={item} />
      </a>
      <button
        className="favorite"
        aria-label="Favorite"
        aria-pressed={!!item.favorite}
        disabled={busy}
        onClick={() => update({ favorite: !item.favorite })}
      >
        <Icon name="star" fill={item.favorite ? '#ffd25e' : 'none'} />
      </button>
      {item.notes && (
        <p className="note">
          <Icon name="note" />
          <span className="line-clamp-3">{item.notes}</span>
        </p>
      )}
      <div className="tags flex flex-wrap gap-2">
        {group && (
          <strong className="flex items-center gap-2">
            <CollectionIcon group={group} />
            {group.name}
          </strong>
        )}
        {item.tags.map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
      </div>
      <fieldset disabled={busy} className="actions flex justify-between items-center mt-auto">
        <button onClick={() => update({ read: !item.read })}>
          <span className={item.read ? 'checked' : ''}>{item.read && <Icon name="check" />}</span>
          {item.read ? 'Mark unread' : 'Mark as read'}
        </button>
        <div className="flex">
          <button aria-label="Edit link" title="Edit link" onClick={() => open('link', item)}>
            <Icon name="edit" />
          </button>
          <button
            aria-label={archiveAction}
            title={archiveAction}
            onClick={() => update({ archived: !item.archived })}
          >
            <Icon name={item.archived ? 'restore' : 'archive'} />
          </button>
          <button
            aria-label="Remove link"
            title="Remove link"
            onClick={() => {
              if (confirm('Permanently remove this link?')) change('bookmarks', 'delete', item)
            }}
          >
            <Icon name="trash" />
          </button>
        </div>
      </fieldset>
    </li>
  )
}
