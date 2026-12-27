// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { scanPage } from '@router/merchants'
import { validEntry } from '../../tools/overture/select'
import { observeCheckout } from '../../apps/extension/lib/checkout'
import { resolveObservation } from '../../apps/extension/lib/overture'
import { quote } from '../../apps/extension/lib/scoring'
import { emptyProfile } from '../../apps/extension/lib/state'

// Synthetic collisions ensure the runtime, independently of the data importer,
// cannot replace a curated merchant or turn a processor into the seller.
const rows = [
  ['a-bistro.com', 'A Bistro', 'dining'],
  ['amazon.com', 'Incorrect import', 'retail'],
  ['mural-studio.com', 'Mural Studio', 'other'],
  ['paypal.com', 'Incorrect import', 'hotel'],
  ['z-hotel.com', 'Z Hotel', 'hotel'],
] as const
const order = '<h2>Order summary</h2><p>Total $100.00</p><button>Place order</button>'
function visit(host: string, body = '') {
  const url = 'https://' + host
  document.body.innerHTML = body
  return resolveObservation(scanPage(url, document), url, rows)
}

describe('offline merchant recognition', () => {
  it('identifies landing pages without putting the site or page into a content message', () => {
    document.body.innerHTML = '<p>Private text</p>'
    expect(scanPage('https://a-bistro.com/menu?token=secret', document)).toBe('lookup')
    expect(visit('WWW.A-BISTRO.COM./menu')).toEqual({
      checkout: false,
      merchant: { id: 'overture', name: 'A Bistro', category: 'dining', confidence: 'likely' },
    })
    expect(visit('shop.z-hotel.com')?.merchant.name).toBe('Z Hotel')
    expect(visit('unrelated.com')).toBeNull()
    expect(visit('unrelated.com', order)?.merchant.confidence).toBe('unknown')
  })

  it.each([
    ['<button>Pay now</button>', false],
    ['<p>Total $33.00</p>', false],
    ['<h2>Order summary</h2>', true],
    ['<iframe title="Secure card payment" sandbox></iframe>', true],
    ['<h2>Order summary</h2><p>Total $33.00</p>', true],
  ] as const)('requires a merchant match to accept weak checkout evidence %s', (body, shopping) => {
    const recognized = visit('a-bistro.com/checkout', body)
    expect(recognized?.checkout).toBe(true)
    expect(recognized?.amountCents).toBe(body.includes('$33') ? 3300 : undefined)
    expect(recognized).not.toHaveProperty('ifMiss')
    expect(visit('a-bistro.com/menu', body)?.checkout).toBe(false)
    const unknown = visit('unrelated.com/checkout', body)
    if (shopping) {
      expect(unknown).toMatchObject({ checkout: false, merchant: { id: 'unknown' } })
      expect(unknown?.amountCents).toBeUndefined()
    } else expect(unknown).toBeNull()
  })

  it('keeps curated routes, lookalike and private-page protections', () => {
    expect(visit('www.amazon.com/gp/video')?.merchant.id).toBe('prime-video')
    expect(visit('www.amazon.com')?.merchant.id).toBe('amazon')
    for (const host of ['a-bistro.com.invalid.net', 'reviews.a-bistro.com', 'www.shop.a-bistro.com']) {
      expect(visit(host, order)?.merchant.id).toBe('unknown')
    }
    expect(visit('a-bistro.com/login', order)).toBeNull()
    expect(visit('a-bistro.com', order + '<input type="password">')).toBeNull()
    expect(visit('a-bistro.com', '<h1>Order confirmation</h1>' + order)).toBeNull()
  })

  it('keeps manual corrections and mutes scoped to the original host through a payment handoff', () => {
    const profile = emptyProfile()
    profile.overrides['www.a-bistro.com'] = 'other'
    profile.muted.push('www.a-bistro.com')
    const host = 'www.a-bistro.com'
    const cart = observeCheckout(visit(host + '/checkout', order)!, host, 'seller')
    const payment = visit('www.paypal.com/checkoutnow', order)!
    expect(payment.merchant.id).toBe('unknown')
    const hosted = observeCheckout(payment, 'www.paypal.com', 'hosted', cart)
    for (const tab of [cart, hosted]) {
      expect(tab.checkout).toBe(true)
      expect(tab.name).toBe('A Bistro')
      expect(profile.muted).toContain(tab.key)
      expect(quote(profile, tab).actual).toMatchObject({
        amountCents: 10000,
        category: 'other',
        confidence: 'high',
      })
    }
    const hotel = observeCheckout(visit('z-hotel.com')!, 'z-hotel.com', 'unrelated')
    expect(profile.muted).not.toContain(hotel.key)
    expect(quote(profile, hotel).actual?.category).toBe('hotel')
  })

  it('allows Other as an estimate and preserves independent payment rewards', () => {
    const host = 'mural-studio.com'
    expect(validEntry([host, 'Mural Studio', 'other'])).toBe(true)
    const tab = observeCheckout(visit(host + '/checkout', order)!, host, 'studio')
    const profile = emptyProfile()
    profile.wallet.push({ id: 'paypal', cardId: 'us-synchrony-paypal-cashback-mastercard' })
    tab.edits.method = 'direct'
    const direct = quote(profile, tab)
    expect(direct.actual).toMatchObject({ category: 'other', confidence: 'likely' })
    expect(direct.result?.winner?.rate).toBe(1.5)
    tab.edits.method = 'paypal'
    expect(quote(profile, tab).result?.winner?.rate).toBe(3)
  })

  it('estimates category earnings without granting direct travel or guaranteed bonuses', () => {
    const profile = emptyProfile()
    profile.wallet.push({ id: 'reserve', cardId: 'us-chase-sapphire-reserve' })
    const dining = observeCheckout(visit('a-bistro.com', order)!, 'a-bistro.com', 'meal')
    const hotel = observeCheckout(visit('z-hotel.com', order)!, 'z-hotel.com', 'hotel')
    expect(quote(profile, dining).result?.winner?.rate).toBe(3)
    expect(quote(profile, hotel).result?.winner?.rate).toBe(1)
    profile.prefs.mode = 'cash'
    expect(quote(profile, dining).result?.winner?.rate).toBe(1)
  })
})
