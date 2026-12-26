import { CategorySchema } from '@router/contracts'
import { importDomain, resolveScan, type Observation } from '@router/merchants'
import { z } from 'zod'
import domains from '../../../data/overture-us.json'
import { observation } from './checkout'

const pageScan = observation.extend({ ifMiss: z.enum(['shopping', 'clear']).optional() })

// This module is imported only by the worker. Search the sorted packaged
// array directly, without constructing another index on every worker wake.
export function resolveObservation(
  value: unknown,
  senderUrl: string,
  rows: readonly (readonly string[])[] = domains,
): Observation | null {
  if (value === null) return null
  const seen = value === 'lookup' ? value : pageScan.parse(value)
  if (seen !== 'lookup' && (seen.hosted || seen.merchant.id !== 'unknown')) return resolveScan(seen)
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
      // A business listing says nothing about where a charge posts, who
      // bills the customer, or whether a direct-booking bonus applies.
      return resolveScan(seen, {
        id: 'overture',
        name,
        category: CategorySchema.parse(category),
        confidence: 'likely',
      })
    }
  }
  return resolveScan(seen)
}
