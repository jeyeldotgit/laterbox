import { useEffect, useRef, useState } from 'react'
import { useOutletContext } from 'react-router'
import RelatedSaves from './RelatedSaves'
import { resolveHit } from '../../utils/ai/sources'
import MediaText from './MediaText'
import OrganizationSuggestions from './OrganizationSuggestions'
import { itemTitle } from '../../utils/items'
import Icon from '../Icon'
import SavedImage from './SavedImage'
import AttachmentPreview from './AttachmentPreview'

export default function CardReader({ item, owner, edit, close, initialPage, file }) {
  const { links, profile, open } = useOutletContext()
  const [history, setHistory] = useState([])
  const target = history.at(-1)
  const selected = target && profile.ai_processing && resolveHit(links, target)
  function back() {
    setHistory(previous => previous.slice(0, -1))
  }
  useEffect(() => {
    if (target && !selected) setHistory([])
  }, [target, selected])

  return (
    <ReaderPage
      key={selected ? target.ref.table + '/' + target.ref.id : 'initial'}
      item={selected || item} owner={owner} close={close}
      initialPage={selected ? 1 : initialPage} file={selected ? undefined : file}
      edit={selected ? () => open('link', selected) : edit}
      back={selected ? back : null}
      onOpen={hit => setHistory(previous => [...previous.slice(-15), hit])}
    />
  )
}

function ReaderPage({ item, owner, edit, close, initialPage, file, back, onOpen }) {
  const ref = useRef(null)
  const { profile, links, refreshMedia } = useOutletContext()
  const current = owner && profile.ai_processing && !item.archived
    ? links.find(row => row.id === item.id && !row.archived && row.type === item.type && row.asset === item.asset)
    : null
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="card-reader"
      aria-label={itemTitle(item)}
      onCancel={close}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return
        const r = e.currentTarget.getBoundingClientRect()
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          close()
      }}
    >
      <div className="reader-controls">
        {back && <button onClick={back}><Icon name="prev" /> Back</button>}
        <button
          onClick={() => {
            close()
            edit()
          }}
        >
          <Icon name="edit" />
          Edit {item.type === 'pdf' ? 'PDF' : item.type}
        </button>
        <button aria-label="Close" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      {item.type === 'image' && <SavedImage item={item} owner={owner} full />}
      <h2>{itemTitle(item)}</h2>
      {item.url && (
        <>
          <a href={item.url} target="_blank" rel="noreferrer" className="underline">{item.url}</a>
          {item.meta?.description && <p>{item.meta.description}</p>}
          {item.notes && <p>{item.notes}</p>}
        </>
      )}
      {item.type === 'checklist' && (
        <ul>{item.rows.map(row => <li key={row.id}>{row.checked ? '☑' : '☐'} {row.text}</li>)}</ul>
      )}
      {(item.type === 'pdf' || item.type === 'voice') && (
        <AttachmentPreview
          attachment={{ original: file }}
          item={item}
          owner={owner}
          initialPage={initialPage}
        />
      )}
      {item.body && <p>{item.body.trim().split('\n').slice(1).join('\n')}</p>}
      {current?.media && (
        <MediaText key={current.media.revision} item={current} owner={owner} refreshMedia={refreshMedia} />
      )}
      {item.tags?.length > 0 && <p className="mt-3 text-sm">{item.tags.map(tag => '#' + tag).join(' ')}</p>}
      {current && <OrganizationSuggestions item={current} owner={owner} />}
      {current && <RelatedSaves item={current} {...{ owner, profile, links, onOpen }} />}
    </dialog>
  )
}
