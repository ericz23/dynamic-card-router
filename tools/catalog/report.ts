import { cards, catalogVersion } from '@router/catalog'
import type { Card } from '@router/contracts'
import { merchantCoverage } from '@router/merchants'
import imported from '../../data/overture-us.json'

function limits(card: Card) {
  const conditions = new Set<string>()
  for (const r of card.rules) {
    if (r.merchants || r.excludeMerchants || r.merchantsByCategory || r.excludeMerchantsByCategory)
      conditions.add('merchant restrictions')
    if (r.portal !== undefined) conditions.add(r.portal ?? 'direct booking')
    if (r.countries) conditions.add(r.countries.join('/'))
    if (r.methods) conditions.add(r.methods.join('/'))
    if (r.prepaid) conditions.add('prepayment')
    if (r.online) conditions.add('online payment')
    if (r.onPayment) conditions.add('repayment')
    if (r.member) conditions.add('membership')
    if (r.activation) conditions.add('activation')
    if (r.selected) conditions.add('category choice')
    if (r.highest) conditions.add('cycle spending')
    if (r.cap) {
      const { group, limitCents, basis, period } = r.cap
      conditions.add(group + ' $' + limitCents / 100 + ' ' + (basis ?? 'spend') + ' per ' + period)
    }
    if (r.starts || r.ends)
      conditions.add((r.starts ?? 'open') + ' to ' + (r.ends ?? 'open') + ' (end exclusive)')
    if (r.notice) conditions.add(r.notice)
  }
  if (card.notes) conditions.add(card.notes)
  return [...conditions].join(' · ') || 'Standard earning rate'
}

function table(headers: string[], rows: string[][]) {
  const line = (cells: string[]) =>
    '| ' + cells.map((x) => x.replaceAll('|', '\\|').replaceAll('\n', ' ')).join(' | ') + ' |'
  return [line(headers), line(headers.map(() => '---')), ...rows.map(line)].join('\n')
}

// Pure and deterministic. Neither the browser profile nor the network is read.
export function coverageReport() {
  const stores = merchantCoverage
  if (stores.length !== 250 || new Set(stores.map((s) => s.id)).size !== stores.length)
    throw new Error('Expected 250 distinct merchant IDs')
  const checkout = stores.filter((m) => m.checkout === 'synthetic').length
  const priced = stores.filter((m) => m.amount === 'synthetic').length
  const products = cards.map((c) => [
    '[' + c.name + '](' + c.source + ') · ' + c.alias,
    c.verified,
    c.base + (c.unit === 'cash' ? '%' : '×') + ' · ' + c.program,
    c.feePct + '%',
    c.unit === 'cash' ? 'Cash' : c.cpp + '¢ / ' + (c.cashCpp ? c.cashCpp + '¢' : 'unverified'),
    limits(c),
  ])
  const merchants = stores.map((m) => [
    '[' + m.name + '](' + m.url + ')',
    m.category + (m.portal ? ' · booking portal' : ''),
    m.confidence,
    m.checkout,
    m.amount,
    m.reviewed,
  ])
  return (
    [
      '# Card Router coverage · ' + catalogVersion,
      'Regenerate locally with `pnpm coverage:report`. The catalog audit checks that this file matches the bundled rules and merchant fixtures.',
      '**' +
        products.length +
        ' US products** · **' +
        stores.length +
        ' curated merchants** · **' +
        imported.length.toLocaleString('en-US') +
        ' [estimated domains](merchants.md)** · **' +
        checkout +
        ' simulated checkouts** · **' +
        priced +
        ' simulated totals**',
      '## Cards',
      'Product links open issuer information. Base rates apply per US dollar. FX is the modeled foreign transaction fee. Values show the editable estimate and the fixed cash value per point or mile. Unverified cash values contribute zero in Cashback mode. User-defined cards stay on the device and are excluded.',
      'Rates can depend on merchant coding, account eligibility and available spending limits. See [selection evidence](selection.md), [review notes](catalog.md) and [airline and hotel rules](travel-cards.md).',
      table(
        ['Product', 'Reviewed', 'Base', 'FX', 'Value / cash', 'Conditions and assumptions'],
        products,
      ),
      '## Merchants',
      'Each linked storefront has a [fixture test](../tests/unit/merchants-coverage.test.ts). Aliases and additional services on the same storefront count once. Confidence describes the predicted category. Actual issuer codes can differ.',
      'Synthetic means a controlled top-level checkout or amount test. ' +
        (stores.length - checkout) +
        ' merchants have no verified checkout fixture. ' +
        (stores.length - priced) +
        ' fixtures lack totals. Manual means the popup can accept a USD estimate. Hidden payment frames, conflicting prices and unrecognized currency formats can also leave any merchant without a usable total. The toolbar can still compare rates.',
      'These dates describe fixture review. See [merchant limitations](merchants.md) for live-site testing and privacy boundaries.',
      table(['Merchant', 'Category', 'Confidence', 'Checkout', 'Total', 'Reviewed'], merchants),
    ].join('\n\n') + '\n'
  )
}
