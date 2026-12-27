import {
  AccountSchema,
  CategorySchema,
  categoryLabels as labels,
  merchantCategories,
  type Category,
  PreferencesSchema,
  type Card,
  type Method,
  type Purchase,
  type RankResult,
} from '@router/contracts'
import { z } from 'zod'
import { customCardSchema } from './custom'
import type { RemovedAccount } from './wallet'
import type { DomainReview } from './overture'

const key = z.string().min(1).max(255)
// Accept older wallets but drop the per-account override on load and save.
// Both catalog and custom cards carry their fee on the card definition.
const walletAccount = AccountSchema.transform(({ feePct: _legacyFee, ...account }) => account)
export const ProfileSchema = z
  .strictObject({
    version: z.literal(1),
    wallet: z.array(walletAccount).max(60),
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
  review?: DomainReview
  checkout: boolean
  purchase: Purchase
  edits: Partial<Purchase>
  dismissed: boolean
  updated: number
  hosted?: boolean
  foreignMinor?: number
  amountInvalidated?: boolean
}
export type Info = {
  profile: Profile
  tab?: TabState
  actual?: Purchase
  result?: RankResult
  removed?: RemovedAccount
}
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
export const methodNames: Record<Method, string> = {
  direct: 'Direct card',
  'apple-pay': 'Apple Pay',
  paypal: 'PayPal',
  wallet: 'Other wallet',
  unknown: 'Unknown',
}
export { labels }
// Keep the currently selected legacy value visible when editing a saved
// override. Offer the same 50 merchant types as the reviewer for new edits.
const sortedTypes: Category[] = [...merchantCategories].sort(
  (a, b) => Number(a === 'other') - Number(b === 'other') || labels[a].localeCompare(labels[b], 'en'),
)
export function categoryOptions(current: Category): Category[] {
  return sortedTypes.includes(current) ? sortedTypes : [current, ...sortedTypes]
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

export function isMarketplace(review?: DomainReview) {
  return review?.kind === 'shared_platform' || review?.kind === 'marketplace'
}

export function correctionKey(tab: TabState) {
  // A correction for one seller must never become another seller's default.
  if (isMarketplace(tab.review)) return
  const { merchant, category } = tab.purchase
  // Keep the merchant ID for card rules and mutes. Scope a correction for
  // a distinct service (e.g. fuel at a club) separately from the storefront.
  if (
    merchant === 'costco-travel' ||
    (merchant !== 'overture' && tab.review?.kind === 'mixed' && tab.review.category !== category)
  )
    return tab.key + ':' + category
  return tab.key
}

export function savedCategory(tab: TabState, p: Profile) {
  const key = correctionKey(tab)
  return key ? p.overrides[key] : undefined
}

export function resolvePurchase(tab: TabState, p: Profile): Purchase {
  const category = tab.edits.category ?? savedCategory(tab, p)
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
