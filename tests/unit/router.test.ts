import { describe, expect, it } from 'vitest'
import { AccountSchema, CardSchema, PreferencesSchema, PurchaseSchema } from '@router/contracts'
import type { Account, Card, Purchase, RankInput, Rule } from '@router/contracts'
import { demoCards, rank } from '@router/router'

const [, , , flex, flat] = demoCards
const asOf = '2026-12-25T18:00:00Z'
const purchase: Purchase = {
  merchant: 'shop',
  category: 'grocery',
  confidence: 'high',
  method: 'direct',
  country: 'US',
  currency: 'USD',
  amountCents: 10_000,
}
const build = (cards: Card[], opts: Partial<RankInput> = {}): RankInput => ({
  cards,
  purchase,
  preferences: { mode: 'value' },
  asOf,
  wallet: cards.map((c) => ({ cardId: c.id, id: c.id })),
  ...opts,
})
const capped = (amountCents?: number) =>
  build([flex, flat], {
    wallet: [
      { id: 'flex', cardId: 'flex', remaining: { flex: 6_000 }, activated: true },
      { id: 'flat', cardId: 'flat' },
    ],
    purchase: { ...purchase, amountCents },
  })
const bonus = { id: 'bonus', label: 'Test bonus', rate: 5 }

describe('three objectives and tie breaking', () => {
  const demo = build(demoCards.slice(0, 3))

  it('chooses Atlas, Plain or Harbor on the same $100 checkout', () => {
    expect(rank(demo).winner).toMatchObject({ cardId: 'atlas', units: 400, netCents: 600 })
    const cash = rank({ ...demo, preferences: { mode: 'cash' } })
    expect(cash.ranked.map((q) => [q.cardId, q.netCents])).toEqual([
      ['plain', 300],
      ['atlas', 200],
      ['harbor', 0],
    ])
    const miles = rank({ ...demo, preferences: { mode: 'preferred', preferred: 'Harbor' } })
    expect(miles.winner).toMatchObject({ cardId: 'harbor', units: 300, netCents: 420 })
    expect(miles.warnings.join()).toContain('$1.80')
  })

  it('falls back to value, respects point overrides, ignores cash overrides', () => {
    const fallback = rank({
      ...demo,
      preferences: {
        mode: 'preferred',
        preferred: 'missing',
        values: { Atlas: 0.9, Cash: 3 },
      },
    })
    expect(fallback.winner?.cardId).toBe('harbor')
    expect(fallback.warnings.join()).toContain('cash equivalent')
    expect(fallback.ranked.map((q) => q.netCents)).toEqual([420, 360, 300])
  })

  it('compares preferred units net of the foreign fee', () => {
    const harbor = demoCards[2]
    const second = { ...harbor, id: 'second', base: 2 }
    const result = rank(
      build([{ ...harbor, feePct: 2 }, second, demoCards[0]], {
        preferences: { mode: 'preferred', preferred: 'Harbor' },
        purchase: { ...purchase, country: 'CR' },
      }),
    )
    expect(result.winner?.cardId).toBe('second')
  })

  it('keeps zero and missing amounts distinct and excludes incompatible cards', () => {
    expect(rank(capped(0)).ranked.map((q) => q.netCents)).toEqual([0, 0])
    expect(rank(capped()).ranked.map((q) => q.netCents)).toEqual([null, null])
    const result = rank({ ...demo, purchase: { ...purchase, acceptedNetworks: [] } })
    expect(result.winner).toBeNull()
    expect(result.ranked).toEqual([])
    const disabled = { ...demo, wallet: demo.wallet.map((a) => ({ ...a, disabled: true })) }
    expect(rank(disabled).winner).toBeNull()
    expect(rank(build([])).winner).toBeNull()
  })
})

