import { useEffect, useRef } from 'react'
import { itemTitle } from '../../utils/items'
import Icon from '../Icon'
import SavedImage from './SavedImage'
import AttachmentPreview from './AttachmentPreview'

export default function CardReader({ item, owner, edit, close, initialPage, file }) {
  const ref = useRef(null)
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
      {item.type === 'pdf' && (
        <AttachmentPreview
          attachment={{ original: file }}
          item={item}
          owner={owner}
          initialPage={initialPage}
        />
      )}
      {item.body && <p>{item.body.trim().split('\n').slice(1).join('\n')}</p>}
    </dialog>
  )
}
