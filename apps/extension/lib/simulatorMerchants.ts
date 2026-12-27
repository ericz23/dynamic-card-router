import { merchantAtUrl, merchantDirectory, type Merchant } from '@router/merchants'
import domains from '../../../data/overture-us.json'
import { resolveObservation, type DomainReview } from './overture'

export type MerchantSuggestion = { merchant: Merchant; address: string }
type Match = { merchant?: Merchant; host?: string; review?: DomainReview }
type SearchResult = Match & { suggestions: MerchantSuggestion[]; ambiguous?: boolean }

export const unknown: Merchant = {
  id: 'unknown', name: 'Unknown store', category: 'other', confidence: 'unknown',
}

function nameKey(name: string) {
  return name.toLowerCase().replaceAll('+', 'plus').replace(/[\s.'’-]/g, '')
}

// Index only public names and addresses in the simulator. Categories, service
// refinements and review decisions always come from the checkout resolver.
const directory = Array.from(merchantDirectory(), ({ merchant, addresses }) => ({
  addresses,
  names: [nameKey(merchant.name), nameKey(merchant.id)],
}))
const listings = domains.map(([address, name]) => ({
  address, label: name.toLowerCase(), key: nameKey(name),
}))

function matchUrl(url: string): Match {
  const site = merchantAtUrl(url)
  if (!site) return {}
  const seen = resolveObservation({ merchant: site.merchant ?? unknown, checkout: true }, url)
  if (!seen || seen.merchant.id === 'unknown') return { host: site.host }
  return { host: site.host, merchant: seen.merchant, review: seen.review }
}

/** Only exact names and checkout URL matches can affect the score. Suggestions are opt-in. */
export function findMerchant(text: string): SearchResult {
  const input = text.trim().toLowerCase()
  if (!input) return { suggestions: [] }
  const isAddress = /[/\\?#:@]|^\S+\.\S*$/.test(input)
  const url = /^https?:\/\//.test(input) ? input : 'https://' + input
  const site = isAddress ? matchUrl(url) : {}
  if (site.merchant?.id === 'overture') return { ...site, suggestions: [] }

  const query = input.replace(/^https?:\/\//, '').replace(/^www\d*\./, '')
  const name = isAddress ? '' : nameKey(input)
  const exact: string[] = []
  const prefixes: string[] = []
  const partial: string[] = []
  for (const { names, addresses } of directory) {
    const address = addresses.find((value) => query && value.includes(query))
    if (name && names.includes(name)) exact.push(addresses[0])
    else if (address?.startsWith(query) || (name && names.some((key) => key.startsWith(name)))) {
      prefixes.push(address ?? addresses[0])
    } else if (address || (name && names.some((key) => key.includes(name)))) {
      partial.push(address ?? addresses[0])
    }
  }
  // Curated aliases take precedence. Never pick a domain arbitrarily when
  // different businesses have the same name, even if their categories agree.
  const curated = exact[0]
  const limit = 6
  for (const { address, label, key } of listings) {
    if ((name && key === name) || input === label) {
      exact.push(address)
    } else if (prefixes.length < limit && ((name && key.startsWith(name)) || (query && address.startsWith(query)))) {
      prefixes.push(address)
    } else if (partial.length < limit && ((name && key.includes(name)) || (query && address.includes(query)))) {
      partial.push(address)
    }
  }
  const selected = curated ?? (exact.length === 1 ? exact[0] : undefined)
  const match = !site.merchant && selected ? matchUrl('https://' + selected) : site
  const suggestions: MerchantSuggestion[] = []
  for (const address of [...exact, ...prefixes, ...partial].slice(0, limit)) {
    const { merchant } = matchUrl('https://' + address)
    if (merchant) suggestions.push({ merchant, address })
  }
  return { ...match, suggestions, ambiguous: !match.merchant && exact.length > 1 }
}
