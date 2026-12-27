import { describe, expect, it } from 'vitest'
import {
  creditAccounts, creditDate, creditSnapshot, creditSteps, type CreditEvent,
} from '../../apps/extension/lib/credits'
import { generalBenefits } from '../../apps/extension/lib/general-benefits'

const item = (step: number, id: string) => creditSnapshot(step).items.find((i) => i.id === id)!

describe('Synthetic credit feed', () => {
  it('agrees with the catalog allowances for these sample accounts', () => {
    const labels: Record<string, string> = {
      exclusive: 'Exclusive Tables dining', travel: 'Travel', resy: 'Resy',
    }
    for (const row of creditSnapshot().items) {
      const card = generalBenefits[creditAccounts[row.account].cardId]
      const credit = card.credits!.find((c) => c.label === (labels[row.id] ?? row.name))!
      const uses = row.id === 'edit' ? credit.times! : 1
      expect(row.max).toBe(credit.dollars! * 100 * uses)
      expect(row.source).toMatch(/^https:\/\//)
    }
  })

  it('groups only unused, measurable amounts in the user’s nearest deadline', () => {
    const start = creditSnapshot()
    expect(start.totals).toEqual({ reserve: 12500, gold: 2500 })
    expect(start.groups.map((g) => [g.by, g.days, g.total])).toEqual([
      ['2026-12-31', 4, 6500], ['2027-02-18', 53, 8500],
    ])
    expect(start.groups[0].items.map((i) => [i.id, i.left, i.posted])).toEqual([
      ['exclusive', 4000, 11000], ['resy', 1500, 3500], ['dining', 1000, 0],
    ])
    expect(item(0, 'dunkin')).toMatchObject({ left: 0, posted: 700 })
    expect(creditDate(start.groups[0].by)).toBe('Dec 31')
    expect(creditDate(start.groups[1].by, true)).toBe('Feb 18, 2027')
  })

  it('filters the list without dropping spending on the other card from the comparison', () => {
    const gold = creditSnapshot(0, 'gold')
    const reserve = creditSnapshot(0, 'reserve')
    expect(gold.groups.map((g) => g.total)).toEqual([2500])
    expect(reserve.groups.map((g) => g.total)).toEqual([4000, 8500])
    expect(gold.total).toBe(15000)
    expect(gold.activity).toEqual(reserve.activity)
  })

  it('keeps partner balances and unverifiable bookings out of estimates at every step', () => {
    for (const [n] of creditSteps.entries()) {
      const { items, groups } = creditSnapshot(n)
      expect(items.filter((i) => i.left === null).map((i) => i.id)).toEqual(['uber', 'edit'])
      expect(groups.flatMap((g) => g.items).every((i) => !i.unavailable && i.left! > 0)).toBe(true)
    }
    expect(item(4, 'uber').by).toBe('2027-01-31')
    expect(item(4, 'edit').by).toBe('2027-12-31')
  })

  it('deducts only the likely reimbursement, then replaces it with the posted credit', () => {
    expect(item(1, 'dining')).toMatchObject({ left: 0, expected: 1000, posted: 0 })
    const match = creditSnapshot(1).activity[0]
    expect(match).toMatchObject({ name: 'Grubhub', charge: 2450, amount: 1000 })
    expect(match.postedOn).toBeUndefined()
    expect(item(2, 'travel')).toMatchObject({ left: 2000, expected: 6500, posted: 21500 })
    expect(item(3, 'travel')).toMatchObject({ left: 2000, expected: 0, posted: 28000 })
    expect(creditSnapshot(3).activity[0]).toMatchObject({
      name: 'United Airlines', amount: 6500, postedOn: '2026-12-30',
    })
  })

  it('attaches late reimbursements to the purchase period and preserves account years', () => {
    expect(item(4, 'travel')).toEqual(item(3, 'travel'))
    expect(item(4, 'exclusive')).toMatchObject({ by: '2027-06-30', left: 15000, posted: 0 })
    expect(item(4, 'resy')).toMatchObject({ by: '2027-06-30', left: 5000, posted: 0 })
    expect(item(4, 'dining')).toEqual(item(5, 'dining'))
    expect(item(5, 'dining')).toMatchObject({ left: 1000, by: '2027-01-31', expected: 0, posted: 0 })
    expect(creditSnapshot(5).activity.find((r) => r.name === 'Grubhub')).toMatchObject({
      date: '2026-12-28', by: '2026-12-31', postedOn: '2027-01-02', amount: 1000,
    })
    expect(creditSnapshot(5).groups[0].total).toBe(1700)
  })

  it('supports replay and preserves the same totals when stepping back through the feed', () => {
    const snapshots = creditSteps.map((_, step) => creditSnapshot(step))
    expect(snapshots.map((s) => s.total)).toEqual([15000, 14000, 7500, 7500, 23700, 23700])
    for (const step of [5, 1, 4, 0, 3, 2]) {
      const current = creditSnapshot(step)
      expect(current).toEqual(snapshots[step])
      expect(current.groups.reduce((sum, g) => sum + g.total, 0)).toBe(current.total)
      for (const i of current.items) {
        if (i.left !== null) expect(i.left + i.posted + i.expected).toBe(i.max)
      }
    }
  })

  it('handles repeat syncs, cap crossings, same-day posting and wrong-account matches', () => {
    const purchase: CreditEvent = {
      id: 'first', date: '2026-12-27', type: 'purchase', name: 'Partner', amount: 750,
      account: 'gold', benefitId: 'dining',
    }
    const credit: CreditEvent = {
      ...purchase, type: 'credit', id: 'receipt', amount: 625, purchaseId: purchase.id,
    }
    const events: CreditEvent[] = [
      credit, purchase, purchase, credit,
      { ...purchase, id: 'second', date: '2026-12-28' },
      { ...credit, id: 'other', account: 'reserve', amount: 1000 },
    ]
    const { items, activity } = creditSnapshot(1, 'all', events)
    expect(items.find((i) => i.id === 'dining')).toMatchObject({ left: 0, posted: 625, expected: 375 })
    expect(activity.map((r) => [r.id, r.amount])).toEqual([['second', 375], ['first', 625]])
  })
})
