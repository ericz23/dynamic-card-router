import type { Category } from '@router/contracts'
import rules from './categories.json'

export type Candidate = {
  domain: string
  name: string
  category: Category
  total: number
  score: number
  sample_label: string
  votes: number
  mapped: number
  consistent: boolean
}

export type Entry = [domain: string, name: string, category: Category]
export const categories = new Set([...Object.keys(rules.basic), ...Object.keys(rules.primary), 'other'])

// Skip shared checkout, directory, social, franchise-hosting and short-link sites.
// None of these identify a single seller, even if most tenants sell similar things.
const platforms = new Set([
  'facebook.com',
  'instagram.com',
  'twitter.com',
  'x.com',
  'yelp.com',
  'google.com',
  'business.site',
  'linktr.ee',
  'bit.ly',
  'tinyurl.com',
  'toasttab.com',
  'toast.site',
  'square.site',
  'squareup.com',
  'shopify.com',
  'myshopify.com',
  'wixsite.com',
  'wordpress.com',
  'weebly.com',
  'godaddysites.com',
  'squarespace.com',
  'clover.com',
  'ezcater.com',
  'grubhub.com',
  'doordash.com',
  'ubereats.com',
  'seamless.com',
  'opentable.com',
  'resy.com',
  'eventbrite.com',
  'tripadvisor.com',
  'ticketmaster.com',
  'menufy.com',
  'order.online',
  'chownow.com',
  'slicelife.com',
  'etsy.com',
  'mapquest.com',
  'youtube.com',
  'vagaro.com',
  'hotelplanner.com',
  'booking.com',
])

// Manual exclusions from the sample review. The listed brand, US storefront
// or purchase category was ambiguous even after applying the domain rules.
const excluded = new Set([
  'cosmoprof.com',
  'getaround.com',
  'mrtoadspottery.com',
  'mrsgreens.com',
  'tifoods.com',
  'scahealth.com',
  'freshandeasy.com',
])

export function validEntry([domain, name, category]: Entry) {
  return (
    /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]\.(?:com|org|net|us|co|shop|store|pizza|cafe|bar|travel)$/.test(
      domain,
    ) &&
    !platforms.has(domain) &&
    !excluded.has(domain) &&
    !domain.startsWith('xn--') &&
    !/banking|creditunion|mychart|hospital|pharmacy|medical|prescriptions/.test(domain) &&
    categories.has(category) &&
    name.length >= 2 &&
    name.length <= 80 &&
    !/[<>\p{Cc}\p{Cf}]|https?:|www\.|@/iu.test(name) &&
    !/\b(?:airport|aviation|jet center|interlock|flight school|medical|clinic|pharmacy|hospital|cbd|cannabis)\b/i.test(
      name,
    ) &&
    (category !== 'hotel' ||
      /inn|hotel|motel|resort|suites|lodge|stay/.test(domain) ||
      simplify(domain.split('.')[0]) === simplify(name))
  )
}

const generic = new Set([
  'the',
  'and',
  'shop',
  'store',
  'restaurant',
  'restaurants',
  'food',
  'market',
  'markets',
  'company',
  'cafe',
  'pizza',
  'grill',
  'kitchen',
  'house',
  'sports',
  'coffee',
  'hotel',
  'hotels',
  'resort',
  'suites',
  'travel',
  'tours',
  'supply',
  'furniture',
  'economy',
  'budget',
  'royal',
  'relax',
  'rental',
  'rentals',
  'parking',
  'museum',
])
const simplify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]/g, '')

// A matching category alone is insufficient. Require agreement about the brand
// across listings, plus independent evidence in the domain itself.
export function affinity(row: Candidate) {
  if (!row.consistent || row.mapped < row.total * 0.8 || row.votes < row.total * 0.6) return 0
  if (row.score < 0.8 || (row.total === 1 && row.score < 0.95)) return 0
  const brand = simplify(row.name.replaceAll('&', 'and'))
  const site = simplify(row.domain.split('.')[0])
  if (site === brand || site === simplify(row.name)) return 2
  if (row.total < 2) return 0
  if (site.length >= 5 && !generic.has(site) && brand.startsWith(site)) return 1
  return row.name
    .split(/\s+/)
    .map(simplify)
    .some((word) => word.length >= 5 && !generic.has(word) && site.includes(word))
    ? 1
    : 0
}
