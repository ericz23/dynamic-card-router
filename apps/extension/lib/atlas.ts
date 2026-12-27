import type { Card, Category, Purchase } from '@router/contracts'
import { cardsForPurchase } from './scoring'
import { rank } from '@router/router'
import { pct, type Profile } from './state'

// Specific examples keep merchant and channel restrictions in the comparison.
// An in-store supermarket is intentionally different from ordering groceries online.
export const atlasColumns = [
  { id: 'airfare', label: 'Direct flights', merchant: 'delta', hint: 'Delta Air Lines booked directly' },
  { id: 'dining', label: 'Dining', merchant: 'chipotle', hint: 'Dining at Chipotle' },
  { id: 'grocery', label: 'US supermarkets', merchant: 'kroger', hint: 'Kroger in store' },
  { id: 'streaming', label: 'Select streaming', merchant: 'netflix', hint: 'Netflix billed directly' },
  { id: 'hotel', label: 'Direct hotels', merchant: 'hilton', hint: 'Hilton booked directly' },
  { id: 'gas', label: 'Gas', merchant: 'shell', hint: 'Fuel at a Shell station' },
  { id: 'drugstore', label: 'Drugstores', merchant: 'cvs', hint: 'Shopping at CVS' },
  { id: 'transit', label: 'Local transit', merchant: 'uber', hint: 'An Uber ride' },
  { id: 'online-retail', label: 'Online retail', merchant: 'nike', hint: 'Goods ordered from Nike.com' },
  { id: 'delivery', label: 'Food delivery', merchant: 'doordash', hint: 'A DoorDash restaurant order' },
  { id: 'other', label: 'Other', merchant: 'independent', hint: 'An uncategorized purchase' },
] as const satisfies readonly { id: Category; label: string; merchant: string; hint: string }[]

export type AtlasId = (typeof atlasColumns)[number]['id']
export type AtlasMode = 'rate' | 'value'
export type AtlasCell = { text: string; best: boolean; detail: string; warnings: string[] }
export const defaultColumns: AtlasId[] = ['airfare', 'dining', 'grocery', 'streaming']

export function savedColumns(raw: unknown): AtlasId[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 4) return [...defaultColumns]
  const columns = [...new Set(raw)]
  return columns.length === raw.length && columns.every((id) => atlasColumns.some((c) => c.id === id))
    ? columns
    : [...defaultColumns]
}

export function defaultAtlasMode(profile: Profile, catalog: Card[]): AtlasMode {
  const active = new Set(profile.wallet.filter((a) => !a.disabled).map((a) => a.cardId))
  const cards = catalog.filter((c) => active.has(c.id))
  return cards.some((c) => c.unit === 'cash') && cards.some((c) => c.unit !== 'cash') ? 'value' : 'rate'
}

/** Compare independent examples with the current wallet and its full catalog, including custom cards. */
export function compareColumn(
  profile: Profile,
  catalog: Card[],
  id: AtlasId,
  mode: AtlasMode,
  now = new Date(),
): Map<string, AtlasCell> {
  const { merchant, hint } = atlasColumns.find((column) => column.id === id)!
  // Saved column IDs stay stable while these examples use the checkout taxonomy.
  const purchase: Purchase = {
    merchant,
    category: id === 'online-retail' ? 'retail' : id === 'transit' ? 'rideshare' : id,
    online: id === 'online-retail' ? true : id === 'grocery' ? false : undefined,
    country: 'US',
    currency: 'USD',
    method: 'direct',
    confidence: 'high',
    amountCents: 10_000,
  }
  const { ranked, winner } = rank({
    cards: cardsForPurchase(catalog, purchase),
    wallet: profile.wallet,
    preferences: { mode: 'value', values: profile.prefs.values },
    asOf: now.toISOString(),
    purchase,
  })
  // Raw multipliers count points or miles per dollar. A cash percentage is a separate scale.
  const highest = { cash: 0, multiplier: 0 }
  for (const q of ranked) {
    const scale = q.unit === 'cash' ? 'cash' : 'multiplier'
    highest[scale] = Math.max(highest[scale], q.rate)
  }
  const cells = new Map<string, AtlasCell>()
  for (const q of ranked) {
    const cash = q.unit === 'cash'
    const value = pct(q.netPct)
    const details = ['$100 US purchase', hint, ...q.reasons]
    if (!cash) details.push(q.program + ' at ' + q.cpp + '¢ each', value + ' estimated value')
    const best =
      mode === 'value'
        ? q.accountId === winner?.accountId || !!q.tied
        : q.rate === highest[cash ? 'cash' : 'multiplier']
    cells.set(q.accountId, {
      text: mode === 'value' ? value : Number(q.rate.toFixed(4)) + (cash ? '%' : '×'),
      best: q.rate > 0 && best,
      detail: details.join(' · '),
      warnings: q.warnings,
    })
  }
  return cells
}
