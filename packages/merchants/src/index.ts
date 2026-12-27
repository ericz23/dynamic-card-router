import { getDomain } from 'tldts'
import type { Merchant } from './catalog'
import { merchantCoverage } from './reviewed'
import { refineService } from './services'
import { checkoutSignals, showsPrivatePage } from './signals'

export { merchantCoverage }
export { directAirlines, directHotels, directCarRentals, type Merchant } from './catalog'

export type Observation = {
  merchant: Merchant
  checkout: boolean
  /** USD cents alone can be used for dollar thresholds. */
  amountCents?: number
  /** Display and change detection only. No currency conversion is implied. */
  foreignMinor?: number
  currency?: string
  hosted?: boolean
}

// Keep the contract narrow. Never send the source host, path or catalog row.
type Route = { prefix: string; merchant: Merchant }
const index = new Map<string, Route[]>()
function register(merchant: Merchant, address: string) {
  const slash = address.indexOf('/')
  const host = slash < 0 ? address : address.slice(0, slash)
  const prefix = slash < 0 ? '' : address.slice(slash)
  const routes = index.get(host) ?? []
  routes.push({ prefix, merchant })
  index.set(host, routes)
}
// Services share a seller but get distinct IDs for rules and manual corrections.
// None of these variants increase the 250-merchant count.
const streaming: [string, string, ...string[]][] = [
  ['prime-video', 'Prime Video', 'amazon.com/gp/video', 'amazon.com/primevideo', 'primevideo.com'],
  ['amazon-music', 'Amazon Music', 'music.amazon.com'],
  ['apple-music', 'Apple Music', 'music.apple.com', 'apple.com/apple-music'],
  ['apple-tv', 'Apple TV', 'tv.apple.com', 'apple.com/apple-tv-plus', 'apple.com/apple-tv'],
  ['youtube-premium', 'YouTube Premium', 'youtube.com/premium'],
]

/** Keep the simulator's search suggestions and checkout routes in sync. */
export function* merchantDirectory() {
  for (const { id, name, category, confidence, portal, country, url, aliases } of merchantCoverage) {
    const merchant: Merchant = {
      id,
      name,
      category,
      confidence,
      ...(portal && { portal }),
      ...(country && { country }),
    }
    const addresses = [url, ...aliases].map((address) => address.slice('https://'.length))
    yield { merchant, addresses }
  }
  for (const [id, name, ...addresses] of streaming) {
    const merchant: Merchant = { id, name, category: 'streaming', confidence: 'likely' }
    yield { merchant, addresses }
  }
  // A booking intermediary separate from the warehouse checkout.
  const travel: Merchant = {
    id: 'costco-travel',
    name: 'Costco Travel',
    category: 'travel-agency',
    confidence: 'likely',
  }
  yield { merchant: travel, addresses: ['costcotravel.com'] }
}
for (const { merchant, addresses } of merchantDirectory()) {
  for (const address of addresses) register(merchant, address)
}
for (const routes of index.values()) routes.sort((a, b) => b.prefix.length - a.prefix.length)

const blockedSites = new Set([
  'chase.com',
  'citi.com',
  'capitalone.com',
  'discover.com',
  'americanexpress.com',
  'bankofamerica.com',
  'wellsfargo.com',
  'wellsfargorewards.com',
  'usbank.com',
  'vanguard.com',
  'fidelity.com',
  'schwab.com',
  'synchrony.com',
  'barclaysus.com',
  'amex.com',
  'citibank.com',
  'icloud.com',
  'outlook.com',
  'proton.me',
  'gmail.com',
  'live.com',
  'google.com',
  'epic.com',
  'mychart.org',
])
const privateHost =
  /(?:^|\.)(?:appleid|auth|accounts?|login|signin|bank(?:ing)?|securebanking|health|mail|webmail|email|portal|mychart|pharmacy|medical|patient|inbox|sso|oauth|prescriptions?|rx)(?:\.|$)/
