import Icon from '../Icon'
import LinkInfo from './LinkInfo'
import { CollectionIcon } from './Navigation'

import SavedImage from './SavedImage'
import { itemTitle } from '../../utils/items'

function ItemPreview({ item, owner, edit, update, busy }) {
  const { type, rows } = item
  const list = type === 'checklist'
  const image = type === 'image'
  return (
    <div className={'item-preview ' + type + '-preview'}>
      <button className="item-open" onClick={edit}>
        {image && (
          <div className="thumbnail">
            <SavedImage {...{ item, owner }} />
          </div>
        )}
        <div className="info min-w-0">
          <span className="item-kind">
            <Icon name={type} />
            {list ? 'Checklist' : image ? 'Image' : 'Note'}
          </span>
          {list ? (
            <strong>
              {rows.filter((row) => row.checked).length} of {rows.length} done
            </strong>
          ) : (
            <>
              <h3>{itemTitle(item)}</h3>
              {!image && <p>{item.body.trim().split('\n').slice(1).join('\n')}</p>}
            </>
          )}
        </div>
      </button>
      {list && (
        <div className="card-rows">
          {rows.slice(0, 3).map((row) => (
            <label key={row.id} className="check-row">
              <input
                type="checkbox"
                checked={row.checked}
                disabled={busy}
                onChange={() =>
                  update({
                    rows: rows.map((r) => (r.id === row.id ? { ...r, checked: !r.checked } : r)),
                  })
                }
              />
              <span className="truncate">{row.text}</span>
            </label>
          ))}
          {rows.length > 3 && <button onClick={edit}>+ {rows.length - 3} more</button>}
        </div>
      )}
    </div>
  )
}

export default function BookmarkCard({ item, owner, group, change, open, busy, markOpened }) {
  const table = item.url ? 'bookmarks' : 'items'
  const edit = () => open('link', item)
  const update = (patch) => change(table, 'update', item, patch)
  const archiveAction = item.archived ? 'Restore' : 'Archive'
  return (
    <li className="bookmark flex flex-col">
      {item.url ? (
        <a
          onClick={(event) => markOpened(item, event)}
          onAuxClick={(event) => markOpened(item, event)}
          href={item.url}
          target="_blank"
          rel="noreferrer"
        >
          <LinkInfo item={item} />
        </a>
      ) : (
        <ItemPreview {...{ item, owner, edit, update, busy }} />
      )}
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
        {item.url && (
          <button onClick={() => update({ read: !item.read })}>
            <span className={item.read ? 'checked' : ''}>{item.read && <Icon name="check" />}</span>
            {item.read ? 'Mark unread' : 'Mark as read'}
          </button>
        )}
        <div className="flex ml-auto">
          <button aria-label={'Edit ' + item.type} title={'Edit ' + item.type} onClick={edit}>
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
            aria-label={'Remove ' + item.type}
            title={'Remove ' + item.type}
            onClick={() => {
              if (confirm('Permanently remove this ' + item.type + '?'))
                change(table, 'delete', item)
            }}
          >
            <Icon name="trash" />
          </button>
        </div>
      </fieldset>
    </li>
  )
}
