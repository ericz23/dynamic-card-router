import { methods, type Card, type Category } from '@router/contracts'
import type { Merchant } from '@router/merchants'
import { observeCheckout } from './checkout'
import { quote } from './scoring'
import { findMerchant } from './simulatorMerchants'
import { toCents, type Profile } from './state'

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
  prepaid?: boolean
}

export const example: Scenario = { store: 'Delta Air Lines', amount: '120.00', method: 'direct' }

const unknown: Merchant = {
  id: 'unknown', name: 'Unknown store', category: 'other', confidence: 'unknown',
}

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
  const { store, amount, method, category, country, prepaid } = scenario
  const { merchant = unknown, host, suggestions } = findMerchant(store)
  const amountCents = simulationAmount(amount)
  const tab = observeCheckout(
    { merchant, checkout: true, currency: 'USD', amountCents },
    host ?? '',
    'simulator',
  )
  const saved = profile.overrides[tab.key]
  const effective = category ?? saved ?? merchant.category
  const canPrepay = merchant.portal === 'amex-travel' && effective === 'hotel'
  tab.edits = {
    method,
    ...(category && { category }),
    ...(country && { country }),
    ...(canPrepay && prepaid && { prepaid }),
  }
  const result = store.trim() && amountCents ? quote(profile, tab).result : undefined
  return { merchant, suggestions, amountCents, saved, effective, canPrepay, result }
}
