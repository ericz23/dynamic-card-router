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
import { customCardSchema, isCustomCard, updateCustom } from './custom'

const key = z.string().min(1).max(255)
export const ProfileSchema = z
  .strictObject({
    version: z.literal(1),
    wallet: z.array(AccountSchema).max(60),
    prefs: PreferencesSchema,
    stamps: z.record(key, z.record(key, z.string())),
    overrides: z.record(key, CategorySchema),
    overlays: z.boolean(),
    muted: z.array(key),
    custom: z.array(customCardSchema).max(60).optional(),
  })
  .superRefine(({ wallet, custom = [] }, ctx) => {
    const ids = new Set(custom.map((c) => c.id))
    if (ids.size !== custom.length || new Set(wallet.map((a) => a.id)).size !== wallet.length)
      ctx.addIssue({ code: 'custom', message: 'Duplicate card or account ID' })
    for (const { cardId } of wallet) {
      if (cardId.startsWith('custom-') && !ids.delete(cardId))
        ctx.addIssue({ code: 'custom', message: 'Invalid custom account' })
    }
    if (ids.size) ctx.addIssue({ code: 'custom', message: 'Missing custom account' })
  })
export type Profile = z.infer<typeof ProfileSchema>
export function catalogFor(profile: Profile, base: Card[]): Card[] {
  return profile.custom?.length ? [...base, ...profile.custom] : base
}
// Resolve by account ID against the worker's current wallet. Two accounts can
// share a product, a rewards program, or even the same badge.
export function removeAccount(profile: Profile, accountId: string, cards: Card[]): Profile {
  const account = profile.wallet.find((entry) => entry.id === accountId)
  if (!account) return profile
  const catalog = catalogFor(profile, cards)
  const card = catalog.find((entry) => entry.id === account.cardId)
  if (card && isCustomCard(card)) return { ...profile, ...updateCustom(profile, card) }

  const wallet = profile.wallet.filter((entry) => entry.id !== accountId)
  const stamps = { ...profile.stamps }
  delete stamps[accountId]
  const prefs = { ...profile.prefs }
  if (
    card &&
    card.unit !== 'cash' &&
    prefs.preferred === card.program &&
    !wallet.some((entry) => catalog.find((c) => c.id === entry.cardId)?.program === card.program)
  ) {
    delete prefs.preferred
    if (prefs.mode === 'preferred') prefs.mode = 'value'
  }
  return { ...profile, wallet, stamps, prefs }
}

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
  foreignMinor?: number
  amountInvalidated?: boolean
}
export type Info = { profile: Profile; tab?: TabState; actual?: Purchase; result?: RankResult }
export type Theme = 'light' | 'dark'
export const themeFor = (value: unknown): Theme => (value === 'light' ? 'light' : 'dark')

// Only the winning card leaves the worker automatically. Comparisons are
// requested separately by the checkout suggestion on an explicit click.
export type Display = {
  theme: Theme
  alias: string
  title: string
  rate: string
  reward: string
  secondary: string
  warning?: string
  pixels?: string
}
export type SuggestionDetails = {
  calculation: string[]
  alternatives: { title: string; value: string }[]
  notes: string[]
}
export type Reply = {
  ok: boolean
  info?: Info
  error?: string
  display?: Display
  details?: SuggestionDetails
}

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
  const catalog = catalogFor(copy, cards)
  for (const a of copy.wallet) {
    const card = catalog.find((c) => c.id === a.cardId)
    if (!card) continue
    const stamps = (copy.stamps[a.id] ??= {})
    const q = periodKey(now, 'quarter', card.timeZone)
    if (stamps.activation !== q) {
      delete a.activated
      stamps.activation = q
    }
    for (const { cap } of card.rules)
      if (cap) {
        // Account-specific periods have no inferred calendar boundary.
        if (cap.period === 'anniversary' || cap.period === 'cycle') {
          const reset = a.resetOn?.[cap.group]
          const today = now.toLocaleDateString('sv-SE', {
            timeZone: card.timeZone ?? 'America/New_York',
          })
          if (reset && today >= reset) {
            if (a.remaining) delete a.remaining[cap.group]
            if (a.resetOn) delete a.resetOn[cap.group]
            if (cap.period === 'cycle') delete a.cycleSpend
          }
          continue
        }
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
