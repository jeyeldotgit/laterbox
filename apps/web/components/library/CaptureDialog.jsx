import { useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import Icon from '../Icon'
import LinkForm from './LinkForm'

const colors = ['#cff45e', '#ff5a36', '#b9c4ff', '#ffe16a', '#304af7']

function celebrate(dialog, start) {
  const mascot = dialog.querySelector('.living-box')
  const target = mascot.offsetWidth ? mascot : dialog.querySelector('.destination svg')
  const rect = target.getBoundingClientRect()
  const origin = dialog.getBoundingClientRect()
  const dx = rect.x + rect.width * 0.5 - start.x - start.width * 0.5
  const dy = rect.y + rect.height * 0.48 - start.y - start.height * 0.5
  const tile = dialog.querySelector('.capture-tile')
  tile.style.left = start.x - origin.x + 'px'
  tile.style.top = start.y - origin.y + 'px'
  tile.animate(
    [
      { transform: 'scale(.6) rotate(-12deg)', opacity: 1 },
      {
        offset: 0.55,
        transform: `translate(${dx * 0.47}px,${dy - 55}px) scale(1.12) rotate(16deg)`,
        opacity: 1,
      },
      { transform: `translate(${dx}px,${dy}px) rotate(-18deg) scale(.2)`, opacity: 0 },
    ],
    { duration: 470, easing: 'cubic-bezier(.28,.56,.42,1)' },
  )
  dialog
    .querySelector('.capture-send')
    .animate([{ scale: '.84' }, { scale: '1.1' }, { scale: '1' }], 280)
  target.animate(
    [
      { transform: 'none' },
      { transform: 'translateY(-10px) rotate(-5deg)' },
      { transform: 'translateY(7px) scale(1.09,.9)' },
      { transform: 'translateY(-5px) scale(.98,1.04) rotate(3deg)' },
      { transform: 'none' },
    ],
    { delay: 260, duration: 570, easing: 'ease-out' },
  )
  dialog.querySelectorAll('.capture-burst i').forEach((bit, i) => {
    const angle = (i / 12) * Math.PI * 1.65 - 0.32
    const distance = rect.width * 0.54 + Math.random() * 37
    const x = Math.cos(angle) * distance,
      y = -Math.sin(angle) * distance * 0.77
    bit.style.left = rect.x - origin.x + rect.width * 0.48 + 'px'
    bit.style.top = rect.y - origin.y + rect.height * 0.32 + 'px'
    bit.animate(
      [
        { transform: 'scale(.1)', opacity: 1 },
        { transform: `translate(${x}px,${y}px) rotate(140deg)`, offset: 0.6, opacity: 1 },
        { transform: `translate(${x * 1.14}px,${y + 39}px) rotate(260deg) scale(.3)`, opacity: 0 },
      ],
      { delay: 260, duration: 520 + Math.random() * 260 },
    )
  })
}

export default function CaptureDialog(props) {
  const {
    item,
    incoming,
    busy,
    close,
    collections,
    collectionId,
    defaultCollection,
    base,
    toast,
    onSaved,
  } = props
  const ref = useRef(null)
  const dirty = useRef(false)
  const drag = useRef(null)
  const navigate = useNavigate()
  const [initialGroup, setInitialGroup] = useState(
    (item ? item.collection_id : collectionId || defaultCollection) || '',
  )
  const [groupId, setGroupId] = useState(initialGroup)
  const group = collections.find((entry) => entry.id === groupId)
  const [rapid, setRapid] = useState(
    () => !item && !incoming && localStorage.getItem('laterbox-keep-adding') !== 'off',
  )
  const [flight, setFlight] = useState(null)
  const finishing = flight && !flight.repeat
  function dismiss() {
    if (!busy && !finishing && (!dirty.current || confirm('Discard unsaved changes?'))) close()
  }
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    const viewport = window.visualViewport
    function resize() {
      dialog.style.height = viewport.height + 'px'
      dialog.style.top = viewport.offsetTop + 'px'
    }
    if (viewport) {
      resize()
      viewport.addEventListener('resize', resize)
      viewport.addEventListener('scroll', resize)
    }
    return () => {
      viewport?.removeEventListener('resize', resize)
      viewport?.removeEventListener('scroll', resize)
      dialog.close()
    }
  }, [])
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!flight || flight.repeat)
      dialog.querySelector('[data-focus]')?.focus({ preventScroll: true })
    if (!flight) return
    const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches && !!dialog.animate
    if (motion) celebrate(dialog, flight.start)
    if (!flight.repeat) {
      const timer = setTimeout(
        () => {
          close()
          navigate(flight.path)
        },
        motion ? 820 : 0,
      )
      return () => clearTimeout(timer)
    }
  }, [flight])

  function saved(table, record, type) {
    if (item) return close()
    const start = ref.current.querySelector('.capture-send').getBoundingClientRect()
    onSaved({ table, saved: record, name: group?.name || 'My Box' })
    setInitialGroup(groupId)
    setFlight({
      stamp: (flight?.stamp || 0) + Number(rapid),
      type,
      start,
      repeat: rapid,
      path: group ? base + '/collections/' + group.id : base,
    })
  }

  return (
    <dialog
      ref={ref}
      className="link-dialog"
      aria-label={item ? 'Edit ' + item.type : 'Add to ' + (group?.name || 'My Box')}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss()
      }}
    >
      <div className="capture-stack">
        <img className="living-box" src="/mascot.svg#living" alt="" />
        <div className="capture-sheet">
          <div
            className="capture-head"
            onPointerDown={(e) => {
              if (e.pointerType === 'touch' && !e.target.closest('button,select')) {
                drag.current = e.clientY
                e.currentTarget.setPointerCapture(e.pointerId)
              }
            }}
            onPointerCancel={() => (drag.current = null)}
            onPointerUp={(e) => {
              if (drag.current !== null && e.clientY - drag.current > 65) dismiss()
              drag.current = null
            }}
          >
            <label className="destination">
              <Icon name="folder" fill="#ffe16a" />
              <span>{group?.name || 'My Box'}</span>
              <Icon name="down" />
              <select
                disabled={busy || !!finishing}
                aria-label="Collection"
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
              >
                <option value="">My Box</option>
                {collections.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </label>
            {!item && !incoming && (
              <button
                className="repeat-save"
                role="switch"
                aria-checked={rapid}
                disabled={busy || !!finishing}
                onClick={() => {
                  localStorage.setItem('laterbox-keep-adding', rapid ? 'off' : 'on')
                  setRapid(!rapid)
                }}
              >
                Keep adding
                <i />
              </button>
            )}
            <button
              className="capture-close"
              aria-label="Close"
              disabled={busy || !!finishing}
              onClick={dismiss}
            >
              <Icon name="close" />
            </button>
          </div>
          <LinkForm
            key={flight?.stamp || 0}
            {...props}
            busy={busy}
            finishing={!!finishing}
            {...{ initialGroup, groupId, dirty }}
            onSave={saved}
          />
        </div>
      </div>
      {flight && (
        <div className="capture-burst" aria-hidden="true">
          <span className="capture-tile">
            <Icon name={flight.type} />
          </span>
          {Array.from({ length: 13 }, (_, i) => (
            <i key={i} style={{ background: colors[i % 5] }} />
          ))}
        </div>
      )}
      {!finishing && toast}
    </dialog>
  )
}
