type Total = { currency: string; amountCents?: number; foreignMinor?: number }

const symbols = new Map(
  Object.entries({
    $: 'USD',
    US$: 'USD',
    $US: 'USD',
    CA$: 'CAD',
    C$: 'CAD',
    $CA: 'CAD',
    AU$: 'AUD',
    A$: 'AUD',
    NZ$: 'NZD',
    HK$: 'HKD',
    S$: 'SGD',
    MX$: 'MXN',
    NT$: 'TWD',
    R$: 'BRL',
    '€': 'EUR',
    '£': 'GBP',
    '₹': 'INR',
    '₩': 'KRW',
    '₫': 'VND',
    '₱': 'PHP',
    '₡': 'CRC',
    '฿': 'THB',
    'JP¥': 'JPY',
    'CN¥': 'CNY',
  }),
)
const dollarCodes = new Set([
  'USD',
  'CAD',
  'AUD',
  'MXN',
  'NZD',
  'SGD',
  'HKD',
  'TWD',
  'CLP',
  'COP',
  'ARS',
])
const currencies = new Set([
  ...dollarCodes,
  ...symbols.values(),
  'CHF',
  'SEK',
  'NOK',
  'DKK',
  'PLN',
  'CZK',
  'KWD',
  'BHD',
  'OMR',
  'AED',
  'ZAR',
  'TRY',
  'ILS',
  'PEN',
])
const noFraction = new Set(['JPY', 'KRW', 'CLP', 'VND'])
const threeDigits = new Set(['KWD', 'BHD', 'OMR'])

function currencyCode(value: string) {
  const symbol = symbols.get(value)
  if (symbol) return symbol
  if (currencies.has(value)) return value
  // ISO code with an additional local symbol, e.g. USD $ or EUR €.
  const code = value.slice(0, 3)
  const mark = value.slice(3)
  if (currencies.has(code) && (symbols.get(mark) === code || (mark === '$' && dollarCodes.has(code))))
    return code
}

function parseCurrency(before: string, after: string) {
  if (!before) return currencyCode(after)
  if (!after) return currencyCode(before)
  const left = currencyCode(before)
  const right = currencyCode(after)
  if (left && left === right) return left
  if (before === '$' && right && dollarCodes.has(right)) return right
  if (after === '$' && left && dollarCodes.has(left)) return left
}

