import { useLayoutEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { themeFor, type Theme } from '../lib/state'

// Keep appearance outside the wallet, so editing a card in another tab cannot
// undo a theme change. The demo can read this key without loading the wallet.
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('dark')
  const [error, setError] = useState(false)
  useLayoutEffect(() => {
    let active = true
    function apply(value: unknown) {
      const next = themeFor(value)
      document.documentElement.dataset.theme = next
      setTheme(next)
    }
    function sync(changes: Record<string, chrome.storage.StorageChange>) {
      if (changes.theme) apply(changes.theme.newValue)
    }
    chrome.storage.local.onChanged.addListener(sync)
    chrome.storage.local.get('theme').then(({ theme }) => {
      if (active) apply(theme)
    })
    return () => {
      active = false
      chrome.storage.local.onChanged.removeListener(sync)
    }
  }, [])
  const dark = theme === 'dark'
  return (
    <>
      {error && <small role="alert">Could not save theme.</small>}
      <button
        className="icon theme-toggle"
        aria-label="Dark mode"
        aria-pressed={dark}
        title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
        onClick={async () => {
          try {
            await chrome.storage.local.set({ theme: dark ? 'light' : 'dark' })
            setError(false)
          } catch {
            setError(true)
          }
        }}
      >
        {dark ? <Sun size={17} /> : <Moon size={17} />}
      </button>
    </>
  )
}
