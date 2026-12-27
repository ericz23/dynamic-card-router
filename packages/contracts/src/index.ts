import { z } from 'zod'

import merchantLabels from './categories.json'

// Only these merchant types can be predicted by a new review. Three older
// values are also valid for profiles, fixtures, bulk imports and issuer choices.
export const merchantCategories = Object.keys(merchantLabels) as (keyof typeof merchantLabels)[]
export const categoryLabels = {
  ...merchantLabels,
  'online-retail': 'Online retail',
  'online-grocery': 'Online groceries',
  travel: 'Travel',
}
export const categories = Object.keys(categoryLabels) as (keyof typeof categoryLabels)[]
export const methods = ['direct', 'apple-pay', 'paypal', 'wallet', 'unknown'] as const
export const CategorySchema = z.enum(categories)
export const MethodSchema = z.enum(methods)
export type Category = z.infer<typeof CategorySchema>
export type Method = z.infer<typeof MethodSchema>

const id = z.string().trim().min(1).max(128)
const cents = z.int().nonnegative().max(1_000_000_000_000)
const country = z.string().regex(/^[A-Z]{2}$/)
const date = z.iso.date()
const decimal = z
  .number()
  .min(0)
  .max(1000)
  .refine((n) => Math.abs(n * 10_000 - Math.round(n * 10_000)) < 1e-7, 'Use at most four decimal places')

export const PurchaseSchema = z.strictObject({
  merchant: id,
  category: CategorySchema,
  amountCents: cents.optional(),
  country: country.optional(),
  method: MethodSchema,
  portal: id.optional(),
  online: z.boolean().optional(),
  prepaid: z.boolean().optional(),
  confidence: z.enum(['high', 'likely', 'unknown']),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  acceptedNetworks: z.array(id).optional(),
})
export type Purchase = z.infer<typeof PurchaseSchema>

export function onlinePayment(purchase: Pick<Purchase, 'online' | 'category'>) {
  if (purchase.online !== undefined) return purchase.online
  return ['online-retail', 'online-grocery'].includes(purchase.category) ? true : undefined
}

export const CapSchema = z.strictObject({
  group: id,
  limitCents: cents.refine((n) => n > 0),
  period: z.enum(['quarter', 'year', 'month', 'cycle', 'anniversary']),
  // A spend cap is in USD cents. An earnings cap is in earned cash cents
  // for cash cards or hundredths of a point/mile otherwise.
  basis: z.enum(['spend', 'rewards']).optional(),
})
export const RuleSchema = z
  .strictObject({
    id,
    label: z.string().trim().min(1).max(300),
    rate: decimal,
    categories: z.array(CategorySchema).nonempty().optional(),
    merchants: z.array(id).nonempty().optional(),
    excludeMerchants: z.array(id).nonempty().optional(),
    merchantsByCategory: z.partialRecord(CategorySchema, z.array(id).nonempty()).optional(),
    excludeMerchantsByCategory: z.partialRecord(CategorySchema, z.array(id).nonempty()).optional(),
    countries: z.array(country).nonempty().optional(),
    methods: z.array(MethodSchema).nonempty().optional(),
    // Omit for any channel. Null excludes known booking portals.
    portal: id.nullable().optional(),
    notice: z.string().trim().min(1).max(300).optional(),
    online: z.boolean().optional(),
    prepaid: z.boolean().optional(),
    member: z.boolean().optional(),
    activation: z.boolean().optional(),
    selected: z.boolean().optional(),
    // A single issuer choice can overlap several other choices, e.g. online shopping.
    choice: CategorySchema.optional(),
    onPayment: z.boolean().optional(),
    // Router categories that the issuer counts in a single spend bucket.
    groups: z.array(z.array(CategorySchema).min(2)).optional(),
    highest: z.boolean().optional(),
    // Weekdays begin at Sunday = 0. The interval ends on the next issuer day.
    overnight: z
      .strictObject({
        days: z.array(z.int().min(0).max(6)).nonempty(),
        from: z.int().min(0).max(23),
        until: z.int().min(0).max(23),
      })
      .optional(),
    starts: date.optional(),
    ends: date.optional(),
    activationDeadline: date.optional(),
    cap: CapSchema.optional(),
    incremental: z.boolean().optional(),
    priority: z.int().optional(),
  })
  .superRefine((rule, ctx) => {
    const reject = (message: string) => ctx.addIssue({ code: 'custom', message })
    if (rule.choice && (!rule.selected || rule.groups || !rule.categories?.includes(rule.choice)))
      reject('A fixed choice must identify a category on a selected, ungrouped rule')
    const filters = { ...rule.merchantsByCategory, ...rule.excludeMerchantsByCategory }
    for (const key of Object.keys(filters) as Category[]) {
      if (!rule.categories?.includes(key)) reject('Merchant filter outside eligible categories')
      const allow = rule.merchantsByCategory?.[key] ?? rule.merchants
      if (
        allow?.every(
          (m) =>
            (rule.merchants && !rule.merchants.includes(m)) ||
            rule.excludeMerchantsByCategory?.[key]?.includes(m) ||
            rule.excludeMerchants?.includes(m),
        )
      )
        reject('All listed merchants excluded in ' + key)
    }
    if (rule.groups) {
      const keys = rule.groups.flat()
      if (
        !(rule.selected || rule.highest) ||
        keys.length !== new Set(keys).size ||
        keys.some((c) => !rule.categories?.includes(c))
      )
        reject('Invalid or overlapping category groups')
    }
    if (rule.starts && rule.ends && rule.ends <= rule.starts) reject('Empty reward window')
    if (
      rule.activationDeadline &&
      (!rule.activation || (rule.ends && rule.activationDeadline >= rule.ends))
    )
      reject('Invalid activation deadline')
    if (rule.merchants?.every((m) => rule.excludeMerchants?.includes(m)))
      reject('All listed merchants excluded')
    if (
      rule.highest &&
      (!rule.categories ||
        !rule.incremental ||
        rule.cap?.period !== 'cycle' ||
        rule.cap.basis === 'rewards')
    ) {
      reject('Top-category bonuses need eligible categories, an increment and a cycle cap')
    }
    if (rule.cap?.basis === 'rewards' && rule.rate === 0) reject('Zero rate cannot use an earnings cap')
  })
