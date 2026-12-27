import { useState } from 'react'
import { ArrowUpRight, ChevronRight, Trash2 } from 'lucide-react'
import type { Account, Card } from '@router/contracts'
import { CardArt } from '../../ui/CardArt'
import { labels, pct } from '../../lib/state'
import { isCustomCard } from '../../lib/custom'
import { AccountRules } from './AccountRules'
import { Rates, type Rate } from './Comparison'

export function AccountRow({
  rates,
  a,
  card,
  patch,
  remove,
  edit,
}: {
  rates: Rate[]
  a: Account
  card: Card
  patch: (v: Partial<Account>) => void
  remove: () => void
  edit: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const custom = isCustomCard(card)
  const name = card.name.startsWith('Amex ')
    ? card.name.replace(/^Amex /, 'American Express ')
    : !card.name.startsWith(card.issuer) && (/^(Sapphire |Freedom |Blue Cash )/.test(card.name)
      || ['Wells Fargo', 'Capital One', 'Bank of America'].includes(card.issuer))
      ? card.issuer + ' ' + card.name
      : card.name
  return (
    <details className="account" name="open-card">
      <summary className="comparison-row">
        <span className="row product">
          <span className="thumbnail"><CardArt card={card} /></span>
          <span>
            <b>{custom ? card.name : name}</b>
            <small>
              {custom ? 'Custom' : card.unit === 'cash' ? 'Cash back' : card.program}
              {a.alias && ' · ' + a.alias}
              {a.disabled && ' · Paused'}
            </small>
          </span>
        </span>
        <Rates rates={rates} />
        <ChevronRight size={20} className="chevron" aria-hidden />
      </summary>
      <div className="account-edit">
        <div className="account-preview">
          <CardArt card={card} />
          <small>{card.issuer} · {a.alias || card.alias}</small>
          <small>Card edits save automatically.</small>
        </div>
        <div className="account-controls">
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
                    onBlur={(e) => {
                      const alias = e.target.value.trim().slice(0, 4) || undefined
                      if (alias !== a.alias) patch({ alias })
                    }}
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
                      if (!e.target.validity.valid) return
                      const feePct = e.target.value === '' ? undefined : Number(e.target.value)
                      if (feePct !== a.feePct) patch({ feePct })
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
      </div>
    </details>
  )
}
