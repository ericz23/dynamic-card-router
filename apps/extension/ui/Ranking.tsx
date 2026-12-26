import { useState } from 'react'
import { ArrowUpRight, ChevronDown, Check, Info } from 'lucide-react'
import type { Account, Card, Quote, RankResult } from '@router/contracts'
import { dollars, pct } from '../lib/state'
import { CardArt } from './CardArt'
import './ranking.css'

const value = (q: Quote) => (q.netCents == null ? pct(q.netPct) : dollars(q.netCents))
const rate = (q: Quote) => (q.unit === 'cash' ? pct(q.rate) + ' back' : Number(q.rate.toFixed(2)) + '×')
const units = (q: Quote) => (q.units == null ? '' : Number(q.units.toFixed(2)).toLocaleString('en-US'))

function Breakdown({ item, card }: { item: Quote; card: Card }) {
  return (
    <div className="detail">
      <h3>{item.unit === 'cash' ? 'Cash back' : item.program}</h3>
      {item.reasons.map((reason) => (
        <div key={reason}>{reason}</div>
      ))}
      {item.unit !== 'cash' && (
        <div>
          {item.cpp}¢ per {item.unit === 'miles' ? 'mile' : 'point'}
          {item.units != null && ' · ' + units(item) + ' earned'}
        </div>
      )}
      {!!item.feeCents && item.grossCents != null && (
        <>
          <div className="row spread">
            Gross rewards <b>{dollars(item.grossCents)}</b>
          </div>
          <div className="row spread">
            Foreign fee <b>−{dollars(item.feeCents)}</b>
          </div>
        </>
      )}
      <div className="row spread detail-total">
        Estimated net {item.netCents == null ? 'rate' : 'value'}
        <b>
          {value(item)}
          {item.netCents != null && ' · ' + pct(item.netPct)}
        </b>
      </div>
      {!!item.warnings.length && <p>{item.warnings.join(' ')}</p>}
      {card.issuer !== 'Demo' && card.issuer !== 'Custom' && (
        <a href={card.source} target="_blank" rel="noreferrer">
          Issuer terms · {card.verified} <ArrowUpRight size={12} />
        </a>
      )}
    </div>
  )
}

export function Ranking({
  result,
  catalog,
  wallet,
}: {
  result: RankResult
  catalog: Card[]
  wallet: Account[]
}) {
  const [open, expand] = useState('')
  const [showAll, setShowAll] = useState(false)
  const q = result.winner
  const card = catalog.find((c) => c.id === q?.cardId)
  if (!q || !card)
    return (
      <div className="panel">
        <h3>No eligible card</h3>
        {result.warnings.join(' ') || 'Add a card in Wallet to get started.'}
      </div>
    )
  const alternatives = result.ranked.filter((item) => item.accountId !== q.accountId)
  // Preferred currency can beat a higher cash equivalent. Compare net values
  // on a common scale and only claim savings over the strongest alternative.
  const runner = alternatives.reduce<Quote | undefined>(
    (best, item) => ((item.netCents ?? -Infinity) > (best?.netCents ?? -Infinity) ? item : best),
    undefined,
  )
  const gain =
    !q.tied && q.netCents != null && runner?.netCents != null ? q.netCents - runner.netCents : 0
  const net = (item: Quote) => item.netCents ?? item.netPct
  const max = Math.max(0, ...result.ranked.map(net))
  const notes = [...new Set([...result.warnings, ...(open === q.accountId ? [] : q.warnings)])]
  const alias = (id: string) => wallet.find((a) => a.id === id)?.alias
  const toggle = (item: Quote) => ({
    'aria-expanded': open === item.accountId,
    onClick: () => expand(open === item.accountId ? '' : item.accountId),
  })
  const extra = alternatives.slice(2)
  const renderAlternative = (item: Quote) => {
    const c = catalog.find((card) => card.id === item.cardId)!
    return (
      <div className="rank" key={item.accountId}>
        <button className="row" {...toggle(item)}>
          <CardArt card={c} mini />
          <span className="grow">
            {c.name}
            {alias(item.accountId) && ' · ' + alias(item.accountId)}
            {max > 0 && net(item) >= 0 && (
              <span className="meter" aria-hidden>
                <span style={{ width: (net(item) / max) * 100 + '%' }} />
              </span>
            )}
          </span>
          <span className="rate">{rate(item)}</span>
          <b>{value(item)}</b>
          <ChevronDown size={15} />
        </button>
        {open === item.accountId && <Breakdown item={item} card={c} />}
      </div>
    )
  }
  return (
    <>
      <div className="hero" aria-live="polite" aria-atomic="true">
        <button
          className="best"
          {...toggle(q)}
          aria-label={
            card.name +
            ' · ' +
            (alias(q.accountId) || card.alias) +
            ' · ' +
            value(q) +
            ' · Reward details'
          }
        >
          <span className="featured" key={q.accountId}>
            <CardArt card={card} />
            <span className="best-pill">
              <Check size={13} strokeWidth={2.8} />
              {q.tied ? 'Tied for best' : 'Best card'}
            </span>
          </span>
          <span className="row winner-title">
            <span className="grow" data-testid="winner">
              {card.name}
            </span>
            <span className="tag">{alias(q.accountId) || card.alias}</span>
            <ChevronDown size={16} />
          </span>
          <span className="row spread reward">
            <span>
              <span className="eyebrow">{q.netCents == null ? 'Est. net rate' : 'Est. rewards'}</span>
              <strong>{value(q)}</strong>
            </span>
            <span className="formula">
              {q.unit !== 'cash' &&
                q.units != null &&
                units(q) + (q.unit === 'miles' ? ' miles · ' : ' pts · ')}
              {rate(q)}
              {q.unit !== 'cash' && q.units == null && ' ' + q.unit}
              {gain > 0 && runner ? (
                <span className="advantage">
                  {dollars(gain)} more than{' '}
                  {alias(runner.accountId) || catalog.find((c) => c.id === runner.cardId)?.name}
                </span>
              ) : (
                <span>
                  {q.netCents == null ? 'Add a total for dollars' : pct(q.netPct) + ' net return'}
                </span>
              )}
            </span>
          </span>
        </button>
        {open === q.accountId && <Breakdown card={card} item={q} />}
      </div>
      {notes.length > 0 && (
        <div className="notes">
          <Info size={14} />
          <div>
            {notes.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
        </div>
      )}
      {alternatives.length > 0 && (
        <section className="comparison" aria-label="Compare cards">
          {alternatives.slice(0, 2).map(renderAlternative)}
          {extra.length > 0 && (
            <button
              className="compare-more link"
              aria-expanded={showAll}
              onClick={() => {
                if (showAll && extra.some((item) => item.accountId === open)) expand('')
                setShowAll(!showAll)
              }}
            >
              {showAll
                ? 'Show fewer cards'
                : `Show ${extra.length} more ${extra.length === 1 ? 'card' : 'cards'}`}
              <ChevronDown size={14} />
            </button>
          )}
          {showAll && extra.map(renderAlternative)}
        </section>
      )}
    </>
  )
}