describe('cap arithmetic', () => {
  it.each([
    [1, 0, 'flex'],
    [4_000, 200, 'flex'],
    [6_000, 300, 'flex'],
    [6_001, 300, 'flex'],
    [12_000, 360, 'flex'],
    [23_999, 480, 'flex'],
    [24_000, 480, 'flex'],
    [24_001, 480, 'flat'],
    [30_000, 540, 'flat'],
  ] as const)('splits %i cents correctly', (amount, cents, winner) => {
    const result = rank(capped(amount))
    const quote = result.ranked.find((q) => q.cardId === 'flex')!
    expect(quote.netCents).toBe(cents)
    expect(quote.slices.reduce((a, s) => a + s.amountCents!, 0)).toBe(amount)
    expect(result.winner?.cardId).toBe(winner)
    expect(Boolean(result.winner?.tied)).toBe(amount === 24_000)
  })

  it('reports the crossover without inventing an order', () => {
    const result = rank(capped())
    expect(result.winner?.rate).toBe(5)
    expect(result.winner?.units).toBeNull()
    expect(result.warnings).toContain('Flex up to $240. Flat above $240.')
  })

  it('does not alter the caller or share cap state across accounts', () => {
    const input = capped(12_000)
    input.wallet.unshift({ ...input.wallet[0], id: 'second', remaining: { flex: 0 } })
    const before = structuredClone(input)
    const result = rank(input)
    expect(rank(input)).toEqual(result)
    expect(input).toEqual(before)
    expect(result.ranked.map((q) => q.netCents)).toEqual([360, 240, 120])
    input.wallet[0].remaining = { flex: 15_000 }
    expect(rank(input).winner?.accountId).toBe('second')
  })

  it('uses one cap when two increments match the same purchase', () => {
    const cap = { group: 'shared', period: 'quarter' as const, limitCents: 5_000 }
    const card = {
      ...flex,
      rules: [
        { ...bonus, rate: 3 },
        { ...bonus, id: 'inc', rate: 4, cap, incremental: true },
        { ...bonus, id: 'inc2', rate: 4, cap, incremental: true },
      ],
    }
    const winner = rank(build([card])).winner!
    expect(winner.slices.map((s) => s.rate)).toEqual([7, 3])
    expect(winner.netCents).toBe(500)
  })

  it('applies an earnings cap, then the base rate', () => {
    const rule: Rule = {
      ...bonus,
      cap: { group: 'x', limitCents: 200, period: 'anniversary', basis: 'rewards' },
    }
    expect(rank(build([{ ...flex, rules: [rule] }])).winner?.netCents).toBe(260)
  })

  it('allocates the cycle bonus only to the increase in highest eligible spend', () => {
    const rule: Rule = {
      ...bonus,
      highest: true,
      incremental: true,
      rate: 4,
      categories: ['grocery', 'gas'],
      cap: { group: 'top', limitCents: 50_000, period: 'cycle' },
    }
    const wallet = [{ id: 'x', cardId: 'flex', cycleSpend: { grocery: 43_000, gas: 48_000 } }]
    const q = rank(build([{ ...flex, rules: [rule] }], { wallet })).winner!
    expect(q.slices.map((s) => [s.amountCents, s.rate])).toEqual([
      [5000, 1],
      [2000, 5],
      [3000, 1],
    ])
    expect(q.netCents).toBe(180)
  })
})

