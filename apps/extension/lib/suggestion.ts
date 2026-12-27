import { cards } from '@router/catalog'
import type { Card, Quote } from '@router/contracts'
import {
  catalogFor,
  dollars,
  labels,
  pct,
  type Display,
  type Info,
  type SuggestionDetails,
  type Theme,
} from './state'

function title(card: Card, quote: Quote, info: Info) {
  const { wallet } = info.profile
  const alias = wallet.find((a) => a.id === quote.accountId)?.alias
  // Don't copy private custom nicknames onto a store page.
  if (card.issuer === 'Custom') return 'Custom card · ' + (alias || card.alias)
  const brand = card.issuer === 'American Express' ? 'Amex' : card.issuer
  const prefix =
    /^(Freedom |Sapphire )/.test(card.name) ||
    ['Capital One', 'Bank of America', 'Wells Fargo'].includes(brand) ||
    card.name.startsWith('Blue Cash')
  const name = prefix && !card.name.startsWith(brand) ? brand + ' ' + card.name : card.name
  // Keep two accounts of the same card distinguishable.
  return alias && wallet.filter((a) => a.cardId === card.id).length > 1 ? name + ' · ' + alias : name
}

const total = (q: Quote) => (q.netCents === null ? pct(q.netPct) : dollars(q.netCents))
const category = (info: Info) =>
  info.actual && info.actual.confidence !== 'unknown' && info.actual.category !== 'other'
    ? labels[info.actual.category]
    : ''

export function suggestion(info: Info, theme: Theme): Display | undefined {
  const q = info.result?.winner
  if (!q) return
  const card = catalogFor(info.profile, cards).find((c) => c.id === q.cardId)
  if (!card) return
  const account = info.profile.wallet.find((a) => a.id === q.accountId)
  const rate = pct(q.netPct)
  const hasFee = q.reasons.some((line) => line.endsWith('% foreign fee'))
  const warnings = info.result?.warnings ?? []
  // Category qualifications and routine issuer conditions live in the breakdown.
  const warning = info.tab?.amountInvalidated
    ? 'Total changed · Check amount'
    : info.tab?.review && info.actual?.confidence === 'unknown'
      ? 'Category bonuses off. Confirm the category in the popup.'
      : q.netPct < 0
        ? 'Fees exceed rewards'
        : warnings.some((w) => w.startsWith('Assuming US.'))
          ? 'Check purchase country'
          : warnings.some((w) => w.includes(' above ') || w.startsWith('Several caps'))
            ? 'Best card depends on total'
            : undefined
  return {
    theme,
    alias: (account?.alias || card.alias).slice(0, 4),
    title: title(card, q, info),
    rate,
    reward: total(q) + (hasFee ? ' est. net' : ' est. rewards'),
    secondary: q.netCents === null ? category(info) : rate,
    warning,
  }
}

// Keep account IDs, balances, raw wallet settings and merchant history out of the page.
export function breakdown(info: Info): SuggestionDetails | undefined {
  const { result, actual, profile } = info
  const q = result?.winner
  if (!q || !result || !actual) return
  const catalog = catalogFor(profile, cards)
  const calculation = [...q.reasons]
  if (q.netCents !== null && actual.amountCents !== undefined)
    calculation.unshift('Purchase · ' + dollars(actual.amountCents))
  if (q.unit !== 'cash') {
    const unit = q.unit === 'miles' ? 'mile' : 'point'
    const earned =
      q.units == null
        ? ''
        : q.units.toLocaleString('en-US', { maximumFractionDigits: 2 }) +
          ' ' +
          unit +
          (q.units === 1 ? '' : 's') +
          ' · '
    calculation.push(earned + q.cpp + '¢ per ' + unit)
  }
  if (q.feeCents && q.grossCents != null) {
    calculation.push(dollars(q.grossCents) + ' rewards − ' + dollars(q.feeCents) + ' in fees')
  }
  const alternatives = result.ranked
    .filter((item) => item.accountId !== q.accountId)
    .slice(0, 2)
    .map((item) => ({
      title: title(catalog.find((card) => card.id === item.cardId)!, item, info),
      value: total(item),
    }))
  const notes = new Set<string>()
  if (info.tab?.amountInvalidated) notes.add('The total changed. Update your estimate in the extension.')
  const label = category(info)
  if (actual.confidence === 'likely' && label) notes.add('Estimated category · ' + label)
  for (const note of q.warnings) {
    if (!note.endsWith('Merchant coding may vary.')) notes.add(note)
  }
  // Some router warnings list nicknames from across the wallet. Keep those in the toolbar.
  if (q.tied) notes.add('Two or more cards have the same return.')
  for (const note of result.warnings) {
    if (/^(Category unknown|Enter the USD|No card earns|Fees exceed)/.test(note)) notes.add(note)
    else if (note.includes('cash equivalent.')) notes.add('Another card has a higher cash value.')
    else if (note.startsWith('Assuming US.')) notes.add('A different card may be better outside the US.')
    else if (note.includes(' above ') || note.startsWith('Several caps'))
      notes.add('Enter a total in the extension to compare spending limits.')
  }
  return { calculation, alternatives, notes: [...notes] }
}
