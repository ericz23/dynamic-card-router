import { createReadStream, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { importDomain, merchantCoverage } from '@router/merchants'
import { affinity, type Candidate, type Entry, validEntry } from './select'

// Cap common categories so that restaurant and retail chains leave space
// for hotels, grocers and venues. Do not fill sparse classes with weak matches.
const limit = 15_000
const curated = new Map(
  merchantCoverage.flatMap((m) =>
    [m.url, ...m.aliases].map(
      (url) => [new URL(url).hostname.replace(/^www\./, ''), m.category] as const,
    ),
  ),
)
const matches: (Candidate & { strength: number })[] = []
const overlaps: string[] = []
const conflicts: string[] = []
const source = createReadStream('.merchant-candidates/us.jsonl')
for await (const line of createInterface({ input: source })) {
  const row: Candidate = JSON.parse(line)
  const { domain, name, category } = row
  const strength = affinity(row)
  if (!strength || !validEntry([domain, name, category])) continue
  const original = curated.get(domain)
  if (original) {
    overlaps.push(domain)
    if (original !== category) conflicts.push(domain + ' ' + category + ' vs ' + original)
    continue
  }
  if (importDomain('https://' + domain) === domain) matches.push({ ...row, strength })
}
const order = (a: Candidate, b: Candidate) => (a.domain < b.domain ? -1 : a.domain > b.domain ? 1 : 0)
matches.sort((a, b) => b.votes - a.votes || b.strength - a.strength || b.score - a.score || order(a, b))
const counts = new Map<string, number>()
const selected: Candidate[] = []
for (const row of matches) {
  const n = counts.get(row.category) ?? 0
  if (n === 6_500) continue
  selected.push(row)
  counts.set(row.category, n + 1)
  if (selected.length === limit) break
}
if (selected.length < 10_000) throw Error('Too few usable domains. Check the release and rules.')
selected.sort(order)
const rows = selected.map(({ domain, name, category }): Entry => [domain, name, category])
writeFileSync('data/overture-us.json', '[\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n')
writeFileSync(
  '.merchant-candidates/selected.jsonl',
  selected.map((r) => JSON.stringify(r)).join('\n') + '\n',
)
console.log('Domains', rows.length, Object.fromEntries(counts))
console.log(
  'Kept curated mappings for',
  overlaps.length,
  'overlaps including',
  conflicts.length,
  'category differences',
  conflicts,
)
