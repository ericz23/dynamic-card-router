import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft } from 'lucide-react'
import { cards } from '@router/catalog'
import { send } from '../../lib/client'
import { catalogFor, type Profile } from '../../lib/state'
import { Brand } from '../../ui/common'
import { ThemeToggle } from '../../ui/ThemeToggle'
import { Simulator } from './Simulator'
import '../../ui/atlas-shell.css'
import './simulator.css'

function SimulatorPage() {
  const [profile, setProfile] = useState<Profile>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    function refresh() {
      void send({ type: 'get' })
        .then(({ profile }) => {
          setProfile(profile)
          setFailed(false)
        })
        .catch(() => setFailed(true))
    }
    // Opening the shortcut in another tab should keep the current example
    // while reflecting new cards and settings as soon as they're saved.
    function changed(changes: Record<string, chrome.storage.StorageChange>) {
      if (changes.profile) refresh()
    }
    chrome.storage.local.onChanged.addListener(changed)
    window.addEventListener('focus', refresh)
    refresh()
    return () => {
      chrome.storage.local.onChanged.removeListener(changed)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  return (
    <main className="shell">
      <header className="wallet-header">
        <div className="wrap row spread">
          <Brand />
          <div className="row">
            <ThemeToggle />
            <a href="options.html"><ArrowLeft size={15} aria-hidden /> My wallet</a>
          </div>
        </div>
      </header>
      {failed ? (
        <p className="wrap" role="alert">Couldn’t load your wallet. Reload to try again.</p>
      ) : profile ? (
        <Simulator profile={profile} catalog={catalogFor(profile, cards)} />
      ) : (
        <p className="wrap" role="status">Loading your wallet…</p>
      )}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<SimulatorPage />)
