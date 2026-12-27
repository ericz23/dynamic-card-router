import { useEffect, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Bell, BellRing, CalendarDays, CheckCircle2, ChevronDown, ChevronRight,
  CircleHelp, Clock3, History, Pause, Play, RotateCcw, ShoppingBag,
} from 'lucide-react'
import {
  creditAccounts, creditDate, creditSnapshot, creditSteps,
  type CreditAccount, type CreditGroup, type CreditItem, type CreditSnapshot,
} from '../../lib/credits'
import { CreditDialog, type CreditPanel } from './CreditDialog'
import { creditAmount as amount } from './CreditNotice'
import { SampleCard } from './SpendingDetails'
import './credits.css'

const accounts = Object.keys(creditAccounts) as CreditAccount[]
type Filter = CreditAccount | 'all'
type Props = { step: number; setStep: (step: number) => void; active: boolean }

function Playback({ step, setStep, active }: Props) {
  const [playing, play] = useState(false)
  const last = step === creditSteps.length - 1
  const event = creditSteps[step]

  useEffect(() => {
    if (!playing) return
    if (!active || last) {
      play(false)
      return
    }
    const timer = window.setTimeout(() => setStep(step + 1), 4200)
    return () => window.clearTimeout(timer)
  }, [active, last, playing, setStep, step])

  function advance(next: number) {
    play(false)
    setStep(next)
  }
  const Icon = playing ? Pause : last ? RotateCcw : Play
  return (
    <div className="credit-playback">
      <button className="primary" onClick={() => {
        if (!playing) setStep(last ? 0 : step + 1)
        play(!playing)
      }}>
        <Icon size={14} aria-hidden />{playing ? 'Pause' : last ? 'Replay' : 'Play demo'}
      </button>
      <div className="credit-story" aria-live="polite" aria-atomic="true">
        <small>Sample sync · {creditDate(event.date, true)}</small>
        <b>{event.title}</b>
        <span>{event.description}</span>
      </div>
      <div className="row">
        <button className="icon" aria-label="Previous update" disabled={!step} onClick={() => advance(step - 1)}>
          <ArrowLeft size={16} />
        </button>
        {step + 1} / {creditSteps.length}
        <button className="icon" aria-label="Next update" disabled={last} onClick={() => advance(step + 1)}>
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  )
}

function Deadline({ group, open }: { group: CreditGroup; open: (item: CreditItem) => void }) {
  return (
    <section className="credit-group">
      <div className="row spread credit-deadline" data-soon={group.days <= 7}>
        <h3>Use by {creditDate(group.by, true)}</h3>
        <span>Est. {amount(group.total)} left</span>
      </div>
      {group.items.map((item) => (
        <button key={item.id} className="credit-row" onClick={() => open(item)}>
          <SampleCard id={item.account} />
          <span>
            <b>{item.name}</b>
            <small>{creditAccounts[item.account].name} · {item.cycle}</small>
          </span>
          <span className="credit-figure">
            <b>{amount(item.left!)} left</b>
            <small>{amount(item.posted)} of {amount(item.max)} used</small>
            {item.expected > 0 && <small className="credit-pending">{amount(item.expected)} pending</small>}
          </span>
          <span className="credit-details">Details</span>
          <ChevronRight className="credit-chevron" size={15} aria-hidden />
        </button>
      ))}
    </section>
  )
}

