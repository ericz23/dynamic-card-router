import { CategorySchema, type Category } from '@router/contracts'
import { importDomain, merchantCoverage, resolveScan, type Observation } from '@router/merchants'
import { z } from 'zod'
import domains from '../../../data/overture-us.json'
import categories from '../../../data/overture-categories-v2.json'
import policy from '../../../data/overture-policy-v2.json'
import { observation } from './checkout'

const pageScan = observation.extend({ ifMiss: z.enum(['shopping', 'clear']).optional() })

// Review information is added in the worker, never accepted from a page.
// Suggestions stay outside the purchase until the user confirms one.
const reviewSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('mixed'),
    category: CategorySchema,
    services: z.array(z.enum(['gas', 'catering', 'dining'])).optional(),
  }),
  z.strictObject({ kind: z.literal('excursion'), category: z.literal('activities') }),
  z.strictObject({ kind: z.literal('suggestion'), category: CategorySchema }),
  z.strictObject({ kind: z.enum(['supplier', 'specialist', 'ambiguous', 'shared_platform']) }),
])
export type DomainReview = z.infer<typeof reviewSchema> | { kind: 'marketplace' }
type ReviewedObservation = Observation & { review?: DomainReview }
const byDomain: Record<string, unknown> = policy
const curated = new Map<string, DomainReview>()
for (const row of merchantCoverage) {
  if (row.review === 'mixed') curated.set(row.id, { kind: 'mixed', category: row.category })
  if (row.review === 'marketplace') curated.set(row.id, { kind: 'marketplace' })
}

function estimate(review: DomainReview, senderUrl: string, checkout: boolean): Category | undefined {
  if (review.kind === 'excursion') return review.category
  if (review.kind !== 'mixed') return
  if (!checkout || !review.services) return review.category

  // A single explicit service next to a payment route may refine a mixed
  // business. Ignore product slugs, free text, queries and fragments.
  const path = new URL(senderUrl).pathname.toLowerCase()
  const route = path.match(
    /^\/(?:([a-z-]+)\/(?:checkout|pay|payment)|(?:checkout|pay|payment)\/([a-z-]+))\/?$/,
  )
  const token = route?.[1] ?? route?.[2]
  const service = token === 'fuel' ? 'gas' : token === 'restaurant' ? 'dining' : token
  return review.services.find((s) => s === service) ?? review.category
}

// The worker and simulator share the packaged lookup. Content scripts never
// need this directory. The V2 compiler validates the exact order of the source
// rows, so one binary search also locates the corresponding category code.
export function resolveObservation(
  value: unknown,
  senderUrl: string,
  rows: readonly (readonly string[])[] = domains,
): ReviewedObservation | null {
  if (value === null) return null
  const seen = value === 'lookup' ? value : pageScan.parse(value)
  if (seen !== 'lookup' && (seen.hosted || seen.merchant.id !== 'unknown')) {
    const result = resolveScan(seen)
    const review = curated.get(seen.merchant.id)
    return result && review ? { ...result, review } : result
  }
  const domain = importDomain(senderUrl)
  if (!domain) return resolveScan(seen)

  let lo = 0
  let hi = rows.length
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    const [host, name, category] = rows[mid]
    if (host < domain) lo = mid + 1
    else if (host > domain) hi = mid
    else {
      const review = Object.hasOwn(byDomain, host) ? reviewSchema.parse(byDomain[host]) : undefined
      const unresolved = review?.kind === 'ambiguous' || review?.kind === 'shared_platform'
      // A domain without a known seller cannot promote weak checkout signals.
      const scan = unresolved && seen !== 'lookup' && seen.ifMiss ? resolveScan(seen) : seen
      // Injected fixtures carry their own categories. In the production
      // snapshot, inspection rules take precedence over all proposed labels.
      const type = review
        ? estimate(review, senderUrl, seen !== 'lookup' && seen.checkout)
        : CategorySchema.parse(rows === domains ? categories.labels[categories.codes[mid]] : category)
      // A business listing says nothing about where a charge posts, who
      // bills the customer, or whether a direct-booking bonus applies.
      const match = resolveScan(scan, {
        id: 'overture',
        name: unresolved ? host : name,
        category: type ?? 'other',
        confidence: type ? 'likely' : 'unknown',
      })
      return review && match ? { ...match, review } : match
    }
  }
  return resolveScan(seen)
}
