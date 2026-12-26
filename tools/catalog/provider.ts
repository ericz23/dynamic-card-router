import { z } from 'zod'
import worksheet from '../../data/coverage.json'
import reviewed from '../../data/opencard-v0.4.5.json'

const rate = z.number().min(0).max(100)
const offer = z.object({
  id: z.string(),
  name: z.string().min(1),
  issuer: z.string().min(1),
  network: z.string(),
  country: z.literal('us'),
  segment: z.literal('personal'),
  status: z.enum(['active', 'discontinued']),
  type: z.enum(['credit', 'charge']),
  official_url: z.url({ protocol: /^https$/ }),
  last_verified: z.iso.date(),
  fx_fee: z.object({ percent: rate.nullable() }),
  rewards: z.object({
    rate_type: z.enum(['cashback_percent', 'points_multiplier', 'miles_multiplier']),
    base_rate: z.object({ points_per_dollar: rate }),
    categories: z.array(
      z.object({
        label: z.string().min(1),
        points_per_dollar: rate,
        cap: z
          .object({
            amount: z.int().positive(),
            currency: z.literal('USD'),
            period: z.enum([
              'calendar_year',
              'quarter',
              'billing_cycle',
              'account_year',
              'account_anniversary_year',
              'year',
            ]),
          })
          .nullable(),
      }),
    ),
  }),
})

type Row = (typeof reviewed)[number]
export type Extract = Omit<Row, 'tiers' | 'fee'> & {
  fee: number | null
  tiers: Array<Row['tiers'][number]>
}
export const ids = worksheet.products.map((product) => product.id)

// Normalize the selected variants only. An unreadable field is a review
// event. It must not turn into zero fees, a different currency or no cap.
export function project(raw: unknown): Extract[] {
  if (!Array.isArray(raw)) throw new Error('Expected the OpenCard cards-all.json array')
  return ids.map((id) => {
    const matches = raw.filter((row) => row?.id === id)
    if (matches.length !== 1) throw new Error('Missing or duplicate product ' + id)
    const result = offer.safeParse(matches[0])
    if (!result.success) throw new Error(id + ': ' + result.error.message)
    const card = result.data
    const pinned = reviewed.find((product) => product.id === id)
    if (
      !pinned ||
      (card.status !== 'active' && id !== 'us-citi-custom-cash') ||
      (card.fx_fee.percent === null && pinned.fee !== null) ||
      card.network !== pinned.network ||
      card.rewards.rate_type !== pinned.unit ||
      card.issuer !== pinned.issuer ||
      new URL(card.official_url).hostname !== new URL(pinned.source).hostname
    ) {
      throw new Error('Product identity, rate units or issuer host changed for ' + id)
    }
    return {
      id,
      name: card.name,
      issuer: card.issuer,
      network: card.network,
      source: card.official_url,
      checked: card.last_verified,
      fee: card.fx_fee.percent,
      unit: card.rewards.rate_type,
      base: card.rewards.base_rate.points_per_dollar,
      tiers: card.rewards.categories.map((t) => ({
        label: t.label,
        rate: t.points_per_dollar,
        cap: t.cap,
      })),
    }
  })
}

export function changes(candidate: Extract[]) {
  return candidate.flatMap((record) => {
    const before = reviewed.find((r) => r.id === record.id)
    if (!before) throw new Error('Unreviewed product ' + record.id)
    const fields = Object.keys(record) as (keyof Extract)[]
    const changed = fields.filter(
      (field) => JSON.stringify(before[field]) !== JSON.stringify(record[field]),
    )
    return changed.length ? [record.id + ' · ' + changed.join(', ')] : []
  })
}