describe('eligibility and uncertainty', () => {
  function quote(rule: Rule, tx: Partial<Purchase> = {}, settings: Partial<Account> = {}, cash = false) {
    return rank(
      build([{ ...flex, rules: [rule] }], {
        wallet: [{ cardId: flex.id, id: 'a', ...settings }],
        purchase: { ...purchase, ...tx },
        preferences: { mode: cash ? 'cash' : 'value' },
      }),
    ).winner!
  }

  it('requires matching method, portal, region and membership', () => {
    const rule: Rule = {
      ...bonus,
      methods: ['apple-pay'],
      member: true,
      countries: ['US'],
      portal: 'shop',
    }
    const tx = { portal: 'shop', method: 'apple-pay' as const }
    expect(quote(rule, tx, { member: true }).rate).toBe(5)
    expect(quote(rule, tx).rate).toBe(1)
    expect(quote(rule, { ...tx, portal: 'elsewhere' }, { member: true }).rate).toBe(1)
    expect(quote(rule, { ...tx, country: 'CA' }, { member: true }).rate).toBe(1)
    expect(quote(rule, { ...tx, method: 'unknown' }, { member: true }).rate).toBe(1)
  })

  it('respects exceptions and chosen categories, including confidence', () => {
    const rule: Rule = {
      ...bonus,
      excludeMerchants: ['target'],
      categories: ['grocery'],
      selected: true,
    }
    const state = { selected: 'grocery' as const }
    expect(quote(rule, {}, { selected: 'transit' }).rate).toBe(1)
    expect(quote(rule, { merchant: 'target' }, state).rate).toBe(1)
    expect(quote(rule, { confidence: 'unknown' }, state).rate).toBe(1)
    expect(quote(rule, { confidence: 'likely' }, state, true).rate).toBe(1)
    const likely = quote(rule, { confidence: 'likely' }, state)
    expect(likely.rate).toBe(5)
    expect(likely.warnings.join()).toContain('Likely')
    expect(likely.warnings.join()).toContain('$1 net')
  })

  it('keeps unverified activation and unknown remaining cap separate', () => {
    expect(quote(flex.rules[0]).rate).toBe(1)
    expect(quote(flex.rules[0], {}, { activated: true }, true).rate).toBe(1)
    const estimate = quote(flex.rules[0], {}, { activated: true })
    expect(estimate.rate).toBe(5)
    expect(estimate.warnings.join()).toContain('cap')
  })

  it('uses issuer dates with exclusive ends and prior activation deadlines', () => {
    const rule: Rule = {
      ...bonus,
      starts: '2026-10-01',
      ends: '2027-01-01',
      activation: true,
      activationDeadline: '2026-12-14',
    }
    const input = build([{ ...flex, rules: [rule] }], {
      wallet: [{ cardId: 'flex', id: 'x', activated: true }],
    })
    expect(quote(rule).warnings.join()).toContain('prior activation')
    expect(rank({ ...input, asOf: '2027-01-01T04:59:59Z' }).winner?.rate).toBe(5)
    expect(rank({ ...input, asOf: '2027-01-01T05:00:00Z' }).winner?.rate).toBe(1)
    expect(rank({ ...input, asOf: '2026-10-01' }).winner?.rate).toBe(5)
  })

  it('subtracts foreign fees exactly once and honors account overrides', () => {
    const cards = [{ ...flex, base: 4, feePct: 3, rules: [] }, flat]
    const input = build(cards, { purchase: { ...purchase, country: 'CA' } })
    const result = rank(input)
    expect(result.winner?.cardId).toBe('flat')
    expect(result.ranked[1]).toMatchObject({ feeCents: 300, netCents: 100, netPct: 1 })
    expect(
      rank(build(cards, { purchase: { ...purchase, country: undefined } })).warnings.join(),
    ).toContain('Flat')
    input.wallet[0].feePct = 0
    expect(rank(input).winner?.cardId).toBe('flex')
    input.purchase.currency = 'CAD'
    expect(rank(input).winner?.netCents).toBeNull()
  })
})

describe('schemas', () => {
  it('accepts fixtures and rejects invalid boundary inputs', () => {
    demoCards.forEach((c) => CardSchema.parse(c))
    AccountSchema.parse(capped(10).wallet[0])
    PurchaseSchema.parse(purchase)
    expect(PurchaseSchema.safeParse({ ...purchase, amountCents: 0.5 }).success).toBe(false)
    expect(PurchaseSchema.safeParse({ ...purchase, cardNumber: 'synthetic' }).success).toBe(false)
    expect(PreferencesSchema.safeParse({ mode: 'value', values: { Atlas: -1 } }).success).toBe(false)
  })

  it('rejects incompatible units, contradictory caps, overlapping rates and malformed dates', () => {
    const other = { ...flex.rules[0], id: 'other' }
    const check = (rules: Rule[]) => CardSchema.safeParse({ ...flex, rules }).success
    expect(CardSchema.safeParse({ ...flat, cpp: 2 }).success).toBe(false)
    expect(check([flex.rules[0], other])).toBe(false)
    expect(check([flex.rules[0], { ...other, priority: 3 }])).toBe(true)
    expect(
      check([flex.rules[0], { ...other, priority: 3, cap: { ...other.cap!, limitCents: 4 } }]),
    ).toBe(false)
    expect(check([{ ...other, starts: '2026-12-25', ends: '2026-12-24' }])).toBe(false)
    expect(check([{ ...other, starts: '2026-02-30' }])).toBe(false)
  })
})
