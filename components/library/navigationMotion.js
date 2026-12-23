const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function reactToSave(destination, start, type) {
  if (reduced()) return
  const target = document.querySelector(
    (matchMedia('(min-width: 901px)').matches ? '.rail' : '.pocket') +
      ' [data-target="' +
      CSS.escape(destination) +
      '"]',
  )
  if (!target) return
  const icon = target.querySelector('.symbol')
  if (!icon) return
  function catchItem() {
    target.classList.add('caught')
    setTimeout(() => target.classList.remove('caught'), 480)
  }
  if (!start) return catchItem()
  const end = icon.getBoundingClientRect()
  if (!end.width || end.top < 0 || end.top > innerHeight) return
  const x = start.x + start.width / 2,
    y = start.y + start.height / 2
  const dx = end.x + end.width / 2 - x,
    dy = end.y + end.height / 2 - y
  const tile = document.createElement('span')
  tile.className = 'nav-token kind-' + type
  tile.setAttribute('aria-hidden', 'true')
  tile.style.left = x - 16 + 'px'
  tile.style.top = y - 16 + 'px'
  tile.textContent = destination === 'favorites' ? '★' : type === 'checklist' ? '✓' : '≡'
  document.body.append(tile)
  tile
    .animate(
      [
        { transform: 'scale(.55) rotate(-20deg)' },
        {
          transform: 'translate(' + dx * 0.45 + 'px,' + (dy * 0.35 - 65) + 'px) rotate(14deg)',
          offset: 0.45,
        },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.25) rotate(-15deg)' },
      ],
      { duration: 510, easing: 'ease-in-out' },
    )
    .finished.then(() => {
      tile.remove()
      catchItem()
    })
}

export function cardFeedback(item, patch) {
  const destination = patch.favorite
    ? 'favorites'
    : patch.archived
      ? 'archive'
      : 'collection_id' in patch
        ? patch.collection_id || 'box'
        : patch.archived === false
          ? 'box'
          : null
  if (!destination) return
  const card = document.querySelector('[data-card="' + CSS.escape(item.type + item.id) + '"]')
  const source = patch.favorite ? card?.querySelector('.favorite') : card
  const rect = source?.getBoundingClientRect()
  return () => reactToSave(destination, rect, item.type)
}
