import { describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import { makeCustomCard, updateCustom } from '../../apps/extension/lib/custom'
import {
  example, hasPaymentMethodRewards, simulate, simulationAmount, simulationMethods,
} from '../../apps/extension/lib/simulator'
import { emptyProfile } from '../../apps/extension/lib/state'

function wallet(...aliases: string[]) {
  const profile = emptyProfile()
  profile.wallet = aliases.map((id) => ({ id, cardId: cards.find((c) => c.alias === id)!.id }))
  return profile
}

describe('Try my wallet', () => {
  it('offers concrete payment methods only for active cards with method rules', () => {
    expect(simulationMethods).toEqual(['direct', 'apple-pay', 'paypal', 'wallet'])
    expect(hasPaymentMethodRewards(wallet('CFU', 'CSP', 'CSR').wallet, cards)).toBe(false)
    for (const alias of ['APPL', 'PP', 'HHSU']) {
      const profile = wallet('CFU', alias)
      const account = profile.wallet[1]
      account.alias = 'MINE'
      expect(hasPaymentMethodRewards(profile.wallet, cards)).toBe(true)
      account.disabled = true
      expect(hasPaymentMethodRewards(profile.wallet, cards)).toBe(false)
      profile.wallet.push({ ...account, id: 'second', disabled: false })
      expect(hasPaymentMethodRewards(profile.wallet, cards)).toBe(true)
    }
  })

  it('parses positive USD totals without rounding extra decimals or accepting malformed groupings', () => {
    for (const [text, cents] of [
      ['0.01', 1], ['.55', 55], ['120.', 12000], [' $1,240.25 ', 124025],
    ] as const) expect(simulationAmount(text)).toBe(cents)
    for (const text of ['', '0', '-1', '1e2', '12,75', '10.234', '1.2.', '1000000000', '$.']) {
      expect(simulationAmount(text)).toBeUndefined()
    }
    const profile = wallet('CSR')
    expect(simulate(profile, { ...example, amount: '' }).result).toBeUndefined()
    expect(simulate(profile, { ...example, store: ' ' }).result).toBeUndefined()
  })

  it('uses checkout rules for direct bookings, agencies and booking portals', () => {
    const profile = wallet('CFU', 'CSP', 'CSR')
    const rows = (store: string) =>
      simulate(profile, { ...example, store }).result?.ranked.map((q) => [q.accountId, q.netCents])
    expect(rows('Delta')).toEqual([['CSR', 480], ['CSP', 240], ['CFU', 180]])
    expect(rows('expedia.com')?.[0]).toEqual(['CSP', 240])
    expect(rows('https://travel.chase.com/flights')?.[0]).toEqual(['CSR', 960])
    const hotel = { ...example, store: 'amextravel.com/hotels' }
    const amex = wallet('PLAT')
    expect(simulate(amex, hotel).canPrepay).toBe(true)
    expect(simulate(amex, { ...hotel, prepaid: true }).result?.winner?.rate).toBe(5)
    expect(simulate(amex, { ...hotel, category: 'airfare' }).canPrepay).toBe(false)
  })

  it('keeps detected, saved and trial categories separate and preserves a saved host override', () => {
    const profile = wallet('CSP', 'CFU')
    profile.overrides = { delta: 'other', 'shop.example.org': 'dining' }
    const before = structuredClone(profile)
    expect(simulate(profile, example)).toMatchObject({
      merchant: { category: 'airfare' }, saved: 'other', effective: 'other',
      result: { winner: { accountId: 'CFU' } },
    })
    expect(simulate(profile, { ...example, category: 'airfare' }).result?.winner?.netCents).toBe(240)
    const shop = simulate(profile, { ...example, store: 'shop.example.org/cart' })
    expect(shop.merchant.id).toBe('unknown')
    expect(shop.effective).toBe('dining')
    expect(shop.result?.winner?.netCents).toBe(360)
    expect(simulate(profile, { ...example, store: 'Other shop' }).result?.winner?.accountId).toBe('CFU')
    expect(profile).toEqual(before)
  })

  it('scopes corrections to their service or exact host and keeps marketplaces temporary', () => {
    const profile = wallet('CSP')
    profile.overrides = {
      'xfinity:phone': 'cable', xfinity: 'utilities', instacart: 'dining',
      'www.caseys.com': 'other', 'thedublinmarket.com': 'grocery',
    }
    const at = (store: string) => simulate(profile, { ...example, store })
    expect(at('xfinity.com/mobile/checkout').effective).toBe('cable')
    expect(at('xfinity.com').effective).toBe('utilities')
    expect(at('instacart.com/store/costco/checkout').effective).toBe('wholesale')
    expect(at('www.caseys.com/fuel/checkout').effective).toBe('other')
    expect(at('caseys.com/fuel/checkout').effective).toBe('gas')
    expect(at('thedublinmarket.com').saved).toBeUndefined()
    expect(at('thedublinmarket.com').merchant.confidence).toBe('unknown')
  })

  it('requires confirmation before using a suggested category and never saves that trial', () => {
    const profile = wallet('CSR')
    const store = 'birdnbun.com'
    const draft = { ...example, store }
    const estimate = simulate(profile, draft)
    expect(estimate.review).toEqual({ kind: 'suggestion', category: 'dining' })
    expect(estimate.result?.winner?.rate).toBe(1)
    expect(simulate(profile, { ...draft, category: 'dining' }).result?.winner?.rate).toBe(3)
    expect(simulate(profile, draft).result?.winner?.rate).toBe(1)
    expect(profile.overrides).toEqual({})
  })

  it('separates online payment from merchant type and handles prepaid services', () => {
    const profile = wallet('CSP')
    const cart = { ...example, store: 'instacart.com' }
    expect(simulate(profile, cart).result?.winner?.rate).toBe(3)
    expect(simulate(profile, { ...cart, online: false }).result?.winner?.rate).toBe(1)
    for (const route of ['cruises', 'car-rentals', 'airbnb']) {
      const store = 'amextravel.com/' + route
      expect(simulate(profile, { ...example, store }).canPrepay).toBe(true)
    }
    expect(simulate(profile, { ...example, store: 'costcotravel.com/hotels' }).canPrepay).toBe(false)
  })

  it('uses saved point values, earn preferences and enabled custom cards without mutating them', () => {
    const profile = wallet('CSR', 'WF')
    const custom = makeCustomCard({
      name: 'Local', alias: 'MINE', unit: 'cash', network: 'Visa', base: 1, cpp: 1, cashCpp: 1,
      feePct: 3, rates: [{ category: 'airfare', rate: 5 }],
    })
    Object.assign(profile, updateCustom(profile, undefined, custom))
    expect(simulate(profile, example).result?.winner?.cardId).toBe(custom.id)
    expect(simulate(profile, { ...example, country: 'ZZ' }).result?.winner?.accountId).toBe('CSR')
    profile.prefs.values = { 'Ultimate Rewards': 1.5 }
    expect(simulate(profile, example).result?.winner?.netCents).toBe(720)
    profile.prefs.mode = 'preferred'
    profile.prefs.preferred = 'Cash'
    expect(simulate(profile, example).result?.winner?.cardId).toBe(custom.id)
    profile.wallet.find((a) => a.cardId === custom.id)!.disabled = true
    const before = structuredClone(profile)
    expect(simulate(profile, example).result?.winner?.accountId).toBe('WF')
    expect(profile).toEqual(before)
  })
})
