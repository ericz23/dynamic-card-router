import type { Account, Card, Quote, QuoteSlice, RankInput, RankResult } from '@router/contracts'
import { issuerDay, tiers } from './tiers'
export type { Quote, RankInput, RankResult } from '@router/contracts'
export { demoCards } from './fixtures'

// Rates and cents per point have four decimal places each. Rank using exact
// sub-cent numerators, then round money once for the UI. BigInts never cross IPC.
const SCALE = 10_000n
const ONE_CENT = SCALE * SCALE * 100n
const fixed = (x: number) => BigInt(Math.round(x * Number(SCALE)))
const roundedCents = (x: bigint) => Number((x + ONE_CENT / 2n) / ONE_CENT)
const dollars = (cents: number) => '$' + (cents / 100).toFixed(2).replace(/\.00$/, '')
const trim = (x: number) => Number(x.toFixed(6))
const estimatedValue = (card: Card, input: RankInput) =>
  card.unit === 'cash' ? 1 : (input.preferences.values?.[card.program] ?? card.cpp)

function quoteFor(card: Card, account: Account, input: RankInput, day: string, verifiedOnly = false) {
  const { preferences, purchase } = input
  const floor = preferences.mode === 'cash'
  const warnings = new Set<string>()
  const value = estimatedValue(card, input)
  if (Date.parse(day) - Date.parse(card.verified) > 90 * 86_400_000) {
    warnings.add('Terms last reviewed on ' + card.verified + '. Check issuer for updates.')
  }
  if (!value && !floor) warnings.add('Point value missing. Estimated at 1¢ each.')
  const cpp = floor ? card.cashCpp : value || 1
  const fee = account.feePct ?? card.feePct
  if (fee === null && purchase.country !== 'US')
    warnings.add('Foreign fee unknown. Estimate excludes it.')
  if (fee && !purchase.country) warnings.add('Assumes domestic purchase. Foreign fee may apply.')
  const feePct = purchase.country && purchase.country !== 'US' ? (fee ?? 0) : 0
  const bands = tiers(card, account, purchase, day, floor || verifiedOnly, warnings, input.asOf)
  const known = purchase.amountCents !== undefined
  const amount = purchase.amountCents ?? 100
  const slices: QuoteSlice[] = []
  const reasons: string[] = []
  let units = 0n
  for (const [i, tier] of bands.entries()) {
    if (i && tier.start >= amount) break
    const spend = Math.min(amount, bands[i + 1]?.start ?? amount) - tier.start
    for (const rule of tier.rules) if (rule.notice) warnings.add(rule.notice)
    const usesBase = !tier.rules.length || tier.rules[0].incremental
    const ruleIds = [...(usesBase ? ['base'] : []), ...tier.rules.map((r) => r.id)]
    units += BigInt(spend) * fixed(tier.rate)
    slices.push({ amountCents: known ? spend : null, rate: trim(tier.rate), ruleIds })
    const label = tier.rules.map((r) => r.label).join(' + ') || 'Base reward'
    const rate = trim(tier.rate) + (card.unit === 'cash' ? '%' : '×')
    reasons.push(label + ' · ' + rate + (known && spend < amount ? ' on ' + dollars(spend) : ''))
  }
  const gross = units * fixed(cpp)
  const cost = BigInt(amount) * fixed(feePct) * SCALE
  const score = gross - cost
  const rate = amount ? Number(units) / Number(SCALE) / amount : 0
  if (feePct) reasons.push(feePct + '% foreign fee')
  if (floor && !cpp) reasons.push('No verified cash redemption')
  const quote: Quote = {
    accountId: account.id,
    cardId: card.id,
    program: card.program,
    unit: card.unit,
    cpp,
    rate: trim(rate),
    netPct: amount ? trim(rate * cpp - feePct) : 0,
    units: known ? Number(units) / Number(SCALE * 100n) : null,
    grossCents: known ? roundedCents(gross) : null,
    feeCents: known ? roundedCents(cost) : null,
    netCents: known ? roundedCents(gross) - roundedCents(cost) : null,
    reasons,
    warnings: [...warnings],
    ruleIds: [...new Set(slices.flatMap((s) => s.ruleIds))],
    slices,
  }
  return {
    quote,
    score,
    cashEquivalent: units * fixed(value || 1) - cost,
    earns: units > 0n,
    name: account.alias || card.alias,
    bands,
    feePct,
    foreignFee: fee,
  }
}
type Model = ReturnType<typeof quoteFor>

// Within every cap interval, card values are straight lines. Look for the
// next intersection above the current leader, skipping crossings below it.
function crossover(models: Model[], preferred: boolean): string | undefined {
  if (models.length < 2 || !models.some((m) => m.bands.length > 1)) return
  const edges = [...new Set(models.flatMap((m) => m.bands.map((t) => t.start)))].sort((a, b) => a - b)
  const values = models.map(() => 0)
  const changes: { name: string; at: number }[] = []
  for (const [index, left] of edges.entries()) {
    const right = edges[index + 1] ?? Infinity
    const slopes = models.map((m) => {
      const tier = m.bands.findLast((t) => t.start <= left)!
      const net = tier.rate * m.quote.cpp - m.feePct
      return preferred ? net / m.quote.cpp : net
    })
    let x = left
    // Slopes of successive leaders increase within a given interval.
    for (let n = 0; n < models.length; n++) {
      const scores = slopes.map((s, i) => values[i] + (x - left) * s)
      const best = scores.reduce(
        (k, v, i) =>
          v > scores[k] + 1e-7 || (Math.abs(v - scores[k]) < 1e-7 && slopes[i] > slopes[k]) ? i : k,
        0,
      )
      const name = models[best].name
      if (changes.at(-1)?.name !== name) changes.push({ name, at: x })
      if (changes.length > 2) return 'Several caps apply. Enter your total to compare cards.'
      const next = Math.min(
        ...slopes.map((s, i) =>
          s > slopes[best] ? x + (scores[best] - scores[i]) / (s - slopes[best]) : Infinity,
        ),
      )
      if (next >= right || next <= x) break
      x = next
    }
    if (Number.isFinite(right))
      slopes.forEach((s, i) => {
        values[i] += (right - left) * s
      })
  }
  if (changes.length === 2) {
    const threshold = dollars(Math.floor(changes[1].at + 1e-7))
    return changes[0].name + ' up to ' + threshold + '. ' + changes[1].name + ' above ' + threshold + '.'
  }
}