const privatePath =
  /(?:^|[/.])(?:log[-_]?in|sign[-_]?(?:in|out|up)|sso|oauth\d*|auth(?:enticate|orize)?|password|register|profile|accounts?|my-?account|banking|wallet|settings|inbox|mail|health|pharmacy|patients?|rx|prescriptions?|orders|order[-_]?(?:history|details|received|confirmation|placed|success|complete|status)|receipts?|confirmation|confirmed|thank[-_]?you|thanks|success|completed?|billing[-_]?history|invoices?|manage[-_]?booking|mis[-_]pedidos|mi[-_]cuenta|iniciar[-_]sesion|gracias|connexion|mon[-_]compte|mein[-_]konto)(?:[/.\-_]|$)/
const paymentPath =
  /(?:^|\/)(?:checkouts?|pay|payment|purchase|place-order|review-order|onepage|buy\/spc|gp\/buy|book\/review|pago|finalizar-compra|paiement|kasse)(?:\/|$|\.)/
const paypalPath = /^\/(?:checkoutnow|checkout|webapps\/hermes)(?:\/|$)/

// Exact public shopping surfaces on issuer-owned domains. All other bank
// pages stay excluded even when a URL resembles another checkout.
function publicPortal(host: string, path: string) {
  return (
    host === 'travel.chase.com' ||
    host === 'entertainment.capitalone.com' ||
    (['www.americanexpress.com', 'americanexpress.com', 'consumer-travel.americanexpress.com'].includes(
      host,
    ) &&
      /^\/en-us\/travel(?:\/|$)/.test(path))
  )
}

