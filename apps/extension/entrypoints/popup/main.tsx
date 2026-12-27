import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ChevronDown, ExternalLink, Store, Wallet, Pencil } from 'lucide-react'
import { cards as builtins } from '@router/catalog'
import { onlinePayment, type Category, type Method, type Purchase } from '@router/contracts'
import { Brand, Modes, PreferredCurrency } from '../../ui/common'
import { ThemeToggle } from '../../ui/ThemeToggle'
import { Ranking } from '../../ui/Ranking'
import './popup.css'
import {
  catalogFor,
  categoryOptions,
  correctionKey,
  labels,
  savedCategory,
  toCents,
  type Info,
  type Profile,
} from '../../lib/state'
import { activeTab, openPage, send } from '../../lib/client'

const reviewMessages = {
  mixed: 'This business offers several services. Check which one you’re paying for.',
  excursion: 'We’ve counted this sightseeing cruise as a tour.',
  suggestion: 'Low confidence. Category bonuses are off until you confirm.',
  supplier: 'Wholesale supplier. Warehouse club eligibility is unconfirmed.',
  specialist: 'Specialized equipment or services. Home bonus eligibility is unconfirmed.',
  ambiguous: 'We couldn’t identify the business. Category bonuses are off.',
  shared_platform: 'Several sellers share this site. Choose a category for this checkout only.',
  marketplace:
    'This marketplace has multiple sellers. Check the estimate for this order. Changes apply to this checkout only.',
}

function localTotal(minor: number, currency: string) {
  const format = new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code' })
  return format.format(minor / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2))
}

