import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Check, CirclePlay } from 'lucide-react'
import { cards } from '@router/catalog'
import type { Card } from '@router/contracts'
import { WalletSettings } from './WalletSettings'
import { Brand } from '../../ui/common'
import { CardArt } from '../../ui/CardArt'
import { ThemeToggle } from '../../ui/ThemeToggle'
import { catalogFor, currentProfile, type Profile } from '../../lib/state'
import { isCustomCard, updateCustom } from '../../lib/custom'
import { CustomEditor } from './CustomEditor'
import { AccountRow } from './AccountRow'
import { Catalog } from './Catalog'
import { Comparison } from './Comparison'
import { Simulator } from './Simulator'
import { send } from '../../lib/client'
import './options.css'
import './atlas.css'
import './simulator.css'

const sections = [
  ['wallet', 'Wallet'],
  ['simulator', 'Try my wallet'],
  ['settings', 'Settings'],
] as const
type Section = (typeof sections)[number][0]

// Map paper to black for screen blending, pine ink to mint and the yellow sun to lime.
// Both themes use the same local illustration, including during a theme change.
function Horizon() {
  return (
    <div className="scene">
      <svg width="0" height="0" aria-hidden="true">
        <filter id="night-ink" colorInterpolationFilters="sRGB">
          <feColorMatrix values="0 .29 -.91 0 .62
                                 0 .34 -1.16 0 .82
                                 0 -.35 -.40 0 .75
                                 0 0 0 1 0" />
        </filter>
      </svg>
      <div className="mountains" />
      <h1 className="wrap">Your best card, <br /><em>every time.</em></h1>
    </div>
  )
}

const cardSaved = 'Card changes saved'

