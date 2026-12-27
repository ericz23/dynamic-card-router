import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Check, CirclePlay, Info, WalletCards } from 'lucide-react'
import { cards, catalogVersion } from '@router/catalog'
import type { Card } from '@router/contracts'
import { WalletSettings } from './WalletSettings'
import { Brand } from '../../ui/common'
import { CardArt } from '../../ui/CardArt'
import { ThemeToggle } from '../../ui/ThemeToggle'
import { catalogFor, currentProfile, type Profile } from '../../lib/state'
import { isCustomCard, updateCustom } from '../../lib/custom'
import { CustomEditor } from './CustomEditor'
import { AccountRow } from './AccountRow'
import { Arrange } from './Arrange'
import { applyWalletAction, type WalletAction } from '../../lib/wallet'
import { UndoToast, useRemovalUndo } from './useRemovalUndo'
import { Catalog } from './Catalog'
import { Comparison } from './Comparison'
import { CreditNotice } from './CreditNotice'
import { send } from '../../lib/client'
import '../../ui/atlas-shell.css'
import './options.css'
import './atlas.css'

const Spending = lazy(() => import('./Spending'))
const sections = [
  ['wallet', 'Wallet'],
  ['spending', 'Spending'],
  ['settings', 'Settings'],
] as const
type Section = (typeof sections)[number][0]

// Map paper to black for screen blending, pine ink to mint and the yellow sun to lime.
// Both themes use the same local illustration, including during a theme change.
function NightInk() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <filter id="night-ink" colorInterpolationFilters="sRGB">
        <feColorMatrix values="0 .29 -.91 0 .62
                               0 .34 -1.16 0 .82
                               0 -.35 -.40 0 .75
                               0 0 0 1 0" />
      </filter>
    </svg>
  )
}

function Horizon() {
  return (
    <div className="scene">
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
  const history = useRemovalUndo()
  const [editor, setEditor] = useState<Card | 'new'>()
  const [section, setSection] = useState<Section>('wallet')
  const [openedSpending, setOpenedSpending] = useState(false)
  const [credits, setCredits] = useState(false)
  const [creditStep, setCreditStep] = useState(0)
  const [aboutSpending, setAboutSpending] = useState(false)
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
      const revision = cardRevision.current
      void send({ type: 'get' })
        .then(({ profile }) => {
          if (revision === cardRevision.current) set(profile)
        })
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
  async function change(fields: Partial<Profile> | WalletAction) {
    const revision = ++cardRevision.current
    try {
      const optimistic = 'kind' in fields
        ? applyWalletAction(profile!, fields).profile
        : { ...profile!, ...fields }
      const next = currentProfile(optimistic, cards)
      set(next)
      setStatus('Saving card changes…')
      const saved = await send('kind' in fields
        ? { type: 'walletAction', action: fields }
        : { type: 'save', profile: next })
      if (saved.removed) {
        const { account } = saved.removed
        const card = catalog.find((c) => c.id === account.cardId)
        history.remember(saved.removed, card?.name ?? 'Card')
      }
      if (revision === cardRevision.current) {
        set(saved.profile)
        setStatus(cardSaved)
      }
      return true
    } catch {
      if (revision === cardRevision.current) {
        set(profile)
        setStatus('Card changes failed to save. Reload and retry.')
        // Recover the committed order even if several quick changes were pending.
        void send({ type: 'get' }).then((info) => {
          if (revision === cardRevision.current) set(info.profile)
        }).catch(() => {})
      }
      return false
    }
  }
  function add(card: Card, another: boolean) {
    if (full) return
    change({ kind: 'add', accountId: crypto.randomUUID(), cardId: card.id, another })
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
      <NightInk />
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
                  if (id === 'spending') setOpenedSpending(true)
                  setSection(id)
                  window.scrollTo(0, 0)
                }}
              >{label}</button>
            ))}
          </nav>
          <div className="row shortcuts">
            {section === 'spending' ? (
              <button className="demo-link try-link" aria-label="About this demo" onClick={() => setAboutSpending(true)}>
                <Info size={17} aria-hidden /> <span>About this demo</span>
              </button>
            ) : (
              <>
                <a href="simulator.html" className="simulator-link try-link" aria-label="Try my wallet" title="Try my wallet">
                  <WalletCards size={17} aria-hidden="true" /> <span>Try my wallet</span>
                </a>
                <a href="demo.html" className="demo-link try-link" aria-label="Try the demo" title="Try the demo">
                  <CirclePlay size={17} aria-hidden="true" /> <span>Try the demo</span>
                </a>
              </>
            )}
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
            renderAccount={(a, rates, index) => {
              const card = catalog.find((c) => c.id === a.cardId)
              if (!card) return null
              const remove = () => change({ kind: 'remove', accountId: a.id })
              return (
                <Arrange
                  key={a.id}
                  label={card.name + (a.alias ? ' · ' + a.alias : '')}
                  custom={isCustomCard(card)}
                  index={index}
                  count={wallet.length}
                  move={(to) => change({ kind: 'move', accountId: a.id, targetId: wallet[to].id })}
                  remove={remove}
                >
                  <AccountRow
                    a={a}
                    rates={rates}
                    card={card}
                    patch={(v) =>
                      change({
                        wallet: wallet.map((entry) => (entry.id === a.id ? { ...entry, ...v } : entry)),
                      })
                    }
                    edit={() => setEditor(card)}
                    remove={remove}
                  />
                </Arrange>
              )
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
          <CreditNotice wallet step={creditStep} open={() => {
            setCredits(true)
            setOpenedSpending(true)
            setSection('spending')
            window.scrollTo(0, 0)
          }} />
        </div>
      </section>
      <UndoToast
        history={history}
        full={full}
        restore={(entry) => change({ kind: 'restore', entry })}
      />
      {openedSpending && (
        <section id="spending" className="wrap" hidden={section !== 'spending'}>
          <Suspense fallback={<p>Loading spending demo…</p>}>
            <Spending profile={profile} about={aboutSpending} setAbout={setAboutSpending}
              active={section === 'spending'} credits={credits} setCredits={setCredits}
              step={creditStep} setStep={setCreditStep} />
          </Suspense>
        </section>
      )}
      <WalletSettings
        active={section === 'settings'}
        showSettings={() => setSection('settings')}
        profile={profile}
        mine={mine}
        onSaved={set}
        onReset={(next) => {
          history.clear()
          set(next)
          setStatus('')
        }}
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
        ), with issuer corrections. Catalog {catalogVersion}. Estimates only.{' '}
        <a href="licenses/NOTICE.txt" target="_blank" rel="noreferrer">
          Overture Maps data and licenses
        </a>
      </footer>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<Options />)
