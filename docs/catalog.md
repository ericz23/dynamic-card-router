# M2 catalog review

**US consumer sample · 25 December 2026 · revision 2026-12-25.2**

Eleven cards exercise different reward rules. This is an engineering sample. The [selection worksheet](../data/coverage.json) has eleven candidate search terms and a shared anchor. Search measurements and national ranking are pending. Existing accounts may have different terms. The extension estimates eligible purchases using issuer information, user-entered account status and the merchant signals it can observe.

## Data attribution and method

Adapted from [OpenCard DB v0.4.5](https://github.com/thedavidweng/opencard-db/tree/v0.4.5) by thedavidweng and contributors, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes include filtering to eleven products, extracting and renaming fields, mapping categories to predicates, correcting fees and limits and adding dated offers. No issuer artwork is included. The authors and issuers do not endorse this project.

The [pinned extract](../data/opencard-v0.4.5.json) retains provider verification dates, base rates, fees and tier information for review. The [reviewed mappings](../packages/catalog/src/index.ts) use the source IDs, issuer links, networks, base rates and fees with explicit corrections. Numeric category rules come from issuer review because descriptions alone cannot determine eligibility. The runtime never interprets provider descriptions or sends wallet information to a data provider.

## Product review

| Product and source | Decision for M2 |
| --- | --- |
| [Amex Gold](https://www.americanexpress.com/us/credit-cards/card/gold-card/) | Correct a missing $50,000 restaurant cap and a stale 2.7% foreign fee. Apply 4x at restaurants including [eligible US delivery](https://www.americanexpress.com/en-us/credit-cards/credit-intel/rose-gold-card/) within the shared limit. US supermarkets have a separate $25,000 cap. Limit direct 3x airfare to identified airlines or Amex Travel. |
| [Blue Cash Everyday](https://www.americanexpress.com/us/credit-cards/card/blue-cash-everyday/) | Keep three separate $6,000 US limits. [Retail categories](https://www.americanexpress.com/us/rewards-info/retail.htm) exclude superstores from supermarkets and limit online retail to physical goods. Retain the [2.7% fee](https://www.americanexpress.com/content/dam/amex/en-us/company/legal/cardmember-agreements/public-site-2026-q1-pdf-cmas/cps-lending/blue-cash-everyday-03-31-2026.pdf). |
| [Apple Card](https://www.apple.com/apple-card/) | Direct Apple purchases earn 3%. Require explicit Apple Pay for the partner rate and general 2%. Limit partner coverage to the merchants listed in the code. Booking.com has an additional link requirement and is omitted. |
| [Venture X](https://www.capitalone.com/credit-cards/venture-x/) | Keep 2x base and [portal-specific rates](https://www.capitalone.com/learn-grow/money-management/ways-to-redeem-venture-miles/) for flights, hotels and car rentals. A travel credit valuation of 1¢ per mile is an estimate. No fixed general cash value was verified, so guaranteed cash counts zero. |
| [Prime Visa](https://creditcards.chase.com/cash-back-credit-cards/amazon-prime-rewards) | Confirmed membership raises eligible Amazon, Whole Foods and Chase Travel rates from 3% to 5%. Instacart and Amazon Pay at unrelated sellers do not receive these merchant bonuses. |
| [Freedom Flex](https://creditcards.chase.com/cash-back-credit-cards/freedom/flex) | Chase [removed the 3% foreign fee on 21 September 2026](https://media.chase.com/news/chase-freedom-flex-more-travel-value). Use 0% and retain an account override. Split the 5% tier into an extra 4% on top of ordinary earnings. |
| [Freedom Unlimited](https://creditcards.chase.com/cash-back-credit-cards/freedom/unlimited) | Keep 1.5% base, 3% on eligible dining and drugstores, 5% through Chase Travel and the [3% foreign fee](https://creditcards.chase.com/compare-credit-cards?list=36%2C56%2C71). |
| [Sapphire Preferred](https://creditcards.chase.com/rewards-credit-cards/sapphire/preferred) | Add the [3x gas rate](https://media.chase.com/news/Meet-the-New-Chase-Sapphire-Preferred) missing in the feed. Keep Target, Walmart and wholesale clubs out of online grocery bonuses. Follow [issuer categories](https://www.chase.com/personal/credit-cards/rewards-category-faq) for streaming and travel. |
| [Sapphire Reserve](https://creditcards.chase.com/rewards-credit-cards/sapphire/reserve) | The US personal card earns 8× through Chase Travel, 4× on direct flights and hotel stays, 3× on dining and eligible delivery, and 1× otherwise. Direct bonuses require a recognized airline or hotel and exclude third-party portals. Automatic detection covers Delta, United, Hilton and Marriott. Estimates assume no annual travel credit or The Edit credit applies. Credited amounts earn no points. [Cash redemptions](https://www.chase.com/personal/credit-cards/education/basics/how-chase-ultimate-rewards-works) use 1¢ per point. |
| [Discover it Cash Back](https://www.discover.com/credit-cards/cash-back/it-card/) | Keep 1% base, 5% after activation, one $1,500 quarterly limit and the feed's zero foreign fee. First-year match is outside the routing objective. |
| [Active Cash](https://creditcards.wellsfargo.com/active-cash-credit-card/) | Verified constant 2% and 3% foreign fee. This provides the domestic flat-rate reference. |

Both Freedom products track rewards as points redeemable at 1¢ each. The [Sapphire Preferred cash value](https://www.chase.com/personal/credit-cards/education/rewards-benefits/sapphire-preferred-earning-redeeming-points) is also 1¢. Eligible Amex [statement credits](https://www.americanexpress.com/en-us/credit-cards/credit-intel/american-express-points-value/) use 0.6¢. The starting estimated redemption value is 1¢ per point, editable separately from the cash value.

## Rotations and limits

- **Freedom Flex.** [Q4 2026](https://media.chase.com/news/chase-freedom-2026-q4-categories) includes eligible groceries, dining and qualifying Red Cross donations. Activation was due December 14. Eligible dining earns 7% before the shared cap is exhausted. [Q1 2027](https://media.chase.com/news/chase-freedom-2027-q1-categories) covers groceries and select streaming subscriptions with a March 14 activation deadline.
- **Discover.** The [Q4 2026 calendar](https://www.discover.com/credit-cards/cash-back/cashback-calendar.html) covers restaurants, entertainment and utilities. [Q1 2027](https://www.capitalone.com/about/newsroom/discover-reveals-5-percent-cash-back-categories-for-q1-2027/) covers groceries, home improvement and department stores. M2 models restaurants, entertainment and groceries only. No retroactive enrollment is assumed.
- Each activation control records the user's status with their issuer. It cannot enroll them. Quarterly rules expire on April 1, 2027. Later schedules require a reviewed update. Rule windows use New York civil dates as a planning assumption. Submission and posting dates may differ.
- Some rules require signals that the demo does not yet collect on arbitrary sites. Portal, partner and service-specific bonuses only apply to recognized identifiers. Prepaid hotel and rental distinctions, selected vacation rentals, purchases via mobile apps, EV charging, targeted offers and credits are outside this sample. The extension never infers a prepaid booking or an Apple Pay selection from the merchant name alone.

## Checks and refresh

1. Run `pnpm catalog:audit` and `pnpm exec vitest run tests/unit/catalog.test.ts` offline. The tests cover the missing Gold cap, corrected fees, partial caps, Flex stacking, program eligibility and invalid provider input.
2. Run `pnpm catalog:refresh` for the pinned release, `pnpm catalog:refresh v0.4.5` for an explicit tag, or `pnpm catalog:refresh /path/to/cards-all.json` for a local OpenCard export. The import reads public product data only. It reports fields that changed and writes a fresh review candidate under the ignored `.catalog-candidates/` directory. Errors leave the extension unchanged.
3. Compare the candidate with the pinned extract, inspect relevant issuer terms and update the source file, tag references, mappings, dates, corrections and tests together in a reviewed change. Re-run `pnpm check` and reload the unpacked extension. Revisit source data weekly and before each quarter. Avoid using these rules for historical transactions.

## Which discrepancies change the winner?

Source review and integration took approximately seven minutes of the December 25 development pass. The three examples below are covered by regression tests. I checked the same fields in the public product views of a second [67.CREDIT dataset](https://67.credit/data). That check uses published records, not a subscription or a live API dependency.

| $100 example | OpenCard-derived prediction | Reviewed prediction | Secondary check |
| --- | --- | --- | --- |
| Dining after the Gold restaurant cap is exhausted, against Active Cash | Gold at $4 | Active Cash at $2 beats Gold at $1 | [Gold](https://67.credit/card/amex-gold) shows the $50,000 cap. |
| Foreign general purchase using Flex or Active Cash | Active Cash at −$1 | Flex at $1 | [Flex](https://67.credit/card/chase-freedom-flex) still reports a 3% fee. Its May review predates Chase's September change. |
| Confirmed gas station, Sapphire Preferred or Active Cash | Active Cash at $2 | Sapphire Preferred at $3 | [Sapphire](https://67.credit/card/chase-sapphire-preferred) includes 3x gas. |

Use verified issuer terms when providers disagree. Retain manual review before expanding to fifty products. No source in this comparison is queried at checkout.