// Convert only well-formed labels. Keep non-USD minor units separate so
// the caller can invalidate a manual USD equivalent on a cart change.
function money(raw: string): Total | undefined {
  const price = raw.normalize('NFKC').replace(/\s+/g, ' ').trim().toUpperCase()
  const parts = price.match(/^([^\d]*)(\d(?:[\d.,'’ ]*\d)?)([^\d]*)$/)
  if (!parts) return undefined
  const currency = parseCurrency(parts[1].replace(/ /g, ''), parts[3].replace(/ /g, ''))
  if (!currency) return undefined
  const precision = noFraction.has(currency) ? 0 : threeDigits.has(currency) ? 3 : 2
  const digits = parts[2].replace(/’/g, "'").replace(/ *([.,]) */g, '$1')
  // A comma or dot before one or two digits is decimal. Three-digit groups
  // otherwise use a single consistent separator, distinct from the decimal.
  const suffix = digits.match(/([.,])(\d{1,3})$/)
  const decimal = suffix && suffix[2].length <= precision ? suffix : undefined
  const whole = digits.slice(0, decimal?.index ?? digits.length)
  if (decimal && whole.includes(decimal[1])) return undefined
  if (!/^(?:\d+|\d{1,3}([.,' ])\d{3}(?:\1\d{3})*)$/.test(whole)) return undefined
  const minor = Number(whole.replace(/\D/g, '') + (decimal?.[2] ?? '').padEnd(precision, '0'))
  if (!Number.isSafeInteger(minor) || minor > 1_000_000_000_000) return undefined
  return currency === 'USD' ? { currency, amountCents: minor } : { currency, foreignMinor: minor }
}

const ignore =
  'script,style,noscript,template,iframe,input,textarea,select,option,[contenteditable],[role="textbox"],[hidden],[aria-hidden="true"],[inert],del,s,strike'
const action =
  /^(?:place (?:your )?order|pay(?: now| [\d.,$€£ ]+)?|confirm (?:purchase|order|payment|booking)|complete (?:purchase|order|booking)|submit (?:order|payment)|book now|buy now|pay and confirm|pagar(?: ahora)?|realizar pedido|confirmar (?:pedido|compra|pago)|payer(?: maintenant)?|confirmer la commande|jetzt (?:bezahlen|kaufen)|zahlungspflichtig bestellen|paga ora|pagar agora|finalizar compra|注文を確定する|确认支付|立即付款)$/i
const summary =
  /^(?:order summary|review (?:your )?order|payment details|booking summary|purchase summary|resumen (?:del pedido|de compra)|récapitulatif de (?:la |votre )?commande|bestellübersicht|riepilogo ordine|resumo do pedido|注文内容|订单摘要)\s*:?$/i
const label =
  /^(?:order total|grand total|total due(?: today)?|total today|amount due(?: today)?|total to pay|total (?:del pedido|a pagar|da pagare|à payer|de la commande|do pedido)|importe total|montant total|gesamtsumme|gesamtbetrag|gesamt|endsumme|totale|total|合計|お支払い金額|订单总额|应付金额)(?=\s|[:：]|[$€£₹₩₡]|$)\s*[:：]?\s*/i
const privateHeading =
  /^(?:(?:sign|log) ?in|create (?:an |your )?account|my account|account (?:details|settings)|(?:your |payment |order )?receipt|(?:your )?(?:(?:order|booking) details|(?:order|booking|purchase|payment) (?:(?:is |has been )?(?:confirmed|received|successful|completed?|placed)|history|confirmation))|thank(?:s| you)(?=[.!]?$)|thank(?:s| you) for (?:your|the) (?:order|purchase|payment)|iniciar sesión|mi cuenta|gracias por (?:su|tu) compra|pedido confirmado|confirmation de commande|mon compte|bestellbestätigung)(?:\b|$)/i
const heading = 'h1,h2,h3,h4,[role="heading"],legend'
const button = 'button,[role="button"]'

// Only visit bounded label subtrees. Never use a document's text, form
// values or iframe documents. Skip crossed-out and hidden estimates.
function rendered(el: Element): boolean {
  if (el.closest('[hidden],[aria-hidden="true"],[inert]')) return false
  if (typeof el.checkVisibility === 'function') {
    return el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  }
  for (let node: Element | null = el; node; node = node.parentElement) {
    const style = (node as HTMLElement).style
    if (style?.display === 'none' || style?.visibility === 'hidden' || style?.opacity === '0')
      return false
  }
  return true
}

// Some shops switch to authentication or a receipt at the same URL.
export function showsPrivatePage(doc: Document) {
  return (
    [...doc.querySelectorAll('input[type="password"],input[autocomplete~="one-time-code"]')].some(
      rendered,
    ) || hasLabel(doc, 'h1,h2,[role="heading"][aria-level="1"]', privateHeading)
  )
}

// text-decoration is drawn through descendants without being inherited.
// Check ancestors only once per price subtree, then each nested price.
function crossedOut(el: Element, checkParents: boolean) {
  for (let node: Element | null = el; node; node = node.parentElement) {
    const style = node.ownerDocument.defaultView?.getComputedStyle(node)
    if (
      style?.textDecorationLine.includes('line-through') ||
      style?.textDecoration.includes('line-through')
    )
      return true
    if (!checkParents) break
  }
  return false
}

function shortText(el: Element, depth = 0, price = false): string {
  if (depth > 3 || el.childNodes.length > 10 || el.closest(ignore) || !rendered(el)) return ''
  if (price && crossedOut(el, depth === 0)) return ''
  let text = ''
  for (const node of el.childNodes) {
    if (node.nodeType === 3) text += node.nodeValue
    if (node.nodeType === 1) text += ' ' + shortText(node as Element, depth + 1, price)
    if (text.length > 100) return ''
  }
  return text.trim().replace(/\s+/g, ' ')
}

function hasLabel(doc: Document, selector: string, pattern: RegExp) {
  const nodes = doc.querySelectorAll(selector)
  for (let i = 0; i < Math.min(80, nodes.length); i++) {
    if (pattern.test(shortText(nodes[i]))) return true
  }
  return false
}

// Only top-level frame metadata is a signal. No frame URL, document,
// field names or user-entered values are accessed.
function hasPaymentFrame(doc: Document) {
  const frames = doc.querySelectorAll('iframe[title]')
  for (let i = 0; i < Math.min(frames.length, 40); i++) {
    const frame = frames[i]
    const name = frame.getAttribute('title')?.slice(0, 80) ?? ''
    if (
      /\b(?:checkout|payment(?:s)?|card number|card details|credit card|secure card|tarjeta|paiement)\b/i.test(
        name,
      ) &&
      rendered(frame)
    )
      return true
  }
  return false
}

const explicit =
  '[data-order-total],[data-testid="grand-total"],[data-testid="order-total"],[data-test="order-total"]'
const recurring = /^(?:\/\s*(?:mo|month|yr|year)|per (?:month|year)|monthly|installments?|[x×]\s*\d+)/i
function priceFromRow(row: Element) {
  const text = shortText(row, 0, true)
  if (!text || (!row.matches(explicit) && !label.test(text))) return
  let value = text.replace(label, '')
  let sibling = row.nextElementSibling
  if (!value && sibling) {
    value = shortText(sibling, 0, true)
    sibling = sibling.nextElementSibling
  }
  // Handle a split symbol, number and trailing ISO code. Do not silently
  // accept the first of two prices or a separately marked installment.
  if (sibling && currencyCode(value.toUpperCase())) {
    value += shortText(sibling, 0, true)
    sibling = sibling.nextElementSibling
  }
  if (sibling && value) {
    const suffix = shortText(sibling, 0, true)
    if (recurring.test(suffix) || money(suffix)) return
    if (currencyCode(suffix.toUpperCase())) value += suffix
  }
  return money(value)
}

function readTotal(doc: Document): Total | undefined {
  // Explicit final-price hooks are checked even on long carts. Look for
  // conflicting public labels before accepting any of their values.
  const rows = doc.querySelectorAll('p,dt,th,td,span,b,strong,div,h2,h3,h4')
  const candidates = new Set(doc.querySelectorAll(explicit))
  for (let i = 0; i < Math.min(2400, rows.length); i++) {
    const row = rows[i]
    if (
      row.firstChild?.nodeType === 3 &&
      !row.closest('[contenteditable],[role="textbox"]') &&
      label.test(row.firstChild.nodeValue?.slice(0, 100).trim() ?? '')
    )
      candidates.add(row)
  }

  if (candidates.size > 80) return undefined
  let result: Total | undefined
  for (const row of candidates) {
    const next = priceFromRow(row)
    if (!next) continue
    if (
      result &&
      (result.amountCents !== next.amountCents ||
        result.foreignMinor !== next.foreignMinor ||
        result.currency !== next.currency)
    )
      return undefined
    result = next
  }
  return result
}

export function checkoutSignals(doc: Document, paymentRoute: boolean) {
  const hasSummary = hasLabel(doc, heading, summary)
  const hasAction = hasLabel(doc, button, action)
  const frame = hasPaymentFrame(doc)
  const total = paymentRoute || hasSummary || hasAction || frame ? readTotal(doc) : undefined
  const checkout = !!((hasAction || frame) && (hasSummary || total || (frame && hasAction)))
  const shopping =
    checkout || frame || hasSummary || hasLabel(doc, button, /^add to (?:cart|bag|basket)$/i)
  const routeCheckout = paymentRoute && !!(hasSummary || hasAction || frame || total)
  return { shopping, checkout, routeCheckout, total: checkout || routeCheckout ? total : undefined }
}
