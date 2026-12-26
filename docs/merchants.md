# Merchant coverage at M3

The [merchant catalog](../packages/merchants/src/catalog.ts) lists **250 storefronts and services** for US shoppers. Each entry has a stable ID, service name, example HTTPS URL, predicted category, confidence and fixture review date. Aliases and alternate service paths add no extra rows. For example, an Amazon shopping cart and Prime Video can earn different rewards with one seller.

| Coverage           | Entries | What the tests establish                                                                                                            |
| ------------------ | ------: | ----------------------------------------------------------------------------------------------------------------------------------- |
| Merchant identity  |     250 | The example URL and aliases map to the expected identity. A lookalike domain cannot claim it.                                       |
| Synthetic checkout |     246 | A simulated checkout with visible purchase evidence triggers a recommendation request. Four gas brands have identity checks only.   |
| Synthetic amount   |     218 | A simulated order summary yields the expected total. The remaining 32 entries assume manual input, including subscriptions and gas. |

The review date records checks of the local mappings and simulated HTML. No live checkout or issuer posting code is certified by these tests. The same generic detection logic runs on all shops, including ones marked manual or unverified. Enter a total when a real checkout uses unfamiliar markup or hides its amount.

## How matching works

The detector uses public suffix data, exact hosts, explicit aliases and a small set of storefront prefixes. A more specific service path wins over a merchant default. Query strings are ignored. Only route-style hash paths participate in local matching. For a multi-service booking site, a clear flight, hotel or rental-car route refines the category with reduced confidence. The seller stays the booking site. Direct airline, hotel and rental bonuses have separate lists.

Public Chase, Citi, American Express and Capital One travel storefronts and Capital One Entertainment have portal IDs. The detector excludes common banking, email, health, account, login and receipt routes. It also suppresses pages with visible password or one-time-code fields or familiar sign-in and confirmation headings. These checks are best effort. Chrome's site access settings can limit the extension further.

Stripe Checkout, PayPal checkout and Shop Pay are recognized payment destinations. A fresh visit has no seller identity. Only the extension worker can associate a redirect with an eligible recent seller in the same tab. A payment button alone cannot establish the chosen payment method.

## Checkout and total detection

On a recognized checkout route the extension requires a visible summary, final action, labeled amount or payment frame. On other pages it requires two signals, including a final action or payment frame. A product price, cart button or browsing page alone cannot trigger the overlay. A recognized shop can still show a toolbar recommendation when only an inaccessible payment frame is present.

The detector reads short labels in the top document. It can recognize a payment frame by its public title. It never opens a frame, reads a field value or sends raw URLs, page text or HTML with a recommendation request.

- Visible final totals can use decimal dots or commas and common thousands separators. The detector recognizes selected checkout phrases in English, Spanish, French, German, Italian, Portuguese, Japanese and Chinese.
- Subtotals, separate shipping, taxes, tips, discounts and installment amounts are excluded. Conflicting totals require manual entry.
- A bare dollar sign means USD. Explicit codes and recognized symbols can identify other currencies. Non-USD amounts stay in their original currency. Enter a USD equivalent for dollar thresholds and caps. No exchange rate is fetched.

## Regression checks

Run `pnpm exec vitest run tests/unit/merchants*.test.ts` at the repository root. The [coverage tests](../tests/unit/merchants-coverage.test.ts) exercise every identity and [signal tests](../tests/unit/merchants-signals.test.ts) cover rerenders, currencies, negative examples and inaccessible frames. Use fabricated totals and omit personal details, customer records and URL tokens. See [browser testing](testing.md) for the full extension workflow.