function Summary({ snapshot, filter, select, open }: {
  snapshot: CreditSnapshot
  filter: Filter
  select: (account: Filter) => void
  open: (panel: CreditPanel) => void
}) {
  const { total, totals, activity, items } = snapshot
  const recent = activity.filter((a) => a.charge)
  return (
    <aside className="credit-aside">
      <div className="credit-summary">
        <div className="row spread">
          <h3>Estimated remaining</h3>
          <button aria-label="How balances work" onClick={() => open('about')}><CircleHelp size={18} /></button>
        </div>
        <div className="credit-total">{amount(total)}</div>
        <div className="credit-bar" aria-hidden>
          {accounts.map((id) => totals[id] > 0 && <i key={id} data-card={id} style={{ flex: totals[id] }} />)}
        </div>
        {accounts.map((id) => (
          <button className="row spread" key={id} aria-pressed={filter === id}
            onClick={() => select(filter === id ? 'all' : id)}>
            <span className="row"><i data-card={id} />{creditAccounts[id].name}</span>
            <span className="row">{amount(totals[id])} left <ChevronRight size={14} aria-hidden /></span>
          </button>
        ))}
        <small>Across both sample cards. Excludes pending credits and unknown balances.</small>
      </div>
      {recent.length > 0 && (
        <section>
          <h3>Recent matches</h3>
          {recent.map((a) => (
            <button className="credit-action" key={a.id} onClick={() => open(items.find((i) => i.id === a.benefitId)!)}>
              {a.postedOn ? <CheckCircle2 size={18} /> : <Clock3 size={18} />}
              <span>{amount(a.amount)} {a.postedOn ? 'received' : 'expected'}
                <small>{a.name} · {creditDate(a.date)}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
      )}
      <section>
        <h3>Balance unavailable</h3>
        {items.filter((i) => i.left === null).map((item) => (
          <button className="credit-action" key={item.id} onClick={() => open(item)}>
            <CalendarDays size={18} />
            <span>{item.name} · {creditDate(item.by)}
              <small>{item.id === 'uber' ? 'Redemptions happen inside Uber' : 'Booking eligibility unknown'}</small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </section>
    </aside>
  )
}

export function Credits({ step, setStep, active, about }: Props & { about: boolean }) {
  const [filter, select] = useState<Filter>('all')
  const [panel, open] = useState<CreditPanel>()
  const [reminder, setReminder] = useState(0)
  // The entry points on Wallet and Overview summarize both sample cards.
  useEffect(() => {
    if (!active) select('all')
  }, [active])
  const snapshot = creditSnapshot(step, filter)
  const first = snapshot.groups[0]

  return (
    <>
      <Playback active={active && !about && !panel} step={step} setStep={setStep} />
      {first && (
        <div className="credit-hero">
          <div className="mountains" aria-hidden />
          <h2>{amount(first.total)} left to use <em>by {creditDate(first.by)}</em></h2>
          <span>Estimate · {first.items.length} {first.items.length === 1 ? 'credit' : 'credits'} · {' '}
            {first.days === 0 ? 'Expires today' : first.days === 1 ? '1 day left' : first.days + ' days left'}</span>
        </div>
      )}
      <div className="credit-layout">
        <div>
          <div className="row spread credit-toolbar">
            <h2>Unused credits</h2>
            <div className="row">
              <label className="row spend-filter">
                {filter === 'all' ? 'All cards' : creditAccounts[filter].name}<ChevronDown size={15} aria-hidden />
                <select aria-label="Filter credits by card" value={filter} onChange={(e) => select(e.target.value as Filter)}>
                  <option value="all">All cards</option>
                  {accounts.map((id) => <option value={id} key={id}>{creditAccounts[id].name}</option>)}
                </select>
              </label>
              <button className="spend-filter" aria-label="Reminders" onClick={() => open('reminders')}>
                {reminder ? <BellRing size={16} /> : <Bell size={16} />}<span>Reminders</span>
              </button>
            </div>
          </div>
          {snapshot.groups.map((group) => <Deadline group={group} key={group.by} open={open} />)}
          {!first && <p>No unused credits for the selected card.</p>}
          <div className="row spread credit-actions">
            <button onClick={() => open('history')}><History size={16} />Credit activity</button>
            <button onClick={() => open('checkout')}><ShoppingBag size={16} />Preview at checkout</button>
          </div>
        </div>
        <Summary snapshot={snapshot} filter={filter} select={select} open={open} />
      </div>
      {panel && (
        <CreditDialog panel={panel} snapshot={snapshot} reminder={reminder}
          save={setReminder} close={() => open(undefined)} />
      )}
    </>
  )
}
