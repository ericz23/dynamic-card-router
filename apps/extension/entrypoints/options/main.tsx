import { useEffect, useId, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, Check, ChevronDown, LockKeyhole, Play, Plus, Search, Trash2 } from 'lucide-react'
import { cards } from '@router/catalog'
import type { Account, Card } from '@router/contracts'
import { WalletSettings } from './WalletSettings'
import { Brand } from '../../ui/common'
import { CardArt } from '../../ui/CardArt'
import { ThemeToggle } from '../../ui/ThemeToggle'
import { catalogFor, currentProfile, labels, pct, type Profile } from '../../lib/state'
import { isCustomCard, updateCustom } from '../../lib/custom'
import { AccountRules } from './AccountRules'
import { RemoveCard } from './RemoveCard'
import { CustomEditor } from './CustomEditor'
import { send } from '../../lib/client'
import './options.css'

function AccountRow({
  a,
  card,
  patch,
  open,
  toggle,
  remove,
  edit,
}: {
  a: Account
  card: Card
  patch: (v: Partial<Account>) => void
  open: boolean
  toggle: () => void
  remove: () => void
  edit: () => void
}) {
  const panelId = useId()
  const custom = isCustomCard(card)
  const alias = a.alias || card.alias
  return (
    <div className="account">
      <button
        className="account-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={card.name + ' · ' + alias}
        onClick={toggle}
      >
        <CardArt card={card} />
        <span className="row spread">
          <b>{card.name}</b>
          <ChevronDown size={17} aria-hidden />
        </span>
      </button>
      <div className="row spread account-meta">
        <small>
          {custom ? 'Custom' : card.unit === 'cash' ? 'Cash back' : card.program} · {alias}
        </small>
        <button
          className="remove-link"
          aria-label={'Remove ' + card.name + ' · ' + alias}
          aria-haspopup="dialog"
          onClick={remove}
        >
          <Trash2 size={14} aria-hidden /> Remove
        </button>
      </div>
      <div className="account-edit" id={panelId} hidden={!open}>
        <div className="row spread account-base">
          {card.network} · Base rate
          <b>{card.unit === 'cash' ? pct(card.base) : card.base + '×'}</b>
        </div>
        {custom ? (
          <>
            <p>
              Your rates · {pct(card.feePct ?? 0)} foreign fee
              {card.unit !== 'cash' && (
                <>
                  {' '}
                  · {card.cpp}¢ estimated, {card.cashCpp}¢ cash per{' '}
                  {card.unit === 'miles' ? 'mile' : 'point'}
                </>
              )}
            </p>
            {card.rules.map((rule) => (
              <div className="custom-rate row spread" key={rule.id}>
                {labels[rule.categories![0]]}
                <b>{card.unit === 'cash' ? pct(rule.rate) : rule.rate + '×'}</b>
              </div>
            ))}
            <button className="link bottom" onClick={edit}>
              Edit custom card
            </button>
          </>
        ) : (
          <>
            <p>{card.notes || 'Use the standard rate on eligible purchases.'}</p>
            {card.rules.length > 0 && (
              <details className="rates">
                <summary>Reward rates</summary>
                {card.rules.map((rule) => (
                  <div className="row spread custom-rate" key={rule.id}>
                    <span>
                      {rule.label}
                      {rule.starts && rule.ends && (
                        <small>
                          {rule.starts} to {rule.ends} (exclusive)
                        </small>
                      )}
                    </span>
                    <b>
                      {rule.incremental && '+'}
                      {card.unit === 'cash' ? pct(rule.rate) : rule.rate + '×'}
                    </b>
                  </div>
                ))}
                <small>Eligibility, caps and dates apply. Check issuer terms.</small>
              </details>
            )}
            <div className="pair">
              <label>
                Badge alias
                <input
                  maxLength={4}
                  placeholder={card.alias}
                  defaultValue={a.alias}
                  onBlur={(e) => patch({ alias: e.target.value.trim().slice(0, 4) || undefined })}
                />
              </label>
              <label>
                Foreign fee (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  step=".01"
                  defaultValue={a.feePct}
                  placeholder={card.feePct == null ? 'Unknown' : String(card.feePct)}
                  onBlur={(e) => {
                    if (e.target.validity.valid)
                      patch({ feePct: e.target.value === '' ? undefined : Number(e.target.value) })
                  }}
                />
              </label>
            </div>
            <AccountRules a={a} card={card} patch={patch} />
            <a className="bottom" target="_blank" rel="noreferrer" href={card.source}>
              Issuer terms <ArrowUpRight size={13} />
            </a>
          </>
        )}
      </div>
    </div>
  )
}

const issuers = [...new Set(cards.map((card) => card.issuer))].sort((a, b) => a.localeCompare(b))

function Options() {
  const [profile, set] = useState<Profile>()
  const [status, setStatus] = useState('Loading…')
  const [editor, setEditor] = useState<Card | 'new'>()
  const [expanded, setExpanded] = useState<string>()
  const [removing, setRemoving] = useState<string>()
  const focusAfterRemoval = useRef<number | null>(null)
  const [search, setSearch] = useState('')
  const [issuer, setIssuer] = useState('')
  useEffect(() => {
    send({ type: 'get' })
      .then((info) => {
        set(info.profile)
        setStatus('Saved locally')
      })
      .catch(() => setStatus('Reopen the extension to try again.'))
  }, [])
  useEffect(() => {
    function reload() {
      void send({ type: 'get' })
        .then(({ profile }) => set(profile))
        .catch(() => setStatus('Reload to try again.'))
    }
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [])
  useEffect(() => {
    // Wait until the dialog is gone and React has committed the new card list.
    const index = focusAfterRemoval.current
    if (removing || index === null) return
    focusAfterRemoval.current = null
    const buttons = document.querySelectorAll<HTMLButtonElement>('.account-toggle')
    const focus = buttons[Math.min(index, buttons.length - 1)] ?? document.getElementById('add-card')
    focus?.focus()
  }, [removing])
  if (!profile) return <main className="shell">{status}</main>
  const { wallet } = profile
  const catalog = catalogFor(profile, cards)
  const mine = wallet.map((a) => catalog.find((c) => c.id === a.cardId)!).filter(Boolean)
  const full = wallet.length >= 60
  const target = wallet.find((a) => a.id === removing)
  const targetCard = target && catalog.find((c) => c.id === target.cardId)
  async function change(fields: Partial<Profile>) {
    const next = currentProfile({ ...profile!, ...fields }, cards)
    set(next)
    setStatus('Saving…')
    try {
      await send({ type: 'save', profile: next })
      setStatus('Saved locally')
      return true
    } catch {
      set((current) => (current === next ? profile : current))
      setStatus('Save failed. Reload and retry.')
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
  function goTo(id: string) {
    // Fragment URLs would change the extension page URL verified by the worker.
    const target = document.getElementById(id)
    target?.scrollIntoView({ block: 'start' })
    target?.focus({ preventScroll: true })
  }
  const words = search.toLowerCase().trim().split(/\s+/)
  const visible = cards.filter((card) => {
    if (issuer && card.issuer !== issuer) return false
    const text = [card.issuer, card.name, card.network, card.alias, card.program].join(' ').toLowerCase()
    return words.every((word) => text.includes(word))
  })
  const badges = wallet.map((a) => a.alias || catalog.find((card) => card.id === a.cardId)?.alias)
  return (
    <main className="shell">
      {target && targetCard && (
        <RemoveCard
          profile={profile}
          account={target}
          card={targetCard}
          cancel={() => setRemoving(undefined)}
          removed={(next) => {
            focusAfterRemoval.current = wallet.indexOf(target)
            setRemoving(undefined)
            if (expanded === target.id) setExpanded(undefined)
            set(next)
            setStatus('Saved locally')
          }}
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
      <header className="row spread wallet-header">
        <Brand tagline />
        <nav aria-label="Wallet sections">
          <button onClick={() => goTo('wallet')}>Wallet</button>
          <button onClick={() => goTo('values')}>Point values</button>
          <button onClick={() => goTo('preferences')}>Preferences</button>
        </nav>
        <div className="row">
          <a href="demo.html" className="demo-link" aria-label="Try the demo" title="Try the demo">
            <Play size={14} aria-hidden="true" /> <span>Try the demo</span>
          </a>
          <ThemeToggle />
        </div>
      </header>
      <section id="wallet" tabIndex={-1}>
        <div className="wallet-intro row spread">
          <h1>
            Your cards <span>{String(wallet.length).padStart(2, '0')}</span>
          </h1>
          <div className="row">
            <button className="quiet" onClick={() => setEditor('new')} disabled={full}>
              Add custom card
            </button>
            <button
              id="add-card"
              className="primary"
              onClick={() => goTo('catalog-search')}
              disabled={full}
            >
              <Plus size={16} /> Add card
            </button>
          </div>
        </div>
        {full && <p>Wallet full. Remove an account to add another.</p>}
        {new Set(badges.map((value) => value?.toUpperCase())).size < badges.length && (
          <p className="notice">Two badges match. Edit one so you can tell the cards apart.</p>
        )}
        {!wallet.length ? (
          <div className="welcome">
            <div>
              <h2>Start with the cards you carry</h2>
              <p>Find each card by name below. No sign-in or card numbers needed.</p>
            </div>
            <div className="fan" aria-hidden>
              {['CSR', 'GOLD', 'APPL'].map((alias) => {
                const example = cards.find((c) => c.alias === alias)
                return example && <CardArt key={alias} card={example} />
              })}
            </div>
          </div>
        ) : (
          <div className="card-grid">
            {wallet.map((a) => {
              const card = catalog.find((c) => c.id === a.cardId)
              return card ? (
                <AccountRow
                  a={a}
                  key={a.id}
                  card={card}
                  patch={(v) =>
                    change({
                      wallet: wallet.map((entry) => (entry.id === a.id ? { ...entry, ...v } : entry)),
                    })
                  }
                  edit={() => setEditor(card)}
                  open={expanded === a.id}
                  toggle={() => setExpanded(expanded === a.id ? undefined : a.id)}
                  remove={() => setRemoving(a.id)}
                />
              ) : null
            })}
          </div>
        )}

        <div className="row spread wallet-hint">
          <small>
            {wallet.length
              ? 'Open a card to review rates. Card edits save automatically.'
              : 'Your wallet stays on this device.'}
          </small>
          <small className="saved" role="status">
            {status === 'Saved locally' && <Check size={13} />}
            {status}
          </small>
        </div>
      </section>
      <div className="grid wallet-settings">
        <div className="stack">
          <section className="panel">
            <div className="row spread">
              <h2>Card catalog</h2>
              <span className="chip" aria-live="polite">
                {issuer || search.trim() ? visible.length + ' of ' : ''}
                {cards.length} US products
              </span>
            </div>
            <div className="catalog-filters">
              <div className="search">
                <Search size={17} />
                <input
                  id="catalog-search"
                  aria-label="Search cards"
                  type="search"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Search cards or badges"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                aria-label="Filter by issuer"
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
              >
                <option value="">All issuers</option>
                {issuers.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </div>
            <div
              className="catalog-list"
              key={issuer + ':' + search}
              role="region"
              aria-label="Card results"
            >
              {visible.map((c) => {
                const added = mine.includes(c)
                return (
                  <div key={c.id} className="catalog row">
                    <CardArt card={c} mini />
                    <span className="grow">
                      <b>{c.name}</b>
                      <small>
                        {c.issuer} · {c.network}
                      </small>
                    </span>
                    <button
                      aria-label={(added ? 'Add another ' : 'Add ') + c.name}
                      disabled={full}
                      onClick={() => add(c)}
                      className={'add ' + (added ? 'added' : '')}
                      title={
                        added ? 'Already in wallet. Click to add another account.' : 'Add to wallet'
                      }
                    >
                      {added ? (
                        <>
                          <Check size={14} /> Added
                        </>
                      ) : (
                        <>
                          <Plus size={14} /> Add
                        </>
                      )}
                    </button>
                  </div>
                )
              })}
              {!visible.length && (
                <div className="empty">
                  <p>
                    {issuer
                      ? 'No ' + issuer + ' cards match your search.'
                      : 'No matching cards. Try a shorter name.'}
                  </p>
                  <button
                    className="link"
                    onClick={() => {
                      setSearch('')
                      setIssuer('')
                      document.getElementById('catalog-search')?.focus()
                    }}
                  >
                    {issuer ? 'Clear filters' : 'Clear search'}
                  </button>
                  {!full && (
                    <button className="link" onClick={() => setEditor('new')}>
                      Create a custom card
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
        <WalletSettings profile={profile} mine={mine} onSaved={set} editCard={setEditor} />
      </div>
      <footer>
        <div className="row local-note">
          <LockKeyhole size={14} />
          Topdeck checks stores and order totals on this device. It skips payment fields and sends no
          analytics.
        </div>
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
