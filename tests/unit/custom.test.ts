import { describe, expect, it } from 'vitest'
import type { RankInput } from '@router/contracts'
import { rank } from '@router/router'
import {
  customCardSchema,
  isCustomCard,
  makeCustomCard,
  updateCustom,
  type CustomDraft,
} from '../../apps/extension/lib/custom'
import { emptyProfile } from '../../apps/extension/lib/state'

const draft: CustomDraft = {
  name: 'Weekend card',
  alias: '',
  network: 'Visa',
  unit: 'points',
  base: 1,
  feePct: 2.75,
  cpp: 1.5,
  cashCpp: 0.5,
  rates: [{ category: 'grocery', rate: 3 }],
}

describe('custom reward definitions', () => {
  it('routes custom rates, redemptions and foreign fees through the regular engine', () => {
    const card = makeCustomCard(draft)
    expect(isCustomCard(card)).toBe(true)
    expect(card).toMatchObject({ alias: 'WC', program: 'Weekend card · points' })
    const input: RankInput = {
      asOf: card.verified + 'T12:00:00Z',
      purchase: {
        merchant: 'shop',
        country: 'US',
        category: 'grocery',
        method: 'direct',
        currency: 'USD',
        confidence: 'high',
        amountCents: 10_000,
      },
      cards: [card],
      wallet: [{ id: 'a', cardId: card.id }],
      preferences: { mode: 'value' },
    }
    expect(rank(input).winner).toMatchObject({ units: 300, netCents: 450 })
    expect(rank({ ...input, preferences: { mode: 'cash' } }).winner?.netCents).toBe(150)
    const purchase = { ...input.purchase, category: 'other' as const, country: 'FR' }
    expect(rank({ ...input, purchase }).winner).toMatchObject({
      units: 100,
      feeCents: 275,
      netCents: -125,
    })
  })

  it('normalizes cash to cents and supports a flat rate without overrides', () => {
    const card = makeCustomCard({ ...draft, unit: 'cash', rates: [], alias: 'co' })
    expect(card).toMatchObject({ cpp: 1, cashCpp: 1, alias: 'CO', program: 'Cash', rules: [] })
    expect(customCardSchema.safeParse({ ...card, cpp: 2 }).success).toBe(false)
  })

  it('rejects sensitive-looking labels and invalid rates', () => {
    for (const name of ['', 'Card 0000 0000 0000', 'Card ００００', 'CVV 123', 'Test@me.com']) {
      expect(() => makeCustomCard({ ...draft, name })).toThrow()
    }
    for (const patch of [
      { alias: '1234' },
      { base: NaN },
      { base: 1.12345 },
      { feePct: -1 },
      { feePct: 1.234 },
      { cpp: 0 },
      { cashCpp: Infinity },
      { rates: [...draft.rates, ...draft.rates] },
    ]) {
      expect(() => makeCustomCard({ ...draft, ...patch })).toThrow()
    }
  })

  it('revalidates persisted cards and refuses external links, unsupported metadata and ID spoofing', () => {
    const card = makeCustomCard(draft)
    const [rule] = card.rules
    const valid = (patch: object) => customCardSchema.safeParse({ ...card, ...patch }).success
    expect(valid({})).toBe(true)
    for (const patch of [
      { source: 'https://example.com/' },
      { id: 'sapphire-reserve' },
      { issuer: 'Chase' },
      { notes: 'Test' },
      { program: 'Other' },
      { rules: [{ ...rule, portal: 'test' }] },
      { rules: [{ ...rule, label: 'Other' }] },
      { rules: [rule, rule] },
    ])
      expect(valid(patch)).toBe(false)
  })

  it('preserves wallet account identity on edit and removes data tied to a deleted card', () => {
    const card = makeCustomCard(draft)
    const base = emptyProfile()
    const added = { ...base, ...updateCustom(base, undefined, card) }
    const [account] = added.wallet
    expect(added.custom).toEqual([card])
    expect(base.wallet).toEqual([])
    expect(() => updateCustom(added, undefined, makeCustomCard(draft))).toThrow(/different name/)
    added.prefs = { mode: 'preferred', preferred: card.program, values: { [card.program]: 2, Other: 1 } }
    added.stamps[account.id] = { activation: '2026Q1' }
    const renamed = makeCustomCard({ ...draft, name: 'Work card' }, card)
    const edited = { ...added, ...updateCustom(added, card, renamed) }
    expect(renamed.id).toBe(card.id)
    expect(edited.wallet).toEqual([account])
    expect(edited.prefs).toEqual({ mode: 'preferred', preferred: renamed.program, values: { Other: 1 } })
    expect(updateCustom(edited, renamed)).toEqual({
      wallet: [],
      stamps: {},
      custom: [],
      prefs: { mode: 'value', values: { Other: 1 } },
    })
  })
})
