import type { LookupAddress } from 'node:dns'
import { lookup } from 'node:dns/promises'
import http from 'node:http'
import https from 'node:https'
import { isIP } from 'node:net'
import type { PreviewResponse } from '@laterbox/contracts'
import { loadBuffer } from 'cheerio'
import ipaddr from 'ipaddr.js'

const maxPageBytes = 1024 * 1024

interface PreviewPage extends AsyncIterable<Buffer> {
  statusCode?: number
  headers: http.IncomingHttpHeaders
  destroy(): unknown
}

export interface PreviewTransport {
  resolve(host: string): Promise<LookupAddress>
  request(url: URL, destination: LookupAddress, signal: AbortSignal): Promise<PreviewPage>
}

function publicAddress(address: string) {
  return ipaddr.process(address).range() === 'unicast'
}

function hostname(url: URL) {
  return url.hostname.replace(/^\[|\]$/g, '')
}

function webUrl(value: string | undefined, base?: URL): URL | undefined {
  if (!value) return
  const url = URL.parse(value, base?.href)
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return
  const host = hostname(url)
  if (isIP(host) ? !publicAddress(host) : !host.includes('.') || /\.(local|localhost|internal)\.?$/i.test(host)) return
  return url
}

const nodeTransport: PreviewTransport = {
  resolve: host => lookup(host, { order: 'ipv4first' }),
  request(url, { address, family }, signal) {
    const client = url.protocol === 'https:' ? https : http
    return new Promise((resolve, reject) => {
      client.get(url, {
        signal,
        agent: false,
        family,
        // Connect to the checked address while preserving the host for TLS.
        lookup: (_host, _options, done) => done(null, address, family),
        headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'Laterbox/1.0 (link preview)' },
      }, resolve).on('error', reject)
    })
  },
}

async function resolveDestination(transport: PreviewTransport, host: string, signal: AbortSignal) {
  signal.throwIfAborted()
  let abort!: () => void
  const aborted = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
  })
  try {
    // Node's DNS lookup has no cancellation API. Discard late results once the request expires.
    return await Promise.race([Promise.resolve().then(() => transport.resolve(host)), aborted])
  } finally {
    signal.removeEventListener('abort', abort)
  }
}

export function extractMetadata(html: Buffer, url: URL): PreviewResponse {
  const $ = loadBuffer(html)
  const fields = new Map<string, string>()
  $('meta[content]').each((_, { attribs }) => {
    const key = (attribs.property || attribs.name || '').toLowerCase()
    if (attribs.content.trim() && !fields.has(key)) fields.set(key, attribs.content.trim())
  })
  const title = fields.get('og:title') || fields.get('twitter:title') || $('title').first().text()
  const description = fields.get('og:description') || fields.get('twitter:description') ||
    fields.get('description') || $('article p, main p, p').first().text()
  const base = webUrl($('base').attr('href'), url) || url
  const image = ['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']
    .map(key => fields.get(key))
    .concat($('link[rel="image_src"]').attr('href'), $('article img, main img').first().attr('src'))
    .map(value => webUrl(value, base)?.href).find(Boolean)
  return {
    title: title.trim().replace(/\s+/g, ' ').slice(0, 240),
    description: description.trim().replace(/\s+/g, ' ').slice(0, 500),
    image,
  }
}

export async function fetchPreview(
  value: string,
  transport: PreviewTransport = nodeTransport,
  signal = AbortSignal.timeout(8000),
): Promise<PreviewResponse> {
  let url = webUrl(value)
  for (let redirects = 0; url && redirects <= 5; redirects++) {
    signal.throwIfAborted()
    const destination = await resolveDestination(transport, hostname(url), signal)
    signal.throwIfAborted()
    if (!publicAddress(destination.address)) throw new Error('Private address')
    const page = await transport.request(url, destination, signal)
    const status = page.statusCode ?? 0
    if (status >= 300 && status < 400) {
      page.destroy()
      url = webUrl(page.headers.location, url)
      continue
    }
    if (status !== 200 || !/^(text\/html|application\/xhtml\+xml)/i.test(page.headers['content-type'] ?? '')) {
      page.destroy()
      throw new Error('No HTML')
    }
    const chunks: Buffer[] = []
    let size = 0
    try {
      for await (const chunk of page) {
        const boundedChunk = chunk.subarray(0, maxPageBytes - size)
        chunks.push(boundedChunk)
        size += boundedChunk.length
        if (size >= maxPageBytes || boundedChunk.includes('</head>')) break
      }
    } finally {
      page.destroy()
    }
    signal.throwIfAborted()
    return extractMetadata(Buffer.concat(chunks, size), url)
  }
  throw new Error('Invalid destination')
}
