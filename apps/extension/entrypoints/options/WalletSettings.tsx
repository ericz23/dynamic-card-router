import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import type { Card } from '@router/contracts'
import { send } from '../../lib/client'
import { isCustomCard } from '../../lib/custom'
import { settingsChanges, type SettingsDraft } from '../../lib/settings'
import type { Profile } from '../../lib/state'
import { Modes } from '../../ui/common'
import { AccountSettings } from './AccountSettings'

type Props = {
  active: boolean
  showSettings: () => void
  profile: Profile
  mine: Card[]
  onSaved: (profile: Profile) => void
  onReset: (profile: Profile) => void
  editCard: (card: Card) => void
}

export function WalletSettings({ active, showSettings, profile, mine, onSaved, onReset, editCard }: Props) {
  const [draft, setDraft] = useState<SettingsDraft>({})
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [reset, setReset] = useState<'idle' | 'confirm' | 'pending' | 'error'>('idle')
  const programs = [
    ...new Map(mine.filter((c) => c.unit !== 'cash').map((c) => [c.program, c])).values(),
  ]
  const { patch, invalid, dirty } = settingsChanges(profile, programs, draft)
  const prefs = {
    ...profile.prefs,
    mode: patch.mode ?? profile.prefs.mode,
    preferred: patch.preferred ?? profile.prefs.preferred,
  }
  const saving = state === 'saving'
  const busy = saving || reset === 'pending'
  const muted = profile.muted.filter((key) => !patch.unmute?.includes(key))
  const overrides = Object.entries(profile.overrides).filter(([key]) => !patch.forget?.includes(key))

  useEffect(() => {
    if (state !== 'saved') return
    const timer = window.setTimeout(() => setState('idle'), 2500)
    return () => window.clearTimeout(timer)
  }, [state])

  useEffect(() => {
    if (!dirty) return
    // The first edit can reveal the floating bar directly over the active field.
    const active = document.activeElement
    if (active instanceof HTMLElement && active.closest('.settings-form fieldset'))
      active.scrollIntoView({ block: 'nearest' })
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function edit(change: SettingsDraft) {
    setState('idle')
    setReset('idle')
    setDraft({ ...draft, ...change })
  }

  function discard() {
    setReset('idle')
    setDraft({})
    setState('idle')
  }

  async function clearLocalData() {
    setReset('pending')
    try {
      onReset((await send({ type: 'reset' })).profile)
      discard()
    } catch {
      setReset('error')
    }
  }

  async function save() {
    if (!dirty || busy || invalid.length) return
    setReset('idle')
    setState('saving')
    try {
      const info = await send({ type: 'saveSettings', patch })
      onSaved(info.profile)
      setDraft({})
      setState('saved')
    } catch {
      setState('error')
    }
  }

  return (
    <div className="settings-column settings-form">
      <h1 hidden={!active}>Settings</h1>
      {active && <AccountSettings />}
      <form
        aria-label="Wallet settings"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        {/* Keep the draft and its floating actions available while viewing the wallet. */}
        <fieldset disabled={busy} hidden={!active}>
          <section aria-labelledby="rewards-heading">
            <h2 id="rewards-heading">Rewards optimization</h2>
            <div>
              <h3>Optimize each purchase for</h3>
              <Modes
                prefs={prefs}
                programs={[...programs.map((c) => c.program), 'Cash']}
                onChange={({ mode, preferred }) => edit({ mode, preferred })}
              />
              <p>
                {prefs.mode === 'cash'
                  ? 'Compare fixed cash rewards, including the cash values you enter for custom cards.'
                  : prefs.mode === 'value'
                    ? 'Compare rewards by their estimated dollar value after foreign fees.'
                    : 'Earn the chosen currency first. If unavailable, fall back to the highest estimated value.'}
              </p>
              {programs.length > 0 && (
                <div className="row spread point-label">
                  <h3>Point values</h3>
                  <small>Cents per point or mile</small>
                </div>
              )}
              {programs.map((c) => {
                const program = c.program
                if (isCustomCard(c))
                  return (
                    <div className="row spread inline custom-rate" key={program}>
                      {program}
                      <button type="button" className="link" onClick={() => editCard(c)}>
                        {c.cpp}¢ · Edit card
                      </button>
                    </div>
                  )
                return (
                  <label className="row spread inline" key={program}>
                    {program}
                    <span>
                      <input
                        aria-label={program + ' cents per point'}
                        aria-invalid={invalid.includes(program)}
                        aria-describedby={invalid.includes(program) ? 'value-error' : undefined}
                        type="number"
                        step=".0001"
                        min=".0001"
                        max="1000"
                        required
                        value={draft.values?.[program] ?? profile.prefs.values?.[program] ?? c.cpp}
                        onChange={(e) => edit({ values: { ...draft.values, [program]: e.target.value } })}
                      />{' '}
                      ¢
                    </span>
                  </label>
                )
              })}
              {invalid.length > 0 && (
                <small id="value-error" role="alert">
                  Enter 0.0001 to 1,000 cents with up to four decimal places.
                </small>
              )}
            </div>
          </section>
          <section className="device" aria-labelledby="checkout-heading">
            <h2 id="checkout-heading">Checkout experience</h2>
            <div>
              <label className="row">
                <input
                  type="checkbox"
                  checked={draft.overlays ?? profile.overlays}
                  onChange={(e) => edit({ overlays: e.target.checked })}
                />
                Show checkout suggestions
              </label>
              <p>
                Stores can see on-page suggestions. Turn this off to keep recommendations in the
                toolbar and popup.
              </p>
              {muted.length > 0 && <h3>Muted merchants</h3>}
              {muted.map((k) => (
                <button
                  type="button"
                  className="chip"
                  key={k}
                  onClick={() => edit({ unmute: [...(patch.unmute ?? []), k] })}
                >
                  Unmute {k} <X size={13} />
                </button>
              ))}
              {overrides.length > 0 && <h3>Category overrides</h3>}
              {overrides.map(([k, v]) => (
                <button
                  type="button"
                  className="chip"
                  key={k}
                  onClick={() => edit({ forget: [...(patch.forget ?? []), k] })}
                >
                  Forget {k} · {v} <X size={13} />
                </button>
              ))}
            </div>
          </section>
          <section aria-labelledby="privacy-heading">
            <h2 id="privacy-heading">Privacy &amp; data</h2>
            <div>
              <p>
                Your wallet and settings stay on this device. Topdeck checks stores and order totals
                locally, skips payment fields and sends no analytics. Signing in shares your name and
                email with your Topdeck server. Spending still uses sample data.
              </p>
              <div className="row settings-reset">
                {reset === 'idle' ? (
                  <button type="button" className="link danger" onClick={() => setReset('confirm')}>
                    Reset all local data
                  </button>
                ) : (
                  <>
                    <p>This signs you out and permanently removes all cards and settings from this device.</p>
                    <button type="button" className="link danger" onClick={clearLocalData}>
                      Clear wallet and settings
                    </button>
                    <button type="button" className="link" onClick={() => setReset('idle')}>
                      Cancel
                    </button>
                    {reset === 'error' && <small role="alert">Reset failed. Try again.</small>}
                  </>
                )}
              </div>
            </div>
          </section>
        </fieldset>
        <div className="settings-float" aria-live="polite">
          {(dirty || saving) && (
            <div className="row spread settings-actions" role="group" aria-label="Pending settings">
              <div className="settings-message">
                <strong>{saving ? 'Saving settings…' : 'Unsaved settings'}</strong>
                {invalid.length > 0 && (
                  <button
                    type="button"
                    className="link danger"
                    onClick={(event) => {
                      const input = event.currentTarget.form?.querySelector<HTMLInputElement>(
                        'input[aria-invalid="true"]',
                      )
                      showSettings()
                      requestAnimationFrame(() => {
                        input?.scrollIntoView({ block: 'center' })
                        input?.focus({ preventScroll: true })
                      })
                    }}
                  >
                    Fix point value
                  </button>
                )}
                {state === 'error' && <small role="alert">Save failed. Your edits are still here.</small>}
              </div>
              <div className="row">
                <button type="button" className="discard" onClick={discard} disabled={busy}>
                  Discard
                </button>
                <button className="primary" type="submit" disabled={busy || invalid.length > 0}>
                  Save settings
                </button>
              </div>
            </div>
          )}
          {state === 'saved' && !dirty && (
            <span className="saved">
              <Check size={16} aria-hidden /> Settings saved
            </span>
          )}
        </div>
      </form>
    </div>
  )
}