export type Rule = z.infer<typeof RuleSchema>

// The first member is the stable account key. Existing settings can use
// any member of a group. The wallet and rewards engine must agree on both.
export function issuerBucket(rule: Rule, category: Category): Category[] {
  if (rule.choice) return [rule.choice]
  return rule.groups?.find((g) => g.includes(category)) ?? [category]
}

function overlaps(a: Rule, b: Rule) {
  if ((a.starts && b.ends && a.starts >= b.ends) || (b.starts && a.ends && b.starts >= a.ends))
    return false
  if (a.portal !== undefined && b.portal !== undefined && a.portal !== b.portal) return false
  for (const k of ['countries', 'methods', 'categories'] as const) {
    const left: string[] | undefined = a[k],
      right: string[] | undefined = b[k]
    if (left && right && !left.some((x) => right.includes(x))) return false
  }
  const merchants = a.merchants ?? b.merchants
  return (
    !merchants ||
    merchants.some(
      (m) =>
        (!b.merchants || b.merchants.includes(m)) &&
        !a.excludeMerchants?.includes(m) &&
        !b.excludeMerchants?.includes(m),
    )
  )
}

const timeZone = z.string().refine((zone) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone })
    return true
  } catch {
    return false
  }
}, 'Unrecognized issuer time zone')

export const CardSchema = z
  .strictObject({
    id,
    name: id,
    alias: id,
    issuer: id,
    network: id,
    program: id,
    unit: z.enum(['cash', 'points', 'miles']),
    base: decimal,
    cpp: decimal,
    cashCpp: decimal,
    feePct: z.number().min(0).max(100).nullable(),
    rules: z.array(RuleSchema).max(200),
    source: z.url({ protocol: /^https$/ }),
    verified: date,
    notes: z.string().optional(),
    timeZone: timeZone.optional(),
  })
  .superRefine((card, ctx) => {
    const reject = (message: string) => ctx.addIssue({ code: 'custom', message })
    if (card.unit === 'cash' && (card.cpp !== 1 || card.cashCpp !== 1))
      reject('One cash cent must equal one cent')
    const seen = new Set(['base'])
    for (const [index, rule] of card.rules.entries()) {
      if (seen.has(rule.id)) reject('Duplicate or reserved rule ID: ' + rule.id)
      seen.add(rule.id)
      for (const other of card.rules.slice(0, index)) {
        if (
          rule.cap &&
          other.cap &&
          rule.cap.group === other.cap.group &&
          (rule.cap.period !== other.cap.period ||
            rule.cap.limitCents !== other.cap.limitCents ||
            (rule.cap.basis ?? 'spend') !== (other.cap.basis ?? 'spend') ||
            (rule.cap.basis === 'rewards' && rule.rate !== other.rate && overlaps(rule, other)))
        ) {
          reject('Inconsistent shared cap: ' + rule.cap.group)
        }
        if (
          !rule.incremental &&
          !other.incremental &&
          (rule.priority ?? 0) === (other.priority ?? 0) &&
          overlaps(rule, other)
        )
          reject('Overlapping total rates need distinct priorities: ' + rule.id + ', ' + other.id)
      }
    }
  })
export type Card = z.infer<typeof CardSchema>

export const AccountSchema = z.strictObject({
  id,
  cardId: id,
  alias: id.optional(),
  disabled: z.boolean().optional(),
  member: z.boolean().optional(),
  activated: z.boolean().optional(),
  selected: CategorySchema.optional(),
  remaining: z.record(id, cents).optional(),
  resetOn: z.record(id, date).optional(),
  feePct: z.number().min(0).max(100).optional(),
  cycleSpend: z.partialRecord(CategorySchema, cents).optional(),
})
export type Account = z.infer<typeof AccountSchema>
export const PreferencesSchema = z.strictObject({
  mode: z.enum(['value', 'cash', 'preferred']),
  preferred: id.optional(),
  values: z
    .record(
      id,
      decimal.refine((v) => v > 0),
    )
    .optional(),
})
export type Preferences = z.infer<typeof PreferencesSchema>

export type QuoteSlice = { amountCents: number | null; rate: number; ruleIds: string[] }
export type Quote = {
  accountId: string
  cardId: string
  rate: number
  netPct: number
  netCents: number | null
  feeCents: number | null
  units: number | null
  reasons: string[]
  warnings: string[]
  ruleIds: string[]
  slices: QuoteSlice[]
  program: string
  unit: Card['unit']
  grossCents: number | null
  cpp: number
  tied?: boolean
}
export type RankInput = {
  purchase: Purchase
  wallet: Account[]
  cards: Card[]
  preferences: Preferences
  asOf: string
}
export type RankResult = { winner: Quote | null; ranked: Quote[]; warnings: string[] }
