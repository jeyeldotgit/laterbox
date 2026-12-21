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
  return { profile, setProfile, failed }
}
