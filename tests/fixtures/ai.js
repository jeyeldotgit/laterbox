import { saveRef } from '../../utils/ai/contracts.js'

const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const item = (n, type, data) => ({ id: uuid(n), type, tags: [], ...data })
const board = item(1, 'image', { filename: 'whiteboard.png', asset: uuid(101), tags: ['meeting'] })
const memo = item(2, 'voice', {
  filename: 'memo.ogg', asset: uuid(102), duration_ms: 3381, size_bytes: 8131, tags: ['design'],
})
const reminder = item(3, 'note', { body: 'Design review on Monday at noon' })
const unrelated = item(4, 'note', { body: 'Water the basil', tags: ['garden'] })
const terminal = item(5, 'image', { filename: 'screenshot.png', asset: uuid(105) })
const code = item(6, 'note', { body: 'npm run build:extension' })
const bookmark = { id: 7, type: 'link', url: 'https://example.org/build?target=extension', tags: [] }
const collection = { id: uuid(8), name: 'Product design' }

export const library = {
  owner: uuid(10),
  links: [board, memo, reminder, unrelated, terminal, code, bookmark],
  collections: [collection],
}
// Deliberately collide item IDs across owners to detect accidental cache sharing.
export const otherLibrary = {
  owner: uuid(11), links: [item(1, 'note', { body: 'Private second account' })], collections: [],
}
export const deviceLibrary = {
  owner: null, links: [item(1, 'note', { body: 'Device only' })], collections: [],
}

const ref = (row, revision = 20) =>
  saveRef(row.type === 'link' ? 'bookmarks' : 'items', row.id, uuid(revision))
export const lifecycle = [
  { event: 'create', ref: ref(bookmark), url: bookmark.url },
  { event: 'edit', ref: ref(bookmark, 21), url: 'https://example.org/new' },
  { event: 'delete', ref: ref(bookmark, 21) },
]

export const extraction = {
  ref: ref(board), text: 'Design review on Friday at noon\nBring the mobile prototype', correctedText: null,
}
// Synthetic meSpeak en-US voice at 145 wpm, encoded as Opus in Ogg.
const speech = 'Bring the mobile prototype to the design review.'
export const media = [
  { file: board.filename, operation: 'ocr', text: extraction.text },
  { file: terminal.filename, operation: 'ocr', text: 'Terminal\n$ npm run build:extension\nBuild complete' },
  { file: 'unreadable.png', operation: 'ocr', text: '' },
  { file: memo.filename, operation: 'transcribe', text: speech },
  { file: 'silence.ogg', operation: 'transcribe', text: '' },
  { file: 'unsupported.wav', operation: 'transcribe', error: 'unsupported' },
]

export const suggestions = [
  { kind: 'tag', value: 'design', label: 'design' },
  { kind: 'collection', value: collection.id, label: collection.name },
]
export const suggestionCases = [
  { ref: ref(board), choices: suggestions, expected: 'useful' },
  { ref: ref(board), choices: [{ kind: 'tag', value: 'meeting', label: 'meeting' }], expected: 'duplicate' },
  { ref: ref(board), choices: [{ kind: 'tag', value: 'garden', label: 'garden' }], expected: 'irrelevant' },
]

export const hits = [
  { ref: ref(board), title: board.filename, excerpt: extraction.text, score: 1 },
  { ref: ref(memo), title: memo.filename, excerpt: speech, score: 0.91 },
  { ref: ref(reminder), title: 'Review reminder', excerpt: reminder.body, score: 0.85 },
]
export const relatedCases = [
  { ref: ref(board), candidates: [hits[1], hits[1]], expected: [ref(memo)] },
  { ref: ref(board), candidates: [hits[0]], expected: [] },
  { ref: ref(unrelated), candidates: [{ ...hits[0], score: 0.03 }], expected: [] },
]
export const questions = [
  { question: 'What should I bring to the review?', expected: 'supported', passages: hits.slice(0, 2) },
  { question: 'When is the design review?', expected: 'conflicting', passages: [hits[0], hits[2]] },
  { question: 'Who booked the room?', expected: 'missing', passages: [] },
]
export const answer = {
  claims: [{ text: 'Bring the mobile prototype.', citations: questions[0].passages }],
}
export const jobRequest = { ref: ref(board), operation: 'ocr' }
export const jobs = ['queued', 'running', 'succeeded', 'failed'].map(state => ({ ...jobRequest, state }))

// Inject in place of a provider call. No network, timers or shared mutable responses.
export function fakeProvider(scenario, result = extraction) {
  return async () => {
    switch (scenario) {
      case 'success': return structuredClone(result)
      case 'empty': return { ...structuredClone(extraction), text: '' }
      case 'timeout': throw new DOMException('Provider timed out', 'TimeoutError')
      case 'rate-limit': throw Object.assign(new Error('Too many requests'), { status: 429 })
      case 'invalid': return { text: 42 }
      default: throw new Error('Unknown provider scenario')
    }
  }
}
