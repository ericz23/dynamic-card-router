// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import type { Account, Purchase } from '@router/contracts'
import { merchantCoverage, scanPage } from '@router/merchants'
import { rank } from '@router/router'
import { observeCheckout } from '../../apps/extension/lib/checkout'
import { resolveObservation } from '../../apps/extension/lib/overture'
import { emptyProfile, resolvePurchase } from '../../apps/extension/lib/state'

// Exercise the real merchant route and payment channel before ranking.
// Only the checkout document, wallet and transaction date are synthetic.
function checkout(id: string) {
  const { url } = merchantCoverage.find((m) => m.id === id)!
  const page = url + '/checkout'
  document.body.innerHTML = '<h2>Order summary</h2><p>Total $100.00</p><button>Place order</button>'
  const seen = resolveObservation(scanPage(page, document), page)!
  const tab = observeCheckout(seen, new URL(page).hostname, 'test')
  expect(tab.purchase).toMatchObject({ merchant: id, online: true, amountCents: 10000 })
  return tab
}

function rate(
  alias: string,
  purchase: Purchase,
  account: Partial<Account> = {},
  mode: 'value' | 'cash' = 'value',
) {
  const card = cards.find((c) => c.alias === alias)!
  return rank({
    cards: [card],
    wallet: [{ id: 'test', cardId: card.id, ...account }],
    purchase,
    preferences: { mode },
    asOf: '2026-12-27',
  }).winner!.rate
}

describe('approved curated defaults at checkout', () => {
  it('preserves merchant-specific Amazon and Apple rules and online retail conditions', () => {
    const amazon = checkout('amazon').purchase
    const apple = checkout('apple').purchase
    expect(rate('PRME', amazon, { member: true })).toBe(5)
    expect(rate('APPL', apple)).toBe(3)
    for (const p of [amazon, apple, checkout('petsmart').purchase, checkout('ikea').purchase]) {
      expect(rate('BCE', p)).toBe(3)
      expect(rate('BCE', { ...p, online: false })).toBe(1)
    }
    expect(rate('BCCR', checkout('ikea').purchase, { selected: 'home-improvement' })).toBe(3)
  })

  it.each(['aliexpress', 'ebay', 'etsy', 'mercari'])('retains marketplace exclusions for %s', (id) => {
    const p = checkout(id).purchase
    expect(p.category).toBe('retail')
    expect(rate('HHSU', p)).toBe(3)
    expect(rate('BCCR', p, { selected: 'online-retail' })).toBe(3)
    expect(rate('BCCR', p, { selected: 'online-retail', remaining: { combined: 10000 } }, 'cash')).toBe(
      1,
    )
  })

  it('requires online payment only for online grocery rules', () => {
    for (const id of [
      'instacart',
      'giant-food',
      'harris-teeter',
      'heb',
      'kroger',
      'shoprite',
      'stop-shop',
    ]) {
      const p = checkout(id).purchase
      expect(p.category).toBe('grocery')
      expect(rate('CSP', p)).toBe(3)
      expect(rate('CSP', { ...p, online: false })).toBe(1)
      expect(rate('GOLD', { ...p, online: false })).toBe(4)
    }
  })

  it.each(['walmart', 'meijer'])('keeps %s out of supermarket programs', (id) => {
    const p = checkout(id).purchase
    expect(p.category).toBe('superstore')
    for (const alias of ['CSP', 'GOLD', 'BCP', 'CCC']) expect(rate(alias, p)).toBe(1)
    expect(rate('BCE', p)).toBe(3)
  })

  it('distinguishes eligible phone service from internet and still checks the payment channel', () => {
    for (const id of ['att', 't-mobile', 'verizon', 'spectrum', 'xfinity']) {
      const p = checkout(id).purchase
      expect(rate('AUTO', p)).toBe(['spectrum', 'xfinity'].includes(id) ? 1 : 3)
      expect(rate('DISC', p, { activated: true })).toBe(5)
      expect(rate('DISC', { ...p, online: false }, { activated: true })).toBe(1)
    }
  })

  it('retains broad entertainment eligibility and recognizes the live events bucket', () => {
    for (const id of ['eventbrite', 'six-flags', 'disney', 'universal-orlando']) {
      const p = checkout(id).purchase
      expect(rate('SAV', p)).toBe(3)
      expect(rate('CCC', p)).toBe(5)
      expect(rate('BPR', p)).toBe(id === 'eventbrite' ? 1.5 : 2)
    }
  })

  it('keeps rideshare eligible for transit and the Apple Pay partner rule', () => {
    const p = { ...checkout('uber').purchase, country: 'US' }
    expect(rate('AUTO', p)).toBe(3)
    expect(rate('CSP', p)).toBe(2)
    expect(rate('APPL', p)).toBe(1)
    expect(rate('APPL', { ...p, method: 'apple-pay' })).toBe(3)
  })

  it('keeps warehouse, fuel and pharmacy defaults distinct', () => {
    for (const id of ['bjs', 'sams-club', 'costco']) {
      const p = checkout(id).purchase
      expect(rate('BCCR', p)).toBe(2)
      expect(rate('COST', p)).toBe(id === 'costco' ? 2 : 1)
    }
    for (const id of ['bp', 'exxon', 'shell']) expect(rate('COST', checkout(id).purchase)).toBe(4)
    expect(rate('CFU', checkout('cvs').purchase)).toBe(3)
  })

  it('keeps direct booking benefits on the original travel identities', () => {
    for (const id of [
      'hilton',
      'hyatt',
      'omni',
      'four-seasons',
      'caesars',
      'mgm-resorts',
      'british-airways',
    ]) {
      expect(rate('CSR', checkout(id).purchase)).toBe(4)
    }
    expect(rate('HHAS', checkout('budget').purchase)).toBe(7)
  })

  it('preserves a saved legacy correction and lets a temporary choice take precedence', () => {
    const profile = emptyProfile()
    const tab = checkout('kroger')
    expect(rate('CSP', tab.purchase, {}, 'cash')).toBe(1)
    profile.overrides.kroger = 'online-retail'
    expect(resolvePurchase(tab, profile)).toMatchObject({
      category: 'online-retail',
      confidence: 'high',
    })
    expect(rate('CSP', resolvePurchase(tab, profile))).toBe(1)
    tab.edits.category = 'grocery'
    expect(rate('CSP', resolvePurchase(tab, profile), {}, 'cash')).toBe(3)
    expect(profile.overrides.kroger).toBe('online-retail')
  })
})
