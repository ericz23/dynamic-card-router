import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  LockKeyhole,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { cards, catalogVersion } from '@router/catalog'
import type { Account, Card } from '@router/contracts'
import { Brand, Modes } from '../../ui/common'
import { CardArt } from '../../ui/CardArt'
import { ThemeToggle } from '../../ui/ThemeToggle'
import { catalogFor, currentProfile, labels, pct, type Profile } from '../../lib/state'
import { isCustomCard, updateCustom } from '../../lib/custom'
import { AccountRules } from './AccountRules'
import { CustomEditor } from './CustomEditor'
import { send } from '../../lib/client'
import './options.css'

function AccountRow({
  a,
  card,
  patch,
  remove,
  edit,
}: {
  a: Account
  card: Card
  patch: (v: Partial<Account>) => void
  remove: () => void
  edit: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const custom = isCustomCard(card)
  return (
    <details className="account" name="open-card">
      <summary>
        <CardArt card={card} />
        <span className="row spread">
          <b>{card.name}</b>
          <ChevronDown size={17} />
        </span>
        <small>
          {custom ? 'Custom' : card.unit === 'cash' ? 'Cash back' : card.program} ·{' '}
          {a.alias || card.alias}
        </small>
      </summary>
      <div className="account-edit">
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
            {confirm ? (
              <>
                <p>Delete this custom card and its rates from this device?</p>
                <div className="row spread">
                  <button className="link" onClick={() => setConfirm(false)}>
                    Cancel
                  </button>
                  <button className="link danger" onClick={remove}>
                    Confirm deletion
                  </button>
                </div>
              </>
            ) : (
              <div className="row spread bottom">
                <button className="link" onClick={edit}>
                  Edit custom card
                </button>
                <button className="link danger" onClick={() => setConfirm(true)}>
                  <Trash2 size={14} /> Delete custom card
                </button>
              </div>
            )}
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
            <div className="row spread bottom">
              <a target="_blank" rel="noreferrer" href={card.source}>
                Issuer terms <ArrowUpRight size={13} />
              </a>
              <button className="link danger" onClick={remove}>
                <Trash2 size={14} />
                Remove
              </button>
            </div>
          </>
        )}
      </div>
    </details>
  )
}

