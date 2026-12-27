// A separate, fictional transaction stream. Never read the user's cards, take the
// system date, or mix this demo with the monthly Spending dashboard's purchases.
export const creditAccounts = {
  reserve: { name: 'Sapphire Reserve', cardId: 'us-chase-sapphire-reserve' },
  gold: { name: 'Amex Gold', cardId: 'us-amex-gold' },
}
export type CreditAccount = keyof typeof creditAccounts

export const creditSteps = [
  {
    date: '2026-12-27', title: 'Two cards synced',
    description: 'Watch what happens as purchases and credits arrive.',
  },
  {
    date: '2026-12-28', title: 'Grubhub · $24.50',
    description: 'A $10 Gold dining credit looks likely. It’s set aside until Amex posts it.',
  },
  {
    date: '2026-12-29', title: 'United Airlines · $65',
    description: 'The estimated travel balance falls from $85 to $20. Waiting for Chase.',
  },
  {
    date: '2026-12-30', title: 'Chase travel credit · +$65',
    description: 'Matched to the United purchase. The balance stays at $20.',
  },
  {
    date: '2027-01-01', title: 'New month',
    description: 'Gold’s $10 dining allowance renews. The December credit is still outstanding.',
  },
  {
    date: '2027-01-02', title: 'Amex dining credit · +$10',
    description: 'Matched to December’s Grubhub order. All $10 for January remains.',
  },
]

// Amounts are USD cents. These explicit schedules describe the sample accounts.
// Annual valuations alone cannot tell us a benefit's use-by date or eligibility.
type Benefit = {
  id: string
  account: CreditAccount
  name: string
  cycle: 'Monthly' | 'Every six months' | 'Calendar year' | 'Account year'
  max: number
  desc: string
  source: string
  unavailable?: string
}

const chase = 'https://creditcards.chase.com/rewards-credit-cards/sapphire/reserve'
const amex = 'https://www.americanexpress.com/en-us/account/get-started/gold/explore-benefits'
const benefits: Benefit[] = [
  {
    id: 'exclusive', account: 'reserve', name: 'Exclusive Tables',
    cycle: 'Every six months', max: 15000,
    desc: 'Pay with Sapphire Reserve at a participating Exclusive Tables restaurant. Check the current list on OpenTable before dining.',
    source: 'https://www.chase.com/personal/credit-cards/education/basics/how-to-use-dining-credit-chase-sapphire-reserve-exclusive-tables',
  },
  {
    id: 'resy', account: 'gold', name: 'Resy dining',
    cycle: 'Every six months', max: 5000,
    desc: 'After enrollment, use Gold to pay at a qualifying U.S. restaurant. Check eligibility on Resy.',
    source: 'https://global.americanexpress.com/card-benefits/detail/resy-credit/gold',
  },
  {
    id: 'uber', account: 'gold', name: 'Uber Cash', cycle: 'Monthly', max: 1000,
    desc: 'Add Gold to Uber. For eligible U.S. rides or orders, turn on Uber Cash and select an Amex card. The benefit expires at 11:59 PM Hawaii time on the last day of each month.',
    source: 'https://global.americanexpress.com/card-benefits/detail/uber-cash/gold',
    unavailable: 'Redemptions happen inside Uber. The card feed shows only the remaining charge.',
  },
  {
    id: 'travel', account: 'reserve', name: 'Travel credit', cycle: 'Account year', max: 30000,
    desc: 'Pay for eligible travel with Sapphire Reserve. The deadline depends on your statement cycle. This demo uses a fictional account deadline.',
    source: chase,
  },
  {
    id: 'dining', account: 'gold', name: 'Dining partners', cycle: 'Monthly', max: 1000,
    desc: 'After enrollment, use Gold at participating U.S. dining partners such as Grubhub. Check the current list with Amex.',
    source: amex,
  },
  {
    id: 'dunkin', account: 'gold', name: 'Dunkin’', cycle: 'Monthly', max: 700,
    desc: 'After enrollment, pay for eligible purchases at participating U.S. Dunkin’ locations with Gold.',
    source: amex,
  },
  {
    id: 'edit', account: 'reserve', name: 'The Edit hotels', cycle: 'Calendar year', max: 50000,
    desc: 'Use Sapphire Reserve to prepay at least two nights with The Edit through Chase Travel. Up to $250 per qualifying booking, with a $500 annual limit.',
    source: chase,
    unavailable: 'Booking eligibility is unknown. The transaction feed lacks the stay details needed to verify this benefit.',
  },
]

export type CreditItem = Benefit & {
  by: string
  posted: number
  expected: number
  left: number | null
}

export type CreditActivity = {
  id: string
  account: CreditAccount
  benefitId: string
  name: string
  date: string
  by: string
  charge?: number
  amount: number
  postedOn?: string
}

export type CreditGroup = { by: string; days: number; total: number; items: CreditItem[] }

// These synthetic events already identify the benefit and the matched purchase.
// A new statement credit supersedes the estimate for that purchase.
export type CreditEvent = {
  id: string
  account: CreditAccount
  benefitId: string
  date: string
  name: string
  amount: number
} & ({ type: 'purchase' } | { type: 'credit'; purchaseId?: string })

