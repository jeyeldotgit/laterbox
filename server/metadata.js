import { lookup } from 'node:dns/promises'
import http from 'node:http'
import https from 'node:https'
import { isIP } from 'node:net'
import ipaddr from 'ipaddr.js'
import { loadBuffer } from 'cheerio'

function publicAddress(address) {
  return ipaddr.process(address).range() === 'unicast'
}

function webUrl(value, base) {
  if (!value) return
  const url = URL.parse(value, base)
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (isIP(host) ? !publicAddress(host) : !host.includes('.') || /\.(local|localhost|internal)\.?$/i.test(host)) return
  return url
}

async function getPage(url, signal, redirects = 0) {
  if (!url || redirects > 5) throw new Error('Invalid destination')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const {address, family} = await lookup(host, {order:'ipv4first'})
  if (!publicAddress(address)) throw new Error('Private address')
  const client = url.protocol === 'https:' ? https : http
  // Connect to the checked address while keeping the original host for TLS.
  const page = await new Promise((resolve, reject) => {
    client.get(url, {
      signal, agent:false, family,
      lookup: (_, options, done) => done(null, address, family),
      headers:{Accept:'text/html,application/xhtml+xml', 'User-Agent':'Laterbox/1.0 (link preview)'}
    }, resolve).on('error', reject)
  })
  if (page.statusCode >= 300 && page.statusCode < 400) {
    page.destroy()
    return getPage(webUrl(page.headers.location, url), signal, redirects + 1)
  }
  if (page.statusCode !== 200 || !/^(text\/html|application\/xhtml\+xml)/i.test(page.headers['content-type'])) {
    page.destroy()
    throw new Error('No HTML')
  }
  const chunks = []
  let size = 0
  for await (const chunk of page) {
    chunks.push(chunk)
    size += chunk.length
    if (size >= 1024 * 1024 || chunk.includes('</head>')) break
  }
  return extract(Buffer.concat(chunks), url)
}

export function extract(html, url) {
  const $ = loadBuffer(html)
  const fields = new Map()
  $('meta[content]').each((_, {attribs}) => {
    const key = (attribs.property || attribs.name || '').toLowerCase()
    if (attribs.content.trim() && !fields.has(key)) fields.set(key, attribs.content.trim())
  })
  const title = fields.get('og:title') || fields.get('twitter:title') || $('title').first().text()
  const description = fields.get('og:description') || fields.get('twitter:description') ||
    fields.get('description') || $('article p, main p, p').first().text()
  const base = webUrl($('base').attr('href'), url) || url
  const image = ['og:image:secure_url','og:image','og:image:url','twitter:image','twitter:image:src']
    .map(key => fields.get(key))
    .concat($('link[rel="image_src"]').attr('href'), $('article img, main img').first().attr('src'))
    .map(value => webUrl(value, base)?.href).find(Boolean)
  return {
    title: title.trim().replace(/\s+/g,' ').slice(0,240),
    description: description.trim().replace(/\s+/g,' ').slice(0,500),
    image
  }
}

export async function previewHandler(req, res) {
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (req.method !== 'POST' || req.headers['content-type']?.split(';')[0] !== 'application/json')
      throw new Error('Expected a JSON POST')
    // Vercel can supply parsed JSON. Vite passes a raw Node stream.
    let body = req.body
    if (body === undefined) {
      body = ''
      for await (const chunk of req) {
        body += chunk
        if (body.length > 10000) throw new Error('Body too large')
      }
    }
    const { url } = typeof body === 'string' ? JSON.parse(body) : body
    if (typeof url !== 'string' || url.length > 10000) throw new Error('Invalid URL')
    res.end(JSON.stringify(await getPage(webUrl(url), AbortSignal.timeout(8000))))
  } catch {
    res.statusCode = 422
    res.end('{}')
  }
}

export function installPreview(server) {
  server.middlewares.use('/api/preview', previewHandler)
}
