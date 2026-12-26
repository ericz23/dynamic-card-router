import { describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import { applySettings, settingsChanges } from '../../apps/extension/lib/settings'
import { emptyProfile } from '../../apps/extension/lib/state'

const reserve = cards.find((c) => c.alias === 'CSR')!
const program = reserve.program

describe('wallet settings', () => {
  it('compares typed values with the default and existing saved values numerically', () => {
    const profile = emptyProfile()
    const draft = { values: { [program]: reserve.cpp.toFixed(4) } }
    expect(settingsChanges(profile, [reserve], draft).dirty).toBe(false)
    profile.prefs.values = { [program]: 1.75 }
    expect(settingsChanges(profile, [reserve], { values: { [program]: '1.750' } }).dirty).toBe(false)
    expect(settingsChanges(profile, [reserve], draft).patch).toEqual({
      values: { [program]: reserve.cpp },
    })
  })

  it('switching back from preferred does not store a hidden selection', () => {
    expect(
      settingsChanges(emptyProfile(), [reserve], { mode: 'value', preferred: program }),
    ).toMatchObject({ dirty: false, patch: {} })
  })

  it('ignores inputs for removed cards and validates visible values with the storage limits', () => {
    for (const text of ['', '-3', '0', '0.00001', '1.11111', '1001', 'NaN']) {
      const draft = { values: { [program]: text } }
      expect(settingsChanges(emptyProfile(), [reserve], draft)).toMatchObject({
        dirty: true,
        invalid: [program],
        patch: {},
      })
      expect(settingsChanges(emptyProfile(), [], draft).dirty).toBe(false)
    }
  })

  it('merges only explicit edits and keeps changes from other tabs', () => {
    const initial = emptyProfile()
    initial.muted = ['nike']
    initial.overrides = { amazon: 'grocery' }
    const { patch } = settingsChanges(initial, [reserve], {
      values: { [program]: '1.5' },
      unmute: ['nike'],
      forget: ['amazon'],
      overlays: false,
    })
    const latest = emptyProfile()
    latest.prefs = { mode: 'cash', values: { miles: 0.8 } }
    latest.wallet = [{ id: 'extra', cardId: reserve.id }]
    latest.muted = ['nike', 'other']
    latest.overrides = { ...initial.overrides, delta: 'airfare' }
    const merged = applySettings(latest, patch)
    expect(merged).toEqual({
      ...latest,
      muted: ['other'],
      overrides: { delta: 'airfare' },
      overlays: false,
      prefs: { mode: 'cash', values: { miles: 0.8, [program]: 1.5 } },
    })
    expect(latest.overrides.amazon).toBe('grocery')
    expect(latest.prefs.values).toEqual({ miles: 0.8 })
  })

  it('rejects invalid settings and attempts to replace unrelated data', () => {
    for (const change of [{ values: { [program]: 0 } }, { wallet: [] }, { overlays: 'yes' }])
      expect(() => applySettings(emptyProfile(), change)).toThrow()
  })
})
