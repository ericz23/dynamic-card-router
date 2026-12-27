import { CategorySchema } from '@router/contracts'
import candidates from '../../../data/curated-categories-v2.json'
import policy from '../../../data/curated-policy-v2.json'
import { merchantCoverage as source } from './catalog'

// Keep the offline review input intact. Resolve both unflagged categories
// and inspected exceptions by service ID, including services sharing a host.
type Source = (typeof source)[number]
type Reviewed = Source & { review?: keyof typeof policy; previousCategory?: Source['category'] }
export const merchantCoverage: readonly Reviewed[] = source.map((row) => {
  const review = Object.hasOwn(policy.marketplace, row.id)
    ? 'marketplace'
    : Object.hasOwn(policy.mixed, row.id)
      ? 'mixed'
      : undefined
  const defaults: Record<string, string> = review ? policy[review] : candidates
  const category = CategorySchema.parse(defaults[row.id])
  return {
    ...row,
    category,
    previousCategory: row.category,
    ...(review && { review }),
    confidence: category === row.category ? row.confidence : 'likely',
    reviewed: '2026-12-27',
  }
})
