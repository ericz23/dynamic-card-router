// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { inspectPage, isExcluded } from '@router/merchants'
import { FakeClassifier } from '../../packages/merchants/src/fixture-classifier'

const checkout = 'https://www.nike.com/checkout'
const fixture =
  '<h1>Checkout</h1><section><h2>Order summary</h2><p>Order total <strong>$120.00</strong></p><button>Place order</button></section>'
function visit(html = fixture, url = checkout) {
  document.body.innerHTML = html
  return inspectPage(url, document)
}

describe('seller and portal matching', () => {
  it.each([
    ['www.amazon.com', 'amazon', 'online-retail'],
    ['www.target.com', 'target', 'retail'],
    ['walmart.com', 'walmart', 'retail'],
    ['www.apple.com/store', 'apple', 'online-retail'],
    ['secure2.store.apple.com/shop', 'apple', 'online-retail'],
    ['NIKE.com', 'nike', 'online-retail'],
    ['www.doordash.com', 'doordash', 'delivery'],
    ['ubereats.com', 'uber-eats', 'delivery'],
    ['www.instacart.com', 'instacart', 'online-grocery'],
    ['wholefoodsmarket.com', 'whole-foods', 'online-grocery'],
    ['united.com', 'united', 'airfare'],
    ['delta.com', 'delta', 'airfare'],
    ['www.hilton.com', 'hilton', 'hotel'],
    ['www.marriott.com', 'marriott', 'hotel'],
    ['expedia.com', 'expedia', 'travel'],
    ['travel.chase.com', 'chase-travel', 'travel'],
    ['www.spotify.com', 'spotify', 'streaming'],
    ['www.netflix.com', 'netflix', 'streaming'],
  ])('matches %s without triggering on browse', (site, id, category) => {
    expect(visit('<p>New releases</p>', 'https://' + site)).toMatchObject({
      merchant: { id, category },
      checkout: false,
    })
  })

  it('limits Apple Store recognition to shopping paths', () => {
    expect(visit('<p>Support</p>', 'https://www.apple.com/storefront')).toBeNull()
    expect(visit(fixture, 'https://www.apple.com/store/account')).toBeNull()
  })

  it('distinguishes the booking channel from the airline', () => {
    expect(visit(fixture, 'https://www.chasetravel.com/checkout')?.merchant.portal).toBe('chase-travel')
    expect(visit(fixture, 'https://united.com/checkout')?.merchant.portal).toBeUndefined()
  })

  it.each(['amazon.com.example.org', 'pay-amazon.com', 'unknown.nike.com', 'github.com'])(
    'does not trust a lookalike or unrelated host %s',
    (host) => {
      expect(visit('<p>Hello</p>', 'https://' + host)).toBeNull()
      expect(visit(fixture, 'https://' + host + '/checkout')?.merchant.id).toBe('unknown')
    },
  )

  it.each([
    'checkout.stripe.com/c/pay/example',
    'buy.stripe.com/example',
    'www.paypal.com/checkoutnow?token=example',
  ])('leaves seller attribution to the caller for %s', (site) => {
    expect(visit(fixture, 'https://' + site)).toMatchObject({
      hosted: true,
      checkout: true,
      amountCents: 12000,
      merchant: { id: 'unknown' },
    })
  })
})

