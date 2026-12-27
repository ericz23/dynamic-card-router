import { CardSchema, type Card, type Category } from '@router/contracts'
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
    verified: '2026-12-26',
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

// Issuers can recognize the same business under different programs.
// Make shared rules explicit where the products use the same definitions.
export const commuting: Category[] = ['transit', 'rail', 'ferry', 'rideshare', 'parking', 'tolls']
export const chaseTravelTypes: Category[] = [
  'airfare',
  'hotel',
  'car-rental',
  'travel',
  'cruise',
  'campground',
  'travel-agency',
  'timeshare',
  ...commuting,
]
export const chaseBookings: Category[] = [
  'travel',
  'travel-agency',
  'airfare',
  'hotel',
  'car-rental',
  'cruise',
  'activities',
  'attraction',
]
export const entertainment: Category[] = [
  'entertainment',
  'cinema',
  'record-store',
  'amusement-park',
  'live-entertainment',
  'attraction',
]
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
