import { expect, it, describe } from 'vitest'
import type { Purchase, Account, Preferences } from '@router/contracts'
import { cards } from '@router/catalog'
import { rank } from '@router/router'

const byAlias = (alias: string) => cards.find((c) => c.alias === alias)!
function quote(
  alias: string,
  details: Partial<Purchase> = {},
  account: Partial<Account> = {},
  mode: Preferences['mode'] = 'value',
  asOf = '2026-12-25',
) {
  const card = byAlias(alias)
  return rank({
    cards: [card],
    wallet: [{ cardId: card.id, id: alias, ...account }],
    preferences: { mode },
    asOf,
    purchase: {
      country: 'US',
      merchant: 'store',
      category: 'other',
      method: 'direct',
      confidence: 'high',
      amountCents: 10000,
      ...details,
    },
  }).winner!
}

describe('US consumer variants • expected rates per dollar on a $100 purchase', () => {
  const rows: [string, Purchase['category'], string, number, string?][] = [
    ['PLAT', 'airfare', 'delta', 5],
    ['PLAT', 'airfare', 'british-airways', 5],
    ['PLAT', 'airfare', 'expedia', 1],
    ['PLAT', 'airfare', 'amex-travel', 5, 'amex-travel'],
    ['PLAT', 'hotel', 'amex-travel', 1, 'amex-travel'],
    ['GRN', 'transit', 'uber', 3],
    ['GRN', 'campground', 'private-campsite', 3],
    ['GRN', 'vacation-rental', 'airbnb', 3],
    ['GRN', 'cruise', 'cruise-line', 3],
    ['GRN', 'rail', 'amtrak', 3],
    ['GRN', 'hotel', 'expedia', 3],
    ['GRN', 'dining', 'chipotle', 3],
    ['GRN', 'gas', 'shell', 1],
    ['BCP', 'grocery', 'kroger', 6],
    ['BCP', 'online-grocery', 'target', 1],
    ['BCP', 'streaming', 'netflix', 6],
    ['BCP', 'streaming', 'unlisted', 1],
    ['BCP', 'transit', 'lyft', 3],
    ['BCP', 'tolls', 'road', 3],
    ['BCP', 'parking', 'garage', 3],
    ['BCP', 'ev-charging', 'charger', 1],
    ['BCP', 'gas', 'shell', 3],
    ['SAV', 'online-grocery', 'kroger', 3],
    ['SAV', 'grocery', 'walmart', 1],
    ['SAV', 'entertainment', 'ticketmaster', 3],
    ['SAV', 'live-entertainment', 'ticketmaster', 3],
    ['SAV', 'amusement-park', 'six-flags', 3],
    ['SAV', 'dining', 'store', 3],
    ['SAV', 'streaming', 'netflix', 3],
    ['SAV', 'streaming', 'prime-video', 1],
    ['DC', 'hotel', 'citi-travel', 5, 'citi-travel'],
    ['DC', 'activities', 'citi-travel', 5, 'citi-travel'],
    ['DC', 'airfare', 'citi-travel', 2, 'citi-travel'],
    ['CCC', 'gas', 'shell', 5],
    ['CCC', 'grocery', 'walmart', 1],
    ['CCC', 'online-retail', 'amazon', 1],
    ['CCC', 'drugstore', 'target', 5],
    ['CCC', 'ev-charging', 'charger', 1],
    ['CCC', 'delivery', 'doordash', 1],
    ['CCC', 'streaming', 'netflix', 5],
    ['CCC', 'streaming', 'unlisted', 1],
    ['CCC', 'entertainment', 'amc', 1],
    ['CCC', 'live-entertainment', 'ticketmaster', 5],
    ['CCC', 'amusement-park', 'six-flags', 5],
    ['CCC', 'fitness', 'gym', 5],
    ['CCC', 'home-improvement', 'home-depot', 5],
    ['CCC', 'furniture', 'furniture-store', 1],
    ['CCC', 'home-services', 'plumber', 1],
    ['CCC', 'campground', 'private-campsite', 1],
    ['CCC', 'hotel', 'citi-travel', 5, 'citi-travel'],
    ['CCC', 'activities', 'citi-travel', 5, 'citi-travel'],
    ['COST', 'wholesale', 'costco', 2],
    ['COST', 'gas', 'costco', 5],
    ['COST', 'gas', 'shell', 4],
    ['COST', 'gas', 'sams-club', 1],
    ['COST', 'ev-charging', 'charger', 4],
    ['COST', 'ev-charging', 'costco', 4],
    ['COST', 'ev-charging', 'sams-club', 1],
    ['COST', 'cruise', 'cruise-line', 3],
    ['COST', 'travel-agency', 'costco', 3],
    ['COST', 'rail', 'amtrak', 1],
    ['COST', 'hotel', 'hilton', 3],
    ['COST', 'dining', 'store', 3],
    ['CSPM', 'hotel', 'marriott', 3],
    ['CSPM', 'gas', 'shell', 3],
    ['CSPM', 'ev-charging', 'charger', 3],
    ['CSPM', 'grocery', 'target', 1],
    ['CSPM', 'airfare', 'citi-travel', 3, 'citi-travel'],
    ['CSPM', 'car-rental', 'citi-travel', 10, 'citi-travel'],
    ['CSPM', 'activities', 'citi-travel', 10, 'citi-travel'],
    ['CSPM', 'entertainment', 'citi-travel', 1, 'citi-travel'],
    ['CSPM', 'hotel', 'expedia', 3],
    ['BCCR', 'wholesale', 'costco', 2],
    ['BCCR', 'dining', 'store', 1],
    ['BCCR', 'online-grocery', 'kroger', 2],
    ['BUCR', 'hotel', 'hilton', 1.5],
    ['BTR', 'airfare', 'delta', 1.5],
    ['BTR', 'airfare', 'bofa-travel-center', 3, 'bofa-travel-center'],
    ['BTR', 'airfare', 'bofa-travel-center', 1.5],
    ['BPR', 'transit', 'uber', 2],
    ['BPR', 'dining', 'store', 2],
    ['BPR', 'gas', 'store', 1.5],
    ['BPR', 'amusement-park', 'six-flags', 2],
    ['BPR', 'rideshare', 'uber', 2],
    ['AUTO', 'transit', 'lyft', 3],
    ['AUTO', 'airfare', 'delta', 3],
    ['AUTO', 'gas', 'store', 3],
    ['AUTO', 'ev-charging', 'charger', 3],
    ['AUTO', 'phone', 't-mobile', 3],
    ['AUTO', 'internet', 'xfinity', 1],
    ['AUTO', 'cable', 'xfinity', 3],
    ['AUTO', 'parking', 'garage', 3],
    ['AUTO', 'travel-agency', 'expedia', 3],
    ['AUTO', 'streaming', 'hulu', 3],
    ['AUTO', 'streaming', 'unlisted', 1],
    ['JRNY', 'hotel', 'hilton', 5],
    ['JRNY', 'hotel', 'expedia', 3],
    ['JRNY', 'airfare', 'united', 4],
    ['JRNY', 'airfare', 'delta', 3, 'citi-travel'],
    ['JRNY', 'dining', 'store', 3],
    ['JRNY', 'campground', 'private-campsite', 3],
    ['JRNY', 'cruise', 'cruise-line', 3],
    ['JRNY', 'rideshare', 'uber', 1],
    ['JRNY', 'phone', 't-mobile', 1],
    ['CHRM', 'gas', 'store', 2],
    ['CHRM', 'grocery', 'store', 1],
    ['CHRM', 'dining', 'store', 2],
    ['DASH', 'delivery', 'doordash', 4],
    ['DASH', 'delivery', 'uber-eats', 1],
    ['DASH', 'dining', 'store', 3],
    ['DASH', 'grocery', 'kroger', 2],
    ['CSEL', 'hotel', 'citi-travel', 12, 'citi-travel'],
    ['CSEL', 'activities', 'citi-travel', 12, 'citi-travel'],
    ['CSEL', 'airfare', 'citi-travel', 6, 'citi-travel'],
    ['CSEL', 'airfare', 'delta', 1.5],
    ['CSEL', 'dining', 'store', 3],
    ['AMZN', 'online-retail', 'amazon', 3],
    ['AMZN', 'online-retail', 'other', 1],
    ['AMZN', 'transit', 'uber', 2],
    ['AMZN', 'rideshare', 'uber', 2],
    ['AMZN', 'tolls', 'road', 2],
    ['AMZN', 'hotel', 'chase-travel', 3, 'chase-travel'],
    ['PP', 'online-retail', 'store', 1.5],
  ]
  it.each(rows)('%s • %s at %s → %s', (id, category, merchant, rate, portal) => {
    expect(quote(id, { category, merchant, portal }).rate).toBe(rate)
  })
  it.each([
    ['VENT', 2, 5],
    ['VONE', 1.25, 5],
    ['SAV', 1, 8],
    ['QS', 1.5, 5],
  ] as const)('%s distinguishes Capital One portals from other sellers', (id, base, events) => {
    expect(quote(id, { category: 'hotel', portal: 'capital-one-travel' }).rate).toBe(5)
    expect(quote(id, { category: 'car-rental', portal: 'capital-one-travel' }).rate).toBe(5)
    expect(quote(id, { category: 'vacation-rental', portal: 'capital-one-travel' }).rate).toBe(5)
    expect(quote(id, { category: 'activities', portal: 'capital-one-travel' }).rate).toBe(5)
    expect(quote(id, { category: 'vacation-rental' }).rate).toBe(base)
    expect(quote(id, { category: 'hotel', portal: 'citi-travel' }).rate).toBe(base)
    expect(quote(id, { category: 'airfare', portal: 'capital-one-travel' }).rate).toBe(base)
    expect(quote(id, { category: 'entertainment', merchant: 'capital-one-entertainment' }).rate).toBe(
      events,
    )
  })
  it('requires prepaid confirmation and a qualifying booking channel', () => {
    const p = { category: 'hotel', portal: 'amex-travel', prepaid: true } as const
    expect(quote('PLAT', p).rate).toBe(5)
    expect(quote('PLAT', { ...p, portal: undefined }).rate).toBe(1)
    expect(quote('PLAT', { ...p, prepaid: false }).warnings.join()).toMatch(/prepayment/)
    const home = { ...p, merchant: 'airbnb', category: 'vacation-rental' } as const
    expect(quote('PLAT', home).rate).toBe(5)
    expect(quote('PLAT', { ...home, merchant: 'other-seller' }).rate).toBe(1)
    expect(quote('PLAT', { ...home, prepaid: false }).rate).toBe(1)
    expect(quote('PLAT', { ...home, portal: undefined }).rate).toBe(1)
    expect(quote('PLAT', { ...p, category: 'car-rental' }).rate).toBe(2)
    expect(quote('PLAT', { ...p, category: 'cruise' }).rate).toBe(2)
    expect(quote('PLAT', { ...p, category: 'cruise', prepaid: false }).rate).toBe(1)
  })
  it('applies the same residual spending limit to either eligible channel', () => {
    const left = { remaining: { flights: 5000 } }
    expect(quote('PLAT', { category: 'airfare', merchant: 'delta' }, left).netCents).toBe(300)
    expect(quote('PLAT', { category: 'airfare', portal: 'amex-travel' }, left).netCents).toBe(300)
    expect(quote('BCP', { category: 'grocery' }, { remaining: { supermarkets: 5000 } }).netCents).toBe(
      350,
    )
    expect(
      quote('COST', { category: 'gas', merchant: 'costco' }, { remaining: { fuel: 5000 } }).netCents,
    ).toBe(300)
    expect(quote('COST', { category: 'gas' }, { remaining: { fuel: 5000 } }).netCents).toBe(250)
    expect(quote('COST', { category: 'ev-charging' }, { remaining: { fuel: 5000 } }).netCents).toBe(250)
    expect(quote('CHRM', { category: 'dining' }, { remaining: { combined: 5000 } }).netCents).toBe(150)
  })
  it('uses New York authorization time for both Citi Nights, including daylight saving time', () => {
    const rate = (when: string) => quote('CSEL', { category: 'delivery' }, {}, 'value', when).rate
    expect(rate('2026-12-25T22:59:59Z')).toBe(3)
    expect(rate('2026-12-25T23:00:00Z')).toBe(6)
    expect(rate('2026-12-26T10:59:59Z')).toBe(6)
    expect(rate('2026-12-26T11:00:00Z')).toBe(3)
    expect(rate('2026-12-27T08:00:00Z')).toBe(6)
    expect(rate('2026-12-28T08:00:00Z')).toBe(3)
    expect(rate('2026-07-03T22:00:00Z')).toBe(6)
    expect(quote('CSEL', { category: 'dining' }, {}, 'cash', '2026-12-25T23:00:00Z').netCents).toBe(225)
  })
  it('resolves cash redemptions, non-US purchases and payment dependencies', () => {
    expect(quote('CSPM', {}, {}, 'cash').netCents).toBe(75)
    expect(quote('BTR', {}, {}, 'cash').netCents).toBe(90)
    expect(quote('BUCR', { country: 'CA' }).netCents).toBe(-150)
    expect(quote('BCP', { country: 'CA', category: 'grocery' }).netCents).toBe(-170)
    expect(quote('GRN', { country: 'CA', category: 'delivery' }).rate).toBe(1)
    expect(quote('GRN', { country: 'US', category: 'delivery' }).rate).toBe(3)
    expect(quote('AMZN', { country: 'CA', merchant: 'amazon' }).rate).toBe(1)
    expect(quote('PP', { method: 'paypal' }).rate).toBe(3)
    expect(quote('PP', { method: 'unknown' }).warnings.join()).toMatch(/payment method/)
    expect(quote('DC', {}).rate).toBe(2)
    expect(quote('DC', {}, {}, 'cash').rate).toBe(1)
    expect(quote('DC', { category: 'hotel', portal: 'citi-travel' }, {}, 'cash').rate).toBe(4)
  })
  it('applies the increase in the highest spend bucket, including related categories, at most once', () => {
    const cycleSpend = { grocery: 35000, 'online-grocery': 10000, dining: 40000, delivery: 9000 }
    expect(quote('CCC', { category: 'dining' }, { cycleSpend }).netCents).toBe(300)
    expect(
      quote('CCC', { category: 'grocery' }, { cycleSpend, remaining: { cycle: 50000 } }).netCents,
    ).toBe(300)
    expect(quote('CCC', { category: 'gas' }, { cycleSpend }).netCents).toBe(100)
    expect(quote('CCC', { category: 'gas' }, {}, 'cash').netCents).toBe(100)
  })
  it('keeps Citi rental cars with transit, cruises with travel and parks with live events', () => {
    const cycleSpend = {
      fitness: 45000,
      'car-rental': 30000,
      parking: 10000,
      cruise: 30000,
      'travel-agency': 10000,
      'amusement-park': 40000,
    }
    for (const category of ['rideshare', 'airfare', 'live-entertainment'] as const) {
      expect(quote('CCC', { category }, { cycleSpend }).netCents).toBe(300)
    }
    const spent = { cycleSpend: { fitness: 50000 } }
    expect(quote('CCC', { category: 'fitness' }, spent).rate).toBe(1)
    expect(quote('CCC', { category: 'hotel', portal: 'citi-travel' }, spent).rate).toBe(5)
  })
  it('combines the choice category and grocery/wholesale allowance', () => {
    const a = { selected: 'travel', remaining: { combined: 5000 } } as const
    expect(quote('BCCR', { category: 'hotel' }, a).netCents).toBe(200)
    expect(quote('BCCR', { category: 'grocery' }, a).netCents).toBe(150)
    expect(quote('BCCR', { category: 'online-retail' }, a).netCents).toBe(100)
  })
  it.each([
    ['gas', 'ev-charging'],
    ['dining', 'delivery'],
    ['travel', 'rideshare'],
    ['travel', 'tolls'],
    ['travel', 'amusement-park'],
    ['travel', 'campground'],
    ['travel', 'vacation-rental'],
    ['drugstore', 'drugstore'],
    ['home-improvement', 'home-services'],
    ['home-improvement', 'furniture'],
  ] as const)('uses the BofA %s selection for %s', (selected, category) => {
    expect(quote('BCCR', { category }, { selected }).rate).toBe(3)
    expect(quote('BCCR', { category }, { selected: 'online-retail' }).rate).toBe(1)
  })
  it('checks the channel for BofA online shopping and applies the shared limit once', () => {
    const a = { selected: 'online-retail' } as const
    for (const category of [
      'phone',
      'internet',
      'cable',
      'streaming',
      'live-entertainment',
      'department-store',
    ] as const) {
      expect(quote('BCCR', { category, online: true }, a).rate).toBe(3)
      expect(quote('BCCR', { category, online: false }, a).rate).toBe(1)
    }
    expect(quote('BCCR', { category: 'online-retail' }, a).rate).toBe(3)
    expect(quote('BCCR', { category: 'utilities', online: true }, a).rate).toBe(1)
    expect(quote('BCCR', { category: 'fitness', online: true }, a).rate).toBe(1)
    expect(quote('BCCR', { category: 'grocery' }, a).rate).toBe(2)
    const left = { ...a, remaining: { combined: 5000 } }
    expect(quote('BCCR', { category: 'online-grocery' }, left).netCents).toBe(200)
    expect(quote('BCCR', { category: 'phone', online: true }, left).netCents).toBe(200)
  })
  it('requires US purchases, student activation and an active window, with no foreign fee', () => {
    expect(byAlias('STUD').rules).toEqual(byAlias('DISC').rules)
    const p = { category: 'dining', country: 'US' } as const
    expect(quote('STUD', p).netCents).toBe(100)
    expect(quote('STUD', { ...p, country: 'CA' }, { activated: true }).netCents).toBe(100)
    expect(quote('STUD', p, { activated: true }).netCents).toBe(500)
    expect(quote('STUD', { category: 'utilities' }, { activated: true }).rate).toBe(5)
    expect(quote('STUD', { category: 'phone', online: true }, { activated: true }).rate).toBe(5)
    expect(quote('STUD', { category: 'phone', online: false }, { activated: true }).rate).toBe(1)
    expect(quote('STUD', p, { activated: true }, 'value', '2027-01-01').netCents).toBe(100)
    expect(quote('STUD', { category: 'grocery' }, { activated: true }, 'value', '2027-01-01').rate).toBe(
      5,
    )
    for (const category of ['department-store', 'home-improvement'] as const) {
      expect(quote('STUD', { category }, { activated: true }, 'value', '2027-01-01').rate).toBe(5)
      expect(quote('STUD', { category }, { activated: true }, 'value', '2027-04-01').rate).toBe(1)
    }
  })
})
