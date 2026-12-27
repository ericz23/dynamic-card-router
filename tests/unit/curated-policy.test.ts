// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { merchantCoverage, scanPage } from '@router/merchants'
import { merchantCoverage as source } from '../../packages/merchants/src/catalog'
import { observeCheckout } from '../../apps/extension/lib/checkout'
import { resolveObservation } from '../../apps/extension/lib/overture'
import {
  correctionKey,
  emptyProfile,
  resolvePurchase,
  type TabState,
} from '../../apps/extension/lib/state'
import { makeCustomCard, updateCustom, type CustomDraft } from '../../apps/extension/lib/custom'
import { quote } from '../../apps/extension/lib/scoring'
import candidates from '../../data/curated-categories-v2.json'
import policy from '../../data/curated-policy-v2.json'

function visit(path: string, previous?: TabState) {
  const url = 'https://' + path
  document.body.innerHTML = '<h2>Order summary</h2><p>Total $120.00</p><button>Place order</button>'
  const seen = resolveObservation(scanPage(url, document), url)!
  return observeCheckout(seen, new URL(url).hostname, 'fixture', previous)
}

function custom(rates: CustomDraft['rates']) {
  const profile = emptyProfile()
  const card = makeCustomCard({
    name: 'Weekend',
    alias: 'WC',
    network: 'Visa',
    unit: 'cash',
    base: 1,
    cpp: 1,
    cashCpp: 1,
    feePct: 0,
    rates,
  })
  return { ...profile, ...updateCustom(profile, undefined, card) }
}

describe('approved classifications', () => {
  it('promotes all 208 unflagged defaults and leaves the original source fixtures reproducible', () => {
    const live = merchantCoverage.filter((m) => !m.review)
    expect(live).toHaveLength(208)
    expect(live.filter((m) => m.previousCategory !== m.category)).toHaveLength(118)
    expect(Object.fromEntries(live.map((m) => [m.id, m.category]))).toEqual(candidates)
    for (const merchant of live) {
      const original = source.find((m) => m.id === merchant.id)!
      expect(merchant.previousCategory).toBe(original.category)
      expect(merchant.confidence).toBe(
        original.category === merchant.category ? original.confidence : 'likely',
      )
      const tab = visit(merchant.url.slice('https://'.length) + '/checkout')
      expect(tab.review).toBeUndefined()
      expect(tab.purchase).toMatchObject({ merchant: merchant.id, category: merchant.category })
      expect(tab.purchase.portal).toBe(original.portal)
    }
  })

  it('preserves the approved handling for exactly 42 inspected identities', () => {
    const defaults: Record<string, string> = { ...policy.mixed, ...policy.marketplace }
    const reviewed = merchantCoverage.filter((m) => m.review)
    expect(reviewed).toHaveLength(42)
    expect(reviewed.filter((m) => m.previousCategory !== m.category)).toHaveLength(27)
    for (const m of source) {
      const live = merchantCoverage.find((row) => row.id === m.id)!
      if (!(m.id in defaults)) continue
      const kind = Object.hasOwn(policy.marketplace, m.id) ? 'marketplace' : 'mixed'
      expect(live).toMatchObject({
        url: m.url,
        aliases: m.aliases,
        name: m.name,
        previousCategory: m.category,
        category: defaults[m.id],
        review: kind,
      })
      for (const url of [m.url, ...m.aliases]) {
        const tab = visit(url.substring('https://'.length) + '/checkout')
        expect(tab.review?.kind).toBe(kind)
        expect(tab.purchase).toMatchObject({ merchant: m.id, category: defaults[m.id], online: true })
      }
    }
  })

  it.each(Object.keys(policy.marketplace))(
    'keeps %s corrections local to one checkout, including hosted payment',
    (id) => {
      const m = merchantCoverage.find((row) => row.id === id)!
      const tab = visit(new URL(m.url).hostname + '/checkout')
      const profile = emptyProfile()
      profile.overrides[id] = 'airfare'
      expect(correctionKey(tab)).toBeUndefined()
      expect(resolvePurchase(tab, profile)).toMatchObject({ category: m.category, confidence: 'likely' })
      tab.edits.category = 'dining'
      const hosted = visit('www.paypal.com/checkoutnow', tab)
      expect(correctionKey(hosted)).toBeUndefined()
      expect(resolvePurchase(hosted, profile)).toMatchObject({
        merchant: id,
        category: 'dining',
        method: 'paypal',
      })
    },
  )

  it('separates warehouse, gas and travel overrides without granting direct booking privileges', () => {
    const profile = emptyProfile()
    profile.overrides.costco = 'retail'
    const club = visit('costco.com/checkout')
    expect(resolvePurchase(club, profile).category).toBe('retail')
    club.edits.category = 'other'
    const pump = visit('costco.com/gas/checkout', club)
    expect(resolvePurchase(pump, profile).category).toBe('gas')
    expect(correctionKey(pump)).toBe('costco:gas')
    expect(correctionKey(visit('www.paypal.com/checkoutnow', pump))).toBe('costco:gas')
    expect(correctionKey(visit('www.costcotravel.com/Hotels/checkout'))).toBe('costco-travel:hotel')
    expect(correctionKey(visit('www.costcotravel.com/Rental-Cars'))).toBe('costco-travel:car-rental')
  })

  it.each([
    ['amazon.com/checkout', 'online-retail'],
    ['ikea.com/checkout', 'online-retail'],
    ['ebay.com/checkout', 'online-retail'],
    ['nike.com/checkout', 'online-retail'],
    ['macys.com/checkout', 'online-retail'],
    ['homedepot.com/checkout', 'online-retail'],
    ['wholefoodsmarket.com/checkout', 'online-grocery'],
    ['kroger.com/checkout', 'online-grocery'],
    ['instacart.com/checkout', 'online-grocery'],
  ] as const)('keeps legacy custom rates online at %s without rewriting the card', (path, category) => {
    const profile = custom([{ category, rate: 5 }])
    const tab = visit(path)
    expect(quote(profile, tab).result?.winner?.rate).toBe(5)
    tab.edits.online = false
    expect(quote(profile, tab).result?.winner?.rate).toBe(1)
    expect(profile.custom![0].rules[0].categories).toEqual([category])
  })
  it('keeps a legacy travel rate for Expedia while honoring a more specific rate or service', () => {
    const legacy = custom([{ category: 'travel', rate: 5 }])
    const agency = visit('expedia.com/checkout')
    expect(quote(legacy, agency).result?.winner?.rate).toBe(5)
    expect(quote(legacy, visit('expedia.com/hotels/checkout')).result?.winner?.rate).toBe(1)
    const explicit = custom([
      { category: 'travel', rate: 5 },
      { category: 'travel-agency', rate: 3 },
    ])
    expect(quote(explicit, agency).result?.winner?.rate).toBe(3)
  })
  it('respects explicit custom rates, services and superstore exclusions', () => {
    const profile = custom([
      { category: 'online-grocery', rate: 5 },
      { category: 'grocery', rate: 3 },
      { category: 'online-retail', rate: 4 },
    ])
    expect(quote(profile, visit('kroger.com/checkout')).result?.winner?.rate).toBe(3)
    expect(quote(profile, visit('kroger.com/fuel/checkout')).result?.winner?.rate).toBe(1)
    expect(quote(profile, visit('meijer.com/checkout')).result?.winner?.rate).toBe(1)
    expect(quote(profile, visit('shipt.com/checkout')).result?.winner?.rate).toBe(1)
    expect(quote(profile, visit('ikea.com/restaurant/checkout')).result?.winner?.rate).toBe(1)
  })
})
