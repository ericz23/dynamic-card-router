// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { inspectPage } from '@router/merchants'

const checkout = 'https://www.target.com/checkout'
const unknown = 'https://checkout.unknown.test/purchase'
const actionable = '<h2>Order summary</h2><button>Place order</button>'
const frame = '<iframe title="Secure card payment" sandbox></iframe>'
function inspect(html: string, url = checkout) {
  document.body.innerHTML = html
  return inspectPage(url, document)
}

describe('visible final amounts and international checkouts', () => {
  it.each([
    ['<p>Total a pagar: US $ 1.234,56</p>', 123456],
    ['<p>Montant total : 2\u202f501,99 US$</p>', 250199],
    ['<p>Gesamtsumme: 1 234.50 USD</p>', 123450],
    ['<p>注文内容</p><p>合計：USD 123,90</p>', 12390],
    ['<p>订单总额：$8.50</p>', 850],
    ['<table><tbody><tr><th>Amount due</th><td>$3,001.00</td></tr></tbody></table>', 300100],
    ['<div><span>Total due</span><span>$</span><strong>78.90</strong></div>', 7890],
    ['<p>Total <strong>$1,<span>261.</span>82</strong></p>', 126182],
    ['<s>Order total $40</s><p>Tip $3.30</p><p>Grand total $32.00</p>', 3200],
    ['<p>Total <span style="text-decoration:line-through">$80.00</span> $60.00</p>', 6000],
    ['<p>Total $36.01</p><p data-order-total>$36.01</p>', 3601],
    ['<b data-testid="order-total">USD $13.25</b>', 1325],
    [
      '<p>Subtotal $32.00</p><p>Tax $2</p><p>Shipping $3</p><p>Discount −$5</p><p>Order total $32</p>',
      3200,
    ],
    ['<p hidden>Grand total $120.00</p><p>Grand total $120.01</p>', 12001],
  ] as const)('reads %s', (markup, amountCents) => {
    const result = inspect(markup)
    expect(result).toMatchObject({ checkout: true, currency: 'USD', amountCents })
    expect(result?.foreignMinor).toBeUndefined()
  })

  it.each([
    ['€1.234,56', 'EUR', 123456],
    ['2 001,89 €', 'EUR', 200189],
    ['£2,009.00', 'GBP', 200900],
    ['€ 0,01 EUR', 'EUR', 1],
    ['CA$12.99', 'CAD', 1299],
    ['$19.50 CAD', 'CAD', 1950],
    ['CHF 12’345.50', 'CHF', 1234550],
    ['₡ 12 345,00', 'CRC', 1234500],
    ['JPY 15,400', 'JPY', 15400],
    ['₩3,400', 'KRW', 3400],
    ['KWD 44.567', 'KWD', 44567],
    ['A$30', 'AUD', 3000],
    ['₱4.50', 'PHP', 450],
    ['MXN $55', 'MXN', 5500],
    ['NT$3,601.20', 'TWD', 360120],
  ] as const)('keeps %s separate from USD cents', (price, currency, foreignMinor) => {
    const result = inspect('<p>Total ' + price + '</p>')
    expect(result).toMatchObject({ checkout: true, currency, foreignMinor })
    expect(result?.amountCents).toBeUndefined()
  })

  it('reads a currency code split from the final amount', () => {
    const result = inspect(
      '<div><span>Order total</span><span>$</span><span>19.99</span><span>CAD</span></div>',
    )
    expect(result).toMatchObject({ checkout: true, currency: 'CAD', foreignMinor: 1999 })
  })

  it('does not read editable text, even inside a checkout summary', () => {
    document.body.innerHTML = actionable + '<div contenteditable><p>Total $66.00</p></div>'
    Object.defineProperty(document.querySelector('p')!.firstChild!, 'nodeValue', {
      get() {
        throw Error('Never inspect editable text')
      },
    })
    expect(inspectPage(checkout, document)?.amountCents).toBeUndefined()
  })

  it.each([
    'Total $1,123,12',
    'Total $25.5.1',
    'Total $-3',
    'Total $24 EUR',
    'Total USD 123 CAD',
    'Total £10 GBP USD',
    'Grand total JPY 1.99',
    'Total $123.45 installments',
    'Total $9 /month',
    'Total $2 x 4',
    'Total $1.01 USD, excluding tax',
    'Estimated shipping $4.80',
    'Total savings $54.23',
    'Subtotal $8.00',
    'Credit limit $1,000',
    'Total $10000000000.01',
    'Total $5.00 – $10.00',
  ])('leaves %s for manual correction', (value) => {
    const result = inspect(actionable + '<p>' + value + '</p>')
    expect(result?.amountCents).toBeUndefined()
    expect(result?.foreignMinor).toBeUndefined()
    expect(result?.currency).toBeUndefined()
  })

  it.each([
    '<style>.old { text-decoration: line-through }</style><div class="old"><p>Order total $42.00</p></div>',
    '<span>Total</span><span>$10</span><span>$21</span>',
    '<span>Total</span><span>$</span><span>10</span><span>/mo</span>',
    '<p data-order-total>$4.00</p><span>per month</span>',
    '<p>Order total €15</p><p>Order total €16</p>',
    '<p data-order-total>CAD 12.00</p><p>Total $14</p>',
    '<p data-testid="order-total">$2.00</p><div>Total $3</div>',
    '<div><span>Total</span><span>$4</span><span>/month</span></div>',
    '<span contenteditable="true">Total $66</span>',
    '<textarea>Total $77</textarea><div role="textbox">Total $88</div>',
    '<div aria-hidden="true"><p>Total $8</p></div><div inert><p>Total $7</p></div>',
    '<script type="application/json">{"total":"$5"}</script>',
  ])('rejects ambiguous or excluded DOM evidence %s', (markup) => {
    const result = inspect(actionable + markup)
    expect(result).toMatchObject({ checkout: true })
    expect(result?.currency).toBeUndefined()
  })
})

