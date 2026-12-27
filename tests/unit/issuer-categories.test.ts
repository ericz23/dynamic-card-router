import { describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import { RuleSchema, type Account, type Category, type Purchase } from '@router/contracts'
import { rank } from '@router/router'

function quote(
  alias: string,
  category: Category,
  purchase: Partial<Purchase> = {},
  account: Partial<Account> = {},
  asOf = '2026-12-26',
) {
  const card = cards.find((c) => c.alias === alias)!
  return rank({
    cards: [card],
    asOf,
    preferences: { mode: 'value' },
    wallet: [{ id: 'test', cardId: card.id, ...account }],
    purchase: {
      merchant: 'example',
      method: 'direct',
      confidence: 'high',
      country: 'US',
      amountCents: 10000,
      category,
      ...purchase,
    },
  }).winner!
}

const active = { activated: true, remaining: { quarter: 10000 } }
const partial = { activated: true, remaining: { quarter: 2500 } }

describe('activated quarterly categories', () => {
  it.each(['DISC', 'STUD'])('%s uses the same US Q4 cap for all eligible services', (id) => {
    for (const category of ['utilities', 'amusement-park', 'live-entertainment'] as const) {
      expect(quote(id, category, {}, partial).netCents).toBe(200)
      expect(quote(id, category, {}, {}, '2026-12-31').rate).toBe(1)
      expect(quote(id, category, { country: 'CA' }, active).rate).toBe(1)
      expect(quote(id, category, {}, active, '2027-01-01').rate).toBe(1)
    }
    for (const category of ['phone', 'internet', 'cable'] as const) {
      expect(quote(id, category, {}, active).rate).toBe(1)
      expect(quote(id, category, { online: true }, partial).netCents).toBe(200)
    }
    for (const category of ['streaming', 'delivery', 'other'] as const)
      expect(quote(id, category, { online: true }, active).rate).toBe(1)
  })

  it.each(['DISC', 'STUD'])('%s recognizes Q1 department and home improvement stores', (id) => {
    for (const category of ['department-store', 'home-improvement', 'furniture'] as const) {
      expect(quote(id, category, {}, active, '2026-12-31').rate).toBe(1)
      expect(quote(id, category, {}, partial, '2027-01-01').netCents).toBe(200)
      expect(quote(id, category, {}, active, '2027-03-31').rate).toBe(5)
      expect(quote(id, category, {}, active, '2027-04-01').rate).toBe(1)
    }
    for (const merchant of ['walmart', 'target', 'costco', 'amazon'])
      expect(quote(id, 'department-store', { merchant }, active, '2027-01-01').rate).toBe(1)
    for (const category of ['retail', 'wholesale', 'home-services'] as const)
      expect(quote(id, category, {}, active, '2027-01-01').rate).toBe(1)
  })

  it('requires a qualifying donation or streaming service for the Flex increment', () => {
    expect(quote('FLEX', 'other', { merchant: 'red-cross-chase' }, partial).netCents).toBe(200)
    expect(quote('FLEX', 'other', { merchant: 'red-cross' }, active).rate).toBe(1)
    expect(quote('FLEX', 'streaming', {}, active, '2027-01-01').rate).toBe(1)
    expect(quote('FLEX', 'streaming', { merchant: 'netflix' }, active, '2027-01-01').rate).toBe(5)
  })
})

describe('eligibility beyond the merchant category', () => {
  it('requires the right booking channel and prepayment for Gold lodging, cars and cruises', () => {
    const portal = { portal: 'amex-travel', merchant: 'amex-travel' }
    for (const category of ['hotel', 'vacation-rental', 'car-rental', 'cruise'] as const) {
      expect(quote('GOLD', category, portal).rate).toBe(1)
      expect(quote('GOLD', category, { prepaid: true }).rate).toBe(1)
      expect(quote('GOLD', category, { ...portal, prepaid: true }).rate).toBe(
        category === 'hotel' ? 5 : 2,
      )
    }
    expect(quote('GOLD', 'vacation-rental', { ...portal, merchant: 'vrbo', prepaid: true }).rate).toBe(1)
    expect(quote('GOLD', 'airfare', { merchant: 'united', portal: 'third-party' }).rate).toBe(1)
  })

  it('treats US online retail as a purchase condition across store types', () => {
    const left = { remaining: { online: 2500 } }
    for (const category of ['department-store', 'furniture', 'home-improvement', 'retail'] as const) {
      expect(quote('BCE', category, {}, left).rate).toBe(1)
      expect(quote('BCE', category, { online: true }, left).netCents).toBe(150)
      expect(quote('BCE', category, { online: true, country: 'CA' }, left).rate).toBe(1)
    }
    expect(quote('BCE', 'gas', { merchant: 'costco' }).rate).toBe(1)
    expect(quote('BCE', 'other', { online: true }).rate).toBe(1)
    expect(quote('BCE', 'home-services', { online: true }).rate).toBe(1)
    expect(quote('BCE', 'online-retail', {}, left).netCents).toBe(150)
    expect(quote('BCE', 'online-retail', { online: false }, left).rate).toBe(1)
  })

  it('recognizes Apple services directly and requires Apple Pay for eligible partners', () => {
    expect(quote('APPL', 'streaming', { merchant: 'apple-music' }).rate).toBe(3)
    const merchant = 'ace-hardware'
    expect(quote('APPL', 'home-improvement', { merchant }).rate).toBe(1)
    expect(quote('APPL', 'home-improvement', { merchant, method: 'apple-pay' }).rate).toBe(3)
    expect(quote('APPL', 'home-improvement', { method: 'apple-pay' }).rate).toBe(2)
  })

  it('requires Capital One Travel for the Venture X rental and activity bonus', () => {
    for (const category of ['vacation-rental', 'activities'] as const) {
      expect(quote('VX', category, { portal: 'capital-one-travel' }).rate).toBe(5)
      expect(quote('VX', category, { portal: 'chase-travel' }).rate).toBe(2)
      expect(quote('VX', category).rate).toBe(2)
    }
  })

  it('separates Chase portal purchases, travel and commuting', () => {
    for (const category of ['rail', 'rideshare', 'tolls', 'parking'] as const) {
      expect(quote('PRME', category).rate).toBe(2)
      expect(quote('CSP', category).rate).toBe(2)
      expect(quote('CSR', category).rate).toBe(1)
    }
    for (const category of ['travel-agency', 'cruise', 'campground'] as const) {
      expect(quote('PRME', category).rate).toBe(1)
      expect(quote('CSP', category).rate).toBe(2)
    }
    for (const id of ['PRME', 'FLEX', 'CFU', 'CSP', 'CSR']) {
      const booking = { portal: 'chase-travel' }
      expect(quote(id, 'activities', booking, { member: true }).rate).toBe(id === 'CSR' ? 8 : 5)
      expect(quote(id, 'other', booking).rate).toBe(id === 'CFU' ? 1.5 : 1)
    }
    expect(quote('CSP', 'activities').rate).toBe(1)
  })

  it('limits Preferred vacation homes to named brands and separates EV charging from gas', () => {
    for (const merchant of ['airbnb', 'vrbo', 'plum-guide', 'homeaway', 'homestay', 'vacasa']) {
      expect(quote('CSP', 'vacation-rental', { merchant }).rate).toBe(3)
      expect(quote('CSP', 'vacation-rental', { merchant, portal: 'third-party' }).rate).toBe(1)
    }
    expect(quote('CSP', 'vacation-rental').rate).toBe(1)
    expect(quote('CSP', 'ev-charging').rate).toBe(3)
    expect(quote('PRME', 'ev-charging').rate).toBe(1)
    expect(quote('CSP', 'grocery', { online: true }).rate).toBe(3)
    expect(quote('CSP', 'online-grocery').rate).toBe(3)
    expect(quote('CSP', 'online-grocery', { online: false }).rate).toBe(1)
    expect(quote('CSP', 'grocery', { online: true, merchant: 'target' }).rate).toBe(1)
    expect(quote('WF', 'other').rate).toBe(2)
  })
})

describe('a single merchant type across different issuer programs', () => {
  it('gives the same bakery different treatment on Citi, Capital One, Chase and Amex', () => {
    // Restaurant spend already leads. The bakery can only increase Citi's
    // cycle maximum if it joins groceries instead of starting a new bucket.
    const cycleSpend = { dining: 45_000, grocery: 40_000 }
    expect(quote('CCC', 'bakery', {}, { cycleSpend }).netCents).toBe(300)
    expect(quote('CCC', 'bar', {}, { cycleSpend }).netCents).toBe(300)
    expect(quote('CCC', 'convenience', {}, { cycleSpend }).netCents).toBe(300)
    expect(quote('CCC', 'catering').rate).toBe(1)
    expect(quote('SAV', 'bakery').rate).toBe(3)
    expect(quote('SAV', 'specialty-food').rate).toBe(3)
    expect(quote('CSP', 'bakery', { online: true }).rate).toBe(1)
    expect(quote('CSP', 'meal-kit', { online: true }).rate).toBe(3)
    expect(quote('CSP', 'meal-kit', { online: false }).rate).toBe(1)
    expect(quote('GOLD', 'specialty-food').rate).toBe(1)
    expect(quote('GOLD', 'bar').rate).toBe(1)
    expect(quote('DISC', 'bakery', {}, active, '2027-01-01').rate).toBe(5)
    expect(quote('DISC', 'bakery', {}, active).rate).toBe(1)
    expect(quote('DISC', 'catering', {}, active).rate).toBe(5)
    expect(quote('AUTO', 'catering').rate).toBe(3)
    expect(quote('BCCR', 'catering', {}, { selected: 'dining' }).rate).toBe(3)
  })

  it('keeps general transportation and vehicle rentals distinct from eligible car rental', () => {
    for (const alias of ['AUTO', 'HYAT', 'CSP', 'CCC', 'GRN', 'BCP']) {
      expect(quote(alias, 'ferry').rate).toBeGreaterThan(1)
    }
    for (const type of ['rv-rental', 'truck-rental', 'boat-rental'] as const) {
      expect(quote('BCCR', type, {}, { selected: 'travel' }).rate).toBe(3)
      expect(quote('BPR', type).rate).toBe(2)
      expect(quote('CSP', type).rate).toBe(1)
      expect(quote('CCC', type).rate).toBe(type === 'rv-rental' ? 5 : 1)
      expect(quote('HHAS', type, { merchant: 'hertz' }).rate).toBe(3)
    }
    expect(quote('CCC', 'timeshare').rate).toBe(1)
    expect(quote('CSP', 'timeshare').rate).toBe(2)
    expect(quote('AUTO', 'timeshare').rate).toBe(3)
    expect(quote('AUTO', 'transit', { merchant: 'greyhound' }).rate).toBe(1)
  })

  it('distinguishes live events and attractions from general entertainment and sightseeing', () => {
    for (const category of ['cinema', 'attraction', 'record-store', 'entertainment'] as const) {
      expect(quote('SAV', category).rate).toBe(3)
      expect(quote('CCC', category).rate).toBe(1)
      expect(quote('DISC', category, {}, active).rate).toBe(5)
    }
    expect(quote('SAV', 'activities').rate).toBe(1)
    expect(quote('CCC', 'attraction', { portal: 'citi-travel' }).rate).toBe(5)
    expect(quote('BCCR', 'attraction', {}, { selected: 'travel' }).rate).toBe(3)
    expect(quote('CSP', 'attraction').rate).toBe(1)
    expect(quote('CCC', 'amusement-park').rate).toBe(5)
  })

  it('keeps shopping channels independent from superstore and discount exclusions', () => {
    for (const alias of ['GOLD', 'BCP', 'SAV', 'CCC', 'CSP']) {
      expect(quote(alias, 'superstore', { online: true }).rate).toBe(1)
    }
    expect(quote('DISC', 'superstore', {}, active, '2027-02-01').rate).toBe(1)
    expect(quote('BCE', 'superstore', { online: true }).rate).toBe(3)
    expect(quote('BCE', 'superstore', { online: false }).rate).toBe(1)
    expect(quote('BCCR', 'superstore', { online: true }, { selected: 'online-retail' }).rate).toBe(3)
    expect(quote('BCCR', 'superstore', { online: true }, { selected: 'home-improvement' }).rate).toBe(1)
  })
})

it('rejects impossible account choices, conflicting merchant filters and overlapping issuer groups', () => {
  const rule = { id: 'test', label: 'Choice', rate: 3, categories: ['retail', 'grocery'] }
  expect(RuleSchema.safeParse({ ...rule, choice: 'retail' }).success).toBe(false)
  expect(RuleSchema.safeParse({ ...rule, choice: 'other', selected: true }).success).toBe(false)
  expect(RuleSchema.safeParse({ ...rule, merchantsByCategory: { other: ['a'] } }).success).toBe(false)
  expect(
    RuleSchema.safeParse({
      ...rule,
      merchantsByCategory: { retail: ['a'] },
      excludeMerchantsByCategory: { retail: ['a'] },
    }).success,
  ).toBe(false)
  expect(
    RuleSchema.safeParse({
      ...rule,
      selected: true,
      groups: [
        ['retail', 'grocery'],
        ['retail', 'grocery'],
      ],
    }).success,
  ).toBe(false)
})