const feed: CreditEvent[] = [
  {
    type: 'credit', id: 'tables', account: 'reserve', benefitId: 'exclusive',
    date: '2026-12-08', name: 'Exclusive Tables credit', amount: 11000,
  },
  {
    type: 'credit', id: 'resy', account: 'gold', benefitId: 'resy',
    date: '2026-12-11', name: 'Resy credit', amount: 3500,
  },
  {
    type: 'credit', id: 'travel', account: 'reserve', benefitId: 'travel',
    date: '2026-12-14', name: 'Earlier travel credits', amount: 21500,
  },
  {
    type: 'credit', id: 'dunkin', account: 'gold', benefitId: 'dunkin',
    date: '2026-12-19', name: 'Dunkin’ credit', amount: 700,
  },
  {
    type: 'purchase', id: 'grubhub', account: 'gold', benefitId: 'dining',
    date: '2026-12-28', name: 'Grubhub', amount: 2450,
  },
  {
    type: 'purchase', id: 'united', account: 'reserve', benefitId: 'travel',
    date: '2026-12-29', name: 'United Airlines', amount: 6500,
  },
  {
    type: 'credit', id: 'flight-credit', account: 'reserve', benefitId: 'travel',
    date: '2026-12-30', name: 'Chase travel credit', amount: 6500, purchaseId: 'united',
  },
  {
    type: 'credit', id: 'meal-credit', account: 'gold', benefitId: 'dining',
    date: '2027-01-02', name: 'Amex dining credit', amount: 1000, purchaseId: 'grubhub',
  },
]

// Preserve the dates shown on the sample statements in every browser timezone.
export function creditDate(iso: string, year = false) {
  return new Date(iso).toLocaleDateString('en-US', {
    timeZone: 'UTC', month: 'short', day: 'numeric', year: year ? 'numeric' : undefined,
  })
}

function deadline(cycle: Benefit['cycle'], date: string) {
  const year = date.slice(0, 4)
  const month = Number(date.slice(5, 7))
  switch (cycle) {
    case 'Monthly': return new Date(Date.UTC(Number(year), month, 0)).toISOString().slice(0, 10)
    case 'Every six months': return year + (month <= 6 ? '-06-30' : '-12-31')
    case 'Calendar year': return year + '-12-31'
    case 'Account year': return '2027-02-18' // Known deadline for this fictional Reserve account.
  }
}

function reconcile(benefit: Benefit, events: CreditEvent[]) {
  const matches = new Map<string, CreditActivity>()
  for (const event of events) {
    if (event.account !== benefit.account || event.benefitId !== benefit.id) continue
    if (event.type === 'credit' && event.purchaseId) {
      // Keep December's deadline even if its reimbursement arrives in January.
      const purchase = matches.get(event.purchaseId)
      if (purchase?.charge) {
        purchase.amount = event.amount
        purchase.postedOn = event.date
      }
      continue
    }
    matches.set(event.id, {
      id: event.id, account: event.account, benefitId: event.benefitId,
      date: event.date, name: event.name, by: deadline(benefit.cycle, event.date),
      amount: event.amount,
      ...(event.type === 'purchase' ? { charge: event.amount } : { postedOn: event.date }),
    })
  }

  // Give posted credits priority and reserve only the remaining allowance for
  // likely purchases. Never turn the whole restaurant bill into a credit.
  const rows = [...matches.values()]
  const remaining = new Map<string, number>()
  rows.sort((a, b) => Number(!a.postedOn) - Number(!b.postedOn))
  for (const row of rows) {
    const left = remaining.get(row.by) ?? benefit.max
    row.amount = Math.min(row.amount, left)
    remaining.set(row.by, left - row.amount)
  }
  return rows.filter((row) => row.amount > 0)
}

export function creditSnapshot(
  step = 0,
  filter: CreditAccount | 'all' = 'all',
  feedEvents: readonly CreditEvent[] = feed,
) {
  const today = creditSteps[step].date
  const events = feedEvents
    .filter((e) => e.date <= today && Number.isSafeInteger(e.amount) && e.amount > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || Number(a.type === 'credit') - Number(b.type === 'credit'))
  const activity: CreditActivity[] = []
  const items = benefits.map((benefit): CreditItem => {
    const by = deadline(benefit.cycle, today)
    if (benefit.unavailable) return { ...benefit, by, posted: 0, expected: 0, left: null }
    let posted = 0
    let expected = 0
    for (const row of reconcile(benefit, events)) {
      activity.push(row)
      if (row.by !== by) continue
      if (row.postedOn) posted += row.amount
      else expected += row.amount
    }
    return { ...benefit, by, posted, expected, left: benefit.max - posted - expected }
  })
  activity.sort((a, b) => b.date.localeCompare(a.date))

  const totals = { reserve: 0, gold: 0 }
  const deadlines = new Map<string, CreditGroup>()
  for (const item of items) {
    if (!item.left) continue
    totals[item.account] += item.left
    if (filter !== 'all' && item.account !== filter) continue
    const { by } = item
    const days = (Date.parse(by) - Date.parse(today)) / 86400000
    const group: CreditGroup = deadlines.get(by) ?? { by, days, total: 0, items: [] }
    group.items.push(item)
    group.total += item.left
    deadlines.set(by, group)
  }
  const groups = [...deadlines.values()].sort((a, b) => a.days - b.days)
  for (const group of groups) group.items.sort((a, b) => b.left! - a.left!)
  return { today, items, groups, total: totals.reserve + totals.gold, totals, activity }
}

export type CreditSnapshot = ReturnType<typeof creditSnapshot>