function Popup() {
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    if (editing) document.getElementById('checkout-tools')?.scrollIntoView({ block: 'nearest' })
  }, [editing])
  const [info, set] = useState<Info>()
  const [id, setId] = useState<number>()
  const [error, fail] = useState('')
  const [draft, editAmount] = useState('')
  useEffect(() => {
    activeTab()
      .then(async (tabId) => {
        const info = await send({ type: 'get', tabId })
        setId(tabId)
        set(info)
        editAmount(info.actual?.amountCents == null ? '' : (info.actual.amountCents / 100).toFixed(2))
      })
      .catch(() => fail('Reopen the extension to try again.'))
  }, [])
  // A cart may update while the popup stays open. Only replace the draft
  // when the observed price changes, never on background focus refreshes.
  useEffect(() => {
    if (id == null) return
    let active = true
    function sync(changes: Record<string, chrome.storage.StorageChange>, area: string) {
      const change = changes['tab:' + id]
      if (area !== 'session' || !change) return
      const before = change.oldValue as Info['tab'],
        after = change.newValue as Info['tab']
      if (
        before &&
        after &&
        before.doc === after.doc &&
        before.key === after.key &&
        before.checkout === after.checkout &&
        before.purchase.category === after.purchase.category &&
        before.review?.kind === after.review?.kind &&
        before.edits.category === after.edits.category &&
        before.foreignMinor === after.foreignMinor &&
        before.purchase.currency === after.purchase.currency &&
        before.purchase.amountCents === after.purchase.amountCents
      )
        return
      void send({ type: 'get', tabId: id })
        .then((next) => {
          if (!active) return
          set(next)
          editAmount(next.actual?.amountCents == null ? '' : (next.actual.amountCents / 100).toFixed(2))
        })
        .catch(() => {
          if (active) fail('Reopen the extension to refresh the total.')
        })
    }
    chrome.storage.onChanged.addListener(sync)
    return () => {
      active = false
      chrome.storage.onChanged.removeListener(sync)
    }
  }, [id])
  async function action(msg: object) {
    try {
      set(await send({ ...msg, tabId: id }))
      fail('')
    } catch {
      fail('Page changed. Reopen the popup and try again.')
    }
  }
  const { tab, profile, result, actual } = info ?? {}
  const saved = profile && tab && savedCategory(tab, profile)
  const rememberKey = tab && correctionKey(tab)
  const corrected = tab?.edits.category ?? saved
  const review = corrected ? undefined : tab?.review
  const suggestion = review?.kind === 'suggestion' ? review.category : undefined
  const methodNames: Record<Method, string> = {
    direct: 'Direct card',
    'apple-pay': 'Apple Pay',
    paypal: 'PayPal',
    wallet: 'Other wallet',
    unknown: 'Unknown',
  }
  function save(diff: Partial<Profile>) {
    if (info) set({ ...info, profile: { ...info.profile, ...diff } })
    return action({ type: 'save', profile: { ...profile, ...diff } })
  }
  function update(changes: Partial<Purchase>) {
    return action({ type: 'edit', edits: { ...tab?.edits, ...changes }, doc: tab?.doc, key: tab?.key })
  }
  function submitAmount() {
    const amountCents = toCents(draft)
    if (amountCents === undefined && draft) return fail('Use a dollar amount with up to two decimals.')
    if (amountCents === actual?.amountCents) return
    if (amountCents == null && tab?.purchase.amountCents != null)
      editAmount((tab.purchase.amountCents / 100).toFixed(2))
    void update({ amountCents })
  }
  const cards = profile ? catalogFor(profile, builtins) : builtins
  const programs = [
    ...new Set([
      ...cards
        .filter((c) => c.unit !== 'cash' && profile?.wallet.some((a) => a.cardId === c.id))
        .map((c) => c.program),
      'Cash',
    ]),
  ]
  return (
    <div className="popup">
      <header className="row spread">
        <Brand />
        <div className="row">
          <ThemeToggle />
          <button className="link" onClick={() => openPage('options')}>
            <Wallet size={16} /> Wallet
          </button>
        </div>
      </header>
      {error && <p role="alert">{error}</p>}
      {profile &&
        (!profile.wallet.length || !tab || !actual || !result ? (
          <section className="placeholder">
            <span className="bigicon">
              <Store size={27} />
            </span>
            <h2>{profile.wallet.length ? 'Ready when you shop' : 'Add your first card'}</h2>
            <p>
              {profile.wallet.length
                ? 'Visit or refresh a supported store to compare your cards. You can also try a practice checkout.'
                : 'Choose products by name. Your wallet stays on this device.'}
            </p>
            <button
              className="primary"
              onClick={() => openPage(profile.wallet.length ? 'demo' : 'options')}
            >
              {profile.wallet.length ? 'Try the demo' : 'Open wallet'}
              <ExternalLink size={14} />
            </button>
          </section>
        ) : (
          <>
            <div className="row spread merchant">
              <span className="shop-mark">
                <Store size={17} />
              </span>
              <div className="grow">
                <h2>{tab.name}</h2>
                <small>
                  {suggestion
                    ? labels[suggestion]
                    : actual.confidence === 'unknown'
                      ? 'Unclassified'
                      : labels[actual.category]}{' '}
                  ·{' '}
                  <span className={corrected ? 'corrected' : actual.confidence}>
                    {corrected
                      ? 'Corrected'
                      : suggestion
                        ? 'Suggested'
                        : { high: 'Matched', likely: 'Estimated', unknown: 'Unknown' }[
                            actual.confidence
                          ]}
                  </span>
                </small>
              </div>
              <form
                className="amount"
                onSubmit={(e) => {
                  e.preventDefault()
                  submitAmount()
                }}
              >
                <label>
                  {draft && <span aria-hidden>$</span>}
                  <input
                    style={{ width: Math.max(4, Math.min(13, draft.length || 8)) + 'ch' }}
                    type="text"
                    inputMode="decimal"
                    aria-label="Total in USD"
                    value={draft}
                    placeholder="Add USD"
                    onBlur={submitAmount}
                    onChange={(e) => editAmount(e.target.value)}
                  />
                  <Pencil aria-hidden size={13} />
                </label>
              </form>
            </div>
            {tab.foreignMinor != null && tab.purchase.currency && (
              <p className="foreign-total">
                {localTotal(tab.foreignMinor, tab.purchase.currency)} detected.{' '}
                {actual.amountCents == null
                  ? 'Enter a USD estimate to compare caps.'
                  : 'Using your USD estimate.'}
              </p>
            )}
            {tab.amountInvalidated && <p className="notice">Total changed. Check the amount again.</p>}
            {review && (
              <div className="notice merchant-review">
                {reviewMessages[review.kind]}
                <div className="row">
                  {suggestion && (
                    <button
                      className="link"
                      onClick={() => update({ category: suggestion, prepaid: undefined })}
                    >
                      Use {labels[suggestion]}
                    </button>
                  )}
                  <button
                    className="link"
                    onClick={() => {
                      setEditing(true)
                      requestAnimationFrame(() => document.getElementById('checkout-category')?.focus())
                    }}
                  >
                    {suggestion
                      ? 'Choose another'
                      : actual.confidence === 'unknown'
                        ? 'Choose category'
                        : 'Change category'}
                  </button>
                </div>
              </div>
            )}
            <Ranking result={result} wallet={profile.wallet} catalog={cards} />
            <div id="checkout-tools">
              <div className="row spread tools">
                <Modes
                  dropdown
                  prefs={profile.prefs}
                  programs={programs}
                  onChange={(prefs) => save({ prefs })}
                />
                <button
                  aria-expanded={editing}
                  aria-controls="edit-checkout"
                  onClick={() => setEditing(!editing)}
                >
                  <span>
                    {methodNames[actual.method]}
                    <small>Correct checkout details</small>
                  </span>
                  <ChevronDown size={14} />
                </button>
              </div>
              <PreferredCurrency
                prefs={profile.prefs}
                programs={programs}
                onChange={(prefs) => save({ prefs })}
              />
              <div className="adjust" id="edit-checkout" hidden={!editing}>
                <label>
                  Category
                  <select
                    id="checkout-category"
                    aria-label="Category"
                    value={actual.confidence === 'unknown' ? '' : actual.category}
                    onChange={(e) =>
                      update({ category: e.target.value as Category, prepaid: undefined })
                    }
                  >
                    {actual.confidence === 'unknown' && (
                      <option value="" disabled>
                        Choose category
                      </option>
                    )}
                    {categoryOptions(actual.category).map((c) => (
                      <option value={c} key={c}>
                        {labels[c]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={saved === actual.category}
                    disabled={
                      !rememberKey ||
                      actual.confidence === 'unknown' ||
                      (tab.hosted && actual.merchant === 'unknown')
                    }
                    onChange={(e) => {
                      if (!rememberKey) return
                      const overrides = { ...profile.overrides }
                      if (e.target.checked) overrides[rememberKey] = actual.category
                      else delete overrides[rememberKey]
                      void save({ overrides })
                    }}
                  />
                  {rememberKey && rememberKey !== tab.key
                    ? 'Remember for this service'
                    : 'Remember for this merchant'}
                </label>
                <label>
                  Payment method
                  <select
                    aria-label="Payment method"
                    value={actual.method}
                    onChange={(e) => update({ method: e.target.value as Method })}
                  >
                    {Object.entries(methodNames).map(([method, name]) => (
                      <option key={method} value={method}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Payment channel
                  <select
                    aria-label="Payment channel"
                    value={tab.edits.online === undefined ? '' : String(tab.edits.online)}
                    onChange={(e) =>
                      update({ online: e.target.value === '' ? undefined : e.target.value === 'true' })
                    }
                  >
                    <option value="">
                      Automatic ·{' '}
                      {onlinePayment({ category: actual.category, online: tab.purchase.online })
                        ? 'online'
                        : 'unconfirmed'}
                    </option>
                    <option value="true">Pay online</option>
                    <option value="false">Pay in person</option>
                  </select>
                </label>
                {actual.portal === 'amex-travel' &&
                  ['hotel', 'car-rental', 'cruise', 'vacation-rental'].includes(actual.category) && (
                    <label className="row">
                      <input
                        type="checkbox"
                        checked={!!actual.prepaid}
                        onChange={(e) => update({ prepaid: e.target.checked })}
                      />
                      {actual.category === 'vacation-rental'
                        ? 'Prepaid Airbnb with linked account'
                        : 'Prepaid booking'}
                    </label>
                  )}
                <label>
                  Merchant location
                  <select
                    aria-label="Merchant location"
                    value={actual.country ?? ''}
                    onChange={(e) => update({ country: e.target.value || undefined })}
                  >
                    <option value="">Automatic</option>
                    <option value="US">United States</option>
                    <option value="ZZ">Outside US</option>
                  </select>
                </label>
                <button
                  className="link bottom"
                  onClick={() => {
                    editAmount(
                      tab.purchase.amountCents == null
                        ? ''
                        : (tab.purchase.amountCents / 100).toFixed(2),
                    )
                    void action({ type: 'edit', doc: tab.doc, key: tab.key, edits: {} })
                  }}
                >
                  Reset temporary edits
                </button>
              </div>
            </div>
          </>
        ))}
      <div className="row spread end">
        {profile && profile.wallet.length > 0 && tab ? (
          <label className="row mute">
            <input
              type="checkbox"
              checked={profile.muted.includes(tab.key)}
              onChange={(e) =>
                save({
                  muted: e.target.checked
                    ? [...profile.muted, tab.key]
                    : profile.muted.filter((k) => k !== tab.key),
                })
              }
            />
            Mute checkout messages here
          </label>
        ) : (
          <small>Estimates only · Local wallet</small>
        )}
        <button className="link" onClick={() => openPage('demo')}>
          Demo <ExternalLink size={12} />
        </button>
      </div>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Popup />)
