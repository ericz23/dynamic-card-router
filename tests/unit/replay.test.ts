import { describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import type { Account, Card, Category, Purchase } from '@router/contracts'
import { demoCards } from '@router/router'
import { replay, type ReplayRow } from '../../apps/extension/lib/replay'

const row = (
  date: string,
  amountCents: number,
  category: Category = 'grocery',
  extra: Partial<Purchase> = {},
): ReplayRow => ({
  date,
  label: category,
  purchase: {
    merchant: 'shop',
    method: 'direct',
    country: 'US',
    currency: 'USD',
    confidence: 'high',
    category,
    amountCents,
    ...extra,
  },
})
const value = { mode: 'value' } as const
const account = (id: string, changes?: Partial<Account>) => ({ id, cardId: 'us-' + id, ...changes })

describe('Annual wallet replay', () => {
  it('splits a purchase across a cap, preserves row order and resets next year', () => {
    const rows = [
      row('2026-12-02', 10_000),
      row('2026-01-01', 590_000),
      row('2026-12-01', 20_000),
      row('2027-01-01', 10_000),
    ]
    const wallet = [account('amex-blue-cash-everyday', { remaining: { grocery: 0 } })]
    const before = structuredClone({ wallet, rows })
    const result = replay(rows, cards, wallet, value)
    expect(result.earned).toEqual([100, 17_700, 400, 300])
    expect(result.total).toBe(18_500)
    expect(result.spent[wallet[0].id]).toBe(630_000)
    expect(replay(rows, cards, wallet, value)).toEqual(result)
    expect({ wallet, rows }).toEqual(before)
  })

  it('consumes shared limits only for purchases assigned to that account', () => {
    const choice = account('bank-of-america-customized-cash-rewards', { selected: 'gas' })
    const gold = account('amex-gold')
    const rows = [
      row('2026-01-01', 250_000),
      row('2026-03-10', 100_000, 'gas'),
      row('2026-04-01', 100_000, 'gas'),
    ]
    expect(replay(rows, cards, [choice], value).earned).toEqual([5_000, 1_000, 3_000])
    const result = replay(rows, cards, [choice, gold], value)
    expect(result.winners).toEqual([gold.id, choice.id, choice.id])
    expect(result.earned).toEqual([10_000, 3_000, 3_000])
  })

  it('treats duplicate accounts independently and keeps the first on ties', () => {
    const first = account('amex-blue-cash-everyday')
    const second = { ...first, id: 'second' }
    const rows = [row('2026-01-01', 600_000), row('2026-01-01', 20_000)]
    const result = replay(rows, cards, [first, second], value)
    expect(result.winners).toEqual([first.id, second.id])
    expect(result.earned).toEqual([18_000, 600])
  })

  it('preserves redemption preferences, fees and cash fallback', () => {
    const wallet = demoCards.slice(0, 3).map(({ id }) => ({ id, cardId: id }))
    const rows = [row('2026-02-01', 10_000)]
    expect(replay(rows, demoCards, wallet, value).total).toBe(600)
    expect(replay(rows, demoCards, wallet, { mode: 'cash' }).total).toBe(300)
    expect(replay(rows, demoCards, wallet, { ...value, values: { Atlas: 1 } }).total).toBe(420)
    const preferred = { mode: 'preferred', preferred: 'Harbor' } as const
    expect(replay(rows, demoCards, wallet, preferred).total).toBe(420)
    const abroad = [row('2026-02-01', 10_000, 'other', { country: 'CA' })]
    expect(replay(abroad, demoCards, [{ ...wallet[0], feePct: 3 }], value).total).toBe(300)
  })

  it('respects membership but never assumes a portal or repeats a one-quarter activation', () => {
    const amazon = [row('2026-11-10', 10_000, 'online-retail', { merchant: 'amazon' })]
    const prime = account('chase-amazon-prime')
    expect(replay(amazon, cards, [prime], value).total).toBe(300)
    expect(replay(amazon, cards, [{ ...prime, member: true }], value).total).toBe(500)
    const flex = account('chase-freedom-flex', { activated: true })
    const rows = [row('2026-11-10', 10_000), row('2026-11-10', 10_000, 'hotel')]
    expect(replay(rows, cards, [flex], value).earned).toEqual([100, 100])
  })

  it('tracks even trailing cycle categories, resets and ignores manual balance snapshots', () => {
    const custom = account('citi-custom-cash', { cycleSpend: { grocery: 50_000 } })
    const rows = [
      row('2026-01-01', 20_000),
      row('2026-01-03', 10_000, 'dining'),
      row('2026-01-07', 15_000, 'bar'),
      row('2026-01-12', 50_000, 'bar'),
      row('2026-02-01', 10_000),
    ]
    // Dining plus bar spend surpasses the $200 grocery total by $50,
    // increasing the 4% bonus by $2. The cycle cap then has $250 left.
    expect(replay(rows, cards, [custom], value).earned).toEqual([1000, 100, 350, 1500, 500])
  })

  it('keeps delivery out of the Custom Cash restaurant bucket just like checkout', () => {
    const custom = account('citi-custom-cash')
    const rows = [
      row('2026-01-01', 20_000),
      row('2026-01-03', 10_000, 'dining'),
      row('2026-01-07', 15_000, 'delivery'),
      row('2026-01-12', 50_000, 'delivery'),
      row('2026-01-14', 15_000, 'dining'),
    ]
    expect(replay(rows, cards, [custom], value).earned).toEqual([1000, 100, 150, 500, 350])
  })

  it('resets on specified billing dates and consumes reward-based limits', () => {
    const cap = { group: 'bonus', limitCents: 150, period: 'cycle', basis: 'rewards' } as const
    const bonus: Card = {
      ...demoCards[1],
      base: 1,
      rules: [{ id: 'bonus', label: 'Bonus', rate: 5, cap }],
    }
    const wallet = [{ id: 'a', cardId: bonus.id, resetOn: { bonus: '2026-11-10' } }]
    const rows = ['2026-02-21', '2026-03-01', '2026-03-09', '2026-03-10'].map((d) => row(d, 2000))
    expect(replay(rows, [bonus], wallet, value).earned).toEqual([100, 60, 20, 100])
  })

  it('applies the anniversary allowance once and respects a known renewal date', () => {
    const cap = { group: 'limit', limitCents: 10_000, period: 'anniversary' } as const
    const card: Card = {
      ...demoCards[1],
      base: 1,
      rules: [{ id: 'test', label: 'Test', rate: 3, cap }],
    }
    const rows = ['2025-12-01', '2026-01-01', '2026-07-01'].map((d) => row(d, 10_000))
    const current = account('card', { cardId: card.id })
    expect(replay(rows, [card], [current], value).earned).toEqual([300, 100, 100])
    const known = { ...current, resetOn: { limit: '2027-07-01' } }
    expect(replay(rows, [card], [known], value).earned).toEqual([300, 100, 300])
  })

  it('leaves unknown amounts, unsupported currencies and ineligible cards unrouted', () => {
    const disabled = account('amex-gold', { disabled: true })
    const wallet = [disabled, account('wells-fargo-active-cash')]
    const rows = [
      row('2026-01-02', 1000, 'other', { amountCents: undefined }),
      row('2026-01-03', 1000, 'other', { currency: 'EUR' }),
      row('2026-01-04', 1000, 'other', { acceptedNetworks: ['Amex'] }),
    ]
    expect(replay(rows, cards, wallet, value)).toEqual({
      total: 0, spent: {}, earned: [0, 0, 0], winners: ['', '', ''],
    })
  })
})
