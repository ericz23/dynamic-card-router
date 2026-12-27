// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import {
  directAirlines,
  directCarRentals,
  directHotels,
  inspectPage,
  merchantCoverage,
} from '@router/merchants'
import { categories } from '@router/contracts'

const browsing = '<h1>Offers</h1><p>Price $800.09</p><button>Add to bag</button>'
const summary = '<h2>Order summary</h2><p>Subtotal $21.99</p><p>Shipping $4.00</p><p>Tax $2.80</p>'
const total = '<dl><dt>Grand total</dt><dd>$28.79</dd></dl>'
const buy = '<button>Place order</button>'
const inaccessible = '<iframe title="Secure payment" sandbox></iframe>'

function observe(url: string, html: string) {
  document.body.innerHTML = html
  return inspectPage(url, document)
}

describe('M3 merchant identity coverage', () => {
  it('counts each storefront once and keeps supported browser observations within the worker contract', () => {
    expect(merchantCoverage).toHaveLength(250)
    for (const prop of ['id', 'url', 'name'] as const) {
      expect(new Set(merchantCoverage.map((row) => row[prop])).size).toBe(250)
    }
    const urls = merchantCoverage.flatMap((row) => [row.url, ...row.aliases])
    expect(new Set(urls).size).toBe(urls.length)
    for (const row of merchantCoverage) {
      expect(row.id).toMatch(/^[a-z0-9-]{1,50}$/)
      expect(row.name.length).toBeLessThanOrEqual(80)
      expect(row.reviewed).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(categories).toContain(row.category)
      expect(['high', 'likely']).toContain(row.confidence)
      expect(['synthetic', 'unverified']).toContain(row.checkout)
      expect(['synthetic', 'manual']).toContain(row.amount)
    }
    for (const ids of [directAirlines, directHotels, directCarRentals]) {
      expect(ids.length).toBeGreaterThan(0)
      for (const id of [
        'booking',
        'expedia',
        'citi-travel',
        'chase-travel',
        'amex-travel',
        'capital-one-travel',
      ]) {
        expect(ids).not.toContain(id)
      }
    }
  })

  it.each(merchantCoverage)('$name • $url', (row) => {
    const expected = { id: row.id, name: row.name, category: row.category, confidence: row.confidence }
    for (const url of [row.url, ...row.aliases]) {
      expect(observe(url, browsing)).toMatchObject({ merchant: expected, checkout: false })
    }
    // Synthetic route variation with no live requests. Queries, fragments
    // and lookalikes must not claim an issuer-specific merchant bonus.
    const alt = new URL(row.url)
    if (alt.hostname.split('.').length === 2 && alt.hostname !== 'americanexpress.com')
      alt.hostname = 'www.' + alt.hostname
    alt.pathname = alt.pathname.replace(/\/$/, '') + '/catalog/checkout'
    alt.search = '?item=PRIVATE_QUERY'
    alt.hash = '#PRIVATE_MARKER'
    if (row.checkout === 'synthetic') {
      const result = observe(
        alt.href,
        summary + (row.amount === 'synthetic' ? total + buy : inaccessible),
      )
      expect(result).toMatchObject({ merchant: expected, checkout: true })
      expect(result?.merchant.portal).toBe(row.portal)
      expect(result?.amountCents).toBe(row.amount === 'synthetic' ? 2879 : undefined)
      expect(JSON.stringify(result)).not.toContain('PRIVATE')
    }
    expect(observe(alt.href, '<h1>Your receipt</h1>' + summary + total + buy)).toBeNull()
    expect(observe(alt.origin + '/account/payment', summary + total + buy)).toBeNull()
    alt.hostname += '.example.test'
    expect(observe(alt.href, summary + total + buy)?.merchant.id).toBe('unknown')
  })
})

