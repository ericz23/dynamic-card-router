import { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import {
  creditAccounts, creditDate, type CreditActivity, type CreditItem, type CreditSnapshot,
} from '../../lib/credits'
import { creditAmount as amount } from './CreditNotice'
import { SampleCard } from './SpendingDetails'
import { WalletDialog } from './WalletDialog'

const titles = {
  history: 'Credit activity',
  reminders: 'Credit reminders',
  about: 'How balances work',
  checkout: 'Checkout preview',
}
export type CreditPanel = CreditItem | keyof typeof titles

function Activity({ rows }: { rows: CreditActivity[] }) {
  return rows.map((row) => (
    <div className="row spread spend-detail" key={row.id}>
      <span>
        {row.name}{row.charge && ' · ' + amount(row.charge)}
        <small>{creditDate(row.date)} · {creditAccounts[row.account].name}</small>
        <small>{row.postedOn ? 'Credit posted ' + creditDate(row.postedOn) : 'Awaiting statement credit'}</small>
      </span>
      <span>{amount(row.amount)} {row.postedOn ? 'received' : 'expected'}</span>
    </div>
  ))
}

function Details({ item, snapshot }: { item: CreditItem; snapshot: CreditSnapshot }) {
  const rows = snapshot.activity.filter((a) => a.benefitId === item.id)
  return (
    <>
      <div className="row">
        <SampleCard id={item.account} />
        <span>{creditAccounts[item.account].name}<small>{item.cycle}</small></span>
      </div>
      <div className="row spread credit-recap">
        <div>
          <small>{item.left === null ? 'Balance' : 'Estimated remaining'}</small>
          <strong>{item.left === null ? 'Unknown' : amount(item.left) + ' left'}</strong>
        </div>
        <div><small>Use by</small><b>{creditDate(item.by, true)}</b></div>
      </div>
      {item.unavailable ? <p>{item.unavailable} This benefit is excluded from totals.</p> : (
        <>
          <div className="row spread spend-detail">Current allowance<b>{amount(item.max)}</b></div>
          <div className="row spread spend-detail">Used · credits received<b>{amount(item.posted)}</b></div>
          <div className="row spread spend-detail">Pending reimbursement<b>{amount(item.expected)}</b></div>
        </>
      )}
      <p>{item.desc}</p>
      <a href={item.source} target="_blank" rel="noreferrer">Issuer terms <ArrowUpRight size={14} /></a>
      {rows.length > 0 && (
        <>
          <h3>Linked activity</h3>
          {rows.some((a) => a.by !== item.by) && (
            <p>Credits for earlier purchases count toward their original period, even if they post later.</p>
          )}
          <Activity rows={rows} />
        </>
      )}
    </>
  )
}

function Reminders({ snapshot, reminder, save }: {
  snapshot: CreditSnapshot
  reminder: number
  save: (days: number) => void
}) {
  const [days, choose] = useState(reminder)
  const upcoming = snapshot.items.filter((i) => i.left).sort((a, b) => a.by.localeCompare(b.by))
  const next = upcoming[0]?.by
  const items = upcoming.filter((i) => i.by === next)
  const when = next && new Date(Math.max(Date.parse(snapshot.today), Date.parse(next) - days * 86400000))
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(days) }}>
      <p>Group credits across cards by deadline. Skip pending amounts, unknown balances and fully used credits.</p>
      <label>When to remind me
        <select value={days} onChange={(e) => choose(Number(e.target.value))}>
          <option value="0">Off</option>
          <option value="7">7 days before</option>
          <option value="3">3 days before</option>
          <option value="1">1 day before</option>
        </select>
      </label>
      {days > 0 && when && (
        <div className="credit-recap" aria-live="polite">
          <small>Topdeck · {creditDate(when.toISOString())}</small>
          <b>{amount(items.reduce((s, i) => s + i.left!, 0))} left to use by {creditDate(next)}</b>
          <small>{items.map((i) => i.name).join(' · ')}</small>
        </div>
      )}
      <p>This preview sends no notifications. The setting resets on reload.</p>
      <button className="primary" type="submit">Save for demo</button>
    </form>
  )
}

function CheckoutPreview({ snapshot }: { snapshot: CreditSnapshot }) {
  const dining = snapshot.items.find((i) => i.id === 'dining')!
  return (
    <>
      <div className="row spread spend-detail">Grubhub · Example order<b>$24.50</b></div>
      <div className="credit-recap">
        <div className="row">
          <SampleCard id={dining.account} />
          <b>Amex Gold · Dining partners</b>
        </div>
        <p>{dining.left
          ? 'Up to ' + amount(dining.left) + ' left for eligible orders through ' + creditDate(dining.by) + '. Enrollment required.'
          : 'The expected dining credit is already set aside for this month’s order.'}</p>
      </div>
      <p>Only this preview uses sample credits. Recommendations on shopping sites still use your wallet and saved settings.</p>
    </>
  )
}

export function CreditDialog({ panel, snapshot, reminder, save, close }: {
  panel: CreditPanel
  snapshot: CreditSnapshot
  reminder: number
  save: (days: number) => void
  close: () => void
}) {
  return (
    <WalletDialog title={typeof panel === 'string' ? titles[panel] : panel.name} close={close}>
      <div className="spend-dialog credit-dialog">
        <small>Demo · Synthetic data as of {creditDate(snapshot.today, true)}</small>
        {typeof panel === 'object' && <Details item={panel} snapshot={snapshot} />}
        {panel === 'history' && <Activity rows={snapshot.activity} />}
        {panel === 'reminders' && (
          <Reminders snapshot={snapshot} reminder={reminder} save={(days) => { save(days); close() }} />
        )}
        {panel === 'checkout' && <CheckoutPreview snapshot={snapshot} />}
        {panel === 'about' && (
          <>
            <p>The demo starts with the allowance for each sample card. A likely purchase sets aside
              the eligible amount. A matching statement credit replaces the estimate.</p>
            <p>Unused credits expire at the end of their period. A late reimbursement stays with the
              original purchase. If eligibility or the remaining balance is unknown, we show only the deadline.</p>
            <p>The demo assumes enrollment and a known travel deadline. No bank is connected.</p>
          </>
        )}
      </div>
    </WalletDialog>
  )
}
