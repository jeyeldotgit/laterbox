import { supabase } from './supabase'
import { readImage, writeImage, removeImage } from './images'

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
      fetchRows(owner, 'bookmarks', fields + ',created_at'),
      fetchRows(
        owner,
        'items',
        'id,created_at,type,body,rows,asset,filename,tags,favorite,archived,collection_id',
      ),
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
    isLink ? row.url === item.url : row.id === item.id && row.type === item.type,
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
}

// If a connection drops after a write, verify that the image isn't referenced
// before removing it. Retry failed cleanup on the next successful refresh.
const cleanupKey = (owner) => 'laterbox:cleanup:' + (owner || 'local')

async function cleanupImage(owner, asset, verify = false) {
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
    await removeImage(owner, asset)
  } catch (error) {
    console.error('Image cleanup failed', error)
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
    if (!links.some((item) => item.asset === asset)) await cleanupImage(owner, asset, true)
  }
}

export async function persist(owner, table, operation, item, patch, image) {
  const asset = image && crypto.randomUUID()
  if (image) {
    if (operation === 'add') item = { ...item, asset }
    else patch = { ...patch, asset }
  }
  try {
    if (image) await writeImage(owner, asset, image)
    await saveRow(owner, table, operation, item, patch)
  } catch (error) {
    if (image) await cleanupImage(owner, asset, !error.code)
    throw error
  }
  if (item.asset && (operation === 'delete' || (image && operation === 'update'))) {
    await cleanupImage(owner, item.asset)
  }
}

async function saveRow(owner, table, operation, item, patch) {
  if (!owner) return saveLocal(table, operation, item, patch)
  const target = supabase.from(table)
  if (operation === 'add') {
    await target.insert({ ...item, user_id: owner }).throwOnError()
    return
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
  const rows = links
    .filter((item) => item.url)
    .map(
      ({ url, tags, read, meta, title, notes, favorite, archived, collection_id, created_at }) => ({
        user_id: owner,
        url,
        created_at,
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
    try {
      const image = item.asset
        ? {
            original: await readImage(null, item.asset, 'original'),
            thumb: await readImage(null, item.asset, 'thumb'),
          }
        : null
      await persist(owner, 'items', 'add', { ...item }, null, image)
    } catch (error) {
      // A previous partial import may already have copied this device ID.
      if (error.code !== '23505') throw error
    }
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
