import { rank } from '@router/router'
import type { Account, Card, Preferences, Purchase, Quote, Rule } from '@router/contracts'

export type ReplayRow = { date: string; purchase: Purchase; label: string }
export type ReplayResult = {
  total: number
  earned: number[]
  winners: string[]
  spent: Record<string, number>
}

type Cap = NonNullable<Rule['cap']>

// Dates are issuer-local YYYY-MM-DD. In the absence of an account's reset
// date, approximate statement cycles as months and use one anniversary year.
function period(day: string, cap: Cap, reset?: string) {
  const year = Number(day.slice(0, 4))
  const month = Number(day.slice(5, 7))
  switch (cap.period) {
    case 'year':
      return year
    case 'quarter':
      return year * 4 + Math.floor((month - 1) / 3)
    case 'anniversary':
      return reset ? year - Number(day.slice(5) < reset.slice(5)) : 0
    case 'cycle': {
      // A cycle starting on the 31st rolls over on the last day in shorter months.
      const anchor = reset ? Number(reset.slice(8)) : 1
      const start = anchor > 28 ? Math.min(anchor, new Date(Date.UTC(year, month, 0)).getUTCDate()) : anchor
      return year * 12 + month - Number(Number(day.slice(8)) < start)
    }
    case 'month':
      return year * 12 + month
  }
}

function simulate(saved: Account, card: Card) {
  // Manual balances describe today's wallet, not the start of this replay.
  // A quarterly activation also can't be projected onto other quarters.
  const remaining: Record<string, number> = Object.create(null)
  const account: Account = { ...saved, activated: false, remaining, cycleSpend: {} }
  const limits = new Map<string, Cap>()
  const byId = new Map<string, Rule>()
  const periods = new Map<string, number>()
  let highest: Rule | undefined
  for (const rule of card.rules) {
    if (rule.cap) {
      limits.set(rule.cap.group, rule.cap)
      byId.set(rule.id, rule)
    }
    if (rule.highest) highest = rule
  }

  function rollover(day: string) {
    for (const [group, cap] of limits) {
      const key = period(day, cap, saved.resetOn?.[group])
      if (periods.get(group) === key) continue
      periods.set(group, key)
      remaining[group] = cap.limitCents
      if (cap.period === 'cycle') account.cycleSpend = {}
    }
  }

  function charge(quote: Quote, row: ReplayRow, preferences: Preferences) {
    const { purchase, date } = row
    if (highest) {
      // A runner-up category can catch up later. Check eligibility even when
      // this purchase didn't raise the maximum, using the router's predicates.
      const eligible =
        quote.ruleIds.includes(highest.id) ||
        rank({
          cards: [card],
          wallet: [{ ...account, cycleSpend: {}, remaining: undefined }],
          preferences,
          purchase,
          asOf: date,
        }).winner?.ruleIds.includes(highest.id)
      if (eligible) {
        const key = purchase.category
        const ledger = account.cycleSpend!
        ledger[key] = (ledger[key] ?? 0) + purchase.amountCents!
      }
    }
    // Charge only the segments that earned the bonus. The router emits at
    // most one rule per shared cap group within any given segment.
    for (const slice of quote.slices) {
      for (const id of slice.ruleIds) {
        const rule = byId.get(id)
        if (!rule?.cap) continue
        const { group, basis } = rule.cap
        const spent = slice.amountCents!
        const used =
          basis === 'rewards' ? (spent * rule.rate) / (card.unit === 'cash' ? 100 : 1) : spent
        remaining[group] = Math.max(0, remaining[group] - used)
      }
    }
  }

  return { card, account, rollover, charge }
}

/** Reapply checkout routing in date order. The winning account alone spends
 * its caps. All result arrays retain input order so scenarios can be compared
 * transaction by transaction. Values and routed spend are integer USD cents. */
export function replay(
  rows: readonly ReplayRow[],
  cards: readonly Card[],
  wallet: readonly Account[],
  prefs: Preferences,
): ReplayResult {
  const catalog = new Map(cards.map((card) => [card.id, card]))
  const active = wallet.flatMap((account) => {
    const card = catalog.get(account.cardId)
    return card && !account.disabled ? [simulate(account, card)] : []
  })
  const byId = new Map(active.map((item) => [item.account.id, item]))
  const input = {
    cards: active.map((item) => item.card),
    wallet: active.map((item) => item.account),
    preferences: prefs,
  }
  const earned = Array<number>(rows.length).fill(0)
  const winners = Array<string>(rows.length).fill('')
  const spent: Record<string, number> = Object.create(null)
  const order = rows.map((_, i) => i).sort((a, b) => rows[a].date.localeCompare(rows[b].date))
  let total = 0
  let previous = ''
  for (const i of order) {
    const { purchase, date } = rows[i]
    const amount = purchase.amountCents
    if (!amount || (purchase.currency && purchase.currency !== 'USD')) continue
    if (date !== previous) {
      for (const item of active) item.rollover(date)
      previous = date
    }
    const { winner } = rank({ ...input, purchase, asOf: date })
    if (!winner || winner.netCents === null) continue
    const id = winner.accountId
    byId.get(id)!.charge(winner, rows[i], prefs)
    winners[i] = id
    earned[i] = winner.netCents
    total += winner.netCents
    spent[id] = (spent[id] ?? 0) + amount
  }
  return { total, earned, winners, spent }
}
