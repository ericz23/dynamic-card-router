import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cards } from '@router/catalog'
import {
  cardInfo, categories, earn, ids, months, monthIndex, rewardValue, sum,
  type CardId, type PointValues, type Quote, type Transaction,
} from '../../lib/spending'
import { dollars } from '../../lib/state'
import { CardArt } from '../../ui/CardArt'
import { WalletDialog } from './WalletDialog'

export function SampleCard({ id }: { id: CardId }) {
  const card = cards.find((c) => c.id === cardInfo[id].cardId)!
  return <span className="spend-art"><CardArt card={card} /></span>
}

export function purchaseDate(t: Transaction) {
  return months[monthIndex(t.date)].slice(0, 3) + ' ' + Number(t.date.slice(-2))
}

export function percentage(amount: number, total: number, precision = 2) {
  return total ? ((amount * 100) / total).toFixed(precision) + '%' : '—'
}

export function quantity(id: CardId, rows: Transaction[]) {
  return id === 'active' ? dollars(sum(rows, 'earned')) : sum(rows, 'points').toLocaleString('en-US') + ' pts'
}

function quoteLabel(q: Quote) {
  return q.id === 'active' ? dollars(q.amount) : q.points.toLocaleString('en-US') + ' pts'
}

function Detail({ label, value, hint }: { label: ReactNode; value: string; hint?: string }) {
  return (
    <div className="row spread spend-detail">
      <span>{label}{hint && <small>{hint}</small>}</span>
      <span>{value}</span>
    </div>
  )
}

function DemoValues({ cpp, apply }: { cpp: PointValues; apply: (next: PointValues) => void }) {
  const [values, setValues] = useState({ reserve: String(cpp.reserve / 100), gold: String(cpp.gold / 100) })
  return (
    <form onSubmit={(e) => {
      e.preventDefault()
      apply({
        reserve: Math.round(Number(values.reserve) * 100),
        gold: Math.round(Number(values.gold) * 100),
      })
    }}>
      <p>These point values apply only to the spending demo. Reloading restores 1¢ per point.</p>
      {(['reserve', 'gold'] as const).map((id) => (
        <label key={id} className="row spread spend-detail">
          {cardInfo[id].program}
          <span className="row">
            <input
              type="number" step="0.01" min="0.01" max="5" required
              aria-label={cardInfo[id].program + ' cents per point'}
              value={values[id]}
              onChange={(e) => setValues({ ...values, [id]: e.target.value })}
            /> ¢
          </span>
        </label>
      ))}
      <p>Enter 0.01 to 5 cents per point. Cash back keeps its dollar value.</p>
      <div className="row spread dialog-actions">
        <button type="button" className="link" onClick={() => setValues({ reserve: '1', gold: '1' })}>
          Restore 1¢ values
        </button>
        <button className="primary" type="submit">Apply to demo</button>
      </div>
    </form>
  )
}

export type SpendingPanel =
  | 'about' | 'opportunities' | 'rewards' | 'settings'
  | { card: CardId }
  | { purchase: Transaction; fromReview?: boolean }

type Props = {
  panel: SpendingPanel
  open: (panel: SpendingPanel) => void
  close: () => void
  rows: Transaction[]
  cpp: PointValues
  changeValues: (values: PointValues) => void
  filter: (id: CardId) => void
  reset: () => void
}