function compare(a: bigint, b: bigint) {
  return a === b ? 0 : a > b ? -1 : 1
}

function evaluate(input: RankInput, warnings: string[]) {
  const { preferences, purchase } = input
  const cards = new Map(input.cards.map((c) => [c.id, c]))
  const models: Model[] = []
  const days = new Map<string, string>()
  for (const account of input.wallet) {
    if (account.disabled) continue
    const card = cards.get(account.cardId)
    if (!card) {
      warnings.push('A wallet card is missing from this catalog.')
      continue
    }
    if (purchase.acceptedNetworks && !purchase.acceptedNetworks.includes(card.network)) {
      warnings.push(card.alias + ' is not accepted here.')
      continue
    }
    const zone = card.timeZone ?? 'America/New_York'
    const day = days.get(zone) ?? issuerDay(input.asOf, zone)
    days.set(zone, day)
    models.push(quoteFor(card, account, input, day))
  }

  const preferred = (m: Model) =>
    preferences.mode === 'preferred' && m.quote.program === preferences.preferred && m.earns
  const hasPreferred = models.some(preferred)
  if (preferences.mode === 'preferred' && !hasPreferred && models.length) {
    warnings.push('No card earns your preferred currency here. Using cash equivalent.')
  }
  const objective = (a: Model, b: Model) => {
    if (preferred(a) !== preferred(b)) return preferred(a) ? -1 : 1
    // Compare net amounts in program units, including the fee converted at
    // each card's own valuation. Cross multiplication avoids division loss.
    if (preferred(a)) return compare(a.score * fixed(b.quote.cpp), b.score * fixed(a.quote.cpp))
    return compare(a.score, b.score)
  }
  // Stable sort preserves wallet order when both scores are identical.
  models.sort((a, b) => objective(a, b) || compare(a.cashEquivalent, b.cashEquivalent))
  return { models, preferred, hasPreferred, objective }
}

/** Rank validated inputs. Never query the clock or mutate the caller's state. */
export function rank(input: RankInput): RankResult {
  const warnings: string[] = []
  if (input.purchase.currency && input.purchase.currency !== 'USD') {
    warnings.push('Enter the USD equivalent for dollar limits. Showing rates only.')
    input = { ...input, purchase: { ...input.purchase, amountCents: undefined } }
  }
  const { models, preferred, hasPreferred, objective } = evaluate(input, warnings)
  const first = models[0]
  if (!first) return { winner: null, ranked: [], warnings: [...warnings, 'No eligible cards.'] }

  if (input.purchase.confidence === 'unknown')
    warnings.push('Category unknown. Confirm it to check bonus rates.')
  if (input.purchase.amountCents === undefined) {
    const message = crossover(hasPreferred ? models.filter(preferred) : models, hasPreferred)
    if (message) warnings.push(message)
  }
  // Keep the predicted winner but quantify its downside if an unconfirmed
  // category, cap or region changes eligibility. Keep the same point values.
  if (input.preferences.mode !== 'cash' && first.quote.warnings.length && first.quote.rate > 0) {
    const account = input.wallet.find((a) => a.id === first.quote.accountId)!
    const card = input.cards.find((c) => c.id === account.cardId)!
    const floor = quoteFor(card, account, input, issuerDay(input.asOf, card.timeZone), true)
    if (floor.score < first.score) {
      const { netCents, netPct } = floor.quote
      const alternative =
        netCents === null ? netPct + '%' : (netCents < 0 ? '-' : '') + dollars(Math.abs(netCents))
      first.quote.warnings.push('Without the unconfirmed bonus, expect ' + alternative + ' net.')
    }
  }
  if (first.score < 0n) warnings.push('Fees exceed the estimated rewards.')
  const ties = models.filter((m) => !objective(first, m))
  if (ties.length > 1) {
    ties.forEach((m) => {
      m.quote.tied = true
    })
    warnings.push('Equal return for ' + ties.map((m) => m.name).join(' and ') + '.')
  }

  if (hasPreferred) {
    const best = models.reduce((a, b) => (a.cashEquivalent >= b.cashEquivalent ? a : b))
    if (best.cashEquivalent > first.cashEquivalent) {
      const extra = roundedCents(best.cashEquivalent - first.cashEquivalent)
      warnings.push(
        best.name +
          (input.purchase.amountCents === undefined
            ? ' has a higher cash equivalent.'
            : ' is worth ' + dollars(extra) + ' more in cash equivalent.'),
      )
    }
  }

  if (!input.purchase.country && models.some((m) => m.foreignFee !== 0)) {
    const foreign = evaluate({ ...input, purchase: { ...input.purchase, country: 'ZZ' } }, []).models[0]
    if (foreign && foreign.quote.accountId !== first.quote.accountId) {
      warnings.push(
        'Assuming US. For a foreign purchase, check ' +
          foreign.name +
          ' (' +
          foreign.quote.netPct +
          '% net).',
      )
    }
  }
  return { winner: first.quote, ranked: models.map((m) => m.quote), warnings }
}
