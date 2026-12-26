const owner = '11111111-1111-4111-8111-111111111111'
const auth = { owner, consentVersion: 2 }
const bookmarkRef = {
  table: 'bookmarks',
  id: '9007199254740993',
  revision: '22222222-2222-4222-8222-222222222222',
}
const itemRef = {
  table: 'items',
  id: '33333333-3333-4333-8333-333333333333',
  revision: '44444444-4444-4444-8444-444444444444',
}
const hit = {
  ref: bookmarkRef,
  title: 'Design review',
  excerpt: 'The design review starts Monday at 10 am.',
  score: 0.8,
}
const vector = Array.from({ length: 384 }, (_, index) => index === 0 ? 1 : 0)

export const preview = {
  request: { url: 'https://example.test/review' },
  success: {
    title: 'Design review',
    description: 'Project review notes',
    image: 'https://example.test/review.png',
  },
  withoutImage: { title: 'Design review', description: 'Project review notes' },
  invalidRequest: { url: 7 },
  failure: { status: 422, body: {} },
}

export const search = {
  request: { ...auth, query: 'design review', view: 'box', collectionId: null, filter: 'All' },
  collectionRequest: {
    ...auth,
    query: 'design review',
    view: 'collection',
    collectionId: '55555555-5555-4555-8555-555555555555',
    filter: 'note',
  },
  success: { hits: [hit] },
  empty: { hits: [] },
  failureStatuses: [400, 401, 403, 405, 409, 503],
}

export const ask = {
  request: { ...auth, question: 'When is the design review?' },
  success: { answer: { status: 'supported', claims: [{ text: hit.excerpt, citations: [hit] }] } },
  missing: { answer: { status: 'missing', claims: [] } },
  failure: { answer: null },
  failureStatuses: search.failureStatuses,
}

export const embed = {
  request: { query: 'design review' },
  success: [vector],
  invalidRequest: { query: ' ' },
  failureStatuses: [400, 401, 404, 429, 503],
  emptyFailureBody: '',
}

const job = {
  id: '66666666-6666-4666-8666-666666666666',
  owner,
  lease: '77777777-7777-4777-8777-777777777777',
  operation: 'ocr',
  state: 'running',
  ref: itemRef,
}
const claim = { job_id: job.id, token: job.lease }

export const queue = {
  request: { operations: ['ocr', 'transcribe', 'embed', 'suggest'] },
  claim: job,
  idle: null,
  currentRequest: claim,
  finishOcr: { ...claim, outcome: 'succeeded', result_text: hit.excerpt },
  retry: { ...claim, outcome: 'retry', result_text: null },
  finishEmbed: { ...claim, passages: [{ excerpt: hit.excerpt, embedding: vector }] },
  finishSuggestions: { ...claim, choices: [{ kind: 'tag', value: 'review', label: 'review' }] },
}
