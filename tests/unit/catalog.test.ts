import { describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import { rank } from '@router/router'
import type { Account, Preferences, Purchase } from '@router/contracts'
import evidence from '../../data/coverage.json'
import pinned from '../../data/opencard-v0.4.5.json'
import { changes, ids, project } from '../../tools/catalog/provider'

// Minimal offline representation of the provider's nested record format.
const feed = () =>
  pinned.map((row) => ({
    id: row.id,
    name: row.name,
    issuer: row.issuer,
    network: row.network,
    country: 'us',
    segment: 'personal',
    status: 'active',
    type: 'credit',
    official_url: row.source,
    last_verified: row.checked,
    fx_fee: { percent: row.fee },
    rewards: {
      rate_type: row.unit,
      base_rate: { points_per_dollar: row.base },
      categories: row.tiers.map((t) => ({ label: t.label, points_per_dollar: t.rate, cap: t.cap })),
    },
  }))

describe('catalog import', () => {
  it('reproduces the selected catalog even with unrelated rows and shuffled input', () => {
    expect(cards.map((c) => c.id)).toEqual(ids)
    expect(new Set(ids).size).toBe(50)
    expect(project([null, ...feed().reverse(), { id: 'us-unselected' }])).toEqual(pinned)
    expect(changes(project(feed()))).toEqual([])
  })
  it('reproduces the frozen search ordering from chart sums including sparse queries', () => {
    const bridge = evidence.products.find((p) => p.query === evidence.bridgeQuery)!
    const byInterest = [...evidence.products].sort(
      (a, b) => b.relativeInterest - a.relativeInterest || a.id.localeCompare(b.id),
    )
    for (const [index, p] of byInterest.entries()) {
      expect(p.rank).toBe(index + 1)
      expect(p.anchorSum).toBeGreaterThan(0)
      if (p.zeroWeeks >= 9) expect(p.bridge).toBeDefined()
      const score = p.bridge
        ? ((p.bridge.sum / p.bridge.anchorSum) * bridge.sum) / bridge.anchorSum
        : p.sum / p.anchorSum
      expect(p.relativeInterest).toBeCloseTo(score, 8)
    }
  })
  it('quarantines modified fee, cap and reward fields without changing bundled rules', () => {
    const input = feed()
    input[0].fx_fee.percent = 0
    input[0].rewards.categories[0].cap = { amount: 50000, period: 'calendar_year', currency: 'USD' }
    input[0].rewards.base_rate.points_per_dollar = 10
    expect(changes(project(input))).toEqual(['us-amex-gold · fee, base, tiers'])
    expect(cards[0].base).toBe(1)
    expect(pinned[0].fee).toBe(2.7)
  })
  it('refuses missing, duplicate or malformed cards and unexpected units', () => {
    const input = feed()
    expect(() => project(input.slice(1))).toThrow(/us-amex-gold/)
    expect(() => project([...input, input[0]])).toThrow(/duplicate/)
    for (const edit of [
      { fx_fee: { percent: null } },
      { name: '' },
      { official_url: 'https://other.example' },
      { rewards: { ...input[0].rewards, rate_type: 'cashback_percent' } },
    ]) {
      expect(() => project([{ ...input[0], ...edit }, ...input.slice(1)])).toThrow(/us-amex-gold/)
    }
  })
})

const purchase: Purchase = {
  merchant: 'test-store',
  category: 'other',
  method: 'direct',
  confidence: 'high',
  country: 'US',
  amountCents: 10000,
}

function quote(
  alias: string,
  p: Partial<Purchase>,
  account: Partial<Account> = {},
  asOf = '2026-12-25',
  mode: Preferences['mode'] = 'value',
) {
  const product = cards.find((card) => card.alias === alias)!
  return rank({
    cards,
    purchase: { ...purchase, ...p },
    asOf,
    preferences: { mode },
    wallet: [{ id: 'account', cardId: product.id, ...account }],
  }).winner!
}

const active = { activated: true, remaining: { quarter: 6000 } }

describe('issuer discrepancies and eligibility', () => {
  it('corrects missing Gold dining cap, including delivery and foreign fee', () => {
    expect(pinned.find((c) => c.id === 'us-amex-gold')?.tiers[0].cap).toBeNull()
    expect(cards.find((c) => c.alias === 'GOLD')?.rules[0].cap?.limitCents).toBe(5_000_000)
    const partiallyUsed = { remaining: { dining: 2500 } }
    expect(quote('GOLD', { category: 'dining', country: 'FR' }, partiallyUsed)).toMatchObject({
      feeCents: 0,
      units: 175,
      netCents: 175,
    })
    expect(quote('GOLD', { category: 'delivery', country: 'FR' }).rate).toBe(1)
    expect(quote('GOLD', { category: 'delivery' }, partiallyUsed).units).toBe(175)
    expect(quote('GOLD', { merchant: 'united', category: 'airfare' }).rate).toBe(3)
    expect(quote('GOLD', { merchant: 'expedia', category: 'airfare' }).rate).toBe(1)
    expect(quote('GOLD', {}, {}, undefined, 'cash').netCents).toBe(60)
  })
  it('uses the new Flex foreign fee and preserves an explicit account override', () => {
    expect(pinned.find((c) => c.id === 'us-chase-freedom-flex')?.fee).toBe(3)
    expect(quote('FLEX', { country: 'FR' }).netCents).toBe(100)
    expect(quote('FLEX', { country: 'FR' }, { feePct: 3 }).netCents).toBe(-200)
    expect(quote('CFU', { country: 'FR' }).netCents).toBe(-150)
  })
  it('adds four points to eligible Flex dining up to the shared Q4 cap', () => {
    const dining = { category: 'dining' } as const
    expect(quote('FLEX', dining, active).units).toBe(540)
    expect(quote('FLEX', dining).units).toBe(300)
    expect(quote('FLEX', dining, active, '2027-01-01').units).toBe(300)
    const spotify = { merchant: 'spotify', category: 'streaming' } as const
    expect(quote('FLEX', spotify, active, '2027-01-01').units).toBe(340)
    expect(quote('FLEX', spotify, active, '2027-04-01').units).toBe(100)
  })
  it('matches Discover quarter and activation, then reverts to 1%', () => {
    expect(quote('DISC', { category: 'dining' }, active).netCents).toBe(340)
    expect(quote('DISC', { category: 'dining' }, { activated: false }).netCents).toBe(100)
    expect(quote('DISC', { category: 'grocery' }, active, '2027-01-01').netCents).toBe(340)
    expect(quote('DISC', { category: 'grocery' }, active, '2027-04-01').netCents).toBe(100)
  })
  it('retains grocery exclusions and separates Blue Cash annual limits', () => {
    const excluded = { merchant: 'walmart', category: 'online-grocery' } as const
    for (const alias of ['CSP', 'FLEX', 'BCE', 'GOLD'])
      expect(quote(alias, excluded, active).rate).toBe(1)
    const limits = { remaining: { online: 0, grocery: 5000 } }
    expect(quote('BCE', { category: 'online-retail' }, limits).netCents).toBe(100)
    expect(quote('BCE', { category: 'grocery' }, limits).netCents).toBe(200)
    expect(quote('BCE', { category: 'grocery', country: 'CA' }).netCents).toBe(-170)
  })
  it('distinguishes method, merchant and confirmed Prime membership', () => {
    expect(quote('APPL', { merchant: 'nike' }).rate).toBe(1)
    expect(quote('APPL', { merchant: 'nike', method: 'apple-pay' }).rate).toBe(3)
    expect(quote('APPL', { merchant: 'apple' }).rate).toBe(3)
    expect(quote('APPL', { method: 'apple-pay' }).rate).toBe(2)
    expect(quote('PRME', { merchant: 'amazon' }).rate).toBe(3)
    expect(quote('PRME', { merchant: 'amazon' }, { member: true }).rate).toBe(5)
    expect(quote('PRME', { merchant: 'instacart' }, { member: true }).rate).toBe(1)
  })
  it('reserves Sapphire Reserve travel bonuses for the correct booking channel', () => {
    const direct = { merchant: 'delta', category: 'airfare' } as const
    const travel = quote('CSR', { ...direct, portal: 'chase-travel' })
    expect(travel).toMatchObject({ rate: 8, units: 800, program: 'Ultimate Rewards' })
    expect(travel.warnings.join(' ')).toContain('travel credit')
    expect(quote('CSR', direct)).toMatchObject({ rate: 4, units: 400, netCents: 400 })
    expect(quote('CSR', { ...direct, portal: 'other-portal' }).rate).toBe(1)
    for (const merchant of ['marriott', 'hilton']) {
      expect(quote('CSR', { merchant, category: 'hotel' }).rate).toBe(4)
    }
    for (const category of ['hotel', 'airfare', 'travel', 'car-rental'] as const) {
      expect(quote('CSR', { merchant: 'expedia', category }).rate).toBe(1)
    }
  })

  it('applies Reserve dining and base rates without a foreign transaction fee', () => {
    const dining = quote('CSR', { category: 'dining', country: 'FR' }, {}, '2026-12-25', 'cash')
    expect(dining).toMatchObject({ units: 300, netCents: 300, feeCents: 0, warnings: [] })
    expect(quote('CSR', { category: 'delivery' }).rate).toBe(3)
    expect(quote('CSR', { category: 'online-grocery' }).rate).toBe(1)
    expect(quote('CSR', { category: 'gas' }).rate).toBe(1)
  })

  it('checks travel channels and compares the domestic flat-rate alternative', () => {
    const direct = { merchant: 'delta', category: 'airfare' } as const
    expect(quote('CSP', direct).rate).toBe(2)
    expect(quote('CSP', { ...direct, portal: 'chase-travel' }).rate).toBe(5)
    expect(quote('CSP', { category: 'gas' }).rate).toBe(3)
    expect(quote('VX', { category: 'hotel', portal: 'capital-one-travel' }).rate).toBe(10)
    expect(quote('VX', { category: 'hotel' }).rate).toBe(2)
    expect(quote('VX', {}, {}, undefined, 'cash').netCents).toBe(0)
    expect(quote('WF', {}).netCents).toBe(200)
    expect(quote('WF', { country: 'GB' }).netCents).toBe(-100)
  })
})

describe('corrections that change the recommended card', () => {
  function withReference(alias: string, p: Partial<Purchase>, before: boolean) {
    const original = cards.find((card) => card.alias === alias)!
    const reference = cards.find((card) => card.alias === 'WF')!
    const record = pinned.find((row) => row.id === original.id)!
    // Replay only the feed discrepancy in question. All other terms stay fixed.
    const product = before
      ? {
          ...original,
          feePct: record.fee,
          rules: original.rules
            .filter((r) => alias !== 'CSP' || r.id !== 'gas')
            .map((r) => (alias === 'GOLD' && r.id === 'dining' ? { ...r, cap: undefined } : r)),
        }
      : original
    return rank({
      purchase: { ...purchase, ...p },
      asOf: '2026-12-25',
      cards: [product, reference],
      preferences: { mode: 'value' },
      wallet: [
        { id: alias, cardId: product.id, remaining: { dining: 0 } },
        { id: 'WF', cardId: reference.id },
      ],
    }).winner?.accountId
  }

  it('makes a real difference for Gold, Flex and Sapphire Preferred', () => {
    expect(withReference('GOLD', { category: 'dining' }, true)).toBe('GOLD')
    expect(withReference('GOLD', { category: 'dining' }, false)).toBe('WF')
    expect(withReference('FLEX', { country: 'CA' }, true)).toBe('WF')
    expect(withReference('FLEX', { country: 'CA' }, false)).toBe('FLEX')
    expect(withReference('CSP', { category: 'gas' }, true)).toBe('WF')
    expect(withReference('CSP', { category: 'gas' }, false)).toBe('CSP')
  })
})
