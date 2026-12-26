import type { Category } from '@router/contracts'
import { checkoutSignals, showsSignIn } from './signals'

export type Merchant = {
  id: string
  name: string
  category: Category
  confidence: 'high' | 'likely' | 'unknown'
  country?: string
  portal?: string
}

export type Observation = {
  merchant: Merchant
  checkout: boolean
  /** Only present for USD. No exchange rate is assumed. */
  amountCents?: number
  currency?: string
  hosted?: boolean
}

type Mapping = Merchant & { domains: string[]; route?: RegExp }

// Explicit shopping hosts. Do not give a marketplace's name to arbitrary
// subdomains, third-party sellers, sign-in providers or documentation.
const merchants: Mapping[] = [
  {
    domains: ['amazon.com'],
    id: 'amazon',
    name: 'Amazon',
    category: 'online-retail',
    confidence: 'likely',
    country: 'US',
  },
  {
    domains: ['target.com'],
    id: 'target',
    name: 'Target',
    category: 'retail',
    confidence: 'high',
    country: 'US',
  },
  {
    domains: ['walmart.com'],
    id: 'walmart',
    name: 'Walmart',
    category: 'retail',
    confidence: 'high',
    country: 'US',
  },
  {
    domains: ['apple.com'],
    route: /^\/(?:shop|store|checkout)(?:\/|$)/,
    id: 'apple',
    name: 'Apple',
    category: 'online-retail',
    confidence: 'high',
    country: 'US',
  },
  { domains: ['nike.com'], id: 'nike', name: 'Nike', category: 'online-retail', confidence: 'high' },
  {
    domains: ['doordash.com'],
    id: 'doordash',
    name: 'DoorDash',
    category: 'delivery',
    confidence: 'likely',
  },
  {
    domains: ['ubereats.com'],
    id: 'uber-eats',
    name: 'Uber Eats',
    category: 'delivery',
    confidence: 'likely',
  },
  {
    domains: ['instacart.com'],
    id: 'instacart',
    name: 'Instacart',
    category: 'online-grocery',
    confidence: 'likely',
  },
  {
    domains: ['wholefoodsmarket.com'],
    id: 'whole-foods',
    name: 'Whole Foods Market',
    category: 'online-grocery',
    confidence: 'likely',
    country: 'US',
  },
  {
    domains: ['united.com'],
    id: 'united',
    name: 'United Airlines',
    category: 'airfare',
    confidence: 'high',
  },
  {
    domains: ['delta.com'],
    id: 'delta',
    name: 'Delta Air Lines',
    category: 'airfare',
    confidence: 'high',
  },
  { domains: ['hilton.com'], id: 'hilton', name: 'Hilton', category: 'hotel', confidence: 'high' },
  { domains: ['marriott.com'], id: 'marriott', name: 'Marriott', category: 'hotel', confidence: 'high' },
  { domains: ['expedia.com'], id: 'expedia', name: 'Expedia', category: 'travel', confidence: 'likely' },
  {
    domains: ['chasetravel.com', 'travel.chase.com'],
    id: 'chase-travel',
    name: 'Chase Travel',
    category: 'travel',
    confidence: 'high',
    portal: 'chase-travel',
  },
  {
    domains: ['netflix.com'],
    id: 'netflix',
    name: 'Netflix',
    category: 'streaming',
    confidence: 'high',
  },
  {
    domains: ['spotify.com'],
    id: 'spotify',
    name: 'Spotify',
    category: 'streaming',
    confidence: 'high',
  },
]

const blockedSites = [
  'chase.com',
  'citi.com',
  'capitalone.com',
  'discover.com',
  'americanexpress.com',
  'bankofamerica.com',
  'wellsfargo.com',
  'usbank.com',
  'vanguard.com',
  'fidelity.com',
  'appleid.apple.com',
  'account.apple.com',
  'icloud.com',
  'outlook.com',
  'proton.me',
  'gmail.com',
  'live.com',
  'google.com',
  'epic.com',
  'mychart.org',
]
const privateHost =
  /(?:^|\.)(?:auth|accounts?|login|signin|bank(?:ing)?|securebanking|health|mail|webmail|email|portal|mychart|pharmacy|medical|patient|inbox)(?:\.|$)/
const privatePath =
  /(?:^|[/.])(?:log[-_]?in|sign[-_]?(?:in|out|up)|oauth\d*|auth(?:enticate|orize)?|password|register|profile|accounts?|my-?account|banking|wallet|settings|inbox|mail|health|pharmacy|patients?|orders|order[-_]?(?:history|details|confirmation)|receipts?|confirmation|thank[-_]?you|success|completed?|billing[-_]?history)(?:[/.\-_]|$)/
const paymentPath =
  /(?:^|\/)(?:checkouts?|pay|payment|purchase|place-order|review-order|onepage|buy\/spc|gp\/buy|book\/review)(?:\/|$|\.)/
const paypalPath = /^\/(?:checkoutnow|checkout|webapps\/hermes)(?:\/|$)/

function locationInfo(input: string) {
  try {
    const url = new URL(input)
    const host = url.hostname.toLowerCase().replace(/\.$/, '')
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      !host.includes('.') ||
      url.username ||
      url.password ||
      /^[\d.]+$/.test(host) ||
      host.includes(':') ||
      /\.(?:local|localhost|internal|lan|arpa|onion)$/.test(host)
    )
      return null

    // Fragments are ignored except for path-based SPA routing. Neither path
    // nor query or fragment is ever included in the observation.
    const hashPath = /^#!?\//.test(url.hash)
      ? url.hash.replace(/^#!/, '').replace(/^#/, '').split('?')[0]
      : ''
    const path = decodeURIComponent(url.pathname + hashPath).toLowerCase()
    const domain = host.replace(/^(?:www\d*|m|shop|checkout|secure\d*\.store)\./, '')
    const isPayPal = domain === 'paypal.com' && paypalPath.test(path)
    const isStripe = host === 'checkout.stripe.com' || host === 'buy.stripe.com'
    if (privateHost.test(host) || privatePath.test(path)) return null
    if (
      domain !== 'travel.chase.com' &&
      blockedSites.some((site) => host === site || host.endsWith('.' + site))
    )
      return null
    if ((!isPayPal && /(^|\.)paypal\.com$/.test(host)) || (!isStripe && /(^|\.)stripe\.com$/.test(host)))
      return null
    return { domain, path, hosted: isPayPal || isStripe }
  } catch {
    return null
  }
}

export function isExcluded(url: string): boolean {
  return !locationInfo(url)
}

export function inspectPage(url: string, doc: Document): Observation | null {
  const info = locationInfo(url)
  if (!info || showsSignIn(doc)) return null
  const { domain, path, hosted } = info
  const match = merchants.find(
    (row) => row.domains.includes(domain) && (!row.route || row.route.test(path)),
  )
  const merchant: Merchant = match
    ? {
        id: match.id,
        name: match.name,
        category: match.category,
        confidence: match.confidence,
        ...(match.country && { country: match.country }),
        ...(match.portal && { portal: match.portal }),
      }
    : {
        id: 'unknown',
        name: hosted ? 'Hosted checkout' : 'Unknown store',
        category: 'other',
        confidence: 'unknown',
      }

  const signals = checkoutSignals(doc, hosted || (!!match && paymentPath.test(path)))
  if (!match && !signals.shopping && !hosted) return null
  return { merchant, checkout: signals.checkout, ...signals.total, ...(hosted && { hosted: true }) }
}