export function SpendingDetails({ panel, open, close, rows, cpp, changeValues, filter, reset }: Props) {
  function show(title: string, children: ReactNode, action?: ReactNode) {
    return (
      <WalletDialog key={title} title={title} close={close}>
        <div className="spend-dialog">
          <small>Spending prototype · Synthetic data only</small>
          {children}
          {action && (
            <div className="row spread dialog-actions">
              {action}
              <button className="primary" onClick={close}>Done</button>
            </div>
          )}
        </div>
      </WalletDialog>
    )
  }

  if (panel === 'about') return show('About this prototype', (
    <>
      <p>This preview uses 596 fictional purchases from December 2025 through November 2026.
        It never tracks purchases or connects to a bank. Your next card uses sample cards unless
        you choose to compare your saved wallet against the same fictional spending.</p>
      <h3>Explore the sample</h3>
      <p>Choose a month and card, then select a category to filter the monthly dashboard. The annual comparison always includes all 12 months.
        The chart compares cumulative spending with the previous sample month when available.</p>
      <h3>Automatic credits</h3>
      <p>Credits uses a separate sample from December 27 through January 2. Play the demo to see
        how purchases, reimbursements and renewals affect unused credits. The reminders and
        checkout examples are previews only. Reloading resets both tabs.</p>
      <h3>How rewards work</h3>
      <p>Each sample purchase earns whole points or cash back rounded to the nearest cent.
        Monthly estimates assume direct bookings, eligible purchases and no caps or fees.</p>
      <p>Potential extra rewards compare the card used with all three example cards.
        They are separate from estimated rewards earned.</p>
    </>
  ), <button className="link" onClick={reset}>Reset demo</button>)

  if (panel === 'settings') return show('Demo settings', <DemoValues cpp={cpp} apply={changeValues} />)

  if (panel === 'rewards') {
    const total = rewardValue(rows, cpp)
    return show('Estimated rewards', (
      <>
        <p>Each program’s points are valued together before rounding to cents.</p>
        {ids.map((id) => {
          const purchases = rows.filter((t) => t.card === id)
          return (
            <Detail key={id} label={cardInfo[id].program} value={dollars(rewardValue(purchases, cpp))}
              hint={id === 'active' ? 'Cash back at 2%' : quantity(id, purchases) + ' × ' + cpp[id] / 100 + '¢ per point'}
            />
          )
        })}
        <Detail label={<b>Estimated value</b>} value={dollars(total)}
          hint={sum(rows) ? percentage(total, sum(rows)) + ' return on spending' : undefined} />
        <p>This estimate excludes fees, interest, welcome bonuses, credits and redemptions.
          It does not represent a cash balance or a discount at checkout.</p>
      </>
    ), <button className="link" onClick={() => open('settings')}>Adjust point values</button>)
  }

  if (panel === 'opportunities') {
    const misses = rows.filter((t) => t.gap > 0).sort((a, b) => b.gap - a.gap)
    return show('Potential extra rewards', (
      <>
        <h3 className="spend-gap">{dollars(sum(misses, 'gap'))} more</h3>
        <p>These purchases could have earned more with another sample card.
          Select one to compare all three cards.</p>
        {misses.map((t) => (
          <button key={t.i} className="row spread spend-detail"
            onClick={() => open({ purchase: t, fromReview: true })}>
            <span>{purchaseDate(t)} · {t.merchant}
              <small>{cardInfo[t.card].short} → {cardInfo[t.best.id].short}</small>
            </span>
            <span className="row">+{dollars(t.gap)} <ChevronRight size={16} /></span>
          </button>
        ))}
        <p>These per-purchase estimates assume every card was eligible.</p>
      </>
    ))
  }

  if ('card' in panel) {
    const id = panel.card
    const purchases = rows.filter((t) => t.card === id)
    const total = sum(purchases)
    const value = rewardValue(purchases, cpp)
    const groups = categories.map((category) => ({
      category, spent: sum(purchases.filter((t) => t.category === category)),
    })).filter((g) => g.spent).sort((a, b) => b.spent - a.spent)
    return show(cardInfo[id].name, (
      <>
        <Detail label={<span className="row"><SampleCard id={id} /> Spent</span>} value={dollars(total)} />
        <Detail label="Estimated rewards" hint={quantity(id, purchases)} value={dollars(value)} />
        <Detail label="Effective return" value={percentage(value, total)} />
        <Detail label="Potential extra rewards" value={dollars(sum(purchases, 'gap'))} />
        <h3>Spending by category</h3>
        {groups.map(({ category, spent }) => <Detail key={category} label={category} value={dollars(spent)} />)}
        <div className="row spread dialog-actions">
          <button className="link" onClick={close}>Close</button>
          <button className="primary" onClick={() => filter(id)}>Show only this card</button>
        </div>
      </>
    ))
  }

  const t = panel.purchase
  const used = earn(t, t.card, cpp)
  const quotes = ids.map((id) => earn(t, id, cpp)).sort((a, b) => b.amount - a.amount)
  return show(t.merchant, (
    <>
      <p>{purchaseDate(t)}, {t.date.slice(0, 4)} · {t.category}</p>
      <Detail label="Purchase" value={dollars(t.cents)} />
      <Detail label={cardInfo[t.card].name} value={dollars(t.earned)}
        hint={quoteLabel(used) + ' at ' + t.rate + (t.card === 'active' ? '%' : '×')} />
      <h3>{t.gap ? 'A better option in this wallet' : 'Best value in this wallet'}</h3>
      <p>{t.gap
        ? cardInfo[t.best.id].name + ' would earn ' + quoteLabel(t.best) + ' at ' +
          t.best.rate + (t.best.id === 'active' ? '%' : '×') + '. That’s ' + dollars(t.gap) + ' more on this purchase.'
        : 'The selected card matches the highest estimated reward for this purchase.'}</p>
      {quotes.map((q) => (
        <div key={q.id} className="row spread spend-detail">
          <span className="row">
            <SampleCard id={q.id} />
            <span>{cardInfo[q.id].short}<small>{quoteLabel(q)}</small></span>
          </span>
          <span>{dollars(q.amount)}</span>
        </div>
      ))}
    </>
  ), panel.fromReview
    ? <button className="link" onClick={() => open('opportunities')}>Back to purchases</button>
    : <button className="link" onClick={() => open('settings')}>Point settings</button>)
}
