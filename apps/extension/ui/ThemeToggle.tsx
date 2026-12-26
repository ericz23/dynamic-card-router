import { useState, useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'
import { themeFor } from '../lib/state'

// Sync the page as soon as it loads, even before the wallet has mounted.
// This setting lives outside the wallet so the demo never has to read cards.
const root = document.documentElement
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
function apply(value: unknown) {
  root.dataset.theme = themeFor(value)
  for (const notify of listeners) notify()
}
chrome.storage.local.onChanged.addListener((changes) => {
  if (changes.theme) apply(changes.theme.newValue)
})
void chrome.storage.local
  .get('theme')
  .then(({ theme }) => {
    // A more recent change takes precedence over this initial read.
    if (!root.dataset.theme) apply(theme)
  })
  .catch(() => {
    if (!root.dataset.theme) apply('dark')
  })

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, () => themeFor(root.dataset.theme))
  const [error, setError] = useState(false)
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
