import { useEffect, useState } from 'react'
import { CircleCheck, CircleHelp, LockKeyhole, RotateCcw, Wallet } from 'lucide-react'
import type { Card, Category } from '@router/contracts'
import { categoryOptions, labels, methodNames, type Profile } from '../../lib/state'
import {
  example, hasPaymentMethodRewards, simulate, simulationMethods, type Scenario,
} from '../../lib/simulator'
import { titles } from '../../ui/common'
import { Ranking } from '../../ui/Ranking'
import { MerchantSearch } from './MerchantSearch'

type Props = {
  profile: Profile
  catalog: Card[]
}

export function Simulator({ profile, catalog }: Props) {
  const enabled = profile.wallet.some((a) => !a.disabled)
  return (
    <section id="simulator" aria-labelledby="simulator-title">
      {enabled ? (
        <Purchase profile={profile} catalog={catalog} />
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
            <a className="primary" href="options.html">Go to wallet</a>
          </div>
        </>
      )}
    </section>
  )
}

function Purchase({ profile, catalog }: Props) {
  const [draft, setDraft] = useState(example)
  const showMethod = hasPaymentMethodRewards(profile.wallet, catalog)

  // A card can be paused or removed from a separate wallet tab.
  useEffect(() => {
    if (!showMethod && draft.method !== 'direct') {
      setDraft((current) => ({ ...current, method: 'direct' }))
    }
  }, [showMethod, draft.method])

  const {
    merchant, key, suggestions, ambiguous, review, amountCents, saved, effective, canPrepay, result,
  } = simulate(profile, draft)
  const { store, amount, method, category } = draft
  const { prefs } = profile
  const known = merchant.id !== 'unknown'
  const matched = merchant.confidence === 'high'
  const held = merchant.confidence === 'unknown' && !saved && !category
  const suggestion = held && review?.kind === 'suggestion' ? review.category : undefined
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
            ambiguous={ambiguous}
            suggestions={suggestions}
            change={(store) => change({ store, category: undefined, prepaid: undefined })}
          />
          <small id="store-match" className="row" aria-live="polite">
            {matched ? <CircleCheck size={15} /> : <CircleHelp size={15} />}
            {!store.trim()
              ? 'Search by name or paste a store URL.'
              : ambiguous
                ? 'Several stores share this name. Choose a website or enter its domain.'
                : held
                  ? merchant.name + ' · Choose a category to test a bonus.'
                  : [
                      category || saved ? 'Using' : matched ? 'Matched' : 'Estimated',
                      merchant.name,
                      labels[effective],
                    ].join(' · ')}
          </small>
          {suggestion && (
            <small className="row sim-override">
              Low confidence. Category bonuses are off until you confirm.
              <button
                className="link"
                onClick={() => change({ category: suggestion, prepaid: undefined })}
              >
                Use {labels[suggestion]}
              </button>
            </small>
          )}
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
            {showMethod && (
              <label>
                Payment method
                <select
                  value={method}
                  onChange={(e) => change({ method: e.target.value as Scenario['method'] })}
                >
                  {simulationMethods.map((id) => (
                    <option key={id} value={id}>{methodNames[id]}</option>
                  ))}
                </select>
              </label>
            )}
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
                value={held ? '' : effective}
                onChange={(e) => change({ category: e.target.value as Category, prepaid: undefined })}
              >
                {held && <option value="" disabled>Unclassified</option>}
                {categoryOptions(effective).map((id) => <option key={id} value={id}>{labels[id]}</option>)}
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
                  Restore {merchant.confidence === 'unknown' && !saved
                    ? 'Unclassified' : labels[saved ?? merchant.category]}
                </button>
              )}
            </small>
          )}
          <label className="row">
            <input
              type="checkbox"
              checked={draft.online ?? true}
              onChange={(e) => change({ online: e.target.checked })}
            />
            Pay online
          </label>
          {canPrepay && (
            <label className="row">
              <input
                type="checkbox"
                checked={!!draft.prepaid}
                onChange={(e) => change({ prepaid: e.target.checked })}
              />
              {effective === 'vacation-rental'
                ? 'Prepaid Airbnb with linked account'
                : 'Prepaid booking'}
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
            <Ranking key={key} result={result} wallet={profile.wallet} catalog={catalog} />
          ) : (
            <p role="status">Enter a merchant and a valid amount to compare your cards.</p>
          )}
        </section>
      </div>
    </>
  )
}
