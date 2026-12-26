// Use a session-scoped client. The account selector identifies the intended
// library, but only the authenticated RPC can authorize a request.
export async function withProcessingConsent(client, owner, save, dispatch, expectedVersion) {
  if (!owner || (save !== null && (!save?.table || !save.id))) return null
  const params = {
    source_table: save?.table ?? null,
    save_id: save === null ? null : String(save.id),
  }

  async function check() {
    const { data, error } = await client.rpc('ai_processing_scope', params).maybeSingle()
    if (error || data?.owner_id !== owner) return null
    return data.consent_version
  }

  const version = await check()
  if (version == null || (expectedVersion !== undefined && expectedVersion !== version)) return null
  const result = await dispatch()
  return (await check()) === version ? result : null
}
