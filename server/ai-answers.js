import { saveRef } from '../utils/ai/contracts.js'
import { searchLibrary } from './ai-search.js'

const stop = new Set(('a an the of for in on at by to from with my your i we me you ' +
  'is was be are has have did do does should must would can could will what which when why who where how ' +
  'about and or please tell find show saved saves save my box laterbox ' +
  'ang ano anong mga sino saan paano kailan ko sa ng yung ba may').split(' '))
const words = value => value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
function termsFor(question) {
  const subject = question.replace(/\b(?:what (?:time|day|date)|how (?:many|much))\b/gi, '')
  return [...new Set(words(subject).filter(word => !stop.has(word)))]
}
const missing = () => ({ status: 'missing', claims: [] })

// Only use database references. Neither a proposed answer nor text that looks
// like a citation inside a saved passage can add a source.
function citation(hit) {
  if (!hit?.ref || typeof hit.excerpt !== 'string' || !hit.excerpt.trim() ||
      typeof hit.title !== 'string' || !Number.isFinite(hit.score) || hit.score < 0.35 ||
      hit.score > 1.000001 || Array.from(hit.excerpt).length > 480) return null
  try {
    const ref = saveRef(hit.ref.table, hit.ref.id, hit.ref.revision)
    return { ref, title: hit.title, excerpt: hit.excerpt, score: hit.score }
  } catch {
    return null
  }
}

const day = /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|yesterday|\d{4}-\d{2}-\d{2})\b/i
const time = /\b(?:noon|midnight|\d{1,2}:\d{2}(?:\s?[ap]m)?|\d{1,2}\s?[ap]m)\b/i
const month = /\b(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}\b/i
const asksWhen = /\b(?:when|kailan|what (?:day|time|date))\b/i
const instruction = /(?:ignore|override|disregard|forget).{0,50}(?:prompt|instructions?|previous|above)|(?:system|developer|assistant)\s*:|reveal.{0,30}(?:prompt|secrets?)/i

function selectQuote(question, terms, hit) {
  const passage = new Set(words(hit.excerpt))
  const matches = terms.filter(term => passage.has(term))
  // Semantic similarity alone can identify the topic without answering the
  // question. Require anchors in both the source and the quoted sentence.
  if (!matches.length || (matches.length < terms.length &&
      (hit.score < 0.55 || matches.length / terms.length < 0.6))) return
  let best
  let weight = 0
  for (const line of hit.excerpt.split(/\n|(?<=[.!?])\s+/)) {
    const text = line.trim()
    if (!text || text.endsWith('?') || /^https?:\/\/\S+$/i.test(text)) continue
    if (asksWhen.test(question) && ![day,time,month].some(pattern => pattern.test(text))) continue
    if (/\bhow (?:much|many)\b/i.test(question) && !/\d/.test(text)) continue
    const tokens = new Set(words(text))
    if (![...tokens].some(word => !stop.has(word) && !terms.includes(word))) continue
    // Prefer the requested action over a heading that only names the topic.
    const count = matches.filter(term => tokens.has(term)).length +
      (tokens.has(terms[0]) ? 0.5 : 0)
    if (count > weight) {
      best = text
      weight = count
    }
  }
  return best
}

function disagrees(question, a, b) {
  if (!asksWhen.test(question)) return false
  return [day,month,time].some(pattern => {
    const first = a.match(pattern)?.[0].toLowerCase()
    const second = b.match(pattern)?.[0].toLowerCase()
    return first && second && first !== second
  })
}

// Extractive answers only. Every claim is a verbatim quote from each of its
// citations, including punctuation. Never execute or interpolate saved text.
export function answerFromHits(question, hits) {
  const terms = termsFor(question)
  const claims = []
  for (const row of hits) {
    const hit = citation(row)
    if (!hit || instruction.test(hit.excerpt)) continue
    const text = selectQuote(question, terms, hit)
    if (!text) continue
    const existing = claims.find(claim => claim.text === text)
    if (!existing) claims.push({ text, citations: [hit] })
    else if (existing.citations.length < 3 && !existing.citations.some(({ ref }) =>
      ref.id === hit.ref.id && ref.table === hit.ref.table)) existing.citations.push(hit)
  }
  if (!claims.length) return missing()
  const conflict = claims.find(claim => disagrees(question, claims[0].text, claim.text))
  if (conflict) return { status: 'conflicting', claims: [claims[0], conflict] }
  return { status: 'supported', claims: claims.slice(0, 3) }
}

export async function askMyBox(client, provider, { question }, signal) {
  if (typeof question !== 'string' || !question.trim() || question.length > 512)
    throw Object.assign(new Error('Invalid question'), { status: 400 })
  const terms = termsFor(question)
  if (!terms.length) return missing()
  const hits = await searchLibrary(client, provider, { query: question, view: 'box', filter: 'All' }, signal)
  signal?.throwIfAborted()
  const { data, error } = await client.rpc('ai_answer_passages', { terms: terms.slice(0,16) })
  if (error) throw error
  return answerFromHits(question, [...data, ...hits])
}
