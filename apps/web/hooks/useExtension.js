import { useEffect, useState } from 'react'

export function useExtension() {
  const [installed, setInstalled] = useState(
    () => document.documentElement.dataset.laterboxInstalled === 'true',
  )
  useEffect(() => {
    function detect() {
      setInstalled(true)
    }
    window.addEventListener('laterbox:installed', detect)
    window.dispatchEvent(new Event('laterbox:detect'))
    return () => window.removeEventListener('laterbox:installed', detect)
  }, [])
  const mobile =
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return { installed, mobile }
}
