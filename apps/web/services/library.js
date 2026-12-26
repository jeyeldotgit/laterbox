import { resolveSuggestion } from './ai-suggestions'
import { supabase } from './supabase'
import { readAsset, writeAsset, removeAsset } from './attachments'

const storageKey = 'laterbox'

export function deviceLibrary() {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]')
  // The original device-only library stored a flat array.
  const library = Array.isArray(saved) ? { links: saved, collections: [] } : saved
  let changed = false
  const now = Date.now()
  library.links.forEach((item, index) => {
    if (!item.id || !item.created_at || !item.type) {
      item.id ||= crypto.randomUUID()
      item.created_at ||= new Date(now - index).toISOString()
      item.type ||= 'link'
      item.tags ||= []
      changed = true
    }
  })
  if (changed) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(library))
    } catch (error) {
      // A full device can still open and remove old bookmarks.
      if (error.name !== 'QuotaExceededError') throw error
    }
  }
  return library
}

async function fetchRows(owner, table, fields) {
  const rows = []
  const size = 500
  while (true) {
    let query = supabase
      .from(table)
      .select(fields)
      .eq('user_id', owner)
      .order('id', { ascending: false })
      .limit(size)
    if (rows.length) query = query.lt('id', rows.at(-1).id)
    const { data, error } = await query
    if (error) throw error
    rows.push(...data)
    if (data.length < size) return rows
  }
}

export async function fetchLibrary(owner) {
  if (!owner) return deviceLibrary()
  const fields = 'id,url,tags,read,meta,title,notes,favorite,archived,collection_id'
  let results
  try {
    results = await Promise.all([
      fetchRows(owner, 'bookmarks', '*'),
      fetchRows(owner, 'items', '*'),
      fetchCollections(owner),
    ])
  } catch (error) {
    // Preserve bookmark access while a deployment is waiting for migration 005.
    if (!['42703', '42P01', 'PGRST205', 'PGRST204'].includes(error.code)) throw error
    const [links, collections] = await Promise.all([
      fetchRows(owner, 'bookmarks', fields),
      fetchCollections(owner),
    ])
    return { links: links.map((row) => ({ ...row, type: 'link' })), collections, legacy: true }
  }
  const [bookmarks, items, collections] = results
  const links = [...bookmarks.map((row) => ({ ...row, type: 'link' })), ...items]
  links.sort(
    (a, b) =>
      Date.parse(b.created_at) - Date.parse(a.created_at) ||
      String(b.id).localeCompare(String(a.id), 'en', { numeric: true }),
  )
  return { links, collections }
}

function saveLocal(table, operation, item, patch) {
  const library = deviceLibrary()
  const isLink = table === 'bookmarks'
  const rows = table === 'collections' ? library.collections : library.links
  const index = rows.findIndex((row) =>
    isLink
      ? row.url === item.url && (!item.id || row.id === item.id)
      : row.id === item.id && row.type === item.type,
  )
  if (operation !== 'add' && index < 0) throw new Error('Item removed')
  const url = operation === 'add' ? item.url : patch?.url
  if (
    isLink &&
    url &&
    rows.some((row) => row.url === url && (operation === 'add' || row.url !== item.url))
  ) {
    throw Object.assign(new Error('Duplicate link'), { code: '23505' })
  }
  const collectionId = (operation === 'add' ? item : patch)?.collection_id
  if (collectionId && !library.collections.some((group) => group.id === collectionId))
    throw new Error('Missing collection')
  if (operation === 'add' && table === 'items' && index >= 0) return
  if (operation === 'add')
    rows.unshift(
      isLink
        ? { ...item, id: crypto.randomUUID(), type: 'link', created_at: new Date().toISOString() }
        : item,
    )
  if (operation === 'update') Object.assign(rows[index], patch)
  if (operation === 'delete') {
    rows.splice(index, 1)
    if (table === 'collections') {
      if (library.profile?.default_collection_id === item.id)
        library.profile.default_collection_id = null
      for (const link of library.links) {
        if (link.collection_id === item.id) link.collection_id = null
      }
    }
  }
  localStorage.setItem(storageKey, JSON.stringify(library))
  if (operation === 'add') return rows[0]
}

// If a connection drops after a write, verify that the attachment isn't referenced
// before removing it. Retry failed cleanup on the next successful refresh.
const cleanupKey = (owner) => 'laterbox:cleanup:' + (owner || 'local')

