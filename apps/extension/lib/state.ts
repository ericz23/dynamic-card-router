import {
  AccountSchema,
  CategorySchema,
  PreferencesSchema,
  type Card,
  type Category,
  type Purchase,
  type RankResult,
} from '@router/contracts'
import { z } from 'zod'

const key = z.string().min(1).max(255)
export const ProfileSchema = z.strictObject({
  version: z.literal(1),
  wallet: z.array(AccountSchema).max(60),
  prefs: PreferencesSchema,
  stamps: z.record(key, z.record(key, z.string())),
  overrides: z.record(key, CategorySchema),
  overlays: z.boolean(),
  muted: z.array(key),
})
export type Profile = z.infer<typeof ProfileSchema>
export const emptyProfile = (): Profile => ({
  version: 1,
  wallet: [],
  prefs: { mode: 'value' },
  stamps: {},
  overrides: {},
  overlays: true,
  muted: [],
})

export type TabState = {
  doc: string
  host: string
  key: string
  name: string
  checkout: boolean
  purchase: Purchase
  edits: Partial<Purchase>
  dismissed: boolean
  updated: number
  hosted?: boolean
}
export type Info = { profile: Profile; tab?: TabState; actual?: Purchase; result?: RankResult }
export type Display = {
  alias: string
  netPct: number
  value: number | null
  warning?: string
  reason?: string
}
export type Reply = { ok: boolean; info?: Info; error?: string; display?: Display }

export const dollars = (cents: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)
export const pct = (n: number) => Number(n.toFixed(2)) + '%'
export const labels: Record<Category, string> = {
  other: 'Other',
  retail: 'Retail',
  'online-retail': 'Online retail',
  grocery: 'Groceries',
  'online-grocery': 'Online groceries',
  wholesale: 'Wholesale',
  dining: 'Dining',
  delivery: 'Food delivery',
  travel: 'Travel',
  airfare: 'Airfare',
  hotel: 'Hotels',
  'car-rental': 'Car rental',
  transit: 'Local transit',
  gas: 'Gas',
  drugstore: 'Drugstores',
  streaming: 'Streaming',
  entertainment: 'Entertainment',
}
export function toCents(text: string) {
  return /^\d{1,9}(?:\.\d{1,2})?$/.test(text.trim()) ? Math.round(Number(text) * 100) : undefined
}
export function periodKey(time: Date, period: string, zone = 'America/New_York') {
  const [month, , year] = time.toLocaleDateString('en-US', { timeZone: zone }).split('/')
  return period === 'quarter'
    ? year + 'Q' + Math.ceil(Number(month) / 3)
    : period === 'year'
      ? year
      : year + '-' + month
}
// Missing or old period metadata must not carry an activation or cap into a new period.
export function currentProfile(profile: Profile, cards: Card[], now = new Date()): Profile {
  const copy = structuredClone(profile)
  for (const a of copy.wallet) {
    const card = cards.find((c) => c.id === a.cardId)
    if (!card) continue
    const stamps = (copy.stamps[a.id] ??= {})
    const q = periodKey(now, 'quarter', card.timeZone)
    if (stamps.activation !== q) {
      delete a.activated
      delete a.selected
      stamps.activation = q
    }
    for (const { cap } of card.rules)
      if (cap) {
        const period = periodKey(now, cap.period, card.timeZone)
        if (stamps[cap.group] !== period) {
          if (a.remaining) delete a.remaining[cap.group]
          stamps[cap.group] = period
        }
      }
  }
  return copy
}

export function resolvePurchase(tab: TabState, p: Profile): Purchase {
  const category = tab.edits.category ?? p.overrides[tab.key]
  return {
    ...tab.purchase,
    ...tab.edits,
    ...(tab.edits.amountCents != null ? { currency: 'USD' } : {}),
    ...(category ? { category, confidence: 'high' as const } : {}),
  }
}
export function isMerchantHost(host: string) {
  return !['__proto__', 'constructor', 'prototype'].includes(host)
}
