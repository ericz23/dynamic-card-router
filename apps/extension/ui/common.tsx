import { useState, type ReactNode } from 'react'
import { ArrowUpRight, ChevronDown, Check, CircleAlert, Layers2, Sparkles } from 'lucide-react'
import type { Account, Card, Preferences, RankResult } from '@router/contracts'
import { dollars, pct } from '../lib/state'
import './style.css'

export function Brand() {
  return (
    <span className="brand">
      <span className="mark">
        <Layers2 size={19} />
      </span>
      Card Router
    </span>
  )
}
export function CardIcon({ card }: { card: Card }) {
  const palette = ['#254459', '#325D83', '#1D685A', '#765131', '#984130', '#544764', '#855813']
  const i = Array.from(card.id).reduce((a, b) => a + b.charCodeAt(0), 0) % palette.length
  return (
    <span aria-hidden className="mini" style={{ backgroundColor: palette[i] }}>
      {card.alias.slice(0, 4)}
    </span>
  )
}
export const titles = {
  value: 'Cash equivalent',
  cash: 'Guaranteed cashback',
  preferred: 'Preferred currency',
}
export function Modes({
  prefs,
  programs,
  onChange,
  compact = false,
}: {
  prefs: Preferences
  programs: string[]
  onChange: (p: Preferences) => void
  compact?: boolean
}) {
  const modes = ['value', 'cash', 'preferred'] as const
  const options = programs.length ? programs : ['Cash']
  return (
    <div className="modes">
      <div className="seg" role="group" aria-label="Optimization mode">
        {modes.map((mode, i) => (
          <button
            key={mode}
            aria-label={titles[mode]}
            title={titles[mode]}
            aria-pressed={prefs.mode === mode}
            onClick={() =>
              onChange({
                ...prefs,
                mode,
                preferred:
                  prefs.preferred && options.includes(prefs.preferred) ? prefs.preferred : options[0],
              })
            }
          >
            {compact ? ['Value', 'Cashback', 'Preferred'][i] : titles[mode]}
          </button>
        ))}
      </div>
      {prefs.mode === 'preferred' && (
        <label className="row inline">
          Earn first
          <select
            value={prefs.preferred || options[0]}
            onChange={(e) => onChange({ ...prefs, preferred: e.target.value })}
          >
            {[...new Set([...options, ...(prefs.preferred ? [prefs.preferred] : [])])].map((program) => (
              <option key={program}>{program}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}
export function Ranking({
  result,
  catalog,
  wallet,
  children,
}: {
  children?: ReactNode
  result: RankResult
  catalog: Card[]
  wallet: Account[]
}) {
  const [open, expand] = useState('')
  const q = result.winner
  const card = catalog.find((c) => c.id === q?.cardId)
  if (!q || !card)
    return (
      <div className="panel">
        <h3>No eligible card</h3>
        {result.warnings.join(' ') || 'Add a card in Wallet to get started.'}
        {children}
      </div>
    )
  // A preferred program can outrank a better cash equivalent. Only show
  // a positive difference over the strongest net alternative.
  const alternatives = result.ranked.filter(
    (item) => item.accountId !== q.accountId && item.netCents != null,
  )
  const runner = alternatives.length
    ? alternatives.reduce((a, b) => (a.netCents! >= b.netCents! ? a : b))
    : undefined
  const gain =
    !q.tied && q.netCents != null && runner?.netCents != null ? q.netCents - runner.netCents : 0
  const notes = [...new Set([...result.warnings, ...q.warnings])]
  const alias = (id: string) => wallet.find((a) => a.id === id)?.alias
  return (
    <>
      <div className="hero" aria-live="polite" aria-atomic="true">
        <div className="row spread">
          <span className="eyebrow">
            <Sparkles size={13} /> {q.tied ? 'Tied for best' : 'Recommended'}
          </span>
          <span className="tag">{alias(q.accountId) || card.alias}</span>
        </div>
        <h2 data-testid="winner">{card.name}</h2>
        <div className="reward">
          <strong>{q.netCents == null ? pct(q.netPct) : dollars(q.netCents)}</strong>
          <span>{q.netCents == null ? 'estimated return' : pct(q.netPct) + ' estimated net'}</span>
        </div>
        <div className="formula">
          {q.reasons.join(' · ')}
          {gain > 0 && runner && (
            <div className="advantage">
              {dollars(gain)} more than{' '}
              {alias(runner.accountId) || catalog.find((c) => c.id === runner.cardId)?.name}
            </div>
          )}
        </div>
      </div>
      {notes.length > 0 && (
        <div className="notice">
          <CircleAlert size={15} />
          <div>
            {notes.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
        </div>
      )}
      {children}
      <div className="row spread subhead">
        <h3>Compare cards</h3>
        <span className="muted">{q.netCents == null ? 'Net rate' : 'Net value'}</span>
      </div>
      <div className="comparison">
        {result.ranked.map((item) => {
          const c = catalog.find((card) => card.id === item.cardId)!
          const chosen = q.accountId === item.accountId
          return (
            <div className="rank" data-best={chosen} key={item.accountId}>
              <button
                className="row"
                aria-expanded={open === item.accountId}
                onClick={() => expand(open === item.accountId ? '' : item.accountId)}
              >
                <CardIcon card={c} />
                <span className="grow">
                  <b>
                    {c.name} {chosen && <Check className="check" size={15} />}
                  </b>
                  <small>
                    {alias(item.accountId) && alias(item.accountId) + ' · '}
                    {item.unit === 'cash'
                      ? pct(item.rate) + ' back'
                      : Number(item.rate.toFixed(2)) + '× ' + item.program}
                  </small>
                </span>
                <b>{item.netCents == null ? pct(item.netPct) : dollars(item.netCents)}</b>
                <ChevronDown size={14} />
              </button>
              {open === item.accountId && (
                <div className="detail">
                  {item.reasons.map((r) => (
                    <div key={r}>{r}</div>
                  ))}
                  {item.unit !== 'cash' && (
                    <div>
                      {item.cpp}¢ per {item.unit === 'miles' ? 'mile' : 'point'}
                      {item.units != null ? ' · ' + Number(item.units.toFixed(2)) + ' earned' : ''}
                    </div>
                  )}
                  {!!item.feeCents && <div>Foreign fee {dollars(item.feeCents)}</div>}
                  {item.warnings.length > 0 && <p>{item.warnings.join(' ')}</p>}
                  {c.issuer !== 'Demo' && c.issuer !== 'Custom' && (
                    <a href={c.source} target="_blank" rel="noreferrer">
                      Issuer terms · {c.verified} <ArrowUpRight size={12} />
                    </a>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
