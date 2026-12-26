import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, RotateCcw, ShoppingBag, X } from 'lucide-react'
import { rank, demoCards } from '@router/router'
import type { Preferences } from '@router/contracts'
import { Brand, Modes } from '../../ui/common'
import { ThemeToggle } from '../../ui/ThemeToggle'
import { Ranking } from '../../ui/Ranking'
import { dollars, toCents } from '../../lib/state'
import './demo.css'

function Demo() {
  const [cap, setCap] = useState(false)
  const [total, setTotal] = useState('100')
  const [limit, setLimit] = useState('60')
  const [prefs, setPrefs] = useState<Preferences>({ mode: 'value', preferred: 'Harbor' })
  const [hidden, hide] = useState(false)
  function switchTo(next: boolean) {
    setCap(next)
    setTotal(next ? '120' : '100')
    setLimit('60')
    hide(false)
    setPrefs({ mode: 'value', preferred: 'Harbor' })
  }
  const group = cap ? demoCards.slice(3) : demoCards.slice(0, 3)
  const wallet = group.map(({ id }) => ({
    id,
    cardId: id,
    activated: true,
    remaining: { flex: Math.min(150000, toCents(limit) ?? 6000) },
  }))
  const result = rank({
    wallet,
    cards: group,
    preferences: prefs,
    asOf: '2026-12-15',
    purchase: {
      amountCents: toCents(total),
      category: 'grocery',
      merchant: 'demo',
      country: 'US',
      method: 'direct',
      confidence: 'high',
    },
  })
  const winner = group.find((c) => c.id === result.winner?.cardId)!
  return (
    <main className="shell">
      <header className="row spread">
        <Brand />
        <div className="row">
          <ThemeToggle />
          <a href="options.html">
            <ArrowLeft size={15} /> My wallet
          </a>
        </div>
      </header>
      <div className="intro">
        <div className="eyebrow">Interactive demo</div>
        <h1>Try a checkout</h1>
        <p>These examples run offline with sample cards. Your wallet stays untouched.</p>
      </div>
      <div className="switches">
        <button className={!cap ? 'primary' : 'quiet'} onClick={() => switchTo(false)}>
          01 &nbsp; Three modes
        </button>
        <button className={cap ? 'primary' : 'quiet'} onClick={() => switchTo(true)}>
          02 &nbsp; Spending cap
        </button>
      </div>
      <div className="grid demo">
        <section className="panel">
          <div className="row spread">
            <h2 className="row">
              <ShoppingBag size={21} /> Order summary
            </h2>
            <button className="link" onClick={() => switchTo(cap)}>
              <RotateCcw size={14} /> Reset
            </button>
          </div>
          <label>
            Order total (USD)
            <input
              type="number"
              min="0"
              step=".01"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
            />
          </label>
          {cap && (
            <label>
              Bonus spending left (USD)
              <input
                type="number"
                min="0"
                max="1500"
                step=".01"
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
              />
            </label>
          )}
          {toCents(total) === undefined && (
            <p className="muted">Enter a total with up to two decimals. Showing rate estimates.</p>
          )}
          <div className="quick">
            {(cap ? [120, 240, 300] : [50, 100, 200]).map((n) => (
              <button key={n} className="chip" onClick={() => setTotal('' + n)}>
                ${n}
              </button>
            ))}
          </div>
          <div className="explain">
            <b>What to look for</b>
            <p>
              {cap
                ? 'Flex earns 5% up to the remaining cap and 1% after it. With $60 left, Flat takes the lead above $240. Try $300.'
                : 'On $100, Atlas leads at $6 in estimated value. Plain wins cashback at $3. Preferred selects Harbor for 300 miles.'}
            </p>
          </div>
          {hidden ? (
            <button className="link" onClick={() => hide(false)}>
              Show suggestion
            </button>
          ) : (
            <div className="sample row spread">
              <span>
                Use <b>{winner.name}</b>{' '}
                {result.winner?.netCents != null && ' · ' + dollars(result.winner.netCents)}
              </span>
              <button className="icon" aria-label="Dismiss suggestion" onClick={() => hide(true)}>
                <X size={17} />
              </button>
            </div>
          )}
        </section>
        <section className="panel">
          <Modes prefs={prefs} onChange={setPrefs} programs={cap ? ['Cash'] : ['Harbor', 'Atlas']} />
          <Ranking result={result} wallet={wallet} catalog={group} />
        </section>
      </div>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<Demo />)