function Options() {
  const [profile, set] = useState<Profile>()
  const [status, setStatus] = useState('Loading…')
  const [editor, setEditor] = useState<Card | 'new'>()
  const [search, filter] = useState('')
  const [reset, confirmReset] = useState(false)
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
  if (!profile) return <main className="shell">{status}</main>
  const { wallet, prefs } = profile
  const catalog = catalogFor(profile, cards)
  const mine = wallet.map((a) => catalog.find((c) => c.id === a.cardId)!).filter(Boolean)
  const full = wallet.length >= 60
  const programs = [...new Set(mine.filter((c) => c.unit !== 'cash').map((c) => c.program))]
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
    const text = [card.issuer, card.name, card.network, card.alias, card.program].join(' ').toLowerCase()
    return words.every((word) => text.includes(word))
  })
  const badges = wallet.map((a) => a.alias || catalog.find((card) => card.id === a.cardId)?.alias)
  return (
    <main className="shell">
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
        <Brand />
        <nav aria-label="Wallet sections">
          <button onClick={() => goTo('wallet')}>Wallet</button>
          <button onClick={() => goTo('values')}>Point values</button>
          <button onClick={() => goTo('preferences')}>Preferences</button>
        </nav>
        <div className="row">
          <a href="demo.html" className="demo-link">
            <Play size={14} /> Try the demo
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
            <button className="primary" onClick={() => goTo('catalog-search')} disabled={full}>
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
            })}
          </div>
        )}

        <div className="row spread wallet-hint">
          <small>
            {wallet.length
              ? 'Open a card to review rates and edit your settings.'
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
                {search.trim() ? visible.length + ' of ' : ''}
                {cards.length} US products
              </span>
            </div>
            <div className="search">
              <Search size={17} />
              <input
                id="catalog-search"
                aria-label="Search cards"
                type="search"
                autoComplete="off"
                spellCheck={false}
                placeholder="Search by card, issuer or badge"
                value={search}
                onChange={(e) => filter(e.target.value)}
              />
            </div>
            <div className="catalog-list" key={search} role="region" aria-label="Card results">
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
                  <p>No matching cards. Try the issuer or a shorter name.</p>
                  <button className="link" onClick={() => filter('')}>
                    Clear search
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
        <div className="stack">
          <section className="panel" id="values" tabIndex={-1}>
            <h2>Point values</h2>
            <p>Optimize each purchase for</p>
            <Modes
              prefs={prefs}
              programs={[...programs, 'Cash']}
              onChange={(p) => change({ prefs: p })}
            />
            <p>
              {prefs.mode === 'cash'
                ? 'Cashback uses fixed cash values, including any you enter for custom cards. Merchant eligibility may still vary.'
                : prefs.mode === 'value'
                  ? 'Cash equivalent compares estimated dollar values after foreign fees. Adjust your assumptions below.'
                  : 'Earn the chosen currency first. If unavailable, fall back to the highest estimated value.'}
            </p>
            {programs.map((program) => {
              const c = mine.find((card) => card.program === program)!
              if (isCustomCard(c))
                return (
                  <div className="row spread inline custom-rate" key={program}>
                    {program}
                    <button className="link" onClick={() => setEditor(c)}>
                      {c.cpp}¢ · Edit
                    </button>
                  </div>
                )
              return (
                <label className="row spread inline" key={program}>
                  {program}
                  <span>
                    <input
                      aria-label={program + ' cents per point'}
                      type="number"
                      step=".0001"
                      min=".0001"
                      max="1000"
                      defaultValue={prefs.values?.[program] ?? c.cpp}
                      onBlur={(e) => {
                        if (e.target.validity.valid && Number(e.target.value) > 0)
                          change({
                            prefs: {
                              ...prefs,
                              values: { ...prefs.values, [program]: Number(e.target.value) },
                            },
                          })
                      }}
                    />{' '}
                    ¢
                  </span>
                </label>
              )
            })}
            {!!programs.length && <small>Personal estimates in cents per point or mile.</small>}
          </section>
          <section className="panel device" id="preferences" tabIndex={-1}>
            <h2>Preferences</h2>

            <label className="row">
              <input
                type="checkbox"
                checked={profile.overlays}
                onChange={(e) => change({ overlays: e.target.checked })}
              />
              Show checkout suggestions
            </label>
            <p>
              Stores can see on-page suggestions. Turn this off to keep recommendations in the toolbar
              and popup.
            </p>
            {profile.muted.map((k) => (
              <button
                className="chip"
                key={k}
                onClick={() => change({ muted: profile.muted.filter((x) => x !== k) })}
              >
                Unmute {k} <X size={13} />
              </button>
            ))}
            {Object.entries(profile.overrides).map(([k, v]) => (
              <button
                key={k}
                className="chip"
                onClick={() => {
                  const overrides = { ...profile.overrides }
                  delete overrides[k]
                  change({ overrides })
                }}
              >
                Forget {k} · {v} <X size={13} />
              </button>
            ))}
            <div className="row bottom">
              {reset ? (
                <>
                  <button
                    className="primary"
                    onClick={async () => {
                      set((await send({ type: 'reset' })).profile)
                      confirmReset(false)
                    }}
                  >
                    Clear wallet and settings
                  </button>
                  <button className="link" onClick={() => confirmReset(false)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button className="link danger" onClick={() => confirmReset(true)}>
                  Reset all local data
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
      <footer>
        <div className="row local-note">
          <LockKeyhole size={14} />
          Card Router checks stores and order totals on this device. It skips payment fields and sends no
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
        ), with issuer corrections. Catalog {catalogVersion}. Estimates only.{' '}
        <a href="licenses/NOTICE.txt" target="_blank" rel="noreferrer">
          Overture Maps data and licenses
        </a>
      </footer>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<Options />)