describe('checkout evidence on live DOM changes', () => {
  it.each([
    ['Resumen del pedido', 'Pagar ahora'],
    ['Récapitulatif de la commande', 'Payer maintenant'],
    ['Bestellübersicht', 'Jetzt bezahlen'],
    ['注文内容', '注文を確定する'],
    ['订单摘要', '确认支付'],
  ])('accepts %s with a visible action', (heading, action) => {
    const html = '<h2>' + heading + '</h2><button>' + action + '</button>'
    expect(inspect(html, unknown)?.checkout).toBe(true)
  })
  it.each([
    '<h2>Order summary</h2><p>Subtotal $100</p><button>Go to checkout</button>',
    '<h1>Product</h1><p>Only $20</p><button>Buy now</button>',
    '<p>Order total $25</p><button>Add to cart</button>',
    '<button>Apple Pay</button><p>Order total $21</p>',
    '<h1>Offers</h1><iframe title="product video"></iframe>',
  ])('does not treat a browsing surface as checkout', (markup) => {
    expect(inspect(markup, 'https://www.target.com/products')?.checkout).toBe(false)
    expect(inspect(markup, unknown)?.checkout).not.toBe(true)
  })
  it.each([
    'Order confirmation',
    'Your receipt',
    'Thank you!',
    'Your order has been placed',
    'Sign in',
    'My account',
    'Order details',
    'Payment successful',
    'Thanks for your order!',
    'Order history',
    'Iniciar sesión',
    'Pedido confirmado',
  ])('clears the recommendation on an in-place %s page', (heading) => {
    expect(inspect(actionable)).toMatchObject({ checkout: true })
    document.body.prepend(Object.assign(document.createElement('h1'), { innerText: heading }))
    expect(inspectPage(checkout, document)).toBeNull()
  })
  it('observes a payment frame from its outer metadata only', () => {
    document.body.innerHTML = frame
    const iframe = document.querySelector('iframe')!
    for (const key of ['contentWindow', 'contentDocument', 'src']) {
      Object.defineProperty(iframe, key, {
        get() {
          throw Error('Never inspect the payment frame')
        },
      })
    }
    const result = inspectPage(checkout, document)
    expect(result).toMatchObject({ checkout: true, merchant: { id: 'target' } })
    expect(result?.amountCents).toBeUndefined()
    expect(inspectPage(unknown, document)?.checkout).toBe(false)
    document.body.insertAdjacentHTML('beforeend', '<h2>Payment details</h2>')
    expect(inspectPage(unknown, document)).toMatchObject({ checkout: true })
    document.body.insertAdjacentHTML('beforeend', '<p>Total $1.01</p>')
    expect(inspectPage(unknown, document)?.amountCents).toBe(101)
  })
  it('keeps a badge for a known shop even when the frame has no usable metadata', () => {
    const result = inspect('<iframe sandbox></iframe>')
    expect(result).toMatchObject({ merchant: { id: 'target' }, checkout: false })
    expect(result?.amountCents).toBeUndefined()
  })
  it('drops stale amounts through a currency change and a cart rerender', () => {
    expect(inspect('<p>Total CAD 12.31</p>' + actionable)?.foreignMinor).toBe(1231)
    const row = document.querySelector('p')!
    row.textContent = 'Total CA$16.89'
    expect(inspectPage(checkout, document)?.foreignMinor).toBe(1689)
    row.textContent = 'Total USD 13.99'
    expect(inspectPage(checkout, document)).toMatchObject({ currency: 'USD', amountCents: 1399 })
    row.remove()
    expect(inspectPage(checkout, document)?.currency).toBeUndefined()
  })
  it.each([
    'https://checkout.stripe.com/c/pay/x',
    'https://www.paypal.com/checkoutnow',
    'https://shop.app/pay/x',
  ])('identifies only the host on an isolated redirect to %s', (url) => {
    expect(inspect(frame, url)).toMatchObject({
      merchant: { id: 'unknown' },
      hosted: true,
      checkout: true,
    })
  })
})
