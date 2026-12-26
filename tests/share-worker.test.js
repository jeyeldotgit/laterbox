import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const origin = 'https://laterbox.example'
const worker = readFileSync(new URL('../apps/web/public/share-worker.js', import.meta.url), 'utf8')

async function deliver(form, path = '/capture') {
  const events = {}
  const entries = new Map()
  const cache = {
    keys: async () => [],
    put: async (url, response) => entries.set(url, response),
  }
  runInNewContext(worker, {
    self: {
      location: { origin },
      addEventListener: (type, fn) => {
        events[type] = fn
      },
    },
    caches: { open: async () => cache },
    crypto,
    URL,
    Response,
  })
  const request = new Request(origin + path, form ? { method: 'POST', body: form } : {})
  let result
  events.fetch({
    request,
    respondWith: (value) => {
      result = value
    },
  })
  return { response: await result, entries }
}

test('only share POSTs are intercepted', async () => {
  assert.equal((await deliver()).response, undefined)
  assert.equal((await deliver(new FormData(), '/box')).response, undefined)
})

test('share target stages one file locally and redirects without exposing shared content', async () => {
  const data = new FormData()
  data.append('file', new File(['%PDF-1.6'], 'lecture.pdf', { type: 'application/pdf' }))
  data.append('text', 'private draft')
  const { response, entries } = await deliver(data)
  assert.equal(response.status, 303)
  const target = response.headers.get('Location')
  assert.match(target, /^https:\/\/laterbox\.example\/capture\?share=[a-f0-9-]+&time=\d+$/)
  const copy = await entries.get(target).formData()
  assert.equal(copy.get('file').name, 'lecture.pdf')
  assert.equal(copy.get('text'), 'private draft')
})

test('multiple files never silently become a partial draft', async () => {
  const data = new FormData()
  for (const name of ['a.png', 'b.png']) data.append('file', new File(['image'], name))
  const { response, entries } = await deliver(data)
  assert.equal(response.headers.get('Location'), origin + '/capture?failed')
  assert.equal(entries.size, 0)
})