function Options() {
  const [profile, set] = useState<Profile>()
  const [status, setStatus] = useState('')
  const cardRevision = useRef(0)
  const [editor, setEditor] = useState<Card | 'new'>()
  const [section, setSection] = useState<Section>('wallet')
  const [adding, setAdding] = useState(false)
  useEffect(() => {
    document.title = 'Topdeck · ' + sections.find(([id]) => id === section)![1]
  }, [section])
  useEffect(() => {
    send({ type: 'get' })
      .then((info) => set(info.profile))
      .catch(() => setStatus('Reopen the extension to try again.'))
  }, [])
  useEffect(() => {
    if (status !== cardSaved) return
    const timer = window.setTimeout(() => setStatus(''), 2500)
    return () => window.clearTimeout(timer)
  }, [status])
  useEffect(() => {
    function reload() {
      void send({ type: 'get' })
        .then(({ profile }) => set(profile))
        .catch(() => setStatus('Reload to try again.'))
    }
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [])
  if (!profile) return <main className="shell">{status || 'Loading…'}</main>
  const { wallet } = profile
  const catalog = catalogFor(profile, cards)
  const mine = wallet.map((a) => catalog.find((c) => c.id === a.cardId)!).filter(Boolean)
  const full = wallet.length >= 60
  async function change(fields: Partial<Profile>) {
    const revision = ++cardRevision.current
    const next = currentProfile({ ...profile!, ...fields }, cards)
    set(next)
    setStatus('Saving card changes…')
    try {
      await send({ type: 'save', profile: next })
      if (revision === cardRevision.current) setStatus(cardSaved)
      return true
    } catch {
      set((current) => (current === next ? profile : current))
      if (revision === cardRevision.current) setStatus('Card changes failed to save. Reload and retry.')
      return false
    }
  }
  function add(card: Card) {
    if (full) return
    const id = crypto.randomUUID()
    const count = wallet.filter((a) => a.cardId === card.id).length
    change({
      wallet: [
        ...wallet,
        { id, cardId: card.id, alias: count ? card.alias.slice(0, 3) + (count + 1) : undefined },
      ],
    })
  }
  const badges = wallet.map((a) => a.alias || catalog.find((card) => card.id === a.cardId)?.alias)
  const confirmation = status && (
    <small className={status === cardSaved ? 'saved' : ''} role="status">
      {status === cardSaved && <Check size={13} aria-hidden />}
      {status}
    </small>
  )
  return (
    <main className="shell">
      {adding && (
        <Catalog
          mine={mine}
          full={full}
          status={confirmation}
          add={add}
          custom={() => {
            setAdding(false)
            setEditor('new')
          }}
          close={() => setAdding(false)}
        />
      )}
      {editor && (
        <CustomEditor
          card={editor === 'new' ? undefined : editor}
          save={async (next) => {
            if (editor === 'new' && full) throw Error('Remove a card before adding another.')
            if (
              badges.some(
                (alias, i) => alias?.toUpperCase() === next.alias && wallet[i].cardId !== next.id,
              )
            )
              throw Error('This badge is already in your wallet. Choose a different badge.')
            const changes = updateCustom(profile, editor === 'new' ? undefined : editor, next)
            if (!(await change(changes))) throw Error('Could not save this card. Please retry.')
          }}
          close={() => setEditor(undefined)}
        />
      )}
      <header className="wallet-header">
        <div className="wrap row spread">
          <Brand />
          <nav aria-label="Wallet sections">
            {sections.map(([id, label]) => (
              <button
                key={id}
                aria-current={section === id ? 'page' : undefined}
                onClick={() => {
                  setSection(id)
                  window.scrollTo(0, 0)
                }}
              >{label}</button>
            ))}
          </nav>
          <div className="row shortcuts">
            <a href="demo.html" className="demo-link" aria-label="Try the demo" title="Try the demo">
              <CirclePlay size={17} aria-hidden="true" /> <span>Try the demo</span>
            </a>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <section id="wallet" hidden={section !== 'wallet'}>
        <Horizon />
        <div className="wrap">
          <Comparison
            profile={profile}
            catalog={catalog}
            full={full}
            add={() => setAdding(true)}
            status={!adding && confirmation}
            renderAccount={(a, rates) => {
              const card = catalog.find((c) => c.id === a.cardId)
              return card ? (
                <AccountRow
                  a={a}
                  key={a.id}
                  rates={rates}
                  card={card}
                  patch={(v) =>
                    change({
                      wallet: wallet.map((entry) => (entry.id === a.id ? { ...entry, ...v } : entry)),
                    })
                  }
                  edit={() => setEditor(card)}
                  remove={() => {
                    if (isCustomCard(card)) {
                      void change(updateCustom(profile, card))
                      return
                    }
                    const stamps = { ...profile.stamps }
                    delete stamps[a.id]
                    change({ wallet: wallet.filter((x) => x.id !== a.id), stamps })
                  }}
                />
              ) : null
            }}
          >
            {full && <p>Wallet full. Remove an account to add another.</p>}
            {new Set(badges.map((value) => value?.toUpperCase())).size < badges.length && (
              <p className="notice">Two badges match. Edit one so you can tell the cards apart.</p>
            )}
            {!wallet.length && (
              <div className="welcome">
                <div>
                  <h2>Start with the cards you carry</h2>
                  <p>Find a card by name or issuer. No sign-in or card numbers needed.</p>
                </div>
                <div className="fan" aria-hidden>
                  {['CSR', 'GOLD', 'APPL'].map((alias) => {
                    const example = cards.find((c) => c.alias === alias)
                    return example && <CardArt key={alias} card={example} />
                  })}
                </div>
              </div>
            )}
          </Comparison>
        </div>
      </section>
      <Simulator
        active={section === 'simulator'}
        profile={profile}
        catalog={catalog}
        goToWallet={() => {
          setSection('wallet')
          window.scrollTo(0, 0)
        }}
      />
      <WalletSettings
        active={section === 'settings'}
        showSettings={() => setSection('settings')}
        profile={profile}
        mine={mine}
        onSaved={set}
        editCard={setEditor}
      />
      <footer hidden={section !== 'settings'}>
        Adapted from{' '}
        <a
          href="https://github.com/thedavidweng/opencard-db/tree/v0.4.5"
          target="_blank"
          rel="noreferrer"
        >
          OpenCard DB v0.4.5
        </a>{' '}
        by thedavidweng and contributors (
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
          CC BY 4.0
        </a>
        ), with issuer corrections. Reviewed December 25, 2026. Estimates only.
      </footer>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<Options />)
