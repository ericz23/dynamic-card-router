import {
  categoryLabels,
  issuerBucket,
  onlinePayment,
  type Account,
  type Card,
  type Purchase,
  type Rule,
} from '@router/contracts'

export type Tier = { start: number; rate: number; rules: Rule[] }
type Match = { rule: Rule; start: number }
const zones = new Map<string, Intl.DateTimeFormat>()

// Date-only input is already the issuer's day. An instant includes a zone.
export function issuerDay(asOf: string, zone = 'America/New_York'): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return asOf
  if (!/(?:Z|[+-]\d\d:\d\d)$/.test(asOf)) throw new RangeError('Include an offset in the timestamp')
  if (!zones.has(zone)) zones.set(zone, new Intl.DateTimeFormat('sv-SE', { timeZone: zone }))
  return zones.get(zone)!.format(new Date(asOf))
}

function matches(rule: Rule, p: Purchase, day: string) {
  return (
    (!rule.starts || rule.starts <= day) &&
    (!rule.ends || day < rule.ends) &&
    (rule.portal === undefined || rule.portal === (p.portal ?? null)) &&
    (!rule.merchants || rule.merchants.includes(p.merchant)) &&
    !rule.excludeMerchants?.includes(p.merchant) &&
    (rule.merchantsByCategory?.[p.category]?.includes(p.merchant) ?? true) &&
    !rule.excludeMerchantsByCategory?.[p.category]?.includes(p.merchant) &&
    (!rule.categories || (p.confidence !== 'unknown' && rule.categories.includes(p.category))) &&
    (!rule.countries || rule.countries.includes(p.country ?? 'US'))
  )
}

/**
 * Convert all applicable rules into spend intervals. Cap balances are local
 * copies, so browsing again, or ranking another account, cannot spend a cap.
 */
export function tiers(
  card: Card,
  account: Account,
  p: Purchase,
  day: string,
  floor: boolean,
  warn: Set<string>,
  asOf: string,
) {
  const applicable: Match[] = []
  const balances = new Map<string, number>()
  for (const rule of card.rules) {
    if (!matches(rule, p, day)) continue
    if (rule.overnight) {
      if (asOf.length === 10) {
        warn.add('Authorization time unknown. Using the standard rate.')
        continue
      }
      const hour = Number(
        new Intl.DateTimeFormat('en-US', {
          timeZone: card.timeZone ?? 'America/New_York',
          hourCycle: 'h23',
          hour: '2-digit',
        }).format(new Date(asOf)),
      )
      const weekday = new Date(day + 'T00:00:00Z').getUTCDay()
      const { days, from, until } = rule.overnight
      if (
        !((hour >= from && days.includes(weekday)) || (hour < until && days.includes((weekday + 6) % 7)))
      )
        continue
      if (floor) {
        warn.add('Authorization time may change. Using the standard rate.')
        continue
      }
    }
    if (rule.prepaid && !p.prepaid) {
      warn.add('Confirm prepayment to include ' + rule.label + '.')
      continue
    }
    if (rule.methods && !rule.methods.includes(p.method)) {
      if (p.method === 'unknown') warn.add('Confirm the payment method for ' + rule.label + '.')
      continue
    }
    if (rule.member && !account.member) {
      if (account.member === undefined) warn.add('Confirm membership to include ' + rule.label + '.')
      continue
    }
    if (rule.activation && !account.activated) {
      if (account.activated === undefined) {
        const expired = rule.activationDeadline && day > rule.activationDeadline
        warn.add(
          (expired ? 'Confirm prior activation for ' : 'Confirm activation for ') + rule.label + '.',
        )
      }
      continue
    }
    if (rule.onPayment) {
      warn.add(
        floor
          ? 'Extra reward on repayment excluded.'
          : 'Includes the additional reward earned when you pay the balance.',
      )
      if (floor) continue
    }
    if (
      rule.selected &&
      (!account.selected || !issuerBucket(rule, p.category).includes(account.selected))
    ) {
      if (!account.selected) warn.add('Set your bonus category to include ' + rule.label + '.')
      continue
    }
    if (rule.online !== undefined) {
      const online = onlinePayment(p)
      if (online !== rule.online) {
        if (online === undefined) warn.add('Confirm how you pay to include ' + rule.label + '.')
        continue
      }
    }
    if (rule.countries && !p.country) {
      warn.add(
        floor
          ? 'Region bonus excluded until country is confirmed.'
          : 'Assumes a US merchant for regional rewards.',
      )
      if (floor) continue
    }
    if (rule.categories && p.confidence === 'likely') {
      warn.add(
        floor
          ? 'Unconfirmed category bonus excluded.'
          : 'Likely ' + categoryLabels[p.category].toLowerCase() + '. Merchant coding may vary.',
      )
      if (floor) continue
    }

    // A top-category increment applies only to the increase in cycle maximum.
    let start = 0,
      previousMax: number | undefined
    if (rule.highest) {
      if (!account.cycleSpend) {
        warn.add(
          floor
            ? 'Cycle bonus excluded without spending totals.'
            : 'Assumes this is your highest-spend category.',
        )
        if (floor) continue
      } else {
        const spent = (category: Purchase['category']) =>
          issuerBucket(rule, category).reduce((sum, c) => sum + (account.cycleSpend?.[c] ?? 0), 0)
        previousMax = Math.max(0, ...rule.categories!.map(spent))
        start = previousMax - spent(p.category)
      }
    }

    const cap = rule.cap
    if (cap) {
      const known =
        account.remaining?.[cap.group] ??
        (previousMax === undefined ? undefined : cap.limitCents - previousMax)
      if (known === undefined) {
        warn.add(
          floor
            ? 'Bonus excluded until the remaining cap is set.'
            : 'Assumes the full ' + cap.period + ' cap remains. Check your spending.',
        )
        if (floor) continue
      }
      const left = Math.min(cap.limitCents - (previousMax ?? 0), known ?? cap.limitCents)
      // At 5% a 200-cent reward cap covers 4,000 cents of spend.
      const capacity =
        cap.basis === 'rewards'
          ? Math.floor((left * (card.unit === 'cash' ? 100 : 1)) / rule.rate)
          : left
      if (capacity <= 0) continue
      balances.set(cap.group, capacity)
    }
    applicable.push({ rule, start })
  }

  // At a given position only one total rate may win. Any explicit increments
  // from different buckets stack. A shared bucket is counted once per cent.
  applicable.sort((a, b) => (b.rule.priority ?? 0) - (a.rule.priority ?? 0) || b.rule.rate - a.rule.rate)
  const result: Tier[] = []
  for (let position = 0; ; ) {
    const active = applicable.filter(
      ({ start, rule }) => position >= start && (!rule.cap || balances.get(rule.cap.group)! > 0),
    )
    const total = active.find((m) => !m.rule.incremental)?.rule
    const rules = total ? [total] : []
    const used = new Set<string>()
    if (total?.cap) used.add(total.cap.group)
    let rate = total?.rate ?? card.base
    for (const { rule } of active) {
      if (!rule.incremental || (rule.cap && used.has(rule.cap.group))) continue
      if (rule.cap) used.add(rule.cap.group)
      rate += rule.rate
      rules.push(rule)
    }
    result.push({ start: position, rate, rules })

    const pending = applicable.filter((m) => m.start > position).map((m) => m.start - position)
    const length = Math.min(...pending, ...Array.from(used, (key) => balances.get(key)!))
    if (!Number.isFinite(length)) return result
    for (const key of used) balances.set(key, balances.get(key)! - length)
    position += length
  }
}
