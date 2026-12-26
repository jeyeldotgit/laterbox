import { useLayoutEffect } from 'react'

const themeKey = 'laterbox-theme'

function apply(theme) {
  const dark =
    theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]').content = dark ? '#171412' : '#fff6e5'
}

// Keep the last selected appearance on public pages and during session restore.
export function useSystemTheme() {
  useLayoutEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const sync = () => apply(localStorage.getItem(themeKey) || 'light')
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
}

export function useTheme(theme) {
  useLayoutEffect(() => {
    localStorage.setItem(themeKey, theme)
    apply(theme)
  }, [theme])
}