describe('service rules and exact host boundaries', () => {
  it.each([
    ['www.amazon.com/', 'amazon', 'online-retail'],
    ['www.amazon.com/gp/video/detail/abc', 'prime-video', 'streaming'],
    ['www.amazon.com/gp/video-other', 'amazon', 'online-retail'],
    ['www.amazon.com/?return=/gp/video', 'amazon', 'online-retail'],
    ['music.amazon.com/', 'amazon-music', 'streaming'],
    ['www.apple.com/shop', 'apple', 'online-retail'],
    ['secure4.store.apple.com/checkout', 'apple', 'online-retail'],
    ['www.apple.com/apple-music/', 'apple-music', 'streaming'],
    ['tv.apple.com/us', 'apple-tv', 'streaming'],
    ['www.youtube.com/premium', 'youtube-premium', 'streaming'],
    ['www.uber.com/us/en/ride/', 'uber', 'transit'],
    ['www.ubereats.com/', 'uber-eats', 'delivery'],
    ['www.fandango.com/', 'fandango', 'entertainment'],
    ['athome.fandango.com/', 'vudu', 'streaming'],
    ['oldnavy.gap.com/', 'old-navy', 'online-retail'],
    ['www.jal.co.jp/us/en/', 'japan-airlines', 'airfare'],
    ['www.ana.co.jp/en/us/', 'ana', 'airfare'],
    ['www.booking.com/hotel/us/', 'booking', 'hotel'],
    ['www.expedia.com/flights/hotels', 'expedia', 'travel'],
    ['www.expedia.com/#/hotels', 'expedia', 'hotel'],
    ['www.expedia.com/cruises/checkout', 'expedia', 'cruise'],
    ['www.expedia.com/hotels/activities', 'expedia', 'travel'],
    ['www.expedia.com/search?q=/tours/', 'expedia', 'travel'],
    ['www.expedia.com/vacation-rental-insurance', 'expedia', 'travel'],
  ])('resolves %s', (host, id, category) => {
    expect(observe('https://' + host, browsing)?.merchant).toMatchObject({ id, category })
  })

  it.each([
    ['travel.chase.com/hotels', 'chase-travel', 'hotel'],
    ['www.americanexpress.com/en-us/travel/book-flights/index.html', 'amex-travel', 'airfare'],
    ['consumer-travel.americanexpress.com/en-us/travel/hotels', 'amex-travel', 'hotel'],
    ['capitalonetravel.com/cars', 'capital-one-travel', 'car-rental'],
    ['capitalonetravel.com/vacation-rentals', 'capital-one-travel', 'vacation-rental'],
    ['www.cititravel.com/attractions', 'citi-travel', 'attraction'],
    ['travel.chase.com/activities', 'chase-travel', 'activities'],
    ['www.americanexpress.com/en-us/travel/cruises', 'amex-travel', 'cruise'],
    ['entertainment.capitalone.com/', 'capital-one-entertainment', 'entertainment'],
    ['www.cititravel.com/air', 'citi-travel', 'airfare'],
  ])('recognizes a public shopping portal at %s', (host, id, category) => {
    expect(observe('https://' + host, browsing)?.merchant).toMatchObject({ id, portal: id, category })
  })

  it.each([
    'www.americanexpress.com/en-us/travelers',
    'www.americanexpress.com/#/en-us/travel',
    'www.americanexpress.com/en-us/travel/login',
    'my.americanexpress.com/en-us/travel',
    'unknown.travel.chase.com/checkout',
    'travel.chase.com/account',
    'entertainment.capitalone.com/profile',
    'www.capitalone.com/travel',
    'www.citi.com/citi-partner/cititravel/login',
    'secure.wellsfargorewards.com/checkout',
    'www.walgreens.com/pharmacy/refill',
    'www.cvs.com/prescriptions/checkout',
    'paypal.com/checkoutnow/login',
    'www.paypal.com/myaccount',
    'checkout.stripe.com/#/account/details',
    'shop.app/orders',
  ])('does not inspect sensitive surface %s', (host) => {
    const forbidden = new Proxy({} as Document, {
      get() {
        throw Error('No DOM access')
      },
    })
    expect(inspectPage('https://' + host, forbidden)).toBeNull()
  })

  it.each([
    'reviews.jal.co.jp',
    'delta.com.evil.test',
    'paypal.com.evil.test',
    'checkout.stripe.com.evil.test',
    'checkout-not.apple.com',
    'www.yahoo.com',
    'amazon.com.github.io',
    'untrusted.shop.nike.com',
  ])('cannot borrow an identity from %s', (host) => {
    const result = observe('https://' + host + '/checkout', summary + total + buy)
    expect(result?.merchant.id).toBe('unknown')
    expect(result?.hosted).toBeUndefined()
  })
})
