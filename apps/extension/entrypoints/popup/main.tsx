import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ChevronDown, ExternalLink, Settings2, Store } from 'lucide-react'
import { cards } from '@router/catalog'
import { categories, type Category, type Method, type Purchase } from '@router/contracts'
import { Brand, Modes, Ranking } from '../../ui/common'
import { labels, toCents, type Info, type Profile } from '../../lib/state'
import { activeTab, openPage, send } from '../../lib/client'

function Popup() {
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
  async function action(msg: object) {
    try {
      set(await send({ ...msg, tabId: id }))
      fail('')
    } catch {
      fail('Page changed. Reopen the popup and try again.')
    }
  }
  const { tab, profile, result, actual } = info ?? {}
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
  const programs = cards
    .filter((c) => c.unit !== 'cash' && profile?.wallet.some((a) => a.cardId === c.id))
    .map((c) => c.program)
  return (
    <div className="popup">
      <header className="row spread">
        <Brand />
        <button className="link" onClick={() => openPage('options')}>
          <Settings2 size={16} /> Wallet
        </button>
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
              <div className="grow">
                <h2>{tab.name}</h2>
                <small>
                  {labels[actual.category]} · {actual.confidence === 'high' ? 'Matched' : 'Estimated'}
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
                  USD
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Total in USD"
                    value={draft}
                    placeholder="Total"
                    onBlur={submitAmount}
                    onChange={(e) => editAmount(e.target.value)}
                  />
                </label>
              </form>
            </div>
            <Modes
              compact
              prefs={profile.prefs}
              programs={[...new Set([...programs, 'Cash'])]}
              onChange={(prefs) => save({ prefs })}
            />
            <Ranking result={result} wallet={profile.wallet} catalog={cards} />
            <details className="adjust">
              <summary className="row spread">
                Correct checkout details <ChevronDown size={16} />
              </summary>
              <label>
                Category
                <select
                  aria-label="Category"
                  value={actual.category}
                  onChange={(e) => update({ category: e.target.value as Category })}
                >
                  {categories.map((c) => (
                    <option value={c} key={c}>
                      {labels[c]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="row">
                <input
                  type="checkbox"
                  checked={profile.overrides[tab.key] === actual.category}
                  disabled={tab.hosted && actual.merchant === 'unknown'}
                  onChange={(e) => {
                    const overrides = { ...profile.overrides }
                    if (e.target.checked) overrides[tab.key] = actual.category
                    else delete overrides[tab.key]
                    void save({ overrides })
                  }}
                />
                Remember for this merchant
              </label>
              <label>
                Payment method
                <select
                  aria-label="Payment method"
                  value={actual.method}
                  onChange={(e) => update({ method: e.target.value as Method })}
                >
                  <option value="direct">Direct card</option>
                  <option value="apple-pay">Apple Pay</option>
                  <option value="paypal">PayPal</option>
                  <option value="wallet">Other wallet</option>
                  <option value="unknown">Unknown</option>
                </select>
              </label>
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
                    tab.purchase.amountCents == null ? '' : (tab.purchase.amountCents / 100).toFixed(2),
                  )
                  void action({ type: 'edit', doc: tab.doc, key: tab.key, edits: {} })
                }}
              >
                Reset temporary edits
              </button>
            </details>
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
          </>
        ))}
      <div className="row spread end">
        <small>Estimates only · Local wallet</small>
        <button className="link" onClick={() => openPage('demo')}>
          Demo <ExternalLink size={12} />
        </button>
      </div>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Popup />)
