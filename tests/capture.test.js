import test from 'node:test'
import assert from 'node:assert/strict'
import { maxBytes, preparePdf, fileSize, duration } from '../utils/attachments.js'
import { sharedText } from '../utils/shares.js'

test('share drafts distinguish plain text, links and title-only shares', () => {
  assert.deepEqual(sharedText({ text: 'https://example.org' }), {
    text: 'https://example.org/',
    title: '',
    notes: '',
  })
  assert.deepEqual(
    sharedText({ title: 'Lecture', url: 'https://example.org', text: 'Read first' }),
    { text: 'https://example.org/', title: 'Lecture', notes: 'Read first' },
  )
  assert.deepEqual(sharedText({ text: 'Intro\nhttps://example.org' }), {
    text: 'Intro\nhttps://example.org',
    note: true,
  })
  assert.equal(sharedText({ title: 'Shopping' }).text, 'Shopping')
  assert.throws(() => sharedText({}))
})

test('PDF validation checks file signature and size before upload', async () => {
  const file = new File(['%PDF-1.7\n'], 'lecture.pdf')
  const attachment = await preparePdf(file)
  assert.equal(attachment.type, 'pdf')
  assert.equal(attachment.original.type, 'application/pdf')
  assert.equal(attachment.original.name, file.name)
  await assert.rejects(preparePdf(new File(['not a pdf'], 'fake.pdf', { type: 'application/pdf' })))
  await assert.rejects(preparePdf(new File(['%PDF-', new Uint8Array(maxBytes)], 'large.pdf')))
})

test('file size and memo duration are readable on cards', () => {
  assert.equal(fileSize(1025), '2 KB')
  assert.equal(fileSize(maxBytes), '10.0 MB')
  assert.equal(duration(65200), '1:05')
})
