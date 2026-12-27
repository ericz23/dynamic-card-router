import { describe, expect, it } from 'vitest'
import { cards } from '@router/catalog'
import {
  compareColumn,
  defaultAtlasMode,
  defaultColumns,
  savedColumns,
} from '../../apps/extension/lib/atlas'
import { makeCustomCard } from '../../apps/extension/lib/custom'
import { catalogFor, emptyProfile } from '../../apps/extension/lib/state'

const today = new Date('2026-12-26T17:00:00Z')

function wallet(...aliases: string[]) {
  const profile = emptyProfile()
  profile.wallet = aliases.map((id) => ({ id, cardId: cards.find((c) => c.alias === id)!.id }))
  return profile
}

describe('Atlas wallet comparisons', () => {
  it('accepts one to four unique known columns and preserves the chosen order', () => {
    expect(savedColumns(['gas'])).toEqual(['gas'])
    expect(savedColumns(['other', 'hotel', 'dining'])).toEqual(['other', 'hotel', 'dining'])
    for (const raw of [null, 'gas', [], ['unknown'], ['gas', 'gas'], [...defaultColumns, 'gas']]) {
      expect(savedColumns(raw)).toEqual(defaultColumns)
    }
  })

  it('compares direct flights, restaurants, in-store groceries and a qualifying streaming service', () => {
    const profile = wallet('CSR', 'GOLD', 'CSP')
    expect(defaultAtlasMode(profile, cards)).toBe('rate')
    const columns = defaultColumns.map((id) => compareColumn(profile, cards, id, 'rate', today))
    const row = (id: string) => columns.map((cells) => cells.get(id)!.text)
    expect(row('CSR')).toEqual(['4×', '3×', '1×', '1×'])
    expect(row('GOLD')).toEqual(['3×', '4×', '4×', '1×'])
    expect(row('CSP')).toEqual(['2×', '3×', '1×', '3×'])
    expect(columns.map((cells) => [...cells.keys()].filter((key) => cells.get(key)!.best))).toEqual([
      ['CSR'],
      ['GOLD'],
      ['GOLD'],
      ['CSP'],
    ])
    expect(columns[0].get('CSR')!.warnings.join(' ')).toContain('travel credit')
    expect(columns[1].get('GOLD')!.warnings.join(' ')).toContain('cap')
    expect(columns[3].get('CSP')!.detail).toContain('Netflix')
  })

  it('uses saved point values for comparison independently of the checkout preference', () => {
    const profile = wallet('CSR', 'GOLD', 'CSP')
    profile.prefs = {
      mode: 'preferred',
      preferred: 'Membership Rewards',
      values: { 'Ultimate Rewards': 2 },
    }
    const cells = compareColumn(profile, cards, 'dining', 'value', today)
    expect(cells.get('CSR')).toMatchObject({ text: '6%', best: true })
    expect(cells.get('CSP')).toMatchObject({ text: '6%', best: true })
    expect(cells.get('GOLD')).toMatchObject({ text: '4%', best: false })
    expect(compareColumn(profile, cards, 'dining', 'rate', today).get('GOLD')!.best).toBe(true)
  })

  it('defaults to value for mixed wallets and highlights cash separately in rate mode', () => {
    const profile = wallet('WF', 'BCP', 'GOLD', 'VX')
    expect(defaultAtlasMode(profile, cards)).toBe('value')
    const rates = compareColumn(profile, cards, 'grocery', 'rate', today)
    expect(rates.get('WF')).toMatchObject({ text: '2%', best: false })
    expect(rates.get('BCP')).toMatchObject({ text: '6%', best: true })
    expect(rates.get('GOLD')).toMatchObject({ text: '4×', best: true })
    expect(rates.get('VX')).toMatchObject({ text: '2×', best: false })
    const values = compareColumn(profile, cards, 'grocery', 'value', today)
    expect(values.get('GOLD')!.best).toBe(false)
    expect(values.get('BCP')!.best).toBe(true)
    for (const account of profile.wallet.slice(2)) account.disabled = true
    expect(defaultAtlasMode(profile, cards)).toBe('rate')
    expect(compareColumn(profile, cards, 'other', 'rate', today).size).toBe(2)
  })

  it('blends caps by account, keeps tied leaders and leaves the wallet unchanged', () => {
    const profile = wallet('GOLD', 'CSR', 'CSP')
    profile.wallet[0].remaining = { dining: 5000 }
    profile.wallet.push({ ...profile.wallet[0], id: 'second', remaining: { dining: 0 } })
    const before = structuredClone(profile)
    const cells = compareColumn(profile, cards, 'dining', 'rate', today)
    expect(cells.get('GOLD')).toMatchObject({ text: '2.5×', best: false })
    expect(cells.get('second')).toMatchObject({ text: '1×', best: false })
    expect(cells.get('CSR')!.best).toBe(true)
    expect(cells.get('CSP')!.best).toBe(true)
    expect(profile).toEqual(before)
  })

  it('applies issuer dates, activation and merchant restrictions to each example', () => {
    const profile = wallet('FLEX', 'DLPT', 'UAEX')
    const flights = compareColumn(profile, cards, 'airfare', 'rate', today)
    expect(flights.get('DLPT')!.text).toBe('3×')
    expect(flights.get('UAEX')!.text).toBe('1×')
    const streaming = (date: Date) => compareColumn(profile, cards, 'streaming', 'rate', date).get('FLEX')
    const january = new Date('2027-01-02T12:00:00Z')
    expect(streaming(january)!.text).toBe('1×')
    profile.wallet[0].activated = true
    expect(streaming(today)!.text).toBe('1×')
    expect(streaming(january)!.text).toBe('5×')
  })

  it('includes custom cards and does not highlight a zero return', () => {
    const profile = wallet()
    const custom = makeCustomCard({
      name: 'My card',
      alias: 'MC',
      unit: 'points',
      network: 'Visa',
      cpp: 1.5,
      cashCpp: 1,
      base: 0,
      feePct: 0,
      rates: [
        { category: 'gas', rate: 2.5 },
        { category: 'online-retail', rate: 5 },
        { category: 'retail', rate: 4 },
        { category: 'rideshare', rate: 3 },
      ],
    })
    profile.custom = [custom]
    profile.wallet.push({ id: 'mine', cardId: custom.id })
    const catalog = catalogFor(profile, cards)
    expect(compareColumn(profile, catalog, 'gas', 'value', today).get('mine')).toMatchObject({
      text: '3.75%',
      best: true,
    })
    expect(compareColumn(profile, catalog, 'online-retail', 'rate', today).get('mine')!.text).toBe('4×')
    expect(compareColumn(profile, catalog, 'transit', 'rate', today).get('mine')!.text).toBe('3×')
    expect(compareColumn(profile, catalog, 'other', 'rate', today).get('mine')!.best).toBe(false)
  })
})
