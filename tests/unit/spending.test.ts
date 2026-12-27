import { describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import {
  cardInfo,
  categories,
  earn,
  ids,
  monthRows,
  months,
  monthIndex,
  rewardValue,
  sampleTransactions,
  sum,
} from '../../apps/extension/lib/spending'

const face = { reserve: 100, gold: 100 }
const rows = sampleTransactions(face)
const november = monthRows(rows, 11)

describe('Synthetic spending dashboard', () => {
  it('has valid sample dates, cards, categories, amounts and stable transaction IDs', () => {
    expect(rows).toHaveLength(596)
    for (const id of ids) expect(cards.some((c) => c.id === cardInfo[id].cardId)).toBe(true)
    rows.forEach((t, i) => {
      expect(t.i).toBe(i)
      expect(t.date).toMatch(/^(2025-12|2026-(0[1-9]|1[01]))-\d\d$/)
      expect(new Date(t.date).toISOString().slice(0, 10)).toBe(t.date)
      expect(months[monthIndex(t.date)]).toBeTruthy()
      expect(t.date >= rows[Math.max(0, i - 1)].date).toBe(true)
      expect(ids).toContain(t.card)
      expect(categories).toContain(t.category)
      expect(t.merchant.trim()).not.toBe('')
      expect(Number.isSafeInteger(t.cents) && t.cents > 0).toBe(true)
      expect(t.best.amount).toBe(Math.max(...ids.map((id) => earn(t, id, face).amount)))
      expect(t.gap).toBe(t.best.amount - t.earned)
      if (!t.gap) expect(t.best.id).toBe(t.card)
    })
  })

  it('filters by month, card and category without changing the source ordering', () => {
    expect([9, 10, 11].map((m) => sum(monthRows(rows, m)))).toEqual([367050, 464500, 394250])
    expect(monthRows(rows, -1)).toEqual([])
    expect(monthRows(rows, 0)[0].date).toContain('2025-12')
    expect(months.map((_, m) => monthRows(rows, m).length).every(Boolean)).toBe(true)
    expect(november).toHaveLength(52)
    expect(sum(monthRows(rows, 11, 'all', 'Travel'))).toBe(118400)
    expect(sum(monthRows(rows, 11, 'reserve', 'Travel'))).toBe(98900)
    const empty = monthRows(rows, 11, 'active', 'Travel')
    expect(empty).toEqual([])
    expect(rewardValue(empty, face)).toBe(0)
    expect(sum(empty, 'gap')).toBe(0)
  })

  it('keeps points, cash back and hypothetical gains separate', () => {
    expect(sum(monthRows(rows, 11, 'reserve'), 'points')).toBe(4526)
    expect(sum(monthRows(rows, 11, 'gold'), 'points')).toBe(5613)
    expect(sum(monthRows(rows, 11, 'active'), 'points')).toBe(0)
    expect(sum(monthRows(rows, 11, 'active'), 'earned')).toBe(2519)
    expect(rewardValue(november, face)).toBe(12658)
    expect(november.filter((t) => t.gap > 0)).toHaveLength(6)
    expect(sum(november, 'gap')).toBe(614)
    expect(november.at(-1)).toMatchObject({
      merchant: 'Whole Foods Market',
      cents: 8240,
      earned: 165,
      best: { id: 'gold', amount: 330, points: 330 },
      gap: 165,
    })
  })

  it('distinguishes direct flights from hotels in the travel comparison', () => {
    const [flight, hotel] = monthRows(rows, 11, 'reserve', 'Travel')
    expect(earn(flight, 'gold', face)).toMatchObject({ rate: 3, points: 1281 })
    expect(earn(hotel, 'gold', face)).toMatchObject({ rate: 1, points: 562 })
  })

  it('values points by program before rounding and recomputes which card wins', () => {
    const cpp = { reserve: 150, gold: 100 }
    const updated = monthRows(sampleTransactions(cpp), 11)
    expect(sum(updated, 'earned')).toBe(14922)
    expect(rewardValue(updated, cpp)).toBe(14921)
    expect(updated.find((t) => t.merchant === 'Che Fico')!.gap).toBe(0)
    expect(november.find((t) => t.merchant === 'Che Fico')!.gap).toBe(99)
    expect(sampleTransactions()).toEqual(rows)
  })

  it('retains the chosen card on an exact tie', () => {
    const tied = sampleTransactions({ reserve: 100, gold: 50 }).at(-1)!
    expect(tied.best.id).toBe('active')
    expect(tied.gap).toBe(0)
  })
})
