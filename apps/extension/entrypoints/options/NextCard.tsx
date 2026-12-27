import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, ArrowUpRight, CheckCircle2, ChevronDown, SlidersHorizontal } from 'lucide-react'
import { cards } from '@router/catalog'
import { CardArt } from '../../ui/CardArt'
import { dollars, type Profile } from '../../lib/state'
import type { PointValues } from '../../lib/spending'
import {
  benefits, demoScenario, primeId, rankCards, type Estimate, type Projection, type Scenario,
} from '../../lib/next-card'
import { WalletDialog } from './WalletDialog'
import './next-card.css'

const issuers = [...new Set(cards.map((c) => c.issuer))].sort()
const product = (id: string) => cards.find((c) => c.id === id)!
const annual = (cents: number) => '$' + Math.round(cents / 100).toLocaleString('en-US')
const signed = (cents: number) => (cents < 0 ? '−' : cents ? '+' : '') + dollars(Math.abs(cents))

function useProjection(input: Scenario) {
  const [result, setResult] = useState<{ input: Scenario; data?: Projection[] }>()
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let worker: Worker
    try {
      worker = new Worker(chrome.runtime.getURL('projection.js'))
      worker.onmessage = ({ data }: MessageEvent<Projection[]>) => {
        setResult({ input, data })
        worker.terminate()
      }
      worker.onerror = () => {
        setResult({ input })
        worker.terminate()
      }
      worker.postMessage(input)
    } catch {
      setResult({ input })
    }
    return () => worker?.terminate()
  }, [input, attempt])
  return {
    data: result?.input === input ? result.data : undefined,
    failed: result?.input === input && !result.data,
    retry: () => { setResult(undefined); retry((n) => n + 1) },
  }
}

function Toggle({ label, on, change, disabled }: {
  label: string
  on: boolean
  change: (value: boolean) => void
  disabled?: boolean
}) {
  return (
    <button type="button" role="switch" className="next-toggle" aria-checked={on}
      disabled={disabled} onClick={() => change(!on)}>
      <span aria-hidden />{label}
    </button>
  )
}

function ValueDetails({ estimate: e, credits }: { estimate: Estimate; credits: boolean }) {
  const card = product(e.id)
  const terms = benefits[e.id]
  const share = e.creditTotal ? Math.ceil(e.required * 1000 / e.creditTotal) / 10 : 0
  return (
    <>
      <details className="next-detail" name="breakdown">
        <summary>
          <span>Additional rewards <ChevronDown size={14} aria-hidden /></span>
          <strong>{signed(e.gain)}</strong>
        </summary>
        <p>Compared with routing the same purchases across the existing cards.
          {e.selection && ' Assumes ' + e.selection.replaceAll('-', ' ') + ' as the chosen category all year.'}</p>
        {!e.changes.length && <p>No change to purchase rewards. All added value comes from benefits.</p>}
        {e.changes.map((change) => (
          <div className="next-item" key={change.merchant}>
            <span>{change.merchant}
              <small>{dollars(change.spend)} spent · {dollars(change.before)} → {dollars(change.after)} in rewards</small>
            </span>
            <span>{signed(change.after - change.before)}</span>
          </div>
        ))}
      </details>
      <details className="next-detail" name="breakdown">
        <summary>
          <span>Credits and perks <ChevronDown size={14} aria-hidden /></span>
          <strong>{credits ? signed(e.creditTotal) : 'Excluded'}</strong>
        </summary>
        <p>{credits ? 'Assumes full use of each eligible credit, including required enrollment and bookings.'
          : 'These amounts are excluded from the ranking.'} Shared reimbursements are counted only once.</p>
        {e.breakdown.map((c) => (
          <div className="next-item" key={c.label}>
            <span>{c.label}
              <small>
                {c.points ? c.points.toLocaleString('en-US') + ' points'
                  : dollars(Math.round((c.dollars ?? 0) * 100))}
                {c.times && ' × ' + c.times + ' per year'}
                {c.years && ' every ' + c.years + ' years'}
                {c.shared > 0 && ' · ' + dollars(c.shared) + ' already covered'}
              </small>
              {c.condition && <small>{c.condition}</small>}
            </span>
            <span>{dollars(c.amount)}</span>
          </div>
        ))}
        {!e.breakdown.length && <p>No recurring credit value included for this card.</p>}
        {terms.perks?.length && (
          <>
            <b>Other perks · no dollar value assigned</b>
            <ul>{terms.perks.map((p) => <li key={p}>{p}</li>)}</ul>
          </>
        )}
      </details>
      <div className="next-price"><span>Annual fee</span><strong>{signed(-e.fee)}</strong></div>
      <div className="next-price next-net">
        <span>Annual value after fees</span><strong>{signed(e.net)}</strong>
      </div>
      <div className="next-break">
        <div className="row spread">
          <b>Break-even</b>
          <span>Without credits <b>{signed(e.withoutCredits)}</b></span>
        </div>
        {!e.required ? (
          <p>No credits needed. {e.fee ? 'Additional rewards cover the fee.' : 'This card has no annual fee.'}</p>
        ) : e.required > e.creditTotal ? (
          <p>Even with all credits, the shortfall is {dollars(e.required - e.creditTotal)} a year.</p>
        ) : (
          <>
            <p>Use <b>{dollars(e.required)}</b> of {dollars(e.creditTotal)} in annual benefits
              ({share}%) to break even.</p>
            <div className="next-meter" aria-hidden><span style={{ width: share + '%' }} /></div>
          </>
        )}
      </div>
      <div className="next-caption">
        <span>Estimates only · Check eligibility and terms</span>
        <a href={terms.source ?? card.source} target="_blank" rel="noreferrer">
          Issuer terms <ArrowUpRight size={14} aria-hidden />
        </a>
      </div>
    </>
  )
}

