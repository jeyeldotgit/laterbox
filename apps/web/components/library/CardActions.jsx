import { useOutletContext } from 'react-router'
import { useEffect, useId, useRef, useState } from 'react'
import Icon from '../Icon'

export function celebrate(target) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !target.isConnected) return
  const { left, top, width, height } = target.getBoundingClientRect()
  const colors = ['#ff5a36', '#cff45e', '#ffca38', '#b9c4ff']
  for (let i = 0; i < 11; i++) {
    const angle = (i * 2 * Math.PI) / 11
    const distance = 26 + Math.random() * 30
    const bit = document.createElement('i')
    bit.className = 'card-spark'
    Object.assign(bit.style, {
      left: left + width / 2 + 'px',
      top: top + height / 2 + 'px',
      background: colors[i % colors.length],
      borderRadius: i % 2 ? '2px' : '50%',
      '--x': Math.cos(angle) * distance + 'px',
      '--y': Math.sin(angle) * distance + 'px',
    })
    document.body.append(bit)
    setTimeout(() => bit.remove(), 750)
  }
}

export default function CardActions({ item, busy, change, update, edit, shelf, open, details }) {
  const context = useOutletContext()
  const id = useId()
  const menu = useRef(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!visible) return
    const hide = () => menu.current?.hidePopover()
    window.addEventListener('scroll', hide)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('scroll', hide)
      window.removeEventListener('resize', hide)
    }
  }, [visible])
  const action = item.archived ? 'Restore' : 'Archive'
  function position(event) {
    const target = event.currentTarget
    const popup = menu.current
    if (popup.matches(':popover-open')) return
    const rect = target.getBoundingClientRect()
    popup.style.left = Math.max(8, rect.right - 184) + 'px'
    const above = rect.top > innerHeight - rect.bottom && rect.bottom + 310 > innerHeight
    popup.style.maxHeight = Math.max(0, (above ? rect.top : innerHeight - rect.bottom) - 12) + 'px'
    popup.style.top = above ? 'auto' : rect.bottom + 4 + 'px'
    popup.style.bottom = above ? innerHeight - rect.top + 4 + 'px' : 'auto'
  }
  function choose(fn) {
    menu.current.hidePopover()
    fn()
  }
  function remove() {
    if (confirm('Permanently remove this ' + item.type + '?'))
      change(item.url ? 'bookmarks' : 'items', 'delete', item)
  }
  return (
    <>
      <button
        className="card-more"
        popoverTarget={id}
        aria-label="More actions"
        title={item.reminder_at && !item.archived
          ? 'Reminder · ' + new Date(item.reminder_at).toLocaleString()
          : 'More actions'}
        onClick={position}
      >
        <Icon name="more" />
        {item.reminder_at && !item.archived && <Icon name="bell" />}
      </button>
      <div
        className="card-menu"
        id={id}
        popover="auto"
        ref={menu}
        onToggle={(e) => setVisible(e.newState === 'open')}
      >
        <button onClick={() => choose(edit)}>
          <Icon name="edit" />
          Edit {item.type === 'pdf' ? 'PDF' : item.type}
        </button>
        <button disabled={busy} onClick={() => choose(() => update({ pinned: !item.pinned }))}>
          <Icon name="pin" />
          {item.pinned ? 'Unpin' : 'Pin to top'}
        </button>
        {!item.archived && (
          <button disabled={busy} onClick={() => choose(() => open('reminder', item))}>
            <Icon name="bell" />
            {item.reminder_at ? 'Edit reminder' : 'Remind me'}
          </button>
        )}
        {context?.user && context.profile.ai_processing && !item.archived &&
          (item.url || item.type === 'checklist') && (
          <>
            <button disabled={busy} onClick={() => choose(details)}>
              <Icon name="book" />
              View details
            </button>
            <button disabled={busy} onClick={() => choose(() => open('suggestions', item))}>
              <Icon name="box" />
              Suggestions
            </button>
          </>
        )}
        {shelf && item.url && (
          <button disabled={busy} onClick={() => choose(() => update({ read: !item.read }))}>
            <Icon name="check" />
            {item.read ? 'Mark unread' : 'Mark as read'}
          </button>
        )}
        <button disabled={busy} onClick={() => choose(() => update({ archived: !item.archived }))}>
          <Icon name={item.archived ? 'restore' : 'archive'} />
          {action}
        </button>
        <button disabled={busy} onClick={() => choose(remove)}>
          <Icon name="trash" />
          Remove {item.type}
        </button>
      </div>
    </>
  )
}
