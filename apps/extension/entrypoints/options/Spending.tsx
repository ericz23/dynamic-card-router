import { useMemo, useState, type ReactNode } from 'react'
import {
  ArrowDownRight, ArrowLeftRight, ArrowRight, ArrowUpRight, CalendarDays, ChevronDown,
  ChevronRight, CircleCheck, CreditCard, FlaskConical, Search, X,
} from 'lucide-react'
import {
  cardInfo, ids, months, monthTitle, monthRows, rewardValue, sampleTransactions, sum,
  type CardId, type PointValues, type SpendCategory, type Transaction,
} from '../../lib/spending'
import { dollars } from '../../lib/state'
import { CategoryChart, TrendChart } from './SpendingCharts'
import {
  percentage, purchaseDate, quantity, SampleCard, SpendingDetails, type SpendingPanel,
} from './SpendingDetails'
import { CreditNotice } from './CreditNotice'
import { Credits } from './Credits'
import { NextCard } from './NextCard'
import type { Profile } from '../../lib/state'
import './spending.css'

const defaults: PointValues = { reserve: 100, gold: 100 }
const count = (n: number) => n + (n === 1 ? ' purchase' : ' purchases')
type Open = (panel: SpendingPanel) => void
type Purchases = { rows: Transaction[]; cpp: PointValues; open: Open }

function Select({ display, children }: {
  display: ReactNode
  children: ReactNode
}) {
  return (
    <label className="spend-filter row">
      {display}<ChevronDown size={15} aria-hidden />
      {children}
    </label>
  )
}

function Overview({ rows, previous, month, cpp, open }: Purchases & {
  previous: Transaction[]
  month: number
}) {
  const total = sum(rows)
  const prior = sum(previous)
  const delta = total - prior
  const rewards = rewardValue(rows, cpp)
  const [whole, fraction] = dollars(total).split('.')
  return (
    <section className="spend-split spend-overview" aria-label="Monthly overview">
      <div>
        <div className="row spread">
          <h2 className="spend-label">Total spent</h2>
          <div className="row spend-legend">
            <span>{months[month]}</span>
            {prior > 0 && <span>{months[month - 1]}</span>}
          </div>
        </div>
        <div className="row spend-amount">
          <span>{whole}<span>.{fraction}</span></span>
          {prior > 0 && (
            <span className={delta < 0 ? 'spend-down' : ''} title={dollars(prior) + ' in ' + months[month - 1]}>
              {delta < 0 ? <ArrowDownRight size={17} aria-label="Down" />
                : delta > 0 ? <ArrowUpRight size={17} aria-label="Up" /> : null}
              {percentage(Math.abs(delta), prior, 1)} vs {months[month - 1].slice(0, 3)}
            </span>
          )}
        </div>
        <TrendChart rows={rows} previous={previous} month={month} />
      </div>
      <button className="spend-rewards" onClick={() => open('rewards')}
        aria-label="View estimated rewards and point values" aria-describedby="spend-summary">
        <span id="spend-summary">
          <span className="row spread">Estimated rewards <ArrowUpRight size={19} aria-hidden /></span>
          <span className="row spend-return">
            <span>{dollars(rewards)}</span>
            {total > 0 && <span>{percentage(rewards, total)} return</span>}
          </span>
          {ids.map((id) => (
            <span className="row spread spend-program" key={id}>
              <span>{cardInfo[id].program}</span>
              <span>{quantity(id, rows.filter((t) => t.card === id))}</span>
            </span>
          ))}
        </span>
      </button>
    </section>
  )
}

function ByCard({ rows, cpp, open }: Purchases) {
  const total = sum(rows)
  const groups = ids.map((id) => ({ id, purchases: rows.filter((t) => t.card === id) }))
    .filter((g) => g.purchases.length)
    .sort((a, b) => sum(b.purchases) - sum(a.purchases))
  return (
    <section>
      <div className="row spread spend-heading">
        <h2>By card</h2><span aria-live="polite">{count(rows.length)}</span>
      </div>
      {!total ? <p className="spend-no-data">No purchases in this selection.</p> : (
        <>
          <div className="spend-card spend-head">
            <span>Card</span><span>Spent</span><span>Est. rewards</span>
          </div>
          {groups.map(({ id, purchases }) => (
            <button className="spend-card" key={id} onClick={() => open({ card: id })}>
              <span className="row">
                <SampleCard id={id} />
                <span>{cardInfo[id].name}<small>{count(purchases.length)}</small></span>
              </span>
              <span>
                {dollars(sum(purchases))}
                <small>{percentage(sum(purchases), total, 1)}<span> of spend</span></small>
              </span>
              <span>
                {dollars(rewardValue(purchases, cpp))}
                <small>{id === 'active' ? 'Cash back' : quantity(id, purchases)}</small>
              </span>
              <ChevronRight size={18} aria-hidden />
            </button>
          ))}
        </>
      )}
    </section>
  )
}

