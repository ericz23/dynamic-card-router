type Total = { currency: string; amountCents?: number }
const marker =
  /^(US\s?\$|USD\s*\$?|CA\$|C\$|CAD\s*\$?|AU\$|A\$|AUD\s*\$?|€|£|EUR|GBP|JPY|MXN|NZD|CHF|\$)\s*([\d., ]+?)(?:\s*(USD|CAD|AUD|GBP|EUR|JPY|MXN|NZD|CHF))?$/i
const symbols: Record<string, string> = {
  $: 'USD',
  US$: 'USD',
  CA$: 'CAD',
  C$: 'CAD',
  AU$: 'AUD',
  A$: 'AUD',
  '£': 'GBP',
  '€': 'EUR',
}

// Bare $ defaults to USD for the US catalog. Explicit non-USD totals can
// inform the popup but must never be treated as USD for dollar-denominated caps.
function money(raw: string): Total | undefined {
  const price = raw.replace(/\s+/g, ' ').trim().toUpperCase()
  const suffix = price.match(/^([\d., ]+)\s*(USD|CAD|AUD|GBP|EUR|JPY|MXN|NZD|CHF|€|£)$/)
  const prefix = price.match(marker)
  if (!suffix && !prefix) return undefined
  const code = (prefix?.[1] ?? suffix![2]).replace(/ /g, '')
  const inferred = symbols[code] ?? code.replace(/\$$/, '')
  if (prefix?.[3] && code !== '$' && prefix[3] !== inferred) return undefined
  const currency = prefix?.[3] ?? inferred
  const digits = (prefix?.[2] ?? suffix![1]).trim()
  if (currency !== 'USD') return { currency }
  // English and localized grouping. Do not strip arbitrary separators
  // or use floating-point arithmetic to round the label into cents.
  if (
    !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(digits) &&
    !/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?: \d{3})+)(?:,\d{1,2})?$/.test(digits)
  )
    return undefined
  const decimal = digits.match(/[.,](\d{1,2})$/)
  const whole = digits.slice(0, decimal?.index ?? digits.length).replace(/\D/g, '')
  const amountCents = Number(whole + (decimal?.[1] ?? '').padEnd(2, '0'))
  if (!Number.isSafeInteger(amountCents) || amountCents > 1_000_000_000_000) return undefined
  return { amountCents, currency }
}

const ignore =
  'script,style,noscript,template,iframe,input,textarea,select,option,[contenteditable],[role="textbox"],[hidden],[aria-hidden="true"],[inert],del,s,strike'
const action =
  /^(?:place (?:your )?order|pay(?: now| [\d.,$€£ ]+)?|confirm (?:purchase|order|payment|booking)|complete (?:purchase|order|booking)|submit (?:order|payment)|book now|buy now)$/i
const summary =
  /^(?:order summary|review (?:your )?order|payment details|booking summary|purchase summary)$/i
const label =
  /^(?:order total|grand total|total due(?: today)?|total today|amount due(?: today)?|total to pay|total)(?=\s|:|[$€£]|$)\s*:?\s*/i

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

// Some hosted checkout pages switch to authentication at the same URL.
// Only detect the presence of visible controls. Never inspect entered values.
export function showsSignIn(doc: Document) {
  return [...doc.querySelectorAll('input[type="password"],input[autocomplete="one-time-code"]')].some(
    rendered,
  )
}

function shortText(el: Element, depth = 0): string {
  if (depth > 3 || el.childNodes.length > 10 || el.closest(ignore) || !rendered(el)) return ''
  let text = ''
  for (const node of el.childNodes) {
    if (node.nodeType === 3) text += node.nodeValue
    if (node.nodeType === 1) text += ' ' + shortText(node as Element, depth + 1)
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

function readTotal(doc: Document): Total | undefined {
  const rows = doc.querySelectorAll(
    'p,dt,th,td,span,b,strong,div,h2,h3,h4,[data-order-total],[data-testid="grand-total"]',
  )
  let result: Total | undefined
  for (let i = 0; i < Math.min(2400, rows.length); i++) {
    const row = rows[i]
    const marked = row.matches('[data-order-total],[data-testid="grand-total"]')
    // Filter to candidate labels before checking layout or reading descendants.
    if (
      !marked &&
      (row.firstChild?.nodeType !== 3 ||
        row.closest(ignore) ||
        !label.test(row.firstChild.nodeValue?.slice(0, 100).trim() ?? ''))
    )
      continue
    const text = shortText(row)
    if (!text || (!marked && !label.test(text))) continue
    let value = text.replace(label, '')
    if (!value && row.nextElementSibling) value = shortText(row.nextElementSibling)
    const next = money(value)
    if (!next) continue
    if (result && (result.amountCents !== next.amountCents || result.currency !== next.currency))
      return undefined
    result = next
  }
  return result
}

export function checkoutSignals(doc: Document, knownRoute: boolean) {
  const hasSummary = hasLabel(doc, 'h1,h2,h3,h4,[role="heading"],legend', summary)
  const button = 'button,[role="button"]'
  const hasAction = hasLabel(doc, button, action)
  const total = knownRoute || hasSummary || hasAction ? readTotal(doc) : undefined
  const checkout = knownRoute
    ? !!(hasSummary || hasAction || total)
    : !!(hasAction && (hasSummary || total))
  const shopping = checkout || hasSummary || hasLabel(doc, button, /^add to (?:cart|bag|basket)$/i)
  return { shopping, checkout, total: checkout ? total : undefined }
}
