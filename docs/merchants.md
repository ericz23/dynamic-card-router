# Merchant coverage at M4

The [runtime merchant catalog](../packages/merchants/src/reviewed.ts) built from the [source fixtures](../packages/merchants/src/catalog.ts) lists **250 storefronts and services** for US shoppers. Each entry has a stable ID, service name, example HTTPS URL, predicted category, confidence and fixture review date. Aliases and alternate service paths add no extra rows. For example, an Amazon shopping cart and Prime Video can earn different rewards with one seller.

| Coverage           | Entries | What the tests establish                                                                                                            |
| ------------------ | ------: | ----------------------------------------------------------------------------------------------------------------------------------- |
| Merchant identity  |     250 | The example URL and aliases map to the expected identity. A lookalike domain cannot claim it.                                       |
| Synthetic checkout |     246 | A simulated checkout with visible purchase evidence triggers a recommendation request. Four gas brands have identity checks only.   |
| Synthetic amount   |     218 | A simulated order summary yields the expected total. The remaining 32 entries assume manual input, including subscriptions and gas. |

The review date records checks of the local mappings and simulated HTML. No live checkout or issuer posting code is certified by these tests. The same generic detection logic runs on all shops, including ones marked manual or unverified. Enter a total when a real checkout uses unfamiliar markup or hides its amount.

## Merchant type and payment channel

The [50 merchant types](../packages/contracts/src/categories.json) are available for corrections and custom cards. **Other** is a positive choice for a business outside the named types. **Unclassified** means the category is unknown. Users must choose a type before saving a correction. The popup treats an observed checkout as online by default and lets the shopper correct that assumption. Paying in person does not change the saved merchant type. The [card catalog](catalog.md) explains issuer-specific eligibility and support for legacy categories.

## Approved curated defaults

The [42 reviewed identities](curated-inspection-v2.md) include 37 mixed businesses and five marketplaces. Topdeck keeps the original IDs, aliases, portals, country hints and checkout fixtures. All 27 new defaults and all service refinements are estimates. The 15 retained defaults keep their earlier confidence setting. The other 208 curated entries use the [unflagged decisions](../data/curated-categories-v2.json). Of these, 118 received new defaults and 90 retained their labels.

Specific [service paths](../packages/merchants/src/services.ts) distinguish products such as a mobile plan at Xfinity or a restaurant at a resort. Unsupported and conflicting routes keep the default. Service estimates have synthetic coverage only. A correction for a recognized service such as warehouse fuel is saved separately from the main store. Costco Travel uses its own booking-agency ID. No direct airline, hotel or rental-car status comes from the path alone.

AliExpress, eBay, Etsy and Mercari default to retail. Instacart defaults to groceries. Supported store paths can suggest a different category, such as wholesale for Costco or drugstore for CVS. The seller does not inherit merchant-specific benefits through a marketplace. Corrections on these five sites are temporary. Old platform-wide overrides stay in the local profile and are ignored. A new route clears the temporary choice.

Existing custom online grocery and online retail rates still apply to equivalent grocery, retail, department store, home improvement and furniture purchases when the payment channel is online. A saved travel rate also follows a legacy travel default to travel agency, vacation rental or cruise. A specific rate for the new category takes priority. A changed service or a superstore does not inherit a grocery rate.

## Estimated domains