function Transactions({ rows, open, clear }: {
  rows: Transaction[]
  open: Open
  clear: () => void
}) {
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState('Newest first')
  const [limit, setLimit] = useState(6)
  const term = search.trim().toLowerCase()
  const list = rows.filter((t) => t.merchant.toLowerCase().includes(term)).sort((a, b) => {
    const diff = order === 'Largest first' ? b.cents - a.cents
      : order === 'Most rewards' ? b.earned - a.earned : 0
    return diff || b.date.localeCompare(a.date) || b.i - a.i
  })
  return (
    <section className="spend-ledger">
      <div className="row spread spend-heading">
        <div className="row"><h2>Transactions</h2><span aria-live="polite">{list.length}</span></div>
        <div className="row spend-searchbar">
          <label className="row spend-search">
            <Search size={17} aria-hidden />
            <input type="search" placeholder="Merchant" aria-label="Search transactions"
              autoComplete="off" value={search} onChange={(e) => {
                setSearch(e.target.value)
                setLimit(6)
              }} />
          </label>
          <Select display={order}>
            <select aria-label="Sort transactions" value={order} onChange={(e) => {
              setOrder(e.target.value)
              setLimit(6)
            }}>
              <option>Newest first</option>
              <option>Largest first</option>
              <option>Most rewards</option>
            </select>
          </Select>
        </div>
      </div>
      {list.length === 0 ? (
        <p className="spend-no-data">
          No matching transactions.{' '}
          <button className="link" onClick={() => { setSearch(''); clear() }}>Clear search and filters</button>
        </p>
      ) : (
        <>
          <div className="spend-tx spend-head">
            <span>Date</span><span>Merchant</span><span>Category</span><span>Card</span>
            <span>Spent</span><span>Rewards</span>
          </div>
          {list.slice(0, limit).map((t) => (
            <button className="spend-tx" key={t.i} onClick={() => open({ purchase: t })}>
              <span>{purchaseDate(t)}</span>
              <span>{t.merchant}<small>{purchaseDate(t)} · {cardInfo[t.card].short}</small></span>
              <span>{t.category}</span>
              <span className="row"><SampleCard id={t.card} />{cardInfo[t.card].short}</span>
              <span>{dollars(t.cents)}</span><span>{dollars(t.earned)}</span>
              <ChevronRight size={16} aria-hidden />
            </button>
          ))}
          {list.length > limit && (
            <button className="quiet spend-more" onClick={() => setLimit(limit + 10)}>
              Show more <ChevronDown size={16} aria-hidden />
            </button>
          )}
        </>
      )}
    </section>
  )
}

