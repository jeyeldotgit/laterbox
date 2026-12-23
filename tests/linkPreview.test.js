import test from 'node:test'
import assert from 'node:assert/strict'
import { extract } from '../server/metadata.js'
import handler from '../api/preview.js'
import { coverSource, videoThumbnail } from '../utils/linkPreview.js'

const page = 'https://example.com/post'
test('preview metadata resolves relative images and skips empty fields', () => {
  const html = Buffer.from(`<title>Example</title>
    <meta property="og:image" content="">
    <meta property="og:image" content="/hero.png">
    <main><p>Summary</p></main>`)
  assert.deepEqual(extract(html, page), {
    title: 'Example', description: 'Summary', image: 'https://example.com/hero.png',
  })
})

test('recovered previews replace missing or broken images without cycling', () => {
  const saved = { image: page + '.jpg' }
  const fresh = { image: page + '.png' }
  assert.equal(coverSource(page, saved, fresh, []), saved.image)
  assert.equal(coverSource(page, {}, fresh, []), fresh.image)
  assert.equal(coverSource(page, saved, fresh, [saved.image]), fresh.image)
  assert.equal(coverSource(page, saved, fresh, [saved.image, fresh.image]), undefined)
})

test('YouTube thumbnails work for watch, short and shared links only on recognized hosts', () => {
  const id = 'abcdefghijk'
  for (const prefix of ['www.youtube.com/watch?v=', 'youtube.com/shorts/', 'youtu.be/']) {
    assert.equal(videoThumbnail('https://' + prefix + id), 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg')
  }
  assert.equal(videoThumbnail('https://example.com/watch?v=' + id), undefined)
  assert.equal(videoThumbnail('https://youtu.be/no'), undefined)
})

test('deployed preview handler rejects private destinations with parsed and raw bodies', async () => {
  const input = { url: 'http://127.0.0.1/' }
  for (const body of [input, JSON.stringify(input)]) {
    const res = { setHeader() {}, end(value) { this.value = value } }
    await handler({ method: 'POST', headers: { 'content-type': 'application/json' }, body }, res)
    assert.equal(res.statusCode, 422)
    assert.equal(res.value, '{}')
  }
})
