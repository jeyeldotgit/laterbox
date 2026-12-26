import { deviceLibrary, persist } from './library'
import { supabase } from './supabase'

export const defaults = {
  display_name: '',
  interests: [],
  avatar: 'classic',
  theme: 'light',
  library_view: 'grid',
  sort_order: 'Newest first',
  auto_read: false,
  ai_processing: false,
  default_collection_id: null,
}

export async function saveSettings(user, patch, topics, createGroups = false) {
  if (!user && 'ai_processing' in patch) throw new Error('AI processing requires an account.')
  if (user) {
    const request = topics
      ? supabase.rpc('save_profile', {
          nickname: patch.display_name,
          avatar_name: patch.avatar,
          topics,
          create_groups: createGroups,
        })
      : supabase.from('profiles').update(patch).eq('user_id', user.id).select()
    const { data } = await request.single().throwOnError()
    return data
  }

  const library = deviceLibrary()
  const profile = library.profile || { onboarding_step: 5 }
  if (topics && createGroups) {
    for (const topic of topics) {
      if (profile.interests?.includes(topic.name)) continue
      if (library.collections.some((group) => group.name.toLowerCase() === topic.name.toLowerCase()))
        continue
      library.collections.push({ ...topic, id: crypto.randomUUID() })
    }
  }
  library.profile = { ...profile, ...patch }
  if (topics) library.profile.interests = topics.map((topic) => topic.name)
  localStorage.setItem('laterbox', JSON.stringify(library))
  return library.profile
}

export async function defaultCollection(owner) {
  if (!owner) return deviceLibrary().profile?.default_collection_id
  const { data } = await supabase
    .from('profiles')
    .select('default_collection_id')
    .eq('user_id', owner)
    .maybeSingle()
  return data?.default_collection_id
}

// Replaying keeps completion intact, including if the user exits partway through.
export async function replayStep(user, profile, step, values) {
  if (step === 1 && values.nickname !== undefined) {
    return saveSettings(user, { display_name: values.nickname })
  }
  if (step === 2 && values.choices) {
    return saveSettings(
      user,
      { display_name: profile.display_name || '', avatar: profile.avatar || 'classic' },
      values.choices,
      true,
    )
  }
  if (step === 3 && values.url) {
    try {
      await persist(user?.id, 'bookmarks', 'add', {
        url: values.url,
        meta: values.preview,
        tags: [],
        read: false,
      })
    } catch (error) {
      if (error.code !== '23505') throw error
    }
  }
  return profile
}
