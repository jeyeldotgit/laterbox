// Dragging out of a folder onto My Box explicitly removes its assignment.
export function dropPatch(item, destination) {
  let patch
  switch (destination) {
    case 'favorites':
      patch = { favorite: true }
      break
    case 'archive':
      patch = { archived: true }
      break
    case 'box':
      patch = { collection_id: null }
      break
    default:
      patch = { collection_id: destination }
  }
  if (item.archived && destination !== 'archive') patch.archived = false
  return Object.keys(patch).some((key) => (item[key] ?? null) !== patch[key]) ? patch : null
}
