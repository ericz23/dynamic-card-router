import purchases from './spending-sample.json'

// All figures belong to this fixed demo. No wallet, checkout history or saved valuations are inputs.
export type CardId = 'reserve' | 'gold' | 'active'
export type SpendCategory = 'Travel' | 'Dining' | 'Groceries' | 'Shopping' | 'Transit' | 'Other'
export type PointValues = { reserve: number; gold: number } // Hundredths of a cent per point.
export const ids: CardId[] = ['reserve', 'gold', 'active']
export const categories: SpendCategory[] = [
  'Travel', 'Dining', 'Groceries', 'Shopping', 'Transit', 'Other',
]
// Index 0 is December of the prior year, so the previous month is always m - 1.
export const months = [
  'December', 'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November',
]
export const monthIndex = (date: string) => Number(date.slice(5, 7)) % 12
export const monthTitle = (m: number) => months[m] + (m === 0 ? ' 2025' : ' 2026')

export const cardInfo = {
  reserve: {
    name: 'Chase Sapphire Reserve',
    short: 'Sapphire Reserve',
    program: 'Ultimate Rewards',
    cardId: 'us-chase-sapphire-reserve',
  },
  gold: {
    name: 'American Express Gold',
    short: 'Amex Gold',
    program: 'Membership Rewards',
    cardId: 'us-amex-gold',
  },
  active: {
    name: 'Wells Fargo Active Cash',
    short: 'Active Cash',
    program: 'Cash back',
    cardId: 'us-wells-fargo-active-cash',
  },
}

type Purchase = {
  date: string
  merchant: string
  category: SpendCategory
  card: CardId
  cents: number
  rate: number
}

// All dollar amounts (amount, earned, gap) are in integer cents.
export type Quote = { id: CardId; rate: number; amount: number; points: number }
export type Transaction = Purchase & {
  i: number
  earned: number
  points: number
  best: Quote
  gap: number
}

// Fictional bookings are direct. Only the airline examples qualify for Gold's flight multiplier.
const flights = new Set(['Alaska Airlines', 'Delta Air Lines', 'Southwest Airlines', 'United Airlines'])

function rateFor(t: Purchase, id: CardId) {
  if (id === t.card) return t.rate
  if (id === 'active') return 2
  if (id === 'reserve') return t.category === 'Travel' ? 4 : t.category === 'Dining' ? 3 : 1
  if (t.category === 'Groceries' || t.category === 'Dining') return 4
  return t.category === 'Travel' && flights.has(t.merchant) ? 3 : 1
}

export function earn(t: Purchase, id: CardId, cpp: PointValues): Quote {
  const rate = rateFor(t, id)
  const units = Math.round(t.cents * rate / 100)
  if (id === 'active') return { id, rate, amount: units, points: 0 }
  return { id, rate, amount: Math.round(units * cpp[id] / 100), points: units }
}

export function sampleTransactions(cpp: PointValues = { reserve: 100, gold: 100 }): Transaction[] {
  return (purchases as Purchase[]).map((t, i) => {
    const used = earn(t, t.card, cpp)
    let best = used
    for (const id of ids) {
      if (id === t.card) continue
      const quote = earn(t, id, cpp)
      if (quote.amount > best.amount) best = quote
    }
    return { ...t, i, earned: used.amount, points: used.points, best, gap: best.amount - used.amount }
  })
}

export function monthRows(
  rows: Transaction[],
  month: number,
  card: CardId | 'all' = 'all',
  category: SpendCategory | '' = '',
): Transaction[] {
  return rows.filter((t) =>
    monthIndex(t.date) === month &&
    (card === 'all' || card === t.card) &&
    (!category || category === t.category),
  )
}

export function sum(rows: Transaction[], key: 'cents' | 'points' | 'earned' | 'gap' = 'cents') {
  return rows.reduce((total, t) => total + t[key], 0)
}

// Value the points once per program, avoiding fractional-cent rounding on every purchase.
export function rewardValue(rows: Transaction[], cpp: PointValues) {
  return ids.reduce((total, id) => {
    const tx = rows.filter((t) => t.card === id)
    if (id === 'active') return total + sum(tx, 'earned')
    return total + Math.round(sum(tx, 'points') * cpp[id] / 100)
  }, 0)
}
