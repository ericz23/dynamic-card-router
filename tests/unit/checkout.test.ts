import { expect, it } from 'vitest'
import { cards } from '@router/catalog'
import type { Observation } from '@router/merchants'
import { observeCheckout, observation } from '../../apps/extension/lib/checkout'
import {
  currentProfile,
  emptyProfile,
  ProfileSchema,
  resolvePurchase,
} from '../../apps/extension/lib/state'
import { makeCustomCard, updateCustom } from '../../apps/extension/lib/custom'
import { quote } from '../../apps/extension/lib/scoring'

const cart: Observation = {
  merchant: { id: 'delta', name: 'Delta Air Lines', category: 'airfare', confidence: 'high' },
  checkout: true,
  amountCents: 9000,
  currency: 'USD',
}
const hosted: Observation = {
  merchant: { id: 'unknown', name: 'Hosted checkout', category: 'other', confidence: 'unknown' },
  checkout: true,
  hosted: true,
}
const known = () => observeCheckout(cart, 'delta.com', 'seller')

it('retains corrections on repeat observation, then clears the dollar correction alone when the total changes', () => {
  const first = known()
  first.edits = { amountCents: 9200, method: 'apple-pay' }
  first.dismissed = true
  const again = observeCheckout(cart, 'delta.com', 'seller', first)
  expect(again.edits).toEqual(first.edits)
  const next = observeCheckout({ ...cart, amountCents: 13000 }, 'delta.com', 'seller', again)
  expect(next).toMatchObject({
    edits: { method: 'apple-pay' },
    amountInvalidated: true,
    dismissed: true,
  })
  expect(resolvePurchase(next, emptyProfile()).amountCents).toBe(13000)
  expect(first.edits.amountCents).toBe(9200)
  const newDocument = observeCheckout(cart, 'delta.com', 'new', first)
  expect(newDocument.edits).toEqual({})
  expect(newDocument.dismissed).toBe(false)
})

it('restricts handoff to recognized hosted flows immediately following a known checkout', () => {
  const first = known()
  first.edits = { category: 'travel', amountCents: 9800, method: 'wallet', prepaid: true, online: false }
  const next = observeCheckout(hosted, 'www.paypal.com', 'processor', first)
  expect(next.purchase).toMatchObject({ merchant: 'delta', method: 'paypal', confidence: 'likely' })
  expect(next.edits).toEqual({ category: 'travel' })
  expect(next.purchase.amountCents).toBeUndefined()
  expect(observeCheckout(hosted, 'www.paypal.com', 'processor', next).key).toBe('delta')
  expect(observeCheckout(hosted, 'www.paypal.com', 'other-doc', next).purchase.merchant).toBe('unknown')
  expect(
    observeCheckout(hosted, 'checkout.stripe.com', 'processor', { ...first, checkout: false }).purchase
      .merchant,
  ).toBe('unknown')
  expect(observeCheckout(hosted, 'checkout.stripe.com', 'processor', first).purchase.method).toBe(
    'unknown',
  )
  expect(observeCheckout(hosted, 'www.paypal.com', 'new-tab').purchase.merchant).toBe('unknown')
})

it('does not infer dollar caps from foreign minor units or keep obsolete conversions', () => {
  const foreign = { ...cart, currency: 'JPY', foreignMinor: 4000, amountCents: undefined }
  const first = observeCheckout(foreign, 'delta.com', 'seller')
  first.edits = { amountCents: 3000 }
  expect(resolvePurchase(first, emptyProfile())).toMatchObject({ amountCents: 3000, currency: 'USD' })
  const second = observeCheckout({ ...foreign, foreignMinor: 4500 }, 'delta.com', 'seller', first)
  expect(second.amountInvalidated).toBe(true)
  expect(resolvePurchase(second, emptyProfile()).amountCents).toBeUndefined()
  expect(observation.safeParse({ ...foreign, foreignMinor: -1 }).success).toBe(false)
  expect(observation.safeParse({ ...cart, url: 'https://example.com/' }).success).toBe(false)
})

