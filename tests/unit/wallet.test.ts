import { cards } from '@router/catalog'
import { rank } from '@router/router'
import { describe, expect, it } from 'vitest'
import { makeCustomCard, updateCustom } from '../../apps/extension/lib/custom'
import { emptyProfile, type Profile } from '../../apps/extension/lib/state'
import { applyWalletAction, WalletActionSchema } from '../../apps/extension/lib/wallet'

const reserve = { id: 'a', cardId: 'us-chase-sapphire-reserve' }
const preferred = { id: 'b', cardId: 'us-chase-sapphire-preferred' }
const second = { ...reserve, id: 'c', alias: 'ALT', disabled: true, feePct: 1.5 }

function sample() {
  const profile = emptyProfile()
  profile.wallet = [reserve, preferred, second]
  profile.stamps = { a: { activation: '2026Q4' }, c: { activation: '2026Q3' } }
  return profile
}

describe('wallet actions', () => {
  const add = { kind: 'add', accountId: 'new', cardId: preferred.cardId, another: false } as const

  it('treats Add as a first account only, including a stale request with a fresh ID', () => {
    const first = applyWalletAction(emptyProfile(), add).profile
    expect(first.wallet).toEqual([{ id: 'new', cardId: preferred.cardId }])
    const latest = { ...first, overlays: false, wallet: [...first.wallet, reserve] }
    expect(applyWalletAction(latest, { ...add, accountId: 'retry' }).profile).toEqual(latest)
    expect(WalletActionSchema.safeParse({ ...add, another: undefined }).success).toBe(false)
  })

  it('only adds a second account on request, with a separate ID and an available badge', () => {
    const extra = { ...add, another: true }
    const next = applyWalletAction(sample(), extra).profile
    expect(next.wallet.at(-1)).toEqual({ id: 'new', cardId: preferred.cardId, alias: 'CSP2' })
    expect(applyWalletAction(next, extra).profile).toEqual(next)
    const removed = applyWalletAction(next, { kind: 'remove', accountId: preferred.id }).profile
    const again = applyWalletAction(removed, { ...extra, accountId: 'again' }).profile
    expect(again.wallet.at(-1)?.alias).toBe('CSP3')
  })

  it('limits catalog additions to supported products and the wallet capacity', () => {
    expect(() => applyWalletAction(sample(), { ...add, cardId: 'custom-invalid' })).toThrow()
    const full = { ...sample(), wallet: Array.from({ length: 60 }, (_, i) => ({ ...preferred, id: String(i) })) }
    expect(() => applyWalletAction(full, { ...add, another: true })).toThrow('Wallet full')
  })

  it('moves only the selected account to the original target index in either direction', () => {
    const start = sample()
    const down = applyWalletAction(start, { kind: 'move', accountId: 'a', targetId: 'c' })
    expect(down.profile.wallet).toEqual([preferred, second, reserve])
    const up = applyWalletAction(down.profile, { kind: 'move', accountId: 'a', targetId: 'b' })
    expect(up.profile).toEqual(sample())
    expect(start).toEqual(sample())
  })

  it('changes the first recommendation for exact ties only', () => {
    function winner(profile: Profile, category: 'dining' | 'airfare') {
      return rank({
        cards,
        wallet: profile.wallet,
        preferences: profile.prefs,
        asOf: '2026-12-26T17:00:00Z',
        purchase: {
          category,
          merchant: category === 'airfare' ? 'delta' : 'chipotle',
          method: 'direct',
          country: 'US',
          confidence: 'high',
          amountCents: 12000,
        },
      }).winner?.accountId
    }
    const start = sample()
    const { profile } = applyWalletAction(start, { kind: 'move', accountId: 'b', targetId: 'a' })
    expect(winner(start, 'dining')).toBe('a')
    expect(winner(profile, 'dining')).toBe('b')
    expect(winner(profile, 'airfare')).toBe('a')
  })

  it('restores the account and period stamps without rolling back later edits or new cards', () => {
    const start = sample()
    const { profile, removed } = applyWalletAction(start, { kind: 'remove', accountId: 'c' })
    expect(profile.wallet).toEqual([reserve, preferred])
    expect(profile.stamps).toEqual({ a: start.stamps.a })
    const extra = { id: 'd', cardId: 'us-amex-gold' }
    const edited = { ...profile, overlays: false, wallet: [...profile.wallet, extra] }
    const undo = applyWalletAction(edited, { kind: 'restore', entry: removed! })
    expect(undo.profile).toEqual({ ...sample(), overlays: false, wallet: [...start.wallet, extra] })
    expect(start).toEqual(sample())
  })

  it('can undo consecutive removals in reverse order, including the final account', () => {
    const first = applyWalletAction(sample(), { kind: 'remove', accountId: 'b' })
    const next = applyWalletAction(first.profile, { kind: 'remove', accountId: 'a' })
    const last = applyWalletAction(next.profile, { kind: 'remove', accountId: 'c' })
    expect(last.profile.wallet).toEqual([])
    const restored = [last, next, first].reduce(
      (p, action) => applyWalletAction(p, { kind: 'restore', entry: action.removed! }).profile,
      last.profile,
    )
    expect(restored).toEqual(sample())
  })

  it('deletes a confirmed custom card and its preferences without offering undo', () => {
    const custom = makeCustomCard({
      name: 'Miles card', alias: 'M', network: 'Visa', unit: 'miles',
      cpp: 1, cashCpp: 1, base: 2, feePct: 0, rates: [],
    })
    const profile = { ...sample(), ...updateCustom(sample(), undefined, custom) }
    profile.prefs = { mode: 'preferred', preferred: custom.program }
    const account = profile.wallet[0]
    const result = applyWalletAction(profile, { kind: 'remove', accountId: account.id })
    expect(result.removed).toBeUndefined()
    expect(result.profile).toEqual({ ...sample(), custom: [] })
    expect(() =>
      applyWalletAction(result.profile, { kind: 'restore', entry: { account, index: 0 } }),
    ).toThrow()
  })

  it('rejects stale moves and removals, duplicate restorations and exceeding the wallet limit', () => {
    const p = sample()
    expect(() => applyWalletAction(p, { kind: 'move', accountId: 'a', targetId: 'gone' })).toThrow()
    expect(() => applyWalletAction(p, { kind: 'remove', accountId: 'gone' })).toThrow()
    const undo = { kind: 'restore' as const, entry: { account: reserve, index: 0 } }
    expect(() => applyWalletAction(p, undo)).toThrow()
    p.wallet = Array.from({ length: 60 }, (_, n) => ({ ...preferred, id: String(n) }))
    expect(() => applyWalletAction(p, undo)).toThrow()
    expect(WalletActionSchema.safeParse({ ...undo, entry: { account: reserve, index: -1 } }).success)
      .toBe(false)
  })
})
