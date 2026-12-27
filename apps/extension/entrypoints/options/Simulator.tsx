import { useState } from 'react'
import { CircleCheck, CircleHelp, LockKeyhole, RotateCcw, Wallet } from 'lucide-react'
import { categories, type Card, type Category, type Method } from '@router/contracts'
import { labels, methodNames, type Profile } from '../../lib/state'
import { example, simulate, type Scenario } from '../../lib/simulator'
import { titles } from '../../ui/common'
import { Ranking } from '../../ui/Ranking'
import { MerchantSearch } from './MerchantSearch'

type Props = {
  active: boolean
  profile: Profile
  catalog: Card[]
  goToWallet: () => void
}

export function Simulator({ active, profile, catalog, goToWallet }: Props) {
  const enabled = profile.wallet.some((a) => !a.disabled)
  return (
    <section id="simulator" hidden={!active} aria-labelledby="simulator-title">
      {enabled ? (
        <Purchase active={active} profile={profile} catalog={catalog} />
      ) : (
        <>
          <h1 id="simulator-title">Try my wallet</h1>
          <div className="sim-empty">
            <Wallet size={32} aria-hidden />
            <h2>{profile.wallet.length ? 'Your cards are paused' : 'Add a card to get started'}</h2>
            <p>
              {profile.wallet.length
                ? 'Resume a card in your wallet to try a purchase.'
                : 'Choose a card you carry to see what it could earn at checkout.'}
            </p>
            <button className="primary" onClick={goToWallet}>Go to wallet</button>
          </div>
        </>
      )}
    </section>
  )
}

function Purchase({ active, profile, catalog }: Omit<Props, 'goToWallet'>) {
  // Preserve the example between sections, but never persist it or rank in a hidden tab.
  const [draft, setDraft] = useState(example)
  if (!active) return null

  const { merchant, suggestions, amountCents, saved, effective, canPrepay, result } = simulate(profile, draft)
  const { store, amount, method, category } = draft
  const { prefs } = profile
  const known = merchant.id !== 'unknown'
  const matched = merchant.confidence === 'high'
  const invalid = amountCents == null && amount.trim() !== ''
  const strategy = prefs.mode === 'preferred' && prefs.preferred
    ? prefs.preferred + ' first'
    : titles[prefs.mode]
  function change(patch: Partial<Scenario>) {
    setDraft({ ...draft, ...patch })
  }

  return (
    <>
      <div className="sim-heading row spread">
        <h1 id="simulator-title">Try my wallet</h1>
        <button className="link" onClick={() => setDraft(example)}>
          <RotateCcw size={15} /> Reset example
        </button>
      </div>
      <div className="sim-layout">
        <div className="sim-fields">
          <MerchantSearch
            value={store}
            matched={known}
            suggestions={suggestions}
            change={(store) => change({ store, category: undefined, prepaid: undefined })}
          />
          <small id="store-match" className="row" aria-live="polite">
            {matched ? <CircleCheck size={15} /> : <CircleHelp size={15} />}
            {!store.trim()
              ? 'Search by name or paste a store URL.'
              : known
                ? [matched ? 'Matched' : 'Estimated', merchant.name, labels[merchant.category]].join(' · ')
                : category || saved
                  ? 'Unknown store · Using ' + labels[effective]
                  : 'Unknown store · Choose a category to test a bonus.'}
          </small>
          <div className="sim-pair">
            <label>
              Amount in USD
              <span className="sim-amount">
                <span aria-hidden>$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label="Amount in USD"
                  aria-invalid={invalid}
                  aria-describedby={invalid ? 'amount-error' : undefined}
                  value={amount}
                  placeholder="0.00"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => change({ amount: e.target.value.replace(/^\s*\$\s*/, '') })}
                />
              </span>
            </label>
            <label>
              Payment method
              <select
                value={method}
                onChange={(e) => change({ method: e.target.value as Method })}
              >
                {Object.entries(methodNames).map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
              </select>
            </label>
          </div>
          {invalid && (
            <small id="amount-error" className="danger">
              Enter a positive USD amount with up to two decimal places.
            </small>
          )}
          <div className="sim-pair">
            <label>
              Category
              <select
                aria-label="Category"
                value={effective}
                onChange={(e) => change({ category: e.target.value as Category, prepaid: undefined })}
              >
                {categories.map((id) => <option key={id} value={id}>{labels[id]}</option>)}
              </select>
            </label>
            <label>
              Merchant location
              <select
                value={draft.country ?? ''}
                onChange={(e) => change({ country: (e.target.value || undefined) as Scenario['country'] })}
              >
                <option value="">Automatic</option>
                <option value="US">United States</option>
                <option value="ZZ">Outside US</option>
              </select>
            </label>
          </div>
          {(category || saved) && (
            <small className="row sim-override">
              {category ? 'Temporary category' : 'Saved category override'}
              {category && (
                <button
                  className="link"
                  onClick={() => change({ category: undefined, prepaid: undefined })}
                >
                  Restore {labels[saved ?? merchant.category]}
                </button>
              )}
            </small>
          )}
          {canPrepay && (
            <label className="row">
              <input
                type="checkbox"
                checked={!!draft.prepaid}
                onChange={(e) => change({ prepaid: e.target.checked })}
              />
              Prepaid hotel booking
            </label>
          )}
          <small className="row sim-private">
            <LockKeyhole size={15} /> Simulations stay on this page and never change your wallet.
          </small>
        </div>
        <section className="sim-result" aria-label="Recommendation">
          <div className="row spread sim-objective">
            <h2>Recommendation</h2>
            <span title="From your saved settings">{strategy}</span>
          </div>
          {result ? (
            <Ranking key={merchant.id} result={result} wallet={profile.wallet} catalog={catalog} />
          ) : (
            <p role="status">Enter a merchant and a valid amount to compare your cards.</p>
          )}
        </section>
      </div>
    </>
  )
}
