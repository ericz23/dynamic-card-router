import { CategorySchema } from '@router/contracts'
import policy from '../../../data/curated-policy-v2.json'
import { merchantCoverage as source } from './catalog'

// Keep the original catalog reproducible for the offline review. Only the
// public runtime catalog applies approvals, keyed by service ID, never host.
type Source = (typeof source)[number]
type Reviewed = Source & { review?: keyof typeof policy; previousCategory?: Source['category'] }
export const merchantCoverage: readonly Reviewed[] = source.map((row) => {
  const review = Object.hasOwn(policy.marketplace, row.id) ? 'marketplace' : 'mixed'
  const defaults: Record<string, string> = policy[review]
  if (!Object.hasOwn(defaults, row.id)) return row
  const category = CategorySchema.parse(defaults[row.id])
  return {
    ...row,
    category,
    previousCategory: row.category,
    review,
    confidence: category === row.category ? row.confidence : 'likely',
    reviewed: '2026-12-27',
  }
})
