import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import type { Card } from '@router/contracts'
import { send } from '../../lib/client'
import { isCustomCard } from '../../lib/custom'
import { settingsChanges, type SettingsDraft } from '../../lib/settings'
import type { Profile } from '../../lib/state'
import type { Section } from './main'
import { Modes } from '../../ui/common'

type Props = {
  section: Section
  showValues: () => void
  profile: Profile
  mine: Card[]
  onSaved: (profile: Profile) => void
  editCard: (card: Card) => void
}

export function WalletSettings({ section, showValues, profile, mine, onSaved, editCard }: Props) {
  const [draft, setDraft] = useState<SettingsDraft>({})
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [reset, confirmReset] = useState(false)
  const [resetError, setResetError] = useState(false)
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
    confirmReset(false)
    setDraft({ ...draft, ...change })
  }

  function discard() {
    setDraft({})
    setState('idle')
  }

  async function save() {
    if (!dirty || saving || invalid.length) return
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
    <div className="settings-column">
      <form
        className="settings-form"
        aria-label="Wallet settings"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <fieldset disabled={saving}>
          <section id="values" hidden={section !== 'values'}>
            <h2>Point values</h2>
            <p>Optimize each purchase for</p>
            <Modes
              prefs={prefs}
              programs={[...programs.map((c) => c.program), 'Cash']}
              onChange={({ mode, preferred }) => edit({ mode, preferred })}
            />
            <p>
              {prefs.mode === 'cash'
                ? 'Cashback uses fixed cash values, including any you enter for custom cards. Merchant eligibility may still vary.'
                : prefs.mode === 'value'
                  ? 'Cash equivalent compares estimated dollar values after foreign fees. Adjust your assumptions below.'
                  : 'Earn the chosen currency first. If unavailable, fall back to the highest estimated value.'}
            </p>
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
            {invalid.length > 0 ? (
              <small id="value-error" role="alert">
                Enter 0.0001 to 1,000 cents with up to four decimal places.
              </small>
            ) : (
              !!programs.length && <small>Personal estimates in cents per point or mile.</small>
            )}
          </section>
          <section className="device" id="preferences" hidden={section !== 'preferences'}>
            <h2>Preferences</h2>
            <label className="row">
              <input
                type="checkbox"
                checked={draft.overlays ?? profile.overlays}
                onChange={(e) => edit({ overlays: e.target.checked })}
              />
              Show checkout suggestions
            </label>
            <p>
              Stores can see on-page suggestions. Turn this off to keep recommendations in the toolbar
              and popup.
            </p>
            {profile.muted
              .filter((k) => !patch.unmute?.includes(k))
              .map((k) => (
                <button
                  type="button"
                  className="chip"
                  key={k}
                  onClick={() => edit({ unmute: [...(patch.unmute ?? []), k] })}
                >
                  Unmute {k} <X size={13} />
                </button>
              ))}
            {Object.entries(profile.overrides)
              .filter(([k]) => !patch.forget?.includes(k))
              .map(([k, v]) => (
                <button
                  type="button"
                  className="chip"
                  key={k}
                  onClick={() => edit({ forget: [...(patch.forget ?? []), k] })}
                >
                  Forget {k} · {v} <X size={13} />
                </button>
              ))}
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
                      showValues()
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
                <button type="button" className="discard" onClick={discard} disabled={saving}>
                  Discard
                </button>
                <button className="primary" type="submit" disabled={saving || invalid.length > 0}>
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
      <div className="row settings-reset" hidden={section !== 'preferences'}>
        {reset ? (
          <>
            <button
              type="button"
              className="link danger"
              disabled={saving}
              onClick={async () => {
                try {
                  onSaved((await send({ type: 'reset' })).profile)
                  discard()
                  confirmReset(false)
                  setResetError(false)
                } catch {
                  setResetError(true)
                }
              }}
            >
              Clear wallet and settings
            </button>
            <button
              type="button"
              className="link"
              onClick={() => {
                confirmReset(false)
                setResetError(false)
              }}
            >
              Cancel
            </button>
            {resetError && <small role="alert">Reset failed. Try again.</small>}
          </>
        ) : (
          <button
            type="button"
            className="link danger"
            disabled={saving}
            onClick={() => confirmReset(true)}
          >
            Reset all local data
          </button>
        )}
      </div>
    </div>
  )
}
