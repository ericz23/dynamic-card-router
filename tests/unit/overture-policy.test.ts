// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { scanPage } from '@router/merchants'
import { observeCheckout } from '../../apps/extension/lib/checkout'
import { resolveObservation } from '../../apps/extension/lib/overture'
import { quote } from '../../apps/extension/lib/scoring'
import { emptyProfile, resolvePurchase } from '../../apps/extension/lib/state'
import policy from '../../data/overture-policy-v2.json'

const order = '<h2>Order summary</h2><p>Total $100.00</p><button>Place order</button>'
function scan(url: string, body = order) {
  document.body.innerHTML = body
  return resolveObservation(scanPage('https://' + url, document), 'https://' + url)
}
function checkout(host: string) {
  return observeCheckout(scan(host + '/checkout')!, host, 'seller')
}

describe('Overture inspection policy', () => {
  it.each([
    ['hkexpress.com', 'airfare'],
    ['macstavernandgrill.com', 'bar'],
    ['7thavenue.co', 'furniture'],
    ['101bagelcafe.com', 'bakery'],
  ])('uses the new business category at %s despite earlier conflicting data', (host, category) => {
    const tab = checkout(host)
    expect(tab.review).toBeUndefined()
    expect(tab.purchase).toMatchObject({ merchant: 'overture', category, confidence: 'likely' })
    expect(tab.purchase.portal).toBeUndefined()
    const profile = emptyProfile()
    profile.overrides[host] = 'grocery'
    expect(resolvePurchase(tab, profile)).toMatchObject({ category: 'grocery', confidence: 'high' })
  })

  it('applies all and only the 1,039 flagged domains and keeps independent identities', () => {
    const counts: Record<string, number> = {}
    for (const [domain, decision] of Object.entries(policy)) {
      const result = resolveObservation('lookup', 'https://' + domain)
      expect(result?.review).toEqual(decision)
      counts[decision.kind] = (counts[decision.kind] ?? 0) + 1
    }
    expect(counts).toEqual({
      mixed: 441,
      suggestion: 441,
      supplier: 30,
      specialist: 6,
      excursion: 1,
      ambiguous: 118,
      shared_platform: 2,
    })
    expect(scan('100antojitosmexicanos.com')?.review).toBeUndefined()
    expect(scan('amazon.com/gp/video')?.merchant.id).toBe('prime-video')
    expect(scan('amazon.com')?.merchant.category).toBe('retail')
    expect(scan('caseys.com/login')).toBeNull()
    expect(scan('caseys.com.evil.org/checkout')?.merchant.id).toBe('unknown')
    expect(() =>
      resolveObservation(
        { ...scan('example.com/checkout'), review: { kind: 'mixed' } },
        'https://example.com',
      ),
    ).toThrow()
  })

  it.each([
    ['caseys.com/checkout', 'convenience'],
    ['caseys.com/fuel/checkout', 'gas'],
    ['www.caseys.com/checkout/dining', 'dining'],
    ['caseys.com/checkout?service=fuel#/gas', 'convenience'],
    ['caseys.com/gas/dining/checkout', 'convenience'],
    ['caseys.com/catering/checkout', 'convenience'],
    ['caseys.com/fuel-points/checkout', 'convenience'],
    ['1ozcoffee.com/catering/pay', 'catering'],
    ['bascomlodge.net/restaurant/checkout', 'dining'],
    ['bascomlodge.net/gas/checkout', 'hotel'],
    ['princewilliamsound.com/checkout', 'activities'],
  ])('uses only specific, supported checkout context at %s', (url, category) => {
    expect(scan(url)?.merchant).toMatchObject({ id: 'overture', category, confidence: 'likely' })
    expect(scan(url)?.merchant.portal).toBeUndefined()
  })

  it('keeps mixed services estimated and user decisions ahead of route guesses', () => {
    const host = 'caseys.com'
    expect(scan(host + '/fuel/checkout', '')?.merchant.category).toBe('convenience')
    const tab = observeCheckout(scan(host + '/dining/checkout')!, host, 'dinner')
    const profile = emptyProfile()
    profile.wallet.push({ id: 'reserve', cardId: 'us-chase-sapphire-reserve' })
    expect(quote(profile, tab).result?.winner?.rate).toBe(3)
    profile.prefs.mode = 'cash'
    expect(quote(profile, tab).result?.winner?.rate).toBe(1)
    profile.overrides[host] = 'gas'
    expect(resolvePurchase(tab, profile)).toMatchObject({ category: 'gas', confidence: 'high' })
    tab.edits.category = 'dining'
    expect(quote(profile, tab).result?.winner?.rate).toBe(3)
  })

  it.each(['jhlarson.com', 'brisasempanadas.com', 'tictocmurals.com', 'woodscrw.com'])(
    'withholds unsupported club or home rewards at %s',
    (host) => {
      const profile = emptyProfile()
      profile.wallet.push({
        id: 'boa',
        cardId: 'us-bank-of-america-customized-cash-rewards',
        selected: 'home-improvement',
      })
      const tab = checkout(host)
      expect(tab.purchase.confidence).toBe('unknown')
      expect(quote(profile, tab).result?.winner?.rate).toBe(1)
      tab.edits.category = 'wholesale'
      expect(quote(profile, tab).result?.winner?.rate).toBe(2)
    },
  )

  it('offers a low-confidence suggestion but scores it only on confirmation', () => {
    const profile = emptyProfile()
    profile.wallet.push({ id: 'reserve', cardId: 'us-chase-sapphire-reserve' })
    const tab = checkout('birdnbun.com')
    expect(tab.review).toEqual({ kind: 'suggestion', category: 'dining' })
    expect(quote(profile, tab).result?.winner?.rate).toBe(1)
    tab.edits.category = 'dining'
    expect(quote(profile, tab).result?.winner?.rate).toBe(3)
  })

  it.each(['100naturalandlight.com', 'thedublinmarket.com', 'jessranchmarketplace.com'])(
    'keeps unidentified sellers separate from a known Other at %s',
    (host) => {
      expect(scan(host + '/checkout', '<button>Pay now</button>')).toBeNull()
      const tab = checkout(host)
      const profile = emptyProfile()
      expect(tab.purchase.confidence).toBe('unknown')
      profile.overrides[host] = 'grocery'
      const shared = tab.review?.kind === 'shared_platform'
      expect(resolvePurchase(tab, profile).confidence).toBe(shared ? 'unknown' : 'high')
      tab.edits.category = 'other'
      expect(resolvePurchase(tab, profile)).toMatchObject({ category: 'other', confidence: 'high' })
      const fresh = observeCheckout(scan(host + '/checkout')!, host, 'another', tab)
      expect(fresh.edits).toEqual({})
    },
  )

  it.each(['birdnbun.com', 'thedublinmarket.com', 'jhlarson.com', 'yorkshiremeadows.com'])(
    'keeps the category on hold across a payment redirect from %s',
    (host) => {
      const tab = checkout(host)
      const profile = emptyProfile()
      profile.wallet.push({ id: 'paypal', cardId: 'us-synchrony-paypal-cashback-mastercard' })
      for (const url of ['www.paypal.com/checkoutnow', 'checkout.stripe.com/pay']) {
        const payment = observeCheckout(scan(url)!, url.split('/')[0], 'payment', tab)
        expect(payment.key).toBe(host)
        expect(payment.review).toEqual(tab.review)
        expect(resolvePurchase(payment, profile).confidence).toBe('unknown')
        expect(quote(profile, payment).result?.winner?.rate).toBe(url.includes('paypal') ? 3 : 1.5)
      }
    },
  )
})
