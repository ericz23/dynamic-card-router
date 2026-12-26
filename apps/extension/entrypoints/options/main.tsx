import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, Check, ChevronDown, Play, Plus, Search, Trash2, X } from 'lucide-react'
import { cards } from '@router/catalog'
import type { Account, Card } from '@router/contracts'
import { Brand, CardIcon, Modes } from '../../ui/common'
import { currentProfile, dollars, pct, type Profile, toCents } from '../../lib/state'
import { send } from '../../lib/client'

function AccountRow({
  a,
  card,
  patch,
  remove,
}: {
  a: Account
  card: Card
  patch: (v: Partial<Account>) => void
  remove: () => void
}) {
  const caps = new Map(card.rules.flatMap((r) => (r.cap ? [[r.cap.group, r.cap] as const] : [])))
  return (
    <details className="account">
      <summary className="row">
        <CardIcon card={card} />
        <span className="grow">
          <b>{card.name}</b>
          <small>
            {a.alias || card.alias} · {card.network} ·{' '}
            {card.unit === 'cash' ? pct(card.base) : card.base + '×'} base
          </small>
        </span>
        <ChevronDown size={16} />
      </summary>
      <div className="account-edit">
        <p>{card.notes || 'Use the standard rate on eligible purchases.'}</p>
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
        {card.rules.some((r) => r.member) && (
          <label className="row">
            <input
              type="checkbox"
              checked={!!a.member}
              onChange={(e) => patch({ member: e.target.checked })}
            />
            Eligible Prime membership
          </label>
        )}
        {card.rules.some((r) => r.activation) && (
          <label>
            Quarterly bonus
            <select
              value={a.activated === undefined ? '' : String(a.activated)}
              onChange={(e) =>
                patch({ activated: e.target.value === '' ? undefined : e.target.value === 'true' })
              }
            >
              <option value="">Not sure</option>
              <option value="true">Activated with issuer</option>
              <option value="false">Inactive</option>
            </select>
          </label>
        )}
        {[...caps].map(([name, cap]) => (
          <label className="capitalize" key={name}>
            {name} · spend left this {cap.period} ($)
            <input
              type="number"
              step=".01"
              min={0}
              max={cap.limitCents / 100}
              placeholder={'Unknown · limit ' + dollars(cap.limitCents)}
              defaultValue={a.remaining?.[name] != null ? a.remaining[name] / 100 : ''}
              onBlur={(e) => {
                const value = toCents(e.target.value)
                const remaining = { ...a.remaining }
                if (e.target.value === '') delete remaining[name]
                else if (value !== undefined && value <= cap.limitCents) remaining[name] = value
                else {
                  e.target.reportValidity()
                  return
                }
                patch({ remaining })
              }}
            />
          </label>
        ))}
        <div className="row spread bottom">
          <a target="_blank" rel="noreferrer" href={card.source}>
            Issuer terms <ArrowUpRight size={13} />
          </a>
          <button className="link danger" onClick={remove}>
            <Trash2 size={14} />
            Remove
          </button>
        </div>
      </div>
    </details>
  )
}

