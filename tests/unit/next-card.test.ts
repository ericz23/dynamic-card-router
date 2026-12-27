import { beforeAll, describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import {
  annualBenefits, benefits, demoScenario, primeId, project, rankCards, sampleYear, scoreCard,
  type Filters, type Projection,
} from '../../apps/extension/lib/next-card'

const card = (id: string) => cards.find((c) => c.id === id)!
const cpp = { reserve: 100, gold: 100 }
const filters: Filters = { credits: true, maxFee: Infinity, exclude: '', costco: false, student: false }

describe('Recurring card benefits and break-even', () => {
  it('covers every catalog product once and uses positive, unambiguous benefit amounts', () => {
    expect(Object.keys(benefits).sort()).toEqual(cards.map((c) => c.id).sort())
    for (const [id, terms] of Object.entries(benefits)) {
      expect(terms.source ?? card(id).source).toMatch(/^https:\/\//)
      expect(terms.fee).toBeGreaterThanOrEqual(0)
      for (const c of terms.credits ?? []) {
        expect([c.points, c.dollars].filter((v) => v !== undefined)).toHaveLength(1)
        expect(c.points ?? c.dollars).toBeGreaterThan(0)
        expect(c.times ?? 1).toBeGreaterThan(0)
        expect(c.years ?? 1).toBeGreaterThan(0)
      }
    }
  })

  it('annualizes periodic credits and subtracts already covered application fees', () => {
    const prefs = { mode: 'value' } as const
    expect(annualBenefits(card('us-amex-gold'), prefs, new Map())).toMatchObject({
      fee: 32500, creditTotal: 42400,
    })
    const venture = card('us-capital-one-venture-x')
    const values = { [venture.program]: 1.5 }
    const existing = new Map([['trusted-traveler', 3000]])
    const withMiles = annualBenefits(venture, { ...prefs, values }, existing)
    expect(withMiles.creditTotal).toBe(45000)
    expect(withMiles.breakdown.find((b) => b.years === 4)).toMatchObject({ shared: 3000, amount: 0 })
    const cash = annualBenefits(venture, { mode: 'cash', values }, new Map())
    expect(cash.creditTotal).toBe(33000 + 10000 * venture.cashCpp)
  })

  it('only counts enabled benefits and never requires negative credit use', () => {
    const p = { id: 'demo', fee: 32500, gain: 15000, creditTotal: 29000, changes: [], breakdown: [] }
    expect(scoreCard(p, true)).toMatchObject({ required: 17500, withoutCredits: -17500, net: 11500 })
    expect(scoreCard(p, false)).toMatchObject({ required: 17500, net: -17500 })
    expect(scoreCard({ ...p, fee: 0 }, false)).toMatchObject({ required: 0, net: 15000 })
    expect(scoreCard({ ...p, fee: 15000 }, false)).toMatchObject({ required: 0, net: 0 })
    expect(scoreCard({ ...p, creditTotal: 2000 }, true).net).toBe(-15500)
  })
})

describe('Your next card', () => {
  const demo = demoScenario(cpp, true, true)
  let results: Projection[]
  beforeAll(() => { results = project(demo) })

  it('uses the full sample as one year and reconciles every merchant delta to the gain', () => {
    const year = sampleYear()
    expect(year).toHaveLength(596)
    expect(new Set(year.map((r) => r.date.slice(0, 4))).size).toBe(1)
    expect(year.reduce((s, t) => s + t.purchase.amountCents!, 0)).toBe(4789200)
    for (const p of results) {
      expect(p.changes.reduce((s, t) => s + t.after - t.before, 0)).toBe(p.gain)
      expect(p.breakdown.reduce((s, t) => s + t.amount, 0)).toBe(p.creditTotal)
      expect(benefits[p.id].unavailable).toBeUndefined()
      expect(demo.wallet.some((a) => a.cardId === p.id)).toBe(false)
    }
  })

  it('reranks the same alternatives with full credits and with rewards alone', () => {
    const full = rankCards(results, filters)
    expect(full[0]).toMatchObject({
      id: 'us-amex-platinum', gain: 8270, fee: 89500, required: 81230, creditTotal: 299440, net: 218210,
    })
    expect(full[0].breakdown.find((b) => b.group === 'trusted-traveler')?.shared).toBe(3000)
    const rewards = rankCards(results, { ...filters, credits: false })
    expect(rewards[0]).toMatchObject({ id: primeId, net: 10804, required: 0 })
    expect(rewards[0].changes.map((c) => c.merchant)).toEqual(['Amazon', 'Whole Foods Market'])
    expect(rewards[1]).toMatchObject({ fee: 9500, net: 7241, required: 0 })
  })

  it('filters by annual fee, issuer and membership before choosing the best alternative', () => {
    const exclude = card(primeId).issuer
    const free = rankCards(results, { ...filters, maxFee: 0, exclude })
    expect(free.length).toBeGreaterThan(0)
    expect(free.every((p) => !p.fee && card(p.id).issuer !== exclude)).toBe(true)
    const all = rankCards(results, { ...filters, student: true, costco: true })
    expect(all.length).toBe(rankCards(results, filters).length + 2)
  })

  it('excludes disabled holdings, preserves inputs and supports a non-Prime wallet', () => {
    const input = demoScenario(cpp, false, false)
    input.wallet.push({ id: 'extra', cardId: 'us-amex-platinum', disabled: true })
    const before = structuredClone(input)
    const ids = project(input).map((r) => r.id)
    expect(input).toEqual(before)
    expect(ids).not.toContain('us-amex-platinum')
    expect(ids).not.toContain(primeId)
    expect(ids).toContain('us-chase-amazon-visa')
    expect(ids).toContain('us-amex-gold')
    expect(project({ ...input, wallet: [] })).toEqual([])
  })
})