export function NextCard({ profile, cpp }: { profile: Profile; cpp: PointValues }) {
  const [open, show] = useState(false)
  const [credits, setCredits] = useState(true)
  const [gold, setGold] = useState(true)
  const [usingWallet, setUsingWallet] = useState(false)
  const [samplePrime, setSamplePrime] = useState(true)
  const [ownPrime, setOwnPrime] = useState(false)
  const [costco, setCostco] = useState(false)
  const [student, setStudent] = useState(false)
  const [minimum, setMinimum] = useState(50)
  const [maxFee, setMaxFee] = useState(Infinity)
  const [exclude, setExclude] = useState('')
  const [choice, choose] = useState(0)
  const hasWallet = profile.wallet.some((a) => !a.disabled)
  const personal = hasWallet && usingWallet
  const prime = personal ? ownPrime : samplePrime
  const input = useMemo(() => personal ? {
    wallet: profile.wallet, prefs: profile.prefs, custom: profile.custom, prime,
  } : demoScenario(cpp, gold, prime), [personal, prime, cpp, gold, profile])
  const { data, failed, retry } = useProjection(input)
  const ranked = rankCards(data ?? [], { credits, maxFee: maxFee * 100, exclude, costco, student })
  const offers = ranked.filter((r) => r.net >= minimum * 100).slice(0, 2)
  const best = offers[0]
  const selected = offers[choice] ?? best
  const count = input.wallet.filter((a) => !a.disabled).length
  const context = personal ? 'My wallet · ' + count + ' active ' + (count === 1 ? 'card' : 'cards')
    : count + ' sample cards'
  const action = failed ? 'Retry' : !data ? 'View settings' : offers.length > 1 ? 'Compare cards'
    : best ? 'See why' : 'See estimates'
  const loading = failed ? 'Couldn’t calculate the annual comparison.' : 'Comparing cards across 12 months…'
  const noMatch = ranked.length ? 'No addition reaches your ' + annual(minimum * 100) + ' annual minimum.'
    : 'No eligible cards match the current filters.'
  const totalLabel = best && credits && best.creditTotal ? ' with full credit use.' : ' from purchase rewards.'
  return (
    <>
      <button className="next-row" aria-label={action} aria-describedby="next-title"
        onClick={() => { if (failed) retry(); else { choose(0); show(true) } }}>
        <span className="next-art">{best ? <CardArt card={product(best.id)} />
          : data ? <CheckCircle2 size={24} /> : <SlidersHorizontal size={20} />}</span>
        <span id="next-title" aria-live="polite">
          <small>Your next card · 12 months of sample spending · {context}</small>
          {!data ? loading : !best ? noMatch : (
            <><b>{product(best.id).name}</b> could add <b>{annual(best.net)} a year</b> after fees{totalLabel}</>
          )}
        </span>
        <span>{action}<ArrowRight size={17} aria-hidden /></span>
      </button>
      {open && (
        <WalletDialog title="Your next card" close={() => show(false)}>
          <div className="next-dialog">
            <div className="next-period">Dec 2025 – Nov 2026 · {context} · Synthetic purchases</div>
            <div className="next-controls">
              <Toggle label="Include credits and perks" on={credits}
                change={(v) => { choose(0); setCredits(v) }} />
              <Toggle label="Use my wallet" on={personal} disabled={!hasWallet}
                change={(v) => { choose(0); setUsingWallet(v) }} />
            </div>
            {!hasWallet && <small>Add an active card in Wallet to compare your own cards.</small>}
            <div aria-live="polite" aria-busy={!data && !failed}>
              {!data ? (
                <p className="next-wait">{loading} {failed && <button className="link" onClick={retry}>Retry</button>}</p>
              ) : !best ? (
                <div className="next-none">
                  <CheckCircle2 size={28} aria-hidden />
                  <h3>Keep your current wallet</h3>
                  <p>{noMatch} {ranked[0] && ranked[0].net > 0 &&
                    'The largest estimated gain is ' + dollars(ranked[0].net) + ' per year.'}</p>
                </div>
              ) : (
                <div className="next-offers" aria-label="Alternative cards">
                  {offers.map((o, i) => (
                    <button key={o.id} data-candidate={o.id} aria-pressed={o === selected}
                      onClick={() => choose(i)}>
                      <span className="next-art"><CardArt card={product(o.id)} /></span>
                      <span>{product(o.id).name}
                        <strong>+{annual(o.net)}<small> / yr</small></strong>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {selected && (
              <>
                <p className="next-reason">
                  {credits && selected.creditTotal > 0 ? (
                    <>Assumes you use <b>all {dollars(selected.creditTotal)}</b> in annual benefits,
                      even those outside this spending history.</>
                  ) : selected.changes.length ? (
                    <>Most extra rewards come from {selected.changes.slice(0, 2).map((g) => g.merchant).join(' and ')}.
                      {selected.id === primeId && ' Requires eligible Prime membership.'}</>
                  ) : 'Annual estimate from sample spending.'}
                </p>
                <ValueDetails key={selected.id} estimate={selected} credits={credits} />
              </>
            )}
            <details className="next-settings">
              <summary><SlidersHorizontal size={15} aria-hidden />Comparison settings<ChevronDown size={15} aria-hidden /></summary>
              <div className="next-fields" onChange={() => choose(0)}>
                <label>Minimum per year
                  <select value={minimum} onChange={(e) => setMinimum(Number(e.target.value))}>
                    {[25, 50, 100, 150, 250, 500, 1000, 2500].map((v) => <option key={v} value={v}>{annual(v * 100)}</option>)}
                  </select>
                </label>
                <label>Max annual fee
                  <select value={maxFee} onChange={(e) => setMaxFee(Number(e.target.value))}>
                    <option value="Infinity">Any fee</option>
                    {[0, 100, 250, 500].map((v) => <option key={v} value={v}>{v ? '$' + v : 'No fee'}</option>)}
                  </select>
                </label>
                <label>Exclude issuer
                  <select value={exclude} onChange={(e) => setExclude(e.target.value)}>
                    <option value="">None</option>
                    {issuers.map((issuer) => <option key={issuer}>{issuer}</option>)}
                  </select>
                </label>
              </div>
              <div className="next-switches">
                {!personal && <Toggle label="Include Amex Gold" on={gold} change={(v) => { choose(0); setGold(v) }} />}
                <Toggle label="Have Prime" on={prime}
                  change={(v) => { choose(0); if (personal) setOwnPrime(v); else setSamplePrime(v) }} />
                <Toggle label="Costco member" on={costco} change={(v) => { choose(0); setCostco(v) }} />
                <Toggle label="Eligible student" on={student} change={(v) => { choose(0); setStudent(v) }} />
              </div>
            </details>
            <details className="next-settings">
              <summary>How the estimates work<ChevronDown size={15} aria-hidden /></summary>
              <p>Each alternative adds one card to the same wallet. Don’t add the estimates together.
                We replay all 596 purchases, regardless of monthly filters, using today’s catalog rules
                over one calendar year. Only the gain beyond using the existing cards well counts.</p>
              <p>{personal ? 'Using your saved cards and routing preferences. ' : 'Using the demo cards and demo point values. '}
                No wallet changes are saved. Annual settings reset on reload.</p>
              <p>We assume direct U.S. purchases, payment in full and no rotating bonus activation.
                Billing cycles without known start dates follow calendar months.
                We subtract recurring fees and exclude welcome offers, limited promotions and unpriced perks.</p>
              <p>When enabled, credits count at full face value after shared reimbursements.
                Anniversary points use the selected point valuation. Benefits may require separate purchases,
                enrollment or a specific booking channel. This isn’t an approval prediction.</p>
            </details>
          </div>
        </WalletDialog>
      )}
    </>
  )
}
