import { useState, useEffect } from 'react'
import { loadProfile } from '../services/onboarding'

export function useProfile(user) {
  const [profile, setProfile] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    loadProfile(user)
      .then((data) => {
        if (active) setProfile(data)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [user?.id])
  // A withdrawal on another tab or device also invalidates open answers.
  useEffect(() => {
    if (!user || !profile?.ai_processing) return
    let active = true
    async function refreshConsent() {
      if (document.hidden) return
      try {
        const latest = await loadProfile(user)
        if (!active) return
        setProfile(current => {
          if (!current?.ai_processing || current.ai_consent_version !== profile.ai_consent_version ||
            latest.ai_consent_version === current.ai_consent_version) return current
          return { ...current, ai_processing: latest.ai_processing ?? false,
            ai_consent_version: latest.ai_consent_version }
        })
      } catch {
        // Keep the library usable offline. The server checks every new request.
      }
    }
    window.addEventListener('focus', refreshConsent)
    const timer = setInterval(refreshConsent, 30000)
    return () => {
      active = false
      window.removeEventListener('focus', refreshConsent)
      clearInterval(timer)
    }
  }, [user?.id, profile?.ai_processing, profile?.ai_consent_version])
  return { profile, setProfile, failed }
}