describe('checkout signals and privacy', () => {
  it.each([
    'https://www.nike.com/sign-in',
    'https://chase.com/checkout',
    'https://www.nike.com/#/orders',
    'https://stripe.com/billing',
    'https://www.paypal.com/myaccount',
    'https://mail.google.com/',
    'https://mychart.example.org/',
    'https://www.amazon.com/gp/order-history',
    'https://nike.com/checkout/thank-you',
    'https://www.nike.com/order_confirmation',
    'https://nike.com/receipt',
    'https://localhost/path',
    'http://127.0.0.1',
    'http://[::1]/',
    'https://router.local',
    'http://demo.lan',
    'chrome://settings/',
    'https://amazon.com@www.nike.com/',
    'file:///checkout',
    'not a URL',
  ])('does not read a document for excluded route %s', (url) => {
    expect(isExcluded(url)).toBe(true)
    const forbidden = new Proxy({} as Document, {
      get() {
        throw Error('read blocked document')
      },
    })
    expect(inspectPage(url, forbidden)).toBeNull()
  })

  it('returns no raw URL, query, fragment, HTML, form data or product details', () => {
    const result = visit(fixture + '<input value="SECRET"><p>SECRET</p>', checkout + '?id=SECRET#SECRET')
    expect(JSON.stringify(result)).not.toContain('SECRET')
    expect(result).toMatchObject({ checkout: true, amountCents: 12000, currency: 'USD' })
  })

  it('suppresses authentication on a hosted page even if the path is unchanged', () => {
    const provider = 'https://www.paypal.com/checkoutnow'
    expect(visit(fixture + '<input type="password">', provider)).toBeNull()
    expect(visit(fixture + '<input autocomplete="one-time-code">', provider)).toBeNull()
    expect(visit(fixture + '<input type="password" hidden>', provider)?.hosted).toBe(true)
  })

  it('ignores hidden, struck through, editable and payment frame totals', () => {
    const html =
      '<p hidden>Order total $1</p><p style="display:none">Total $2</p>' +
      '<s>Grand total $3</s><div contenteditable>Order total $4</div><p>Total <input value="$5"></p>' +
      '<iframe title="payment"></iframe><button>Place order</button>'
    const result = visit(html)
    expect(result?.checkout).toBe(true)
    expect(result?.amountCents).toBeUndefined()
  })

  it('requires visible evidence and two signals on an unknown store', () => {
    const store = 'https://new-store.test/checkout'
    expect(visit('', checkout)?.checkout).toBe(false)
    expect(visit('<button>Place order</button>', store)).toBeNull()
    expect(visit('<h2>Order summary</h2><p>Subtotal $4</p>', store)?.checkout).toBe(false)
    expect(visit('<button>Add to bag</button>', store)?.checkout).toBe(false)
    expect(visit(fixture, store)).toMatchObject({ checkout: true, amountCents: 12000 })
  })

  it('re-evaluates on SPA navigation and price changes without keeping a prior total', () => {
    expect(visit(fixture, 'https://www.amazon.com/checkout')?.amountCents).toBe(12000)
    document.querySelector('strong')!.textContent = '$300.00'
    expect(inspectPage(checkout, document)?.amountCents).toBe(30000)
    expect(inspectPage(checkout + '/confirmation', document)).toBeNull()
  })
})

describe('total extraction', () => {
  it.each([
    ['<p>Grand total: USD 1,040.25</p>', 104025],
    ['<dl><dt>Total due today</dt><dd>$97.5</dd></dl>', 9750],
    ['<p>Order total 1.020,64 USD</p>', 102064],
    ['<p>Total $0.01</p>', 1],
    ['<p>Total $0</p>', 0],
    ['<div data-testid="grand-total">$20.50</div>', 2050],
    ['<div><span>Total:</span><strong>$1,234.56</strong></div>', 123456],
    ['<p>Total <del>$22</del><b>$19</b></p>', 1900],
  ] as const)('parses %s', (markup, cents) => {
    expect(visit(markup)).toMatchObject({ checkout: true, amountCents: cents, currency: 'USD' })
  })

  it.each([
    '<p>Subtotal $5</p><p>Shipping $3</p><p>Tax $5</p>',
    '<p>Total $30/month</p>',
    '<p>Total 500</p>',
    '<p>Total -$22</p>',
    '<p>Total $100.1234</p>',
    '<p>Total $9.12.34</p>',
    '<p>Total $1,00,034</p>',
    '<p>Total $1</p><p>Grand total $2</p>',
    '<p>Grand total $1</p><p>Total €1</p>',
    '<p>Total <strong>$5</strong> <strong>$8</strong></p>',
  ])('defers to manual entry for %s', (markup) => {
    expect(visit('<h2>Order summary</h2>' + markup)?.amountCents).toBeUndefined()
  })

  it.each([
    ['€1,25', 'EUR'],
    ['£2.35', 'GBP'],
    ['$18.24 CAD', 'CAD'],
    ['CA$18', 'CAD'],
  ])('retains %s without converting to USD', (amount, currency) => {
    const result = visit('<p>Grand total ' + amount + '</p>')
    expect(result?.currency).toBe(currency)
    expect(result?.amountCents).toBeUndefined()
  })
})

describe('fixture-only background classifier', () => {
  it('reports configured results asynchronously without guessing for unrelated hosts', async () => {
    const fake = new FakeClassifier(new Map([['ticket-shop.test', 'entertainment']]))
    await expect(fake.classify('Ticket-Shop.test')).resolves.toBe('entertainment')
    await expect(fake.classify('other.ticket-shop.test')).resolves.toBe('unknown')
  })

  it('can fail without breaking the local checkout observation', async () => {
    const page = visit(fixture, 'https://shop.test/checkout')
    const fake = new FakeClassifier(new Map(), false)
    await expect(fake.classify('shop.test')).rejects.toThrow('Classifier unavailable')
    expect(page).toMatchObject({
      checkout: true,
      merchant: { confidence: 'unknown' },
      amountCents: 12000,
    })
  })
})
