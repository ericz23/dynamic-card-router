// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import { importDomain, inspectPage } from '@router/merchants'
import { rank } from '@router/router'

function find(path: string) {
  document.body.innerHTML = '<h2>Order summary</h2><p>Total $100.00</p><button>Place order</button>'
  return inspectPage('https://' + path, document)?.merchant
}

describe('service estimates at reviewed merchants', () => {
  it.each([
    ['www.instacart.com/store/costco/checkout', 'instacart', 'wholesale'],
    ['instacart.com/store/cvs-pharmacy/storefront', 'instacart', 'drugstore'],
    ['instacart.com/store/walmart', 'instacart', 'superstore'],
    ['instacart.com/store/petsmart', 'instacart', 'retail'],
    ['instacart.com/store/lowes', 'instacart', 'home-improvement'],
    ['att.com/internet/checkout', 'att', 'internet'],
    ['verizon.com/home/fios-tv', 'verizon', 'cable'],
    ['t-mobile.com/home-internet/', 't-mobile', 'internet'],
    ['spectrum.com/mobile', 'spectrum', 'phone'],
    ['www.xfinity.com/mobile/checkout', 'xfinity', 'phone'],
    ['disneyworld.disney.go.com/resorts/', 'disney', 'hotel'],
    ['universalorlando.com/web/en/us/things-to-do/dining', 'universal-orlando', 'dining'],
    ['sixflags.com/checkout/dining', 'six-flags', 'dining'],
    ['hilton.com/en/us/dining/checkout', 'hilton', 'dining'],
    ['mgmresorts.com/shows', 'mgm-resorts', 'live-entertainment'],
    ['ikea.com/us/en/restaurant/', 'ikea', 'dining'],
    ['shell.us/ev-charging', 'shell', 'ev-charging'],
    ['mobil.com/convenience-store', 'exxon', 'convenience'],
    ['kroger.com/fuel', 'kroger', 'gas'],
    ['costco.com/gasoline/checkout', 'costco', 'gas'],
    ['budget.com/truck-rentals', 'budget', 'truck-rental'],
    ['britishairways.com/hotels', 'british-airways', 'hotel'],
    ['costcotravel.com/', 'costco-travel', 'travel-agency'],
    ['www.costcotravel.com/Hotels/checkout', 'costco-travel', 'hotel'],
    ['costcotravel.com/Rental-Cars', 'costco-travel', 'car-rental'],
    ['costcotravel.com/Cruises', 'costco-travel', 'cruise'],
  ])('refines %s without claiming a new seller or portal', (url, id, category) => {
    const merchant = find(url)
    expect(merchant).toMatchObject({ id, category, confidence: 'likely' })
    expect(merchant?.portal).toBeUndefined()
  })

  it.each([
    'instacart.com/store/costco-other',
    'instacart.com/store/costco/store/target',
    'instacart.com/store%2Fcostco',
    'instacart.com/store/mystery',
    'instacart.com/checkout?item=costco',
    'verizon.com/internet/tv',
    'verizon.com/search/internet',
    'xfinity.com/mobile#/internet',
    'xfinity.com/#/mobile',
    'costcotravel.com/hotels/rental-cars',
    'costco.com/gasoline-gift-card',
    'costco.com/checkout?service=gas',
    'hilton.com/stays/dining',
    'disneyworld.disney.go.com/hotels/dining',
  ])('keeps the default for ambiguous or unsupported paths at %s', (url) => {
    expect(find(url)).toEqual(find(url.split('/')[0]))
  })

  it('keeps sensitive routes and lookalike hosts outside service detection', () => {
    expect(find('instacart.com/store/costco/account')).toBeUndefined()
    expect(find('att.com/internet/login')).toBeUndefined()
    expect(find('costcotravel.com.example.org/Hotels')?.id).toBe('unknown')
    expect(importDomain('https://www.costcotravel.com/Hotels')).toBeUndefined()
  })

  it.each([
    ['instacart.com/store/costco/checkout', 'COST', 1],
    ['instacart.com/store/petsmart/checkout', 'HHSU', 3],
    ['costco.com/fuel/checkout', 'COST', 5],
    ['costcotravel.com/hotels/checkout', 'CSR', 1],
    ['disneyworld.disney.go.com/hotels/checkout', 'CSR', 1],
    ['hilton.com/dining/checkout', 'CSR', 3],
  ] as const)('respects the issuer’s merchant restrictions at %s', (url, alias, rate) => {
    const merchant = find(url)!
    const card = cards.find((c) => c.alias === alias)!
    const result = rank({
      asOf: '2026-12-27',
      cards: [card],
      preferences: { mode: 'value' },
      wallet: [{ id: 'test', cardId: card.id }],
      purchase: {
        merchant: merchant.id,
        category: merchant.category,
        confidence: merchant.confidence,
        method: 'direct',
        online: true,
      },
    })
    expect(result.winner?.rate).toBe(rate)
  })
})
