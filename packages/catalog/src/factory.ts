import { CardSchema, type Card } from '@router/contracts'
import source from '../../../data/opencard-v0.4.5.json'

type Review = Pick<Card, 'name' | 'alias' | 'rules' | 'notes'> &
  Partial<Pick<Card, 'program' | 'unit' | 'cpp' | 'cashCpp' | 'feePct' | 'base' | 'source' | 'timeZone'>>

const networks: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'Amex',
  discover: 'Discover',
}

// Import only approved records. tools/catalog keeps new data in staging.
// Tier predicates are reviewed explicitly. A missing cap never means unlimited.
export function card(id: string, review: Review): Card {
  const record = source.find((c) => c.id === 'us-' + id)
  if (!record) throw new Error('Missing source data for ' + id)
  return CardSchema.parse({
    id: record.id,
    issuer: record.issuer,
    network: networks[record.network],
    source: record.source,
    verified: '2026-12-25',
    base: record.base,
    feePct: record.fee,
    unit: 'cash',
    program: 'Cash',
    cpp: 1,
    cashCpp: 1,
    ...review,
  })
}

export type CardFactory = typeof card

export const chaseStreaming = [
  'apple-music',
  'apple-tv',
  'disney-plus',
  'espn-plus',
  'fubo',
  'max',
  'hulu',
  'netflix',
  'pandora',
  'paramount-plus',
  'peacock',
  'showtime',
  'siriusxm',
  'sling',
  'spotify',
  'youtube-premium',
  'youtube-tv',
  'vudu',
]
