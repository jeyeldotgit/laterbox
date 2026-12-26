import { defaultCollection } from './settings'
import { fetchCollections, findBookmark, persist } from './library'
import { normalize, parseTags } from '../utils/links'

async function handleRequest(owner, request) {
  const url = normalize(request.url)
  if (!url) return { error: 'Open a public web page to save it.' }
  let item = await findBookmark(owner, url)
  const existing = Boolean(item)
  if (request.action === 'save') {
    if (!existing) {
      item = {
        url,
        collection_id: (await defaultCollection(owner)) || null,
        read: false,
        tags: [],
        meta: { title: request.title, pending: true },
      }
      try {
        await persist(owner, 'bookmarks', 'add', item)
      } catch (error) {
        if (error.code !== '23505') throw error
        item = await findBookmark(owner, url)
      }
    }
  } else if (request.action === 'edit') {
    if (!item || request.owner !== owner) return { error: 'Your box changed. Reopen the extension.' }
    const patch = {}
    if (typeof request.tags === 'string') patch.tags = parseTags(request.tags)
    if ('collection' in request) patch.collection_id = request.collection || null
    if (request.restore) patch.archived = false
    if (Object.keys(patch).length) await persist(owner, 'bookmarks', 'update', item, patch)
    item = { ...item, ...patch }
  } else {
    return { error: 'Unknown action.' }
  }
  window.dispatchEvent(new Event('laterbox:changed'))
  let collections
  try {
    collections = await fetchCollections(owner)
  } catch {
    collections = null
  }
  return {
    owner,
    existing,
    archived: !!item.archived,
    tags: item.tags,
    collection: item.collection_id || '',
    collections: collections?.map(({ id, name }) => ({ id, name })),
  }
}

// The app owns authentication and storage. Only the selected link's editable fields
// and collection choices cross the browser extension boundary.
export function connectExtension(owner) {
  async function receive(event) {
    const { id, request } = event.detail
    let result
    try {
      result = await handleRequest(owner, request)
    } catch {
      result = { error: 'Could not sync with My Box. Check Laterbox and retry.' }
    }
    window.dispatchEvent(new CustomEvent('laterbox:response', { detail: { id, result } }))
  }
  window.addEventListener('laterbox:request', receive)
  document.documentElement.dataset.laterboxReady = 'true'
  return () => {
    window.removeEventListener('laterbox:request', receive)
    delete document.documentElement.dataset.laterboxReady
  }
}