function locationInfo(input: string) {
  try {
    const url = new URL(input)
    const host = url.hostname.toLowerCase().replace(/\.$/, '')
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      /\.(?:local|localhost|internal|lan|arpa|onion)$/.test(host) ||
      privateHost.test(host)
    )
      return null
    const site = getDomain(host, { allowPrivateDomains: true })
    if (!site) return null

    // Strip query strings and fragment data. Support only fragments that
    // unambiguously describe an in-page route.
    const pathname = decodeURIComponent(url.pathname).toLowerCase()
    const hashPath = /^#!?\//.test(url.hash)
      ? decodeURIComponent(url.hash.replace(/^#!/, '').replace(/^#/, '').split('?')[0]).toLowerCase()
      : ''
    const path = pathname + hashPath
    if (privatePath.test(path) || (blockedSites.has(site) && !publicPortal(host, pathname))) return null

    const paypal =
      ['paypal.com', 'www.paypal.com', 'secure.paypal.com'].includes(host) && paypalPath.test(path)
    const stripe = host === 'checkout.stripe.com' || host === 'buy.stripe.com'
    const shopPay = host === 'shop.app' && /^\/pay(?:\/|$)/.test(path)
    if (
      (site === 'paypal.com' && !paypal) ||
      (site === 'stripe.com' && !stripe) ||
      (site === 'shop.app' && !shopPay)
    )
      return null

    // Look up exact hosts first. Permit a single common storefront prefix,
    // never a suffix match or a user-controlled subdomain of a public host.
    let domain = host
    if (!index.has(host) && host !== site) {
      domain = host.replace(/^(?:www\d*|m|shop|checkout)\./, '')
      if (site === 'apple.com' && /^secure\d*\.store\.apple\.com$/.test(host)) domain = 'apple.com'
    }
    // Service exceptions use literal paths only. Encoded separators and
    // fragment routes cannot introduce a service or hide a second one.
    const servicePath = hashPath ? '' : url.pathname.toLowerCase()
    return { site, host, domain, path, servicePath, hosted: paypal || stripe || shopPay }
  } catch {
    return null
  }
}

// These hints refine a recognized booking surface. A path alone can never
// grant merchant identity, direct-booking privileges, a portal or prepayment.
const bookingPaths: [Merchant['category'], RegExp][] = [
  ['airfare', /\/(?:book-)?(?:flights?|airfare|air)(?:\/|\.|$)/],
  ['hotel', /\/(?:book-)?(?:hotels?|stays?|lodging)(?:\/|\.|$)/],
  ['car-rental', /\/(?:book-)?(?:cars?|car-rentals?|rental-cars?)(?:\/|\.|$)/],
  ['cruise', /\/(?:book-)?cruises?(?:\/|\.|$)/],
  ['vacation-rental', /\/(?:vacation-rentals?|vacation-homes?|airbnb)(?:\/|\.|$)/],
  ['attraction', /\/attractions?(?:\/|\.|$)/],
  ['activities', /\/(?:activities|tours?|excursions?)(?:\/|\.|$)/],
]

function lookup(domain: string, path: string, servicePath: string): Merchant | undefined {
  const base = index
    .get(domain)
    ?.find(({ prefix }) => !prefix || path === prefix || path.startsWith(prefix + '/'))?.merchant
  if (!base) return
  if (
    (base.category !== 'travel' && base.category !== 'travel-agency') ||
    (!base.portal && !['booking', 'expedia', 'priceline', 'hotels-com'].includes(base.id))
  )
    return refineService(base, servicePath)
  // On mixed booking sites the provider is known but the itinerary is not.
  // Only a single unambiguous service token can refine a generic travel match.
  const found = bookingPaths.filter(([, pattern]) => pattern.test(path))
  if (found.length !== 1) return base
  return { ...base, category: found[0][0], confidence: 'likely' }
}

export function isExcluded(url: string): boolean {
  return !locationInfo(url)
}

/** Resolve a manually entered storefront without visiting the site or reading a page. */
export function merchantAtUrl(url: string) {
  const info = locationInfo(url)
  if (!info || info.hosted) return
  return { host: info.host, merchant: lookup(info.domain, info.path, info.servicePath) }
}

// Use Chrome's sender URL for checkout, or a manually entered simulator URL. An import cannot
// expand a path-specific curated entry or claim an arbitrary subdomain.
export function importDomain(url: string): string | undefined {
  const info = locationInfo(url)
  if (!info || info.hosted || info.site !== info.domain || index.has(info.domain)) return
  return info.domain
}

type Scan = (Observation & { ifMiss?: 'shopping' | 'clear' }) | 'lookup' | null

// A public page without shopping signals may still be a merchant landing
// page. Distinguish it from null (excluded or sensitive, always clear) without
// including the host, path, page text or another round trip in the observation.
export function scanPage(url: string, doc: Document): Scan {
  const info = locationInfo(url)
  if (!info || showsPrivatePage(doc)) return null
  const { domain, path, hosted } = info
  const match = lookup(domain, path, info.servicePath)
  const merchant: Merchant = match ?? {
    id: 'unknown',
    name: hosted ? 'Hosted checkout' : 'Unknown store',
    category: 'other',
    confidence: 'unknown',
  }
  const signals = checkoutSignals(doc, hosted || paymentPath.test(path))
  const checkout = signals.checkout || signals.routeCheckout
  if (!match && !hosted) {
    // One visible signal on a payment path is sufficient only at a known
    // merchant. Keep the ordinary result for the worker to use on a miss.
    if (signals.routeCheckout && !signals.checkout)
      return { merchant, checkout, ...signals.total, ifMiss: signals.shopping ? 'shopping' : 'clear' }
    if (!signals.shopping) return 'lookup'
  }
  return { merchant, checkout, ...signals.total, ...(hosted && { hosted: true }) }
}

export function resolveScan(scan: Scan, match?: Merchant): Observation | null {
  if (!scan) return null
  if (scan === 'lookup') return match ? { merchant: match, checkout: false } : null
  const { ifMiss, ...seen } = scan
  if (match) return { ...seen, merchant: match }
  if (ifMiss) return ifMiss === 'shopping' ? { merchant: seen.merchant, checkout: false } : null
  return seen
}

export function inspectPage(url: string, doc: Document): Observation | null {
  return resolveScan(scanPage(url, doc))
}