async function cleanupAsset(owner, asset, verify = false) {
  const key = cleanupKey(owner)
  try {
    if (owner && verify) {
      const { data } = await supabase
        .from('items')
        .select('id')
        .eq('user_id', owner)
        .eq('asset', asset)
        .throwOnError()
      if (data.length) return
    }
    await removeAsset(owner, asset)
  } catch (error) {
    console.error('Asset cleanup failed', error)
    const pending = JSON.parse(localStorage.getItem(key) || '[]')
    if (!pending.includes(asset)) localStorage.setItem(key, JSON.stringify([...pending, asset]))
  }
}

export async function retryCleanup(owner, links) {
  const key = cleanupKey(owner)
  const pending = JSON.parse(localStorage.getItem(key) || '[]')
  if (!pending.length) return
  localStorage.removeItem(key)
  for (const asset of pending) {
    if (!links.some((item) => item.asset === asset)) await cleanupAsset(owner, asset, true)
  }
}

export async function persist(owner, table, operation, item, patch, attachment) {
  if (operation === 'suggestion') return resolveSuggestion(owner, table, item, patch)
  const asset = attachment && crypto.randomUUID()
  if (attachment) {
    if (operation === 'add') item = { ...item, asset }
    else patch = { ...patch, asset }
  }
  try {
    if (attachment) await writeAsset(owner, asset, attachment)
    const saved = await saveRow(owner, table, operation, item, patch)
    if (operation === 'add') return saved
  } catch (error) {
    if (attachment) await cleanupAsset(owner, asset, !error.code)
    // A retry can follow a successful insert whose response was lost.
    if (owner && operation === 'add' && table === 'items' && error.code === '23505') {
      const { data } = await supabase
        .from('items')
        .select('id')
        .eq('user_id', owner)
        .eq('id', item.id)
        .throwOnError()
      if (data.some((row) => row.id === item.id)) return
    }
    throw error
  }
  if (item.asset && (operation === 'delete' || (attachment && operation === 'update'))) {
    await cleanupAsset(owner, item.asset)
  }
}

async function saveRow(owner, table, operation, item, patch) {
  if (!owner) return saveLocal(table, operation, item, patch)
  const target = supabase.from(table)
  if (operation === 'add') {
    const insert = target.insert({ ...item, user_id: owner })
    if (table === 'bookmarks') {
      const { data } = await insert.select('id').single().throwOnError()
      return { ...item, id: data.id }
    }
    await insert.throwOnError()
    return item
  }
  let query = operation === 'delete' ? target.delete() : target.update(patch)
  query = query.eq('user_id', owner).eq('id', item.id)
  if (table === 'bookmarks') query = query.eq('url', item.url)
  await query.select('id').single().throwOnError()
}

export async function importDevice(owner, links, collections) {
  const groups = collections.filter((group) =>
    links.some((link) => link.collection_id === group.id),
  )
  if (groups.length) {
    await supabase
      .from('collections')
      .upsert(
        groups.map((group) => ({ ...group, user_id: owner })),
        { onConflict: 'user_id,id', ignoreDuplicates: true },
      )
      .throwOnError()
  }
  const bookmarks = links.filter((item) => item.url)
  // Bulk upserts share a column list. Omit pinned for pre-008 accounts when unused.
  const includePins = bookmarks.some((item) => item.pinned)
  const rows = bookmarks.map(
    ({
      url, tags, read, meta, title, notes, favorite, archived,
      collection_id, created_at, reminder_at, pinned,
    }) => ({
      user_id: owner,
      url,
      created_at,
      ...(includePins && { pinned: !!pinned }),
      ...(reminder_at && { reminder_at }),
      tags,
      read,
      meta: meta ?? null,
      title: title ?? '',
      notes: notes ?? '',
      favorite: !!favorite,
      archived: !!archived,
      collection_id: collection_id ?? null,
    }),
  )
  if (rows.length)
    await supabase
      .from('bookmarks')
      .upsert(rows.reverse(), { onConflict: 'user_id,url_key', ignoreDuplicates: true })
      .throwOnError()
  for (const item of links.filter((row) => !row.url)) {
    const attachment = item.asset
      ? {
          original: await readAsset(null, item.asset, 'original'),
          thumb: item.type === 'image' ? await readAsset(null, item.asset, 'thumb') : null,
        }
      : null
    await persist(owner, 'items', 'add', { ...item }, null, attachment)
  }
}

export function fetchCollections(owner) {
  return owner ? fetchRows(owner, 'collections', 'id,name,icon,color') : deviceLibrary().collections
}

export async function findBookmark(owner, url) {
  if (!owner) return deviceLibrary().links.find((link) => link.url === url)
  const { data } = await supabase
    .from('bookmarks')
    .select('id,url,tags,collection_id,archived,title')
    .eq('user_id', owner)
    .eq('url', url)
    .maybeSingle()
    .throwOnError()
  return data
}
