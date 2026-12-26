// Provider output can only select known options. Never trust generated labels.
export function validateSuggestions(proposed, choices) {
  if (!Array.isArray(proposed)) throw new TypeError('Invalid suggestion response')
  const result = []
  for (const candidate of proposed) {
    const match = choices.find(({ kind, value }) =>
      kind === candidate?.kind && value === candidate?.value)
    if (!match || result.includes(match)) continue
    if (match.kind === 'collection' && result.some(option => option.kind === 'collection')) continue
    result.push(match)
    if (result.length === 3) break
  }
  return result
}

export function createSuggestionHandler(client, provider) {
  return async (job, signal) => {
    const claim = { job_id: job.id, token: job.lease }
    const { data, error } = await client.rpc('ai_suggestion_input', claim)
    if (error) throw error
    if (!data?.text?.trim() || !data.choices?.length) return { suggestions: [] }
    const check = await client.rpc('ai_job_current', claim)
    if (check.error) throw check.error
    signal.throwIfAborted()
    if (!check.data) return { suggestions: [] }
    const proposed = await provider.suggest(data, signal)
    return { suggestions: validateSuggestions(proposed, data.choices) }
  }
}
