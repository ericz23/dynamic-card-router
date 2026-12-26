# Merchant coverage at M2

The extension recognizes 17 sellers and services. Each mapping below has a synthetic URL test. These tests cover how the extension interprets evidence, not how a bank will classify a particular order. Live checkout markup can change.

| Store or service | Recognized host or route | Initial category |
|---|---|---|
| Amazon | amazon.com | Online retail, likely |
| Target | target.com | Retail |
| Walmart | walmart.com | Retail |
| Apple | apple.com/shop, apple.com/store, apple.com/checkout | Online retail |
| Nike | nike.com | Online retail |
| DoorDash | doordash.com | Delivery, likely |
| Uber Eats | ubereats.com | Delivery, likely |
| Instacart | instacart.com | Online groceries, likely |
| Whole Foods Market | wholefoodsmarket.com | Online groceries, likely |
| United Airlines | united.com | Airfare |
| Delta Air Lines | delta.com | Airfare |
| Hilton | hilton.com | Hotel |
| Marriott | marriott.com | Hotel |
| Expedia | expedia.com | Travel, likely |
| Chase Travel | chasetravel.com, travel.chase.com | Travel through Chase |
| Netflix | netflix.com | Streaming |
| Spotify | spotify.com | Streaming |

Exact host matching allows a small set of explicit prefixes such as www, m and shop. Main bank sites stay excluded. The extension can recognize a Stripe or PayPal checkout separately from the seller. A hosted page starts without seller identity, and only the extension worker can associate it with a prior shop in that tab.

## What triggers a recommendation

On a known checkout route, the detector looks for visible evidence such as an order summary, a purchase button or a labeled final total. Elsewhere it requires a purchase action plus a summary or total to show the overlay. A cart button alone never triggers it. A payment method button does not establish which method was selected.

English checkout labels and explicit dollar amounts are the primary scope. A bare dollar sign is treated as USD. Distinct conflicting totals, installment offers and unlabeled item prices require manual entry. For other recognized currencies, enter the equivalent in USD. A website's country and processor can affect eligibility even if prices are in dollars.

Checks are limited to the main document and skip fields, payment frames and common sensitive routes. They do not capture screenshots, read account values or send merchant data to an API. Path exclusions are best effort, so restrict site access in Chrome if needed.

## Regression tests

Run `pnpm exec vitest run tests/unit/merchants.test.ts` at the repository root. Add a hostname case and a small HTML example when a merchant changes its checkout. Use fabricated prices and omit account data, URLs with tokens and copied customer information.
