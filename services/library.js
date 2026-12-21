import { supabase } from './supabase'

const storageKey = 'laterbox'

export function deviceLibrary() {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]')
  // The original device-only library stored a flat array.
  return Array.isArray(saved) ? { links: saved, collections: [] } : saved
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
  const [links, collections] = await Promise.all([
    fetchRows(owner, 'bookmarks', 'id,url,tags,read,meta,title,notes,favorite,archived,collection_id'),
    fetchCollections(owner),
  ])
  return { links, collections }
}

function saveLocal(table, operation, item, patch) {
  const library = deviceLibrary()
  const isLink = table === 'bookmarks'
  const rows = isLink ? library.links : library.collections
  const index = rows.findIndex((row) => (isLink ? row.url === item.url : row.id === item.id))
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
  if (operation === 'add') rows.unshift(item)
  if (operation === 'update') Object.assign(rows[index], patch)
  if (operation === 'delete') {
    rows.splice(index, 1)
    if (!isLink) {
      if (library.profile?.default_collection_id === item.id)
        library.profile.default_collection_id = null
      for (const link of library.links) {
        if (link.collection_id === item.id) link.collection_id = null
      }
    }
  }
  localStorage.setItem(storageKey, JSON.stringify(library))
}

export async function persist(owner, table, operation, item, patch) {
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
  const groups = collections.filter((group) => links.some((link) => link.collection_id === group.id))
  if (groups.length) {
    await supabase
      .from('collections')
      .upsert(
        groups.map((group) => ({ ...group, user_id: owner })),
        { onConflict: 'user_id,id', ignoreDuplicates: true },
      )
      .throwOnError()
  }
  const rows = links.map(
    ({ url, tags, read, meta, title, notes, favorite, archived, collection_id }) => ({
      user_id: owner,
      url,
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
  await supabase
    .from('bookmarks')
    .upsert(rows.reverse(), { onConflict: 'user_id,url_key', ignoreDuplicates: true })
    .throwOnError()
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
