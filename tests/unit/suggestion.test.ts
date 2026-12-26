import { describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import type { Purchase } from '@router/contracts'
import { rank } from '@router/router'
import { artwork } from '../../apps/extension/lib/artwork'
import { makeCustomCard } from '../../apps/extension/lib/custom'
import { emptyProfile, type Info } from '../../apps/extension/lib/state'
import { breakdown, suggestion } from '../../apps/extension/lib/suggestion'

function checkout(changes: Partial<Purchase> = {}, products = ['CSP', 'CSR', 'CFU', 'APPL']): Info {
  const profile = emptyProfile()
  profile.wallet = products.map((code, i) => ({
    cardId: cards.find((c) => c.alias === code)!.id,
    id: 'private-id-' + i,
    alias: 'A' + i,
  }))
  const actual: Purchase = {
    merchant: 'expedia',
    method: 'direct',
    category: 'travel',
    confidence: 'likely',
    country: 'US',
    ...changes,
  }
  const result = rank({
    cards,
    wallet: profile.wallet,
    preferences: profile.prefs,
    purchase: actual,
    asOf: '2026-12-26',
  })
  return { actual, profile, result }
}

describe('checkout suggestion', () => {
  it('uses a fixed local asset for each catalog product and never builds a path from a nickname', () => {
    const images = cards.map((card) => artwork(card.id))
    expect(new Set(images).size).toBe(cards.length)
    for (const image of images) expect(image).toMatch(/^cards\/us-[\w-]+\.(png|jpg|webp)$/)
    for (const id of ['custom-test', 'CSP', 'constructor', '../options.html']) expect(artwork(id)).toBeUndefined()
  })

  it('shows the full product and rate, and leaves qualifications for the breakdown', () => {
    const info = checkout()
    const preview = suggestion(info, 'dark')
    expect(preview).toMatchObject({
      title: 'Chase Sapphire Preferred',
      alias: 'A0',
      reward: '2% est. rewards',
      secondary: 'Travel',
    })
    expect(preview?.warning).toBeUndefined()
    expect(JSON.stringify(preview)).not.toMatch(/Merchant coding|Sapphire Reserve|private-id-/)
    expect(breakdown(info)?.notes).toContain('Estimated category · Travel')
    expect(JSON.stringify(breakdown(info))).not.toMatch(/Merchant coding|private-id-|Apple Card/)
  })

  it('uses the ranked amounts and only offers the next two eligible cards', () => {
    const info = checkout({ amountCents: 89856 })
    expect(suggestion(info, 'light')).toMatchObject({
      theme: 'light',
      reward: '$17.97 est. rewards',
      secondary: '2%',
    })
    expect(breakdown(info)?.alternatives).toEqual([
      { title: 'Chase Freedom Unlimited', value: '$13.48' },
      { title: 'Chase Sapphire Reserve', value: '$8.99' },
    ])
  })

  it('never presents a foreign total as dollars and handles single-card wallets', () => {
    const info = checkout({ currency: 'EUR', amountCents: 89856 }, ['CSP'])
    expect(suggestion(info, 'dark')?.reward).toBe('2% est. rewards')
    expect(breakdown(info)?.alternatives).toEqual([])
    expect(breakdown(info)?.calculation.join(' ')).not.toContain('$')
    expect(breakdown(info)?.notes.join(' ')).toContain('USD equivalent')
  })

  it('shows an actionable warning if a foreign fee outweighs the reward', () => {
    const info = checkout({ amountCents: 10000, country: 'FR' }, ['CFU'])
    expect(suggestion(info, 'light')).toMatchObject({
      reward: '-$1.50 est. net',
      warning: 'Fees exceed rewards',
    })
    expect(breakdown(info)?.calculation).toContain('$1.50 rewards − $3.00 in fees')
  })

  it('distinguishes duplicate cards without listing other badges', () => {
    const info = checkout({}, ['CSP', 'CSP'])
    expect(suggestion(info, 'dark')?.title).toBe('Chase Sapphire Preferred · A0')
    expect(breakdown(info)?.alternatives[0].title).toBe('Chase Sapphire Preferred · A1')
  })

  it('keeps the custom card nickname and account IDs out of the checkout page', () => {
    const info = checkout({}, [])
    const custom = makeCustomCard({
      name: 'Private nickname',
      alias: 'MINE',
      unit: 'cash',
      network: 'Visa',
      base: 2,
      cpp: 1,
      cashCpp: 1,
      feePct: 0,
      rates: [],
    })
    info.profile.custom = [custom]
    info.profile.wallet = [{ cardId: custom.id, id: 'private-id', alias: 'MINE' }]
    info.result = rank({
      cards: [custom],
      wallet: info.profile.wallet,
      preferences: info.profile.prefs,
      purchase: info.actual!,
      asOf: '2026-12-26',
    })
    const preview = suggestion(info, 'dark')
    expect(preview?.title).toBe('Custom card · MINE')
    expect(artwork(custom.id)).toBeUndefined()
    expect(JSON.stringify([preview, breakdown(info)])).not.toMatch(/Private nickname|private-id/)
  })

  it('leaves the page alone without an eligible card', () => {
    const info = checkout({}, [])
    expect(suggestion(info, 'dark')).toBeUndefined()
    expect(breakdown(info)).toBeUndefined()
  })
})
