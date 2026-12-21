function csvCell(value) {
  let text = String(value ?? '')
  if (/^\s*[=+@-]/.test(text)) text = "'" + text
  return '"' + text.replaceAll('"', '""') + '"'
}

export function exportBookmarks(links, collections, format) {
  const names = new Map(collections.map((group) => [group.id, group.name]))
  const rows = links.map((item) => ({
    url: item.url,
    title: item.title || item.meta?.title || '',
    description: item.meta?.description || '',
    thumbnail: item.meta?.image || '',
    tags: item.tags,
    collection: names.get(item.collection_id) || '',
    notes: item.notes || '',
    favorite: !!item.favorite,
    read: !!item.read,
    archived: !!item.archived,
  }))
  const csv = format === 'csv'
  const content = csv
    ? [Object.keys(rows[0]), ...rows.map((row) => Object.values(row))]
        .map((row) => row.map(csvCell).join(','))
        .join('\r\n')
    : JSON.stringify(rows, null, 2)
  const file = new Blob([content], { type: csv ? 'text/csv;charset=utf-8' : 'application/json' })
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(file)
  anchor.download = 'laterbox-bookmarks.' + format
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 10000)
}
