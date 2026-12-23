import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import Icon from '../Icon'
import { Box, NavArt } from './NavArt'
import '../../styles/living-pocket.css'

const shortcuts = [
  ['note', 'Note'],
  ['checklist', 'Checklist'],
  ['attach', 'File'],
]

function CaptureButton({ open, expanded, setExpanded, menu }) {
  const timer = useRef()
  const held = useRef(false)
  function cancel() {
    clearTimeout(timer.current)
  }
  useEffect(() => () => cancel(), [])
  useEffect(() => {
    if (!expanded) return
    function dismiss(e) {
      if (e.key === 'Escape') setExpanded(false)
    }
    const desktop = matchMedia('(min-width:901px)')
    function reset() {
      setExpanded(false)
    }
    desktop.addEventListener('change', reset)
    window.addEventListener('keydown', dismiss)
    return () => {
      desktop.removeEventListener('change', reset)
      window.removeEventListener('keydown', dismiss)
    }
  }, [expanded])
  function show() {
    cancel()
    held.current = true
    setExpanded(true)
  }
  return (
    <button
      className={'add-box' + (expanded ? ' raised' : '')}
      aria-label="Add"
      aria-expanded={expanded}
      title="Add · Hold for shortcuts"
      data-target="add"
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return
        held.current = false
        e.currentTarget.setPointerCapture(e.pointerId)
        timer.current = setTimeout(show, 430)
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onContextMenu={(e) => {
        e.preventDefault()
        show()
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp') {
          e.preventDefault()
          setExpanded(true)
          requestAnimationFrame(() => menu.current?.querySelector('button')?.focus())
        }
      }}
      onClick={(event) => {
        if (held.current && event.detail) {
          held.current = false
          return
        }
        if (expanded) setExpanded(false)
        else open('link')
      }}
    >
      <span className="toy symbol">
        <Box />
        <b>
          <Icon name="plus" />
        </b>
      </span>
    </button>
  )
}

export default function LivingPocket({ sections, open, active, groupsOpen }) {
  const menu = useRef()
  const [expanded, setExpanded] = useState(false)
  const dock = useRef()
  const previous = useRef()
  const [place, move] = useState({})
  const selected = groupsOpen ? 3 : active
  useLayoutEffect(() => {
    const el = dock.current
    function measure() {
      const tab = el.querySelector('[aria-current]')
      move(
        tab
          ? { width: tab.offsetWidth, transform: 'translateX(' + tab.offsetLeft + 'px)' }
          : { opacity: 0 },
      )
    }
    const icons = [...el.querySelectorAll('.art')]
    const offsets = icons.map((icon) => icon.offsetLeft + icon.parentNode.offsetLeft)
    if (
      previous.current &&
      el.offsetWidth &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      icons.forEach((icon, i) => {
        const distance = previous.current[i] - offsets[i]
        if (distance)
          icon.animate([{ translate: distance + 'px' }, { translate: '0px' }], {
            duration: 340,
            easing: 'cubic-bezier(.22,1.22,.36,1)',
          })
      })
    }
    previous.current = offsets
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    measure()
    return () => observer.disconnect()
  }, [selected])

  function tab(i) {
    const { id, path, name } = sections[i] || { id: 'folders', name: 'Collections' }
    const Control = path ? Link : 'button'
    return (
      <Control
        data-target={id}
        className="tab"
        onClickCapture={() => setExpanded(false)}
        aria-label={name}
        aria-current={i === selected ? 'page' : undefined}
        {...(path ? { to: path } : { onClick: () => open('groups'), 'aria-expanded': groupsOpen })}
      >
        <span className="art symbol">
          {i === 0 ? (
            <Icon name="box" fill="#ffad8b" />
          ) : (
            <NavArt id={id} color="#ffe481" icon="star" />
          )}
        </span>
        <span className="caption">{['My Box', 'Stars', 'Archive', 'Folders'][i]}</span>
      </Control>
    )
  }
  return (
    <>
      {expanded && (
        <div className="shortcut-backdrop" onClick={() => setExpanded(false)}>
          <div className="quick" ref={menu}>
            {shortcuts.map(([kind, label], i) => (
              <button
                key={kind}
                style={{ animationDelay: i * 42 + 'ms' }}
                onClick={() => open('link', null, kind)}
              >
                <Icon name={kind} />
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      <nav ref={dock} aria-label="Mobile library" className="pocket">
        <i className="slider" style={place} />
        <div className="wing">
          {tab(0)}
          {tab(1)}
        </div>
        <CaptureButton {...{ open, expanded, setExpanded, menu }} />
        <div className="wing">
          {tab(2)}
          {tab(3)}
        </div>
      </nav>
    </>
  )
}