function Options() {
  const [profile, set] = useState<Profile>()
  const [status, setStatus] = useState('Loading…')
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
  const mine = wallet.map((a) => cards.find((c) => c.id === a.cardId)!).filter(Boolean)
  const programs = [...new Set(mine.filter((c) => c.unit !== 'cash').map((c) => c.program))]
  function change(fields: Partial<Profile>) {
    const next = currentProfile({ ...profile!, ...fields }, cards)
    set(next)
    setStatus('Saving…')
    void send({ type: 'save', profile: next })
      .then(() => setStatus('Saved locally'))
      .catch(() => setStatus('Save failed. Reload and retry.'))
  }
  function add(card: Card) {
    const id = crypto.randomUUID()
    const count = wallet.filter((a) => a.cardId === card.id).length
    change({
      wallet: [
        ...wallet,
        { id, cardId: card.id, alias: count ? card.alias.slice(0, 3) + (count + 1) : undefined },
      ],
    })
  }
  const visible = cards.filter((c) =>
    (c.issuer + ' ' + c.name + ' ' + c.network + ' ' + c.alias)
      .toLowerCase()
      .includes(search.toLowerCase().trim()),
  )
  return (
    <main className="shell">
      <header className="row spread">
        <Brand />
        <a href="demo.html" className="quiet">
          <Play size={15} /> Try the demo
        </a>
      </header>
      <div className="intro">
        <div className="eyebrow">Personal wallet</div>
        <h1>Pick your cards</h1>
        <p>Add by product name. No account sign-in or card numbers needed.</p>
      </div>
      <div className="grid">
        <div className="stack">
          <section className="panel">
            <div className="row spread">
              <h2>Card catalog</h2>
              <span className="chip">{cards.length} products</span>
            </div>
            <div className="search">
              <Search size={17} />
              <input
                aria-label="Search cards"
                placeholder="Search issuer or card name"
                value={search}
                onChange={(e) => filter(e.target.value)}
              />
            </div>
            {visible.map((c) => {
              const added = mine.includes(c)
              return (
                <div key={c.id} className="catalog row">
                  <CardIcon card={c} />
                  <span className="grow">
                    <b>{c.name}</b>
                    <small>
                      {c.issuer} · {c.network}
                    </small>
                  </span>
                  <button
                    aria-label={(added ? 'Add another ' : 'Add ') + c.name}
                    onClick={() => add(c)}
                    className={'add ' + (added ? 'added' : '')}
                    title={added ? 'Add a second account' : 'Add to wallet'}
                  >
                    {added ? (
                      <>
                        <Check size={14} /> +1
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
            {!visible.length && <p>No matching card. Try the issuer, product name or badge.</p>}
          </section>
          <section className="panel">
            <h2>On this device</h2>
            <p>
              Broad access lets Card Router detect stores and checkout totals on websites. It skips
              payment fields and keeps recommendations local. No analytics or background AI in this
              build.
            </p>
            <label className="row">
              <input
                type="checkbox"
                checked={profile.overlays}
                onChange={(e) => change({ overlays: e.target.checked })}
              />
              Show checkout suggestions
            </label>
            <p>
              Pin Card Router for the badge. The merchant page can see an on-page suggestion. Turn
              suggestions off for badge-only use.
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
        <div className="stack">
          <section className="panel">
            <div className="row spread">
              <h2>My wallet · {wallet.length}</h2>
              <small className="saved" role="status">
                <Check size={13} />
                {status}
              </small>
            </div>
            {!wallet.length ? (
              <div className="empty">Select a card from the catalog to get started.</div>
            ) : (
              <>
                <p>
                  Expand a card to edit caps, activation and fees. Update remaining spend manually after
                  purchases.
                </p>
                {wallet.map((a) => {
                  const card = cards.find((c) => c.id === a.cardId)
                  return card ? (
                    <AccountRow
                      a={a}
                      key={a.id}
                      card={card}
                      patch={(v) =>
                        change({
                          wallet: wallet.map((entry) =>
                            entry.id === a.id ? { ...entry, ...v } : entry,
                          ),
                        })
                      }
                      remove={() => {
                        const stamps = { ...profile.stamps }
                        delete stamps[a.id]
                        change({ wallet: wallet.filter((x) => x.id !== a.id), stamps })
                      }}
                    />
                  ) : null
                })}
              </>
            )}
          </section>
          <section className="panel">
            <h2>What matters most?</h2>
            <Modes
              compact
              prefs={prefs}
              programs={[...programs, 'Cash']}
              onChange={(p) => change({ prefs: p })}
            />
            <p>
              {prefs.mode === 'cash'
                ? 'Guaranteed cashback uses documented cash redemption floors. Merchant eligibility may still vary.'
                : prefs.mode === 'value'
                  ? 'Cash equivalent compares estimated dollar values after foreign fees. Adjust your assumptions below.'
                  : 'Earn the chosen currency first. If unavailable, fall back to the highest estimated value.'}
            </p>
            {programs.map((program) => {
              const c = mine.find((card) => card.program === program)!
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
          <section className="panel guide">
            <h3>Ready to try it?</h3>
            <p>
              Pin the extension and refresh an open store. At checkout, click the badge for the full
              comparison.
            </p>
            <a href="demo.html">
              Open offline demo <ArrowUpRight size={15} />
            </a>
          </section>
        </div>
      </div>
      <footer>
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
