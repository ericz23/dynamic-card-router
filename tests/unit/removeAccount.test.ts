import { describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import { emptyProfile, removeAccount, type Profile } from '../../apps/extension/lib/state'

const profile = (): Profile => ({
  ...emptyProfile(),
  wallet: [
    { id: 'first', cardId: 'us-chase-sapphire-reserve' },
    { id: 'second', cardId: 'us-chase-sapphire-preferred' },
    { id: 'third', cardId: 'us-apple-card' },
  ],
  stamps: { first: { activation: '2026Q4' }, second: { activation: '2026Q4' } },
  prefs: { preferred: 'Ultimate Rewards', mode: 'preferred', values: { 'Ultimate Rewards': 1.5 } },
  overrides: { delta: 'airfare' },
  muted: ['nike'],
})

describe('wallet account removal', () => {
  it('preserves shared currencies and other account settings without changing the input', () => {
    const input = profile()
    const next = removeAccount(input, 'first', cards)
    expect(input).toEqual(profile())
    expect(next).toEqual({
      ...input,
      wallet: input.wallet.slice(1),
      stamps: { second: input.stamps.second },
    })
    expect(removeAccount(next, 'first', cards)).toBe(next)
  })

  it('falls back to value after the last preferred earner leaves, preserving valuations', () => {
    const one = removeAccount(profile(), 'first', cards)
    const remaining = removeAccount(one, 'second', cards)
    expect(remaining.prefs).toEqual({ mode: 'value', values: { 'Ultimate Rewards': 1.5 } })
    expect(remaining.wallet).toEqual([profile().wallet[2]])
  })

  it('leaves an unrelated preferred currency untouched', () => {
    const input = profile()
    input.prefs.preferred = 'Cash'
    expect(removeAccount(input, 'third', cards).prefs).toEqual(input.prefs)
  })
})
