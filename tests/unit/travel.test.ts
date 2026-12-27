import { describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import type { Account, Category, Purchase } from '@router/contracts'
import { rank } from '@router/router'

const today = '2026-12-25'

function quote(
  alias: string,
  category: Category,
  p: Partial<Purchase> = {},
  account: Partial<Account> = {},
  asOf = today,
  mode: 'cash' | 'value' = 'value',
) {
  const product = cards.find((c) => c.alias === alias)!
  return rank({
    cards,
    wallet: [{ id: 'one', cardId: product.id, ...account }],
    purchase: {
      merchant: 'independent',
      category,
      method: 'direct',
      confidence: 'high',
      country: 'US',
      amountCents: 10000,
      ...p,
    },
    preferences: { mode },
    asOf,
  }).winner!
}

describe('Travel card purchases', () => {
  // Expected issuer earn only. Exclude the rewards a guest or passenger gets regardless of payment card.
  it.each([
    // alias, seller, direct, agency, base, estimated cents per unit
    ['DLBU', 'delta', 2, 1, 1, 1],
    ['DLGD', 'delta', 2, 1, 1, 1],
    ['DLPT', 'delta', 3, 1, 1, 1],
    ['DLRV', 'delta', 3, 1, 1, 1],
    ['HHON', 'hilton', 7, 3, 3, 0.5],
    ['HHSU', 'hilton', 12, 3, 3, 0.5],
    ['HHAS', 'hilton', 14, 3, 3, 0.5],
    ['MBBL', 'marriott', 6, 2, 2, 0.7],
    ['MBBR', 'marriott', 6, 2, 2, 0.7],
    ['HYAT', 'hyatt', 4, 1, 1, 1],
    ['IHGP', 'ihg', 10, 5, 3, 0.5],
    ['UAEX', 'united', 3, 1, 1, 1],
    ['UAGW', 'united', 2, 1, 1, 1],
    ['UAQT', 'united', 4, 2, 1, 1],
    ['SWPL', 'southwest', 2, 1, 1, 1],
    ['SWPR', 'southwest', 4, 1, 1, 1],
  ] as const)(
    '%s checks merchant, channel, category, FX fee and redemption mode',
    (alias, merchant, direct, agency, base, cpp) => {
      const category = ['delta', 'united', 'southwest'].includes(merchant) ? 'airfare' : 'hotel'
      expect(quote(alias, category, { merchant, country: 'FR' })).toMatchObject({
        rate: direct,
        units: direct * 100,
        cpp,
        feeCents: 0,
        netCents: Math.round(direct * 100 * cpp),
      })
      expect(quote(alias, category, { merchant: 'expedia' }).rate).toBe(agency)
      expect(quote(alias, category, { merchant, portal: 'chase-travel' }).rate).toBe(agency)
      expect(quote(alias, category, { merchant, confidence: 'unknown' }).rate).toBe(base)
      expect(quote(alias, 'other', { merchant }).rate).toBe(base)
      expect(quote(alias, 'ev-charging').rate).toBe(base)
      expect(quote(alias, 'fitness').rate).toBe(alias === 'HYAT' ? 2 : base)
      expect(quote(alias, category, { merchant }, {}, today, 'cash')).toMatchObject({
        cpp: 0,
        netCents: 0,
      })
    },
  )
})

describe('American Express eligibility', () => {
  it.each(['DLBU', 'DLGD', 'DLPT'])(
    '%s earns on restaurant purchases worldwide and eligible US delivery',
    (alias) => {
      expect(quote(alias, 'dining', { country: 'MX' }).rate).toBe(2)
      expect(quote(alias, 'delivery').rate).toBe(2)
      expect(quote(alias, 'delivery', { country: 'MX' }).rate).toBe(1)
    },
  )
  it.each(['DLGD', 'DLPT'])('%s earns only at US supermarkets', (alias) => {
    expect(quote(alias, 'grocery').rate).toBe(2)
    expect(quote(alias, 'online-grocery', { country: 'MX' }).rate).toBe(1)
    expect(quote(alias, 'online-grocery', { merchant: 'walmart' }).rate).toBe(1)
  })
  it('keeps Delta variants separate', () => {
    expect(quote('DLBU', 'grocery').rate).toBe(1)
    expect(quote('DLRV', 'dining').rate).toBe(1)
    expect(quote('DLRV', 'grocery').rate).toBe(1)
    expect(quote('DLPT', 'hotel', { merchant: 'accor' }).rate).toBe(3)
    expect(quote('DLPT', 'hotel', { merchant: 'accor', portal: 'amex-travel' }).rate).toBe(1)
    expect(quote('DLRV', 'hotel', { merchant: 'accor' }).rate).toBe(1)
  })
  it.each([
    ['HHON', 5],
    ['HHSU', 6],
    ['HHAS', 7],
  ] as const)('%s applies US limits to everyday categories', (alias, rate) => {
    for (const category of ['dining', 'delivery', 'gas', 'grocery', 'online-grocery'] as const) {
      const eligible = alias !== 'HHAS' || ['dining', 'delivery'].includes(category)
      expect(quote(alias, category).rate).toBe(eligible ? rate : 3)
      expect(quote(alias, category, { country: 'CA' }).rate).toBe(3)
    }
    expect(quote(alias, 'dining', { country: undefined }).warnings.join(' ')).toContain('US merchant')
    expect(quote(alias, 'gas', { merchant: 'costco' }).rate).toBe(3)
  })
  it('keeps Surpass online retail limited to direct US purchases and warns on merchandise eligibility', () => {
    const merchant = 'best-buy'
    const retail = quote('HHSU', 'online-retail', { merchant })
    expect(retail.rate).toBe(4)
    expect(retail.warnings.join(' ')).toContain('physical merchandise')
    for (const method of ['unknown', 'wallet', 'paypal', 'apple-pay'] as const) {
      expect(quote('HHSU', 'online-retail', { merchant, method }).rate).toBe(3)
    }
    expect(quote('HHSU', 'online-retail', { merchant, country: 'CA' }).rate).toBe(3)
    expect(quote('HHSU', 'online-retail', { merchant: 'ebay' }).rate).toBe(3)
    expect(quote('HHSU', 'online-retail', { merchant, online: false }).rate).toBe(3)
  })
  it('requires online payment for Surpass retail purchases in specialized categories', () => {
    for (const category of ['retail', 'home-improvement', 'department-store', 'furniture'] as const) {
      expect(quote('HHSU', category, { online: true }).rate).toBe(4)
      expect(quote('HHSU', category).rate).toBe(3)
      expect(quote('HHSU', category, { online: false }).rate).toBe(3)
      expect(quote('HHSU', category, { online: true, method: 'paypal' }).rate).toBe(3)
      expect(quote('HHSU', category, { online: true, country: 'CA' }).rate).toBe(3)
    }
    expect(quote('HHSU', 'retail', { online: true, merchant: 'ebay' }).rate).toBe(3)
    expect(quote('HHSU', 'home-services', { online: true }).rate).toBe(3)
    expect(quote('HHSU', 'other', { online: true }).rate).toBe(3)
  })
  it('limits Aspire travel to eligible airfare and select rentals', () => {
    expect(quote('HHAS', 'airfare', { merchant: 'ana' }).rate).toBe(7)
    expect(quote('HHAS', 'airfare', { portal: 'amex-travel' }).rate).toBe(7)
    expect(quote('HHAS', 'airfare', { portal: 'chase-travel' }).rate).toBe(3)
    expect(quote('HHAS', 'hotel', { portal: 'amex-travel' }).rate).toBe(3)
    expect(quote('HHAS', 'car-rental', { merchant: 'hertz' }).rate).toBe(7)
    expect(quote('HHAS', 'car-rental', { merchant: 'hertz', portal: 'amex-travel' }).rate).toBe(3)
    expect(quote('HHAS', 'car-rental', { merchant: 'other-rental' }).rate).toBe(3)
  })
  it('awards Brilliant on direct flights and restaurant dining', () => {
    expect(quote('MBBR', 'airfare', { merchant: 'delta' }).rate).toBe(3)
    expect(quote('MBBR', 'airfare', { merchant: 'expedia' }).rate).toBe(2)
    expect(quote('MBBR', 'dining', { country: 'JP' }).rate).toBe(3)
    expect(quote('MBBR', 'delivery').rate).toBe(2)
  })
})

describe('Chase eligibility', () => {
  it.each([
    ['MBBL', 600000, 2],
    ['SWPL', 500000, 1],
  ] as const)('%s shares a spend limit across categories', (alias, limit, base) => {
    const categories: Category[] = ['gas', 'grocery', 'online-grocery']
    if (alias === 'MBBL') categories.push('dining', 'delivery')
    for (const category of categories) {
      const split = quote(alias, category, {}, { remaining: { everyday: 4000 } })
      expect(split.slices.map(({ amountCents, rate }) => [amountCents, rate])).toEqual([
        [4000, base + 1],
        [6000, base],
      ])
      expect(quote(alias, category, {}, { remaining: { everyday: 0 } }).rate).toBe(base)
      expect(quote(alias, category, { amountCents: limit + 100 }).slices[0].amountCents).toBe(limit)
    }
    expect(quote(alias, 'grocery', { merchant: 'target' }).rate).toBe(base)
    expect(quote(alias, 'gas').warnings.join(' ')).toContain('cap')
  })
  it('separates the Southwest variants and excludes status-only earnings', () => {
    expect(quote('SWPL', 'dining').rate).toBe(1)
    expect(quote('SWPR', 'grocery').rate).toBe(1)
    expect(quote('SWPR', 'gas', {}, { remaining: { everyday: 0 } }).rate).toBe(2)
    expect(quote('SWPR', 'dining').rate).toBe(2)
    // The Southwest Lyft offers require payment in Lyft's mobile app.
    expect(quote('SWPL', 'rideshare', { merchant: 'lyft', online: true }).rate).toBe(1)
    expect(quote('SWPR', 'rideshare', { merchant: 'lyft', online: true }).rate).toBe(1)
    expect(quote('SWPL', 'other', {}, {}, '2027-01-01')).toMatchObject({ unit: 'points', rate: 1 })
  })
  it('Hyatt requires a direct flight and covers transit and restaurants', () => {
    expect(quote('HYAT', 'airfare', { merchant: 'air-canada' }).rate).toBe(2)
    expect(quote('HYAT', 'airfare', { merchant: 'expedia' }).rate).toBe(1)
    expect(quote('HYAT', 'transit').rate).toBe(2)
    expect(quote('HYAT', 'dining').rate).toBe(2)
  })
  it('warns about the Hyatt membership requirement and skips unclassified fitness purchases', () => {
    expect(quote('HYAT', 'fitness').warnings.join(' ')).toContain('club membership')
    expect(quote('HYAT', 'fitness', { confidence: 'unknown' }).rate).toBe(1)
    expect(quote('HYAT', 'retail').rate).toBe(1)
  })
  it.each([
    ['rideshare', 2],
    ['parking', 2],
    ['tolls', 2],
    ['rail', 2],
    ['cruise', 1],
    ['travel-agency', 1],
    ['campground', 1],
  ] as const)('distinguishes commuting from broad travel for %s', (category, commuterRate) => {
    expect(quote('HYAT', category).rate).toBe(commuterRate)
    expect(quote('UAGW', category).rate).toBe(commuterRate)
    expect(quote('UAQT', category).rate).toBe(2)
    expect(quote('IHGP', category).rate).toBe(5)
    expect(quote('IHGP', category, {}, {}, '2027-01-01').rate).toBe(3)
    expect(quote('UAEX', category).rate).toBe(1)
    expect(quote('HHAS', category).rate).toBe(3)
  })
  it('requires specific travel evidence for attractions and vacation rentals', () => {
    for (const category of ['activities', 'amusement-park', 'vacation-rental'] as const) {
      expect(quote('UAQT', category).rate).toBe(1)
      expect(quote('IHGP', category).rate).toBe(3)
      expect(quote('HYAT', category).rate).toBe(1)
    }
  })
  it('applies IHG grocery and travel changes on issuer days and flags the posting requirement', () => {
    const before = '2027-01-01T04:59:59Z'
    const after = '2027-01-01T05:00:00Z'
    expect(quote('IHGP', 'grocery', {}, {}, '2026-09-30').rate).toBe(3)
    expect(quote('IHGP', 'grocery', {}, {}, '2026-10-01').rate).toBe(5)
    const travel = quote('IHGP', 'travel', {}, {}, before)
    expect(travel.rate).toBe(5)
    expect(travel.warnings.join(' ')).toContain('post by')
    expect(quote('IHGP', 'travel', {}, {}, after).rate).toBe(3)
    expect(quote('IHGP', 'hotel', { merchant: 'ihg' }, {}, after).rate).toBe(10)
    expect(quote('IHGP', 'hotel', { merchant: 'hilton' }, {}, after).rate).toBe(3)
    for (const [category, merchant] of [
      ['car-rental', 'avis'],
      ['airfare', 'delta'],
    ] as const) {
      expect(quote('IHGP', category, { merchant }, {}, after).rate).toBe(5)
      expect(quote('IHGP', category, { merchant: 'expedia' }, {}, after).rate).toBe(3)
    }
    for (const category of ['gas', 'dining', 'delivery', 'grocery'] as const) {
      expect(quote('IHGP', category, {}, {}, after).rate).toBe(5)
    }
  })
  it('distinguishes Explorer direct stays and dining from Gateway commuting and gas', () => {
    expect(quote('UAEX', 'hotel', { merchant: 'wyndham' }).rate).toBe(2)
    expect(quote('UAEX', 'hotel', { merchant: 'expedia' }).rate).toBe(1)
    expect(quote('UAEX', 'delivery').rate).toBe(2)
    expect(quote('UAEX', 'transit').rate).toBe(1)
    expect(quote('UAGW', 'transit').rate).toBe(2)
    expect(quote('UAGW', 'gas').rate).toBe(2)
    expect(quote('UAGW', 'delivery').rate).toBe(1)
  })
  it('requires an identified prepaid Renowned booking or eligible streaming service for Quest', () => {
    expect(quote('UAQT', 'hotel', { portal: 'united-renowned-prepaid' }).rate).toBe(5)
    expect(quote('UAQT', 'hotel', { portal: 'chase-travel' }).rate).toBe(2)
    expect(quote('UAQT', 'airfare', { merchant: 'delta' }).rate).toBe(2)
    expect(quote('UAQT', 'transit').rate).toBe(2)
    expect(quote('UAQT', 'dining').rate).toBe(2)
    expect(quote('UAQT', 'streaming', { merchant: 'netflix' }).rate).toBe(2)
    expect(quote('UAQT', 'streaming', { merchant: 'amazon-music' }).rate).toBe(1)
  })
})
