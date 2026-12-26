const formats = {
  ocr: ['image/png', 'image/jpeg', 'image/webp'],
  transcribe: ['audio/ogg', 'audio/mp4', 'audio/webm'],
}

function invalid(message) {
  throw Object.assign(new Error(message), { status: 422 })
}

export function mediaHandlers(client, provider) {
  async function process(job, signal) {
    const { owner, ref, operation } = job
    if (ref.table !== 'items') invalid('Expected an attachment')
    const { data: item, error } = await client.from('items').select('asset')
      .eq('user_id', owner).eq('id', ref.id)
      .eq('type', operation === 'ocr' ? 'image' : 'voice')
      .eq('archived', false).maybeSingle()
    if (error) throw error
    if (!item?.asset) invalid('Missing attachment')
    signal.throwIfAborted()
    const download = await client.storage.from('inbox-images')
      .download(owner + '/' + item.asset + '/original')
    if (download.error) throw download.error
    const blob = download.data
    if (!formats[operation].includes(blob.type.split(';')[0]) || !blob.size || blob.size > 10485760)
      invalid('Unsupported media')

    // The account, asset or lease may have changed during the download.
    const current = await client.rpc('ai_job_current', { job_id: job.id, token: job.lease })
    if (current.error) throw current.error
    if (!current.data) invalid('Expired lease')
    signal.throwIfAborted()
    const { text, confidence } = await provider[operation](blob, signal)
    if (typeof text !== 'string' || text.length > 100000) invalid('Invalid media text')
    if (confidence != null && (!Number.isFinite(confidence) || confidence < 0.5 || confidence > 1))
      return { text: '' }
    const clean = text.trim()
    // Avoid indexing isolated noise such as "=z" on unreadable screenshots.
    return { text: /[\p{L}\p{N}].*[\p{L}\p{N}]/su.test(clean) ? clean : '' }
  }

  return Object.fromEntries(Object.keys(formats).filter(op => typeof provider[op] === 'function')
    .map(op => [op, process]))
}