// Only the opt-in annual comparison can use the saved wallet. Monthly data stays synthetic.
export default function Spending({ about, setAbout, profile, active, credits, setCredits, step, setStep }: {
  active: boolean
  credits: boolean
  setCredits: (show: boolean) => void
  step: number
  setStep: (step: number) => void
  profile: Profile
  about: boolean
  setAbout: (show: boolean) => void
}) {
  const [month, setMonth] = useState(11)
  const [card, setCard] = useState<CardId | 'all'>('all')
  const [category, setCategory] = useState<SpendCategory | ''>('')
  const [cpp, setCpp] = useState(defaults)
  const [panel, open] = useState<SpendingPanel>()
  const [reset, setReset] = useState(0)
  const sample = useMemo(() => sampleTransactions(cpp), [cpp])
  const rows = monthRows(sample, month, card, category)
  const previous = monthRows(sample, month - 1, card, category)
  const gap = sum(rows, 'gap')
  const current = about ? 'about' : panel

  function chooseTab(next: boolean) {
    setCredits(next)
    document.getElementById(next ? 'credits-tab' : 'overview-tab')?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }

  function close() {
    open(undefined)
    setAbout(false)
  }

  function filter(next: CardId | 'all' = 'all', group: SpendCategory | '' = '') {
    setCard(next)
    setCategory(group)
    window.scrollTo(0, 0)
  }

  return (
    <>
      <div className="row spread spend-intro">
        <div>
          <div className="row">
            <h1>Spending</h1>
            <button className="spend-badge" onClick={() => setAbout(true)}>
              <FlaskConical size={15} aria-hidden /> Prototype
            </button>
          </div>
          <p>All data is synthetic. Personal spending tracking is planned for a future release.</p>
        </div>
      </div>
      <div className="row spread spending-nav">
        <div className="row spending-tabs" role="tablist" aria-label="Spending views"
          onKeyDown={(event) => {
            if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
            event.preventDefault()
            chooseTab(event.key === 'End' || (event.key !== 'Home' && !credits))
          }}>
          <button role="tab" id="overview-tab" aria-controls="overview-panel"
            aria-selected={!credits} tabIndex={credits ? -1 : 0} onClick={() => chooseTab(false)}>Overview</button>
          <button role="tab" id="credits-tab" aria-controls="credits-panel"
            aria-selected={credits} tabIndex={credits ? 0 : -1} onClick={() => chooseTab(true)}>Credits</button>
        </div>
        {!credits && (
          <div className="row spend-filters">
            <Select display={
              <><CreditCard size={18} aria-hidden />{card === 'all' ? 'All cards' : cardInfo[card].short}</>
            }>
              <select aria-label="Filter by card" value={card}
                onChange={(e) => setCard(e.target.value as CardId | 'all')}>
                <option value="all">All cards</option>
                {ids.map((id) => <option key={id} value={id}>{cardInfo[id].name}</option>)}
              </select>
            </Select>
            <Select display={<><CalendarDays size={18} aria-hidden />{monthTitle(month)}</>}>
              <select aria-label="Month" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                {Object.keys(months).reverse().map((m) => (
                  <option key={m} value={m}>{monthTitle(Number(m))}</option>
                ))}
              </select>
            </Select>
          </div>
        )}
      </div>
      <div role="tabpanel" id="overview-panel" aria-labelledby="overview-tab" hidden={credits}>
        <CreditNotice step={step} open={() => chooseTab(true)} />
        {(category || card !== 'all') && (
          <div className="row spend-applied">
            Showing
            {card !== 'all' && (
              <button className="chip" onClick={() => filter('all', category)}>
                {cardInfo[card].name} <X size={14} aria-label="Remove card filter" />
              </button>
            )}
            {category && (
              <button className="chip" onClick={() => filter(card)}>
                {category} <X size={14} aria-label="Remove category filter" />
              </button>
            )}
            {category && card !== 'all' && <button className="link" onClick={() => filter()}>Clear all</button>}
          </div>
        )}
        <Overview rows={rows} previous={previous} month={month} open={open} cpp={cpp} />
        <div className="spend-split spend-breakdown">
          <ByCard rows={rows} cpp={cpp} open={open} />
          <section>
            <div className="row spread spend-heading">
              <h2>By category</h2>
              {category && <button className="link" onClick={() => filter(card)}>Clear filter</button>}
            </div>
            <CategoryChart rows={rows} onSelect={(next) => filter(card, next === category ? '' : next)} />
          </section>
        </div>
        {rows.length > 0 && (
          <button className="row spread spend-opportunity" onClick={() => open(gap ? 'opportunities' : 'rewards')}>
            <span className="row">
              {gap ? <ArrowLeftRight size={21} aria-hidden /> : <CircleCheck size={21} aria-hidden />}
              <span>{gap ? (
                <>Switching cards could have earned <strong>{dollars(gap)} more</strong> across{' '}
                  {count(rows.filter((t) => t.gap > 0).length)}.</>
              ) : 'Each purchase earned the highest estimated return in this sample wallet.'}</span>
            </span>
            <span className="row">{gap ? 'Review purchases' : 'See assumptions'} <ArrowRight size={17} /></span>
          </button>
        )}
        <NextCard key={reset} cpp={cpp} profile={profile} />
        <Transactions key={[month, card, category, reset].join('/')} rows={rows} open={open} clear={() => filter()} />
      </div>
      <div role="tabpanel" id="credits-panel" aria-labelledby="credits-tab" hidden={!credits}>
        <Credits key={reset} step={step} setStep={setStep} active={active && credits} about={about} />
      </div>
      <div className="row spread spend-footer">
        Topdeck · Spending prototype
        <button onClick={() => setAbout(true)}>Synthetic data only</button>
      </div>
      {current && (
        <SpendingDetails panel={current} open={open} close={close} rows={rows} cpp={cpp}
          changeValues={(v) => { setCpp(v); close() }}
          filter={(id) => { close(); filter(id, category) }}
          reset={() => {
            close()
            filter()
            setMonth(11)
            setStep(0)
            setCpp(defaults)
            setReset((n) => n + 1)
          }}
        />
      )}
    </>
  )
}
