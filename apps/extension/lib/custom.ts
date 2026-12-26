import { CardSchema, CategorySchema, categories, type Card, type Category } from '@router/contracts'
import { z } from 'zod'
import type { Profile } from './state'

// A reserved, non-routable value satisfies the shared card contract. Custom
// cards never have an issuer link or user-supplied source URL.
export const customSource = 'https://custom.invalid/'
export const isCustomCard = (card: Card) => card.issuer === 'Custom'
export const networks = ['Visa', 'Mastercard', 'Amex', 'Discover', 'Other'] as const

const name = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[\p{L}\p{M}0-9 '&+%.’()-]+$/u)
  .refine((value) => /\p{L}/u.test(value) && value.replace(/\D/g, '').length <= 2)
const badge = z.string().regex(/^[A-Z][A-Z0-9]{0,3}$/)
const rate = z.number().min(0).max(100)
const ruleLabel = (category: Category) =>
  category[0].toUpperCase() + category.slice(1).replaceAll('-', ' ')
const program = (title: string, unit: Card['unit']) => (unit === 'cash' ? 'Cash' : title + ' · ' + unit)

// Validate persisted definitions as narrowly as the editor. Only total rates
// for single categories are accepted. Each rule has a derived ID and label.
const customRule = z
  .strictObject({
    id: CategorySchema,
    label: z.string(),
    categories: z.array(CategorySchema).length(1),
    rate,
  })
  .refine((r) => r.id === r.categories[0] && r.label === ruleLabel(r.id))

export const customCardSchema = z
  .strictObject({
    id: z.string().regex(/^custom-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/),
    name,
    alias: badge,
    issuer: z.literal('Custom'),
    network: z.enum(networks),
    program: z.string(),
    unit: z.enum(['cash', 'points', 'miles']),
    base: rate,
    cpp: rate.positive(),
    cashCpp: rate,
    feePct: rate.multipleOf(0.01),
    rules: z.array(customRule).max(categories.length),
    source: z.literal(customSource),
    verified: z.iso.date(),
  })
  .refine((card) => card.program === program(card.name, card.unit))
  .transform<Card>((value) => value)
  .pipe(CardSchema)

export type CustomDraft = Pick<
  Card,
  'name' | 'alias' | 'unit' | 'network' | 'base' | 'cpp' | 'cashCpp'
> & {
  feePct: number
  rates: { category: Category; rate: number }[]
}

export function suggestedBadge(title: string) {
  const words = title.toUpperCase().match(/[A-Z]+/g) ?? []
  return (words.length > 1 ? words.map((word) => word[0]).join('') : words[0] || 'OWN').slice(0, 4)
}

export function makeCustomCard(draft: CustomDraft, previous?: Card): Card {
  const title = name.safeParse(draft.name)
  if (!title.success)
    throw Error('Use a short card name with letters and at most two digits. Leave out personal details.')
  const alias = draft.alias.trim().toUpperCase() || suggestedBadge(title.data)
  if (!badge.safeParse(alias).success)
    throw Error('Use a badge of 1–4 letters or digits, starting with a letter.')
  const cash = draft.unit === 'cash'
  const ruleIds = draft.rates.map((r) => r.category)
  if (new Set(ruleIds).size !== ruleIds.length) throw Error('Choose each category only once.')
  const result = customCardSchema.safeParse({
    id: previous?.id ?? 'custom-' + crypto.randomUUID(),
    issuer: 'Custom',
    name: title.data,
    alias,
    network: draft.network,
    base: draft.base,
    unit: draft.unit,
    program: program(title.data, draft.unit),
    cpp: cash ? 1 : draft.cpp,
    cashCpp: cash ? 1 : draft.cashCpp,
    feePct: draft.feePct,
    source: customSource,
    verified: new Date().toISOString().slice(0, 10),
    rules: draft.rates.map(({ category, rate }) => ({
      id: category,
      categories: [category],
      label: ruleLabel(category),
      rate,
    })),
  })
  if (!result.success)
    throw Error(
      'Enter rates from 0 to 100 with up to four decimal places. Use a positive point value and a fee with up to two decimals.',
    )
  return result.data
}

// A custom product belongs to one wallet account. Edits keep its account ID
// and position. Removing it also clears data tied to the local program.
export function updateCustom(
  profile: Profile,
  previous: Card | undefined,
  card?: Card,
): Partial<Profile> {
  const custom = (profile.custom ?? []).filter((c) => c.id !== previous?.id)
  const stamps = { ...profile.stamps }
  const wallet = [...profile.wallet]
  const prefs = { ...profile.prefs }
  if (previous && previous.unit !== 'cash') {
    if (prefs.values) {
      prefs.values = { ...prefs.values }
      delete prefs.values[previous.program]
    }
    if (prefs.preferred === previous.program) {
      if (card) prefs.preferred = card.program
      else {
        delete prefs.preferred
        if (prefs.mode === 'preferred') prefs.mode = 'value'
      }
    }
  }
  if (card) {
    if (custom.some((c) => c.name.toLowerCase() === card.name.toLowerCase()))
      throw Error('Choose a different name for each custom card.')
    custom.push(card)
    if (!previous) wallet.unshift({ id: crypto.randomUUID(), cardId: card.id })
  } else if (previous) {
    const index = wallet.findIndex((a) => a.cardId === previous.id)
    if (index >= 0) {
      delete stamps[wallet[index].id]
      wallet.splice(index, 1)
    }
  }
  return { custom, wallet, prefs, stamps }
}
