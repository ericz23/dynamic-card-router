import { expect, it } from 'vitest'
import { currentProfile, emptyProfile, periodKey, toCents } from '../../apps/extension/lib/state'
import { demoCards } from '@router/router'
it('invalidates quarterly state in the issuer time zone, leaving the saved original unchanged', () => {
  const p = emptyProfile()
  p.wallet = [{ id: 'a', cardId: 'flex', activated: true, remaining: { flex: 1234 } }]
  p.stamps = { a: { activation: '2026Q4', flex: '2026Q4' } }
  const before = new Date('2027-01-01T04:59:59Z')
  const after = new Date('2027-01-01T05:00:00Z')
  expect(periodKey(before, 'quarter')).toBe('2026Q4')
  expect(currentProfile(p, demoCards, after).wallet[0].remaining?.flex).toBeUndefined()
  expect(currentProfile(p, demoCards, after).wallet[0].activated).toBeUndefined()
  expect(currentProfile(p, demoCards, before).wallet[0].remaining?.flex).toBe(1234)
})
it('accepts dollars with at most two decimal places', () => {
  expect(toCents('19.99')).toBe(1999)
  for (const v of ['1e3', '-$4.33', '1.999', '0x20', '']) expect(toCents(v)).toBeUndefined()
})
