# M3 card selection

The catalog covers 50 US consumer reward products. Ranks describe US **search interest within a shortlist**. They cannot establish national market share or how many people hold a card.

## Who made the list

We kept existing wallet IDs and compared an initial mix of major US issuers, cash back, points, airline, hotel, store and delivery products with two additional queries. The pool includes the still-usable Citi Custom Cash. We count distinct reward variants once, omit business, debit and prepaid products, and keep personal custom cards outside the shared list. For this router we selected products with ongoing purchase rewards.

- [Capital One Platinum](https://www.capitalone.com/learn-grow/money-management/all-about-platinum-card/) is a credit-building product without ongoing purchase rewards. We recorded its query separately.
- [Citi Strata Elite](https://www.citi.com/credit-cards/citi-strata-elite-credit-card) ranked 22nd and replaced Instacart Mastercard. The latter ranked 51st among reward queries. It finished close enough to the cutoff that a different query or sample could reverse the decision.

The [worksheet](../data/coverage.json) freezes 50 supported IDs and both exclusions. Product order is stable for imports. Sort by `rank` for the interest ordering. No issuer volume or customer wallet data enters these calculations.

## How to reproduce the comparison

1. In [Google Trends Explore](https://trends.google.com/trends/explore?date=2025-12-01%202026-11-30&geo=US&q=Chase%20Sapphire%20Preferred,Chase%20Sapphire%20Reserve), use United States, Web Search, all categories, December 1, 2025 through November 30, 2026. Compare search terms in pairs. Use the worksheet anchor first and the exact product query second. An entry-specific anchor takes precedence. Aliases document longer product names and do not contribute additional searches.
2. Read the *Interest over time* table. The December 25, 2026 review used the displayed weekly chart data. Google labeled its 53 rows with Sundays from November 30, 2025 through November 29, 2026. Preserve the two sums and the count of zero-valued product weeks. Divide `sum` by `anchorSum` **within each chart**. The Sapphire Preferred reference has score 1 by definition. Its saved sum comes from the Sapphire Reserve pair.
3. If at least nine weeks show zero, compare the same query against Amex Blue Cash Preferred. Use the second chart's ratio multiplied by the bridge card's original ratio (203 / 2581). The worksheet retains both sets of sums. For United Gateway the result is (189 / 4001) × (203 / 2581), about 0.00372.
4. Sort by decreasing score, breaking exact ties by ascending stable product ID. Bank of America Unlimited Cash Rewards and United Quest both scored 50 / 2581. Keep eight decimal places for reproducibility. Precision at this scale cannot distinguish similarly popular cards reliably.

## What could change the ordering

Google Trends samples and rescales searches. A displayed zero can reflect low volume. The last five supported queries and all sparse reruns carry flags. Family names can include searches for premium, student, business or discontinued variants. Short brand queries can also reflect balance checks, account access and news. See the ambiguity flags for particularly broad terms.

This review did not exhaust the US product universe. A comparable product-level series of [Rankt](https://rankt.com/) wallet additions was unavailable. Revisit the pool quarterly, including candidates missing from the provider. Recheck alternatives around the cutoff and preserve existing wallet IDs if coverage changes. The extension uses reward rules alone to score purchases and makes no Trends requests.

## Search interest within the supported catalog

The index sets Chase Sapphire Preferred to 100. It can exceed 100 when another query draws more searches. A sparse result uses a secondary comparison. The two excluded queries appear in the worksheet.

| Rank | Search term | Index | Review flags |
| ---: | --- | ---: | --- |
| 1 | amex platinum | 172.78 | ambiguous |
| 2 | apple card credit card | 127.70 | ambiguous |
| 3 | Chase Sapphire Reserve | 119.10 | — |
| 4 | capital one venture | 100.74 | ambiguous |
| 5 | Chase Sapphire Preferred | 100.00 | anchor |
| 6 | capital one venture x | 56.76 | — |
| 7 | citi costco card | 45.80 | ambiguous |
| 8 | amex gold card | 40.22 | ambiguous |
| 9 | chase freedom unlimited | 39.36 | — |
| 10 | capital one savor | 29.87 | ambiguous |
| 11 | capital one quicksilver | 24.76 | ambiguous |
| 12 | citi double cash | 19.91 | — |
| 13 | amazon prime visa | 15.50 | — |
| 14 | chase freedom flex | 13.17 | — |
| 15 | wells fargo autograph | 12.28 | ambiguous |
| 16 | amex green | 12.13 | ambiguous |
| 17 | citi custom cash | 11.55 | legacy |
| 18 | wells fargo active cash | 10.23 | — |
| 19 | citi strata premier | 9.69 | — |
| 20 | hilton aspire | 9.26 | — |
| 21 | chase amazon visa | 8.02 | ambiguous |
| 22 | citi strata elite | 7.94 | — |
| 23 | amex blue cash preferred | 7.87 | — |
| 24 | amex blue cash everyday | 7.25 | — |
| 25 | discover it student | 6.94 | ambiguous |
| 26 | delta skymiles gold | 6.32 | ambiguous |
| 27 | bank of america travel rewards | 6.28 | ambiguous |
| 28 | delta skymiles platinum | 6.08 | ambiguous |
| 29 | discover it cash back | 6.04 | ambiguous |
| 30 | delta skymiles reserve | 5.66 | ambiguous |
| 31 | chase united explorer | 5.46 | — |
| 32 | hilton surpass | 4.65 | — |
| 33 | amex hilton honors | 4.30 | ambiguous |
| 34 | bank of america customized cash rewards | 3.76 | ambiguous |
| 35 | marriott bonvoy boundless | 3.49 | — |
| 36 | bank of america premium rewards | 3.02 | ambiguous |
| 37 | marriott bonvoy brilliant | 2.71 | — |
| 38 | chase world of hyatt | 2.52 | — |
| 39 | capital one ventureone | 2.36 | — |
| 40 | paypal cashback mastercard | 2.21 | — |
| 41 | discover it chrome | 2.05 | — |
| 42 | delta skymiles blue | 2.01 | — |
| 43 | bank of america unlimited cash rewards | 1.94 | ambiguous, tie |
| 44 | chase united quest | 1.94 | tie |
| 45 | wells fargo autograph journey | 1.47 | sparse |
| 46 | doordash mastercard | 1.43 | sparse, low volume tail |
| 47 | chase southwest priority | 0.96 | ambiguous, sparse, low volume tail |
| 48 | chase ihg premier | 0.68 | ambiguous, sparse, low volume tail |
| 49 | chase southwest plus | 0.51 | ambiguous, sparse, low volume tail |
| 50 | chase united gateway | 0.37 | sparse, low volume tail |
