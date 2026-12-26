import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { cards, catalogVersion } from '@router/catalog'
import source from '../../data/opencard-v0.4.5.json'
import { coverageReport } from './report'
import { changes, ids, project } from './provider'

async function getRelease(tag: string): Promise<unknown> {
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error('Supply a release tag like v0.4.5')
  const url =
    'https://raw.githubusercontent.com/thedavidweng/opencard-db/' + tag + '/exports/cards-all.json'
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      headers: { 'X-Client-Name': 'dynamic-card-router/catalog' },
      signal: AbortSignal.timeout(20000),
      redirect: 'error',
    })
    if (response.ok) return response.json()
    if (attempt >= 2 || (response.status !== 429 && response.status < 500)) {
      throw new Error('OpenCard release fetch returned ' + response.status)
    }
    const retryAfter = Number(response.headers.get('retry-after') ?? 0)
    if (retryAfter > 60) throw new Error('Retry the import in ' + retryAfter + ' seconds')
    await sleep(Math.max(2 ** attempt, retryAfter || 0) * 1000)
  }
}

async function refresh(input = 'v0.4.5') {
  const raw = input.endsWith('.json')
    ? JSON.parse(await readFile(input, 'utf8'))
    : await getRelease(input)
  // Validate every record before writing anything. No automatic promotion.
  const projected = project(raw)
  const diff = changes(projected)
  const directory = '.catalog-candidates'
  await mkdir(directory, { recursive: true })
  const output = directory + '/review-' + Date.now() + '.json'
  await writeFile(output, JSON.stringify(projected, null, 2) + '\n', { flag: 'wx' })
  console.log('Staged ' + output + '. Installed rules unchanged.')
  console.log(diff.length ? diff.join('\n') : 'No source changes.')
}

function audit() {
  const unique = new Set(cards.map((card) => card.id))
  const aliases = new Set(cards.map((card) => card.alias.toLowerCase()))
  if (
    ids.length !== 50 ||
    new Set(ids).size !== ids.length ||
    unique.size !== cards.length ||
    aliases.size !== cards.length ||
    cards.length !== ids.length ||
    ids.some((id) => !unique.has(id)) ||
    source.length !== cards.length
  ) {
    throw new Error('Product IDs, badge aliases or coverage worksheet disagree')
  }
  const today = new Date().toISOString().slice(0, 10)
  console.log('M3 catalog ' + catalogVersion + ' · offline audit on ' + today)
  for (const card of cards) {
    const row = source.find((r) => r.id === card.id)
    if (!row || card.feePct === null || card.alias.length > 4) {
      throw new Error('Missing source, fee or invalid alias for ' + card.id)
    }
    const flags: string[] = []
    const age = (Date.parse(today) - Date.parse(card.verified)) / 86400000
    if (age > 90) flags.push('Recheck issuer terms')
    if (card.feePct !== row.fee) flags.push('Fee correction ' + row.fee + '% → ' + card.feePct + '%')
    if (card.cashCpp === 0) flags.push('Unverified cash rate excluded')
    const rotations = card.rules.filter((rule) => rule.activation)
    if (
      rotations.length &&
      !rotations.some((r) => r.starts && r.starts <= today && r.ends && today < r.ends)
    ) {
      flags.push('No active schedule. Rotation suppressed.')
    }
    console.log(
      [
        card.name,
        row.tiers.length + ' feed tiers',
        card.rules.length + ' reviewed rules',
        ...flags,
      ].join(' · '),
    )
  }
  console.log('See docs/catalog.md for review sources and omitted benefits.')
}

try {
  const [command, input] = process.argv.slice(2)
  if (command === 'refresh') await refresh(input)
  else if (command === 'report') {
    await writeFile('docs/coverage.md', coverageReport())
    console.log('Wrote docs/coverage.md')
  } else if (command === 'audit') {
    audit()
    if ((await readFile('docs/coverage.md', 'utf8')) !== coverageReport())
      throw new Error('Coverage report is stale. Run pnpm coverage:report and review the diff.')
  } else throw new Error('Use audit, report or refresh [release tag or local cards-all.json]')
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Catalog validation failed')
  process.exitCode = 1
}
