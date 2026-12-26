import { supabase } from './supabase'
import { deviceLibrary } from './library'

export async function loadProfile(user) {
  if (!user) {
    const library = deviceLibrary()
    if (library.profile) return library.profile
    if (library.links.length || library.collections.length) return { onboarding_step: 5 }
  } else {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle()
      .throwOnError()
    if (data) return data
  }
  const metadata = user?.user_metadata
  const name = metadata?.given_name || metadata?.full_name?.split(' ')[0] || ''
  return { onboarding_step: 1, display_name: name.slice(0, 40), interests: [] }
}

export async function advance(
  user,
  profile,
  { nickname = '', choices = [], url = null, preview = null, remind = false },
) {
  const step = profile.onboarding_step
  if (user) {
    const { data } = await supabase
      .rpc('advance_onboarding', {
        expected_step: step,
        nickname,
        choices,
        link_url: url,
        preview,
        remind,
      })
      .single()
      .throwOnError()
    return data
  }
  const library = deviceLibrary()
  if (library.profile && library.profile.onboarding_step !== step) return library.profile
  const next = { ...profile, onboarding_step: step + 1 }
  if (step === 1) next.display_name = nickname
  if (step === 2) {
    next.interests = choices.map((choice) => choice.name)
    for (const group of choices) {
      if (
        !library.collections.some((current) => current.name.toLowerCase() === group.name.toLowerCase())
      ) {
        library.collections.push({ ...group, id: crypto.randomUUID() })
      }
    }
  }
  if (step === 3 && url && !library.links.some((link) => link.url === url)) {
    library.links.unshift({ url, tags: [], read: false, meta: preview })
  }
  if (step === 4) {
    next.extension_reminder = remind
    next.onboarding_completed_at = new Date().toISOString()
  }
  localStorage.setItem('laterbox', JSON.stringify({ ...library, profile: next }))
  return next
}

export async function dismissReminder(user) {
  if (user) {
    await supabase
      .from('profiles')
      .update({ extension_reminder: false })
      .eq('user_id', user.id)
      .throwOnError()
  } else {
    const library = deviceLibrary()
    library.profile.extension_reminder = false
    localStorage.setItem('laterbox', JSON.stringify(library))
  }
}