it('loads legacy accounts without letting old fee overrides change catalog quotes', () => {
  const reserve = { id: 'a', cardId: 'us-chase-sapphire-reserve', alias: 'TRIP' }
  const freedom = { id: 'b', cardId: 'us-chase-freedom-unlimited' }
  const profile = ProfileSchema.parse({
    ...emptyProfile(),
    wallet: [{ ...reserve, feePct: 3 }, { ...freedom, feePct: 0 }],
  })
  expect(profile.wallet).toEqual([reserve, freedom])
  const tab = known()
  tab.edits.country = 'FR'
  expect(quote(profile, tab).result?.ranked).toMatchObject([
    { accountId: 'a', feeCents: 0 },
    { accountId: 'b', feeCents: 270 },
  ])
})

it('custom accounts load with the old profile schema version and participate in the actual popup quote', () => {
  const profile = ProfileSchema.parse(emptyProfile())
  const card = makeCustomCard({
    name: 'Local Rewards',
    alias: 'LOC',
    unit: 'cash',
    network: 'Visa',
    feePct: 2.75,
    cpp: 1,
    cashCpp: 1,
    base: 1,
    rates: [{ category: 'airfare', rate: 7 }],
  })
  const saved = ProfileSchema.parse({ ...profile, ...updateCustom(profile, undefined, card) })
  expect(quote(saved, known()).result?.winner?.netCents).toBe(630)
  const abroad = known()
  abroad.edits = { country: 'FR', amountCents: 10_000 }
  expect(quote(saved, abroad).result?.winner?.feeCents).toBe(275)
  for (const bad of [
    { wallet: [] },
    { custom: [] },
    { custom: [card, card] },
    { wallet: [...saved.wallet, ...saved.wallet] },
  ]) {
    expect(ProfileSchema.safeParse({ ...saved, ...bad }).success).toBe(false)
  }
})

it('keeps chosen categories and clears manual account balances only on their own issuer date', () => {
  const p = emptyProfile()
  p.wallet = [
    {
      id: 'cc',
      cardId: 'us-citi-custom-cash',
      remaining: { cycle: 5000 },
      cycleSpend: { gas: 45000 },
      resetOn: { cycle: '2027-01-12' },
    },
    {
      id: 'mb',
      cardId: 'us-chase-marriott-bonvoy-boundless',
      remaining: { everyday: 12400 },
      resetOn: { everyday: '2027-12-17' },
    },
    {
      id: 'boa',
      cardId: 'us-bank-of-america-customized-cash-rewards',
      selected: 'gas',
      remaining: { combined: 25000 },
    },
  ]
  const at = (instant: string) => currentProfile(p, cards, new Date(instant)).wallet
  expect(at('2027-01-12T04:59:59Z')[0].cycleSpend?.gas).toBe(45000)
  const [cc, mb, boa] = at('2027-01-12T05:00:00Z')
  expect(cc.cycleSpend).toBeUndefined()
  expect(cc.resetOn?.cycle).toBeUndefined()
  expect(cc.remaining?.cycle).toBeUndefined()
  expect(mb.remaining?.everyday).toBe(12400)
  expect(boa.selected).toBe('gas')
  expect(boa.remaining?.combined).toBeUndefined()
  expect(at('2027-12-17T12:00:00Z')[1].remaining?.everyday).toBeUndefined()
})

it('infers web payment only at checkout and clears prepayment when the booking changes', () => {
  const booking: Observation = {
    ...cart,
    merchant: {
      id: 'amex-travel',
      name: 'Amex Travel',
      category: 'hotel',
      portal: 'amex-travel',
      confidence: 'likely',
    },
  }
  const browse = observeCheckout({ ...booking, checkout: false }, 'amextravel.com', 'one')
  expect(browse.purchase.online).toBeUndefined()
  const payment = observeCheckout(booking, 'amextravel.com', 'one', browse)
  expect(payment.purchase.online).toBe(true)
  payment.edits = { prepaid: true, online: false }
  expect(resolvePurchase(payment, emptyProfile()).online).toBe(false)
  const cruise = observeCheckout(
    { ...booking, merchant: { ...booking.merchant, category: 'cruise' } },
    'amextravel.com',
    'one',
    payment,
  )
  expect(cruise.edits.prepaid).toBeUndefined()
})
