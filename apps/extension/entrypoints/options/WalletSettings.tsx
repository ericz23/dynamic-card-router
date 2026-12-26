import { useEffect, useState } from 'react'
import { ArrowDown, Check, X } from 'lucide-react'
import type { Card } from '@router/contracts'
import { send } from '../../lib/client'
import { isCustomCard } from '../../lib/custom'
import { settingsChanges, type SettingsDraft } from '../../lib/settings'
import type { Profile } from '../../lib/state'
import { Modes } from '../../ui/common'

type Props = {
  profile: Profile
  mine: Card[]
  onSaved: (profile: Profile) => void
  editCard: (card: Card) => void
}

export function WalletSettings({ profile, mine, onSaved, editCard }: Props) {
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
    if (!dirty) return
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
        className="panel settings-form"
        aria-label="Wallet settings"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <fieldset disabled={saving}>
          <section id="values" tabIndex={-1}>
            <div className="row spread settings-heading">
              <h2>Point values</h2>
              {dirty && (
                <button
                  type="button"
                  className="link pending"
                  onClick={(event) => {
                    const form = event.currentTarget.form!
                    const target =
                      form.querySelector('input:invalid') ?? form.querySelector('button[type="submit"]')
                    if (target instanceof HTMLElement) {
                      target.scrollIntoView({ block: 'center' })
                      target.focus({ preventScroll: true })
                    }
                  }}
                >
                  Unsaved changes <ArrowDown size={13} aria-hidden />
                </button>
              )}
            </div>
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
          <section className="device" id="preferences" tabIndex={-1}>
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
        <div className="row spread settings-actions">
          <small
            aria-live="polite"
            aria-atomic="true"
            className={state === 'saved' && !dirty ? 'saved' : ''}
          >
            {saving ? (
              'Saving…'
            ) : dirty ? (
              'Save to apply changes.'
            ) : state === 'saved' ? (
              <>
                <Check size={14} />
                Settings saved
              </>
            ) : (
              'Applies to point values and preferences.'
            )}
          </small>
          <div className="row">
            {dirty && (
              <button type="button" className="link" onClick={discard} disabled={saving}>
                Discard
              </button>
            )}
            <button className="primary" type="submit" disabled={!dirty || saving || invalid.length > 0}>
              Save settings
            </button>
          </div>
          {state === 'error' && (
            <small role="alert">Couldn’t save settings. Your edits are still here. Try again.</small>
          )}
        </div>
      </form>
      <div className="row settings-reset">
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
