import { merchantAtUrl, merchantDirectory, type Merchant } from '@router/merchants'

export type MerchantSuggestion = { merchant: Merchant; address: string }
type SearchResult = { merchant?: Merchant; host?: string; suggestions: MerchantSuggestion[] }

function nameKey(name: string) {
  return name.toLowerCase().replaceAll('+', 'plus').replace(/[\s.'’-]/g, '')
}

const directory = Array.from(merchantDirectory(), ({ merchant, addresses }) => ({
  merchant,
  addresses,
  names: [nameKey(merchant.name), nameKey(merchant.id)],
}))

/** Only exact names and checkout URL matches can affect the score. Suggestions are opt-in. */
export function findMerchant(text: string): SearchResult {
  const input = text.trim().toLowerCase()
  if (!input) return { suggestions: [] }
  const isAddress = /[/\\?#:@]|^\S+\.\S*$/.test(input)
  const url = /^https?:\/\//.test(input) ? input : 'https://' + input
  const match = isAddress ? merchantAtUrl(url) : undefined
  const query = input.replace(/^https?:\/\//, '').replace(/^www\d*\./, '')
  const name = isAddress ? '' : nameKey(input)
  const exact: MerchantSuggestion[] = []
  const prefixes: MerchantSuggestion[] = []
  const partial: MerchantSuggestion[] = []
  let merchant = match?.merchant
  for (const entry of directory) {
    const { names, addresses } = entry
    // Return only public addresses from the directory, never the user's URL or query string.
    const address = addresses.find((value) => query && value.includes(query))
    const suggestion = { merchant: entry.merchant, address: address ?? addresses[0] }
    if (name && names.includes(name)) {
      merchant = entry.merchant
      exact.push(suggestion)
    } else if (address?.startsWith(query) || (name && names.some((key) => key.startsWith(name)))) {
      prefixes.push(suggestion)
    } else if (address || (name && names.some((key) => key.includes(name)))) {
      partial.push(suggestion)
    }
  }
  return { merchant, host: match?.host, suggestions: [...exact, ...prefixes, ...partial].slice(0, 6) }
}
