// Only intercept shares. Library and account requests always use the network.
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (
    url.origin === self.location.origin &&
    url.pathname === '/capture' &&
    event.request.method === 'POST'
  )
    event.respondWith(receive(event.request))
})

async function receive(request) {
  const dest = new URL('/capture', self.location.origin)
  try {
    const data = await request.formData()
    const files = data.getAll('file')
    if (files.length > 1 || files.some((file) => file.size > 10485760)) throw new Error()
    const cache = await caches.open('laterbox-shares')
    for (const key of await cache.keys()) {
      const created = Number(new URL(key.url).searchParams.get('time'))
      if (Date.now() - created > 600000) await cache.delete(key)
    }
    dest.searchParams.set('share', crypto.randomUUID())
    dest.searchParams.set('time', Date.now())
    await cache.put(dest.href, new Response(data))
  } catch {
    dest.search = '?failed'
  }
  return Response.redirect(dest.href, 303)
}
