import { singleAddress } from './items.js'

export function sharedText({ title = '', text = '', url = '' }) {
  const address = singleAddress(url || text)
  if (address) return { text: address, title, notes: url && text !== url ? text : '' }
  const content = [...new Set([title, text, url].filter(Boolean))].join('\n')
  if (!content.trim()) throw new Error('Nothing was shared. Paste text or attach a file in Add.')
  return { text: content, note: true }
}
