export function videoThumbnail(url) {
  const { hostname, pathname, searchParams } = new URL(url)
  const host = hostname.replace(/^(www\.|m\.)/, '')
  let id
  if (host === 'youtu.be') id = pathname.split('/')[1]
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = pathname === '/watch'
      ? searchParams.get('v')
      : pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1]
  }
  if (id && /^[\w-]{11}$/.test(id)) return 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'
}

export function coverSource(url, meta, refreshed, failed) {
  return [meta?.image, refreshed?.image, videoThumbnail(url)].find(
    (src) => typeof src === 'string' && /^https?:\/\//i.test(src) && !failed.includes(src),
  )
}
