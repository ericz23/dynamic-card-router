import { cards } from '@router/catalog'
import type { Account, Card, Category, Preferences } from '@router/contracts'
import type { Benefits, Credit } from './benefit-types'
import { generalBenefits } from './general-benefits'
import { travelBenefits } from './travel-benefits'
import { replay, type ReplayRow } from './replay'
import { cardInfo, ids, sampleTransactions, type PointValues, type Transaction } from './spending'

export const benefits: Record<string, Benefits> = { ...generalBenefits, ...travelBenefits }
export const primeId = 'us-chase-amazon-prime'
const amazonId = 'us-chase-amazon-visa'

export type Scenario = {
  wallet: Account[]
  prefs: Preferences
  custom?: Card[]
  prime: boolean
}

export function demoScenario(cpp: PointValues, gold: boolean, prime: boolean): Scenario {
  return {
    wallet: ids.filter((id) => id !== 'gold' || gold).map((id) => ({ id, cardId: cardInfo[id].cardId })),
    prefs: {
      mode: 'value',
      values: { 'Ultimate Rewards': cpp.reserve / 100, 'Membership Rewards': cpp.gold / 100 },
    },
    prime,
  }
}

// Explicit merchant and payment assumptions for this fixture only. No network lookups.
const merchantIds: Record<string, string> = {
  'Delta Air Lines': 'delta', 'United Airlines': 'united', 'Southwest Airlines': 'southwest',
  'Alaska Airlines': 'alaska-airlines', 'The Westin': 'marriott', 'Hyatt Regency': 'hyatt',
  'Whole Foods Market': 'whole-foods',
}
function categoryFor(t: Transaction, merchant: string): Category {
  switch (t.category) {
    case 'Groceries': return 'grocery'
    case 'Travel': return ['marriott', 'hyatt'].includes(merchant) ? 'hotel' : 'airfare'
    case 'Shopping': return merchant === 'aesop' ? 'retail' : 'online-retail'
    case 'Dining': return 'dining'
    case 'Transit': return 'transit'
    case 'Other': return ['netflix', 'spotify'].includes(merchant) ? 'streaming' : 'other'
  }
}

export function sampleYear(): ReplayRow[] {
  // Project each month's spending into a single calendar year. A rolling
  // Dec–Nov sample would otherwise get two annual caps on a January reset.
  return sampleTransactions().map((t) => {
    const merchant = merchantIds[t.merchant] ?? t.merchant.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    return {
      label: t.merchant,
      date: '2027' + t.date.slice(4),
      purchase: {
        merchant, amountCents: t.cents, category: categoryFor(t, merchant),
        currency: 'USD', country: 'US', method: 'direct', confidence: 'high',
      },
    }
  })
}

export type Change = { merchant: string; spend: number; before: number; after: number }
export type Projection = {
  id: string
  gain: number
  fee: number
  creditTotal: number
  breakdown: Array<Credit & { amount: number; shared: number }>
  changes: Change[]
  selection?: Category
}

function annualCredit(c: Credit, card: Card, prefs: Preferences) {
  const cpp = prefs.mode === 'cash' ? card.cashCpp : (prefs.values?.[card.program] ?? card.cpp)
  const unit = c.points ? c.points * cpp : Math.round((c.dollars ?? 0) * 100)
  return Math.round(unit * (c.times ?? 1) / (c.years ?? 1))
}

function overlaps(wallet: Account[], prefs: Preferences) {
  const existing = new Map<string, number>()
  for (const { cardId } of wallet) {
    const card = cards.find((c) => c.id === cardId)
    if (!card) continue
    for (const c of benefits[cardId]?.credits ?? []) {
      if (!c.group) continue
      existing.set(c.group, Math.max(existing.get(c.group) ?? 0, annualCredit(c, card, prefs)))
    }
  }
  return existing
}

export function annualBenefits(card: Card, prefs: Preferences, existing: Map<string, number>) {
  const terms = benefits[card.id]
  const breakdown = (terms.credits ?? []).map((credit) => {
    const gross = annualCredit(credit, card, prefs)
    const shared = Math.min(gross, credit.group ? existing.get(credit.group) ?? 0 : 0)
    return { ...credit, amount: gross - shared, shared }
  })
  return {
    fee: terms.fee * 100,
    creditTotal: breakdown.reduce((t, c) => t + c.amount, 0),
    breakdown,
  }
}

// Each scenario adds exactly one card. Existing fees cancel out. The actual
// sample card used is irrelevant to this baseline, unlike "Review purchases".
export function project({ wallet, prefs, custom, prime }: Scenario): Projection[] {
  const owned = new Set(wallet.map((a) => a.cardId))
  const active = wallet.filter((a) => !a.disabled)
  if (!active.length) return []
  const catalog = [...cards, ...(custom ?? [])]
  const rows = sampleYear()
  const base = replay(rows, catalog, active, prefs)
  const existing = overlaps(active, prefs)
  const results: Projection[] = []
  let id = 'prospective'
  while (wallet.some((a) => a.id === id)) id += '-'
  for (const card of cards) {
    const terms = benefits[card.id]
    if (!terms || terms.unavailable || owned.has(card.id)) continue
    if (card.id === primeId || card.id === amazonId) {
      if (prime !== (card.id === primeId) || owned.has(amazonId) || owned.has(primeId)) continue
    }
    const add = (selected?: Category) => replay(rows, catalog, [
      ...active, { id, cardId: card.id, member: card.id === primeId && prime, selected },
    ], prefs)
    let result = add()
    let selection: Category | undefined
    // Model a fixed choice throughout the year, never switch it per purchase.
    for (const category of card.rules.find((rule) => rule.selected)?.categories ?? []) {
      if (!rows.some((row) => row.purchase.category === category)) continue
      const alternative = add(category)
      if (alternative.total > result.total) {
        result = alternative
        selection = category
      }
    }
    const byMerchant = new Map<string, Change>()
    rows.forEach(({ label, purchase }, i) => {
      if (base.earned[i] === result.earned[i]) return
      const change = byMerchant.get(label) ?? { merchant: label, spend: 0, before: 0, after: 0 }
      change.before += base.earned[i]
      change.after += result.earned[i]
      change.spend += purchase.amountCents!
      byMerchant.set(label, change)
    })
    const changes = Array.from(byMerchant.values()).sort((a, b) => (b.after - b.before) - (a.after - a.before))
    results.push({
      id: card.id, gain: result.total - base.total, changes, selection,
      ...annualBenefits(card, prefs, existing),
    })
  }
  return results
}

export type Filters = {
  credits: boolean
  maxFee: number
  exclude: string
  costco: boolean
  student: boolean
}

export function scoreCard(p: Projection, credits: boolean) {
  const withoutCredits = p.gain - p.fee
  const required = Math.max(0, -withoutCredits)
  return {
    ...p, withoutCredits, required,
    net: withoutCredits + (credits ? p.creditTotal : 0),
  }
}

export type Estimate = ReturnType<typeof scoreCard>
export function rankCards(projections: Projection[], filters: Filters): Estimate[] {
  return projections
    .filter((p) => p.fee <= filters.maxFee &&
      (!filters.exclude || cards.find((c) => c.id === p.id)?.issuer !== filters.exclude) &&
      (filters.costco || p.id !== 'us-citi-costco-anywhere-visa-card-by-citi') &&
      (filters.student || p.id !== 'us-discover-it-student-cash-back'))
    .map((p) => scoreCard(p, filters.credits))
    .sort((a, b) => b.net - a.net || b.gain - a.gain || a.fee - b.fee || a.id.localeCompare(b.id))
}
