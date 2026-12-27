import { methods, type Card, type Category } from '@router/contracts'
import { observeCheckout } from './checkout'
import { quote } from './scoring'
import { findMerchant, unknown } from './simulatorMerchants'
import { savedCategory, toCents, type Profile } from './state'

// Unknown is a checkout detection state, not a way to pay.
export const simulationMethods = methods.filter((method) => method !== 'unknown')

export function hasPaymentMethodRewards(wallet: Profile['wallet'], catalog: Card[]) {
  return catalog.some((card) =>
    card.rules.some((rule) => rule.methods?.length) &&
    wallet.some((account) => !account.disabled && account.cardId === card.id),
  )
}

export type Scenario = {
  store: string
  amount: string
  method: (typeof simulationMethods)[number]
  category?: Category
  country?: 'US' | 'ZZ'
  online?: boolean
  prepaid?: boolean
}

export const example: Scenario = { store: 'Delta Air Lines', amount: '120.00', method: 'direct' }

export function simulationAmount(text: string) {
  const dollars = text.trim().replace(/^\$\s*/, '')
  if (dollars.includes(',') && !/^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(dollars)) return
  const normalized = dollars.replaceAll(',', '').replace(/^\./, '0.').replace(/^(\d+)\.$/, '$1')
  const cents = toCents(normalized)
  return cents || undefined
}

// Keep the simulated tab in memory. Real and simulated checkouts use the same
// merchant keys, category corrections, card eligibility and reward calculation.
export function simulate(profile: Profile, scenario: Scenario) {
  const { store, amount, method, category, country, online, prepaid } = scenario
  const { merchant = unknown, host, review, suggestions, ambiguous } = findMerchant(store)
  const amountCents = simulationAmount(amount)
  const tab = observeCheckout(
    { merchant, review, checkout: true, currency: 'USD', amountCents },
    host ?? '',
    'simulator',
  )
  const saved = savedCategory(tab, profile)
  const effective = category ?? saved ?? merchant.category
  const canPrepay = merchant.portal === 'amex-travel' &&
    ['hotel', 'car-rental', 'cruise', 'vacation-rental'].includes(effective)
  tab.edits = {
    method,
    online: online ?? true,
    ...(category && { category }),
    ...(country && { country }),
    ...(canPrepay && prepaid && { prepaid }),
  }
  const result = store.trim() && amountCents ? quote(profile, tab).result : undefined
  return {
    merchant, key: tab.key, suggestions, ambiguous, review, amountCents, saved, effective,
    canPrepay, result,
  }
}
