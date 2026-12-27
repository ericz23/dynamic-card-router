import { describe, expect, it } from 'vitest'
import { merchantDirectory } from '@router/merchants'
import { findMerchant } from '../../apps/extension/lib/simulatorMerchants'

describe('local merchant search', () => {
  it('resolves every checkout name, ID and storefront, including aliases and streaming services', () => {
    for (const { merchant, addresses } of merchantDirectory()) {
      for (const text of [merchant.name, merchant.id, ...addresses]) {
        expect(findMerchant(text).merchant, text).toEqual(merchant)
      }
    }
  })

  it('matches normalized names without conflating similarly named merchants', () => {
    expect(findMerchant(' DELTA Airlines ').merchant?.id).toBe('delta')
    expect(findMerchant("McDonald's").merchant?.id).toBe('mcdonalds')
    expect(findMerchant('Disney+').merchant?.id).toBe('disney-plus')
    expect(findMerchant('Disney').merchant?.id).toBe('disney')
    expect(findMerchant('uber eats').merchant?.id).toBe('uber-eats')
    const { merchant, suggestions } = findMerchant('Uber')
    expect(merchant?.id).toBe('uber')
    expect(suggestions.map((s) => s.merchant.id)).toEqual(['uber', 'uber-eats'])
  })

  it('suggests partial matches without assigning their rewards', () => {
    expect(findMerchant('   ').suggestions).toHaveLength(0)
    const { suggestions, merchant } = findMerchant('delt')
    expect(merchant).toBeUndefined()
    expect(suggestions[0].address).toBe('delta.com')
    const common = findMerchant('a').suggestions
    expect(common).toHaveLength(6)
    expect(new Set(common.map((s) => s.merchant.id)).size).toBe(6)
    for (const query of ['apple.com', 'apple.com/sh', 'gp/video', 'primev', 'bookINg.united']) {
      const result = findMerchant(query)
      expect(result.merchant).toBeUndefined()
      expect(result.suggestions.length).toBeGreaterThan(0)
      for (const item of result.suggestions) {
        expect(findMerchant(item.address).merchant).toEqual(item.merchant)
      }
    }
  })

  it('uses checkout path refinements and returns only a host for unknown sites', () => {
    const result = findMerchant('HTTPS://TRAVEL.CHASE.COM/hotels/SECRET?ref=SECRET#SECRET')
    expect(result.merchant).toMatchObject({ portal: 'chase-travel', category: 'hotel' })
    expect(JSON.stringify(result).toLowerCase()).not.toContain('secret')
    expect(findMerchant('amazon.com/gp/video/detail').merchant?.id).toBe('prime-video')
    const other = findMerchant('www.Example.org/checkouts/SECRET?ref=delta.com')
    expect(other.host).toBe('www.example.org')
    expect(other.merchant).toBeUndefined()
    expect(other.suggestions).toHaveLength(0)
  })

  it('keeps checkout exclusions, hosted pages and lookalikes out of exact matches', () => {
    for (const input of ['delta.com.evil.org', 'unknown.nike.com', 'pay-amazon.com', 'apple.com']) {
      expect(findMerchant(input).merchant).toBeUndefined()
    }
    for (const input of [
      'delta.com/profile', 'chase.com', 'checkout.stripe.com/pay', 'https://secret@delta.com',
      'file:///delta.com', 'www.paypal.com/checkoutnow?token=secret',
    ]) {
      const result = findMerchant(input)
      expect(result.merchant, input).toBeUndefined()
      expect(result.host, input).toBeUndefined()
      expect(JSON.stringify(result)).not.toContain('secret')
    }
  })
})