[Overture Maps Places](https://docs.overturemaps.org/guides/places/) supplies US business listings for the [15,000 additional domains](../data/overture-us.json). This snapshot uses [release 2026-12-16.0](https://docs.overturemaps.org/blog/2026/12/16/release-notes/). The business type predicts the category. It cannot tell us what a bank will see at settlement. Some listings may be stale, lack an online checkout or use a separate ordering platform.

| Estimated category | Domains |
| --- | ---: |
| Dining | 6,500 |
| Online retail | 6,500 |
| Entertainment | 706 |
| Hotels | 660 |
| Online grocery | 452 |
| Travel agencies | 89 |
| Transit | 47 |
| Car rental | 34 |
| Airfare | 12 |

A temporary correction takes priority over a saved category. Curated matches and portal rules take priority over imports. The worker searches a sorted array using Chrome's sender URL, only on eligible pages. The index appears only in the background bundle. Imports assert no country, direct-booking eligibility, portal or seller-specific benefits. Cashback omits unconfirmed bonuses. A miss keeps the usual unknown-store behavior.

The [category map](../tools/overture/categories.json) is the static lookup table used for this original snapshot. The figures above describe its initial assignments. Offline review candidates use the expanded taxonomy and do not change any packaged labels automatically. Routine builds and refreshes use no model. A separate [offline review](merchant-review.md) can check each public business against its website and listing evidence. It writes proposed changes for inspection. The extension never receives an API key or calls a model to classify these domains.

### Flagged Overture domains

The [offline policy](../data/overture-policy-v2.json) covers exactly the 1,039 Overture domains flagged in [V2](merchant-results-v2.md). The 13,961 other domains use [V2 category codes](../data/overture-categories-v2.json) in the same sorted order as the snapshot. A code of `-1` reserves a row for the inspection policy. The compiler checks each domain against the review archive before generating the codes. Curated decisions are applied separately by service ID.

| Treatment | Domains | Behavior before a user correction |
| --- | ---: | --- |
| Mixed businesses scoring at least 85 after exceptions | 441 | Estimate the dominant category and offer a service correction. |
| Sightseeing cruise | 1 | Treat Prince William Sound Glacier Cruises as a tour (`activities`). |
| Other proposed categories below 85 | 441 | Show the suggestion. Wait for confirmation before including a category bonus. |
| Trade suppliers | 30 | Withhold warehouse-club rewards. Two of these also scored below 85. |
| Specialist work or equipment | 6 | Withhold home bonuses for mural painting, aquarium maintenance, small-engine repair and three industrial equipment businesses. |
| Ambiguous domains | 118 | Show the domain and allow a correction without assuming a business type. |
| Shared marketplaces | 2 | Allow a temporary choice for the current checkout. Ignore saved site categories and prevent saving a new one. |

The last five rows start unclassified. This excludes all category rules, including custom rules for **Other**. Base rewards and independent payment-method rewards can still apply. A supported payment handoff keeps the original decision and any correction. Both shared markets lack a reliable seller identifier. A new document or route on those sites clears the temporary choice. No raw URL, merchant research or page text is saved with the decision.

For 95 mixed domains the review identifies fuel, dining or catering as a separate service. Only a matching checkout route can change the estimate, for example a fuel checkout at Casey's. The worker accepts a supported service directly before or after `checkout`, `pay` or `payment` as the two path segments. The route tests use synthetic paths. Other paths keep the default, and a query or fragment cannot supply a service. Automatic refinements remain estimates.

The [policy compiler](../tools/overture/review/policy_v2.py) checks all 15,250 identities and decisions, compiles the unflagged results and inspection rows and verifies the packaged data byte for byte. Run `python3 tools/overture/review/policy_v2.py` from the project root. Use `--write` to regenerate after reviewing changes. This is offline and leaves both the original snapshot and classification CSV intact.

### Refresh the snapshot

Normal builds use the committed JSON. For a manual refresh, install Python 3.12 and DuckDB in a temporary environment. The public S3 query can read several gigabytes and may download DuckDB's httpfs extension. A local Parquet export from the same release also works with `--source '/path/to/places/*.parquet'`.

```sh
python3 -m venv /tmp/router-overture
/tmp/router-overture/bin/python -m pip install duckdb==2.0.1
/tmp/router-overture/bin/python tools/overture/extract.py
pnpm merchants:generate
pnpm coverage:report
pnpm verify
```

1. The extractor uses the first address and first website of open US listings with a place confidence of at least 0.8. It accepts two-label hosts with optional www and strips paths and parameters. A specific taxonomy label takes priority over a broader type. Unmapped labels still count in the denominator.
2. Keep domains where at least 80% of listings map to one category, all mapped categories agree and at least 60% share the selected name and category. Require brand evidence in the domain. Single listings require an exact normalized name match and at least 0.95 place confidence. Exclude known shared sites, private hosts, reviewed exceptions and curated domains.
3. Favor the most matching listings, then brand agreement, listing confidence and ASCII domain order. Keep up to 6,500 per category and 15,000 in total. This prioritizes chain coverage, with room for smaller categories. The result does not represent a web traffic ranking.
4. Review differences and the local `.merchant-candidates/selected.jsonl` sample labels before committing. Reconcile the V2 review archive and recompile its category data before shipping a changed domain list. Update the release, counts and [attribution](../apps/extension/public/licenses/NOTICE.txt) together. Keep intermediate files out of Git.

### Validation for this snapshot

The importer found 23 curated hostname overlaps after filtering. All 23 category predictions matched the curated category. They stay out of the import. This is a small, selected comparison against our own rules.

We spot-checked 50 records for domain, display name and source-label agreement. Review flagged ambiguous sites, including a pottery studio classified as a retailer. The exclusions are recorded in [select.ts](../tools/overture/select.ts). For a repeatable review, sort each category by domain and sample the middle row of each equally sized interval. Use ten intervals each for dining and online retail, six each for entertainment, hotels and online grocery, and three for each remaining category. These checks do not verify active stores or issuer reward rates.

Unit tests resolve every packaged row and check ordering, uniqueness, eligibility, categories and confidence. Before the V2 integration, one local Node 24 run with 3,000 warmup requests and one lookup per domain measured 3.1 µs median and 4.9 µs p95 for hits. This excludes Chrome startup, tab messaging, DOM inspection and scoring. The initial import grew the unpacked extension from about 717 kB to 1.69 MB.

## How matching works

The detector uses public suffix data, exact hosts, explicit aliases and a small set of storefront prefixes. A more specific service path wins over a merchant default. Query strings are ignored. Only route-style hash paths participate in local matching. For a multi-service booking site, a clear flight, hotel, rental car, vacation rental, cruise, attraction or activity route refines the category with reduced confidence. Paths that suggest more than one service retain the original category. The seller stays the booking site. Direct airline, hotel and rental bonuses have separate lists.

Public Chase, Citi, American Express and Capital One travel storefronts and Capital One Entertainment have portal IDs. The detector excludes common banking, email, health, account, login and receipt routes. It also suppresses pages with visible password or one-time-code fields or familiar sign-in and confirmation headings. These checks are best effort. Chrome's site access settings can limit the extension further.

Stripe Checkout, PayPal checkout and Shop Pay are recognized payment destinations. A fresh visit has no seller identity. Only the extension worker can associate a redirect with an eligible recent seller in the same tab. A payment button alone cannot establish the chosen payment method.

## Checkout and total detection

On a recognized checkout route the extension requires a visible summary, final action, labeled amount or payment frame. On other pages it requires two signals, including a final action or payment frame. A product price, cart button or browsing page alone cannot trigger the overlay. A recognized shop can still show a toolbar recommendation when only an inaccessible payment frame is present.

The detector reads short labels in the top document. It can recognize a payment frame by its public title. It never opens a frame, reads a field value or sends raw URLs, page text or HTML with a recommendation request.

- Visible final totals can use decimal dots or commas and common thousands separators. The detector recognizes selected checkout phrases in English, Spanish, French, German, Italian, Portuguese, Japanese and Chinese.
- Subtotals, separate shipping, taxes, tips, discounts and installment amounts are excluded. Conflicting totals require manual entry.
- A bare dollar sign means USD. Explicit codes and recognized symbols can identify other currencies. Non-USD amounts stay in their original currency. Enter a USD equivalent for dollar thresholds and caps. No exchange rate is fetched.

## Regression checks

Run `pnpm exec vitest run tests/unit/merchants*.test.ts tests/unit/overture*.test.ts` at the repository root. The [coverage tests](../tests/unit/merchants-coverage.test.ts) exercise every identity and [signal tests](../tests/unit/merchants-signals.test.ts) cover rerenders, currencies, negative examples and inaccessible frames. Use fabricated totals and omit personal details, customer records and URL tokens. See [browser testing](testing.md) for the full extension workflow.
