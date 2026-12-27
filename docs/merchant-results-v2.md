# Topdeck merchant review · December 26, 2026

**15,250 decisions, $28.23 estimated API cost.** The [full run](https://github.com/ericz23/dynamic-card-router/actions/runs/52041819604) used the [approved taxonomy](../packages/contracts/src/categories.json) across all 15,000 Overture domains and 250 curated merchants. Validation checked every identity, decision and request fingerprint. The 100 [pilot decisions](https://github.com/ericz23/dynamic-card-router/actions/runs/52041535899) were reused unchanged. Seven batches processed the remaining 15,150 merchants without failed records or retries.

[Review the complete CSV](../data/merchant-classifications-v2.csv) or read the [field definitions and methodology](merchant-classification-v2.md). The extension applies an [inspection policy](merchants.md#flagged-overture-domains) to all 1,039 flagged Overture domains. It also uses [42 approved curated defaults](curated-inspection-v2.md). The figures below describe the original model decisions. Only transaction data can establish how a charge posts.

## Release status after inspection

Checkout and Try my wallet use the same decisions for all 15,250 identities. The following unflagged results are active alongside the 1,081 inspection decisions. Compare `classification` with `previous_category` in the CSV where `review` is `candidate`.

| Source | Candidates | Same label | Different label |
| --- | ---: | ---: | ---: |
| Overture | 13,961 | 6,664 | 7,297 |
| Curated | 208 | 90 | 118 |
| Total | 14,169 | 6,754 | 7,415 |

Of the 7,415 label changes in this table, 4,531 split the online payment channel from the merchant type. These include 4,171 retail and 360 grocery records. An automated match does not establish issuer eligibility. See the [runtime policy](merchants.md#flagged-overture-domains) for cases where the shopper must confirm a category.

## What changed

Of 2,900 previously unresolved merchants, **2,430 (83.8%)** now pass the automated checks. Those 2,430 include 974 general retailers, 692 home improvement stores, 212 dining merchants and 159 home furnishing stores. The other 470 received inspection policies.

The new checks also flagged 568 previously retained domains, one of the 13 earlier proposed changes and 42 curated services. In total **1,081 merchants** were flagged for inspection. Of those, 118 received an ambiguous decision, seven were identified as shared hosts and 956 have a proposed category with a flag. A further **14,169 (92.9%)** passed the checks. These figures measure screening results. We have no ground-truth sample of issuer codes for measuring accuracy.

| Merchant | Evidence before review | V2 prediction | Why it matters |
| --- | --- | --- | --- |
| [At Home](https://www.athome.com/) | Building supply store | Furniture and furnishings | Its product range centers on furniture and décor. |
| [Aramark Uniform Services](https://aramarkuniform.com/) | Clothing store | Other | Uniform rental and laundering differ from an apparel purchase. |
| [Casey's](https://www.caseys.com/) | Pizza restaurant | Convenience store · inspect | Fuel, groceries and prepared meals can post differently. |
| [JH Larson](https://jhlarson.com/) | Electrical supply store | Wholesale · inspect | An industrial distributor may be ineligible for warehouse-club bonuses. |
| [Uber](https://www.uber.com/) and [Uber Eats](https://www.ubereats.com/) | Separate curated services | Rideshare · inspect, and food delivery | Retain the distinct services and inspect the multipurpose Uber domain. |

## Evidence and cost

The pilot deliberately included challenging cases. It completed 100 decisions and 31 searches for $0.41. Twenty-three searches supplied usable facts with source URLs. Eleven decisions were flagged in the pilot. After inspecting examples, we extended the flagging checks to cover business wholesalers, sightseeing cruises and mural services. These rules caught 30 additional records across the full dataset without changing or rerunning predictions. The forecast was $28.30.

Across the full review, 7,173 merchants supplied extra website text, including 841 Overture records without earlier homepage metadata. Of 2,100 searches, 2,016 targeted earlier unresolved records. Search supplied usable facts for 1,487 merchants, including 888 with no website text. For 613 searches no sourced facts were added. **5,834 merchants** had neither usable website text nor sourced search facts. Their decisions relied on listing or curated identity evidence and the model's prior knowledge.

| Component | Requests | Input tokens | Output tokens | Estimated USD |
| --- | ---: | ---: | ---: | ---: |
| GPT-6.1 Terra pilot decisions | 100 | 55,465 | 3,644 | 0.073685 |
| GPT-6.1 Terra batch decisions | 15,150 | 8,333,898 | 549,591 | 5.544907 |
| GPT-6 Luna research including search fees | 2,100 | 15,357,125 | 142,503 | 22.609236 |
| **Total including pilot** | **17,350** | | | **28.227828** |

The API usage ledger leaves $21.77 of the $50 limit. It includes searches for the pilot in the research row. Billing may differ slightly. This estimate excludes infrastructure and the earlier V1 experiment. The [raw checkpoint](https://github.com/ericz23/dynamic-card-router/actions/runs/52041819604/artifacts/17952381288) is retained for 60 days. The CSV keeps the normalized results in Git.

## Who needs review

| Group | Merchants | Candidates | Inspect | Ambiguous | Shared platform | Mixed | Confidence below 85 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All merchants | 15,250 | 14,169 | 1,081 | 118 | 7 | 511 | 553 |
| Overture | 15,000 | 13,961 | 1,039 | 118 | 2 | 471 | 553 |
| Curated | 250 | 208 | 42 | 0 | 5 | 40 | 0 |
| Previously unresolved | 2,900 | 2,430 | 470 | 69 | 2 | 185 | 276 |
| Previously kept | 12,087 | 11,519 | 568 | 49 | 0 | 285 | 277 |
| Prior corrections proposed | 13 | 12 | 1 | 0 | 0 | 1 | 0 |
| Contributed web evidence | 1,487 | 1,294 | 193 | 2 | 2 | 159 | 31 |
| Inconclusive search | 613 | 419 | 194 | 51 | 0 | 5 | 183 |
| No search | 13,150 | 12,456 | 694 | 65 | 5 | 347 | 339 |

The previously unresolved, kept and proposed correction groups subdivide the Overture records. The final three rows show whether web search contributed to the decision. Inspection reasons can overlap. A candidate passed the automated checks and now supplies a default category.

## Distribution

| Proposed type or outcome | Total | Overture | Curated | Inspect |
| --- | ---: | ---: | ---: | ---: |
| Dining | 6,236 | 6,215 | 21 | 133 |
| Retail | 4,445 | 4,390 | 55 | 269 |
| Home improvement stores | 1,075 | 1,071 | 4 | 85 |
| Furniture and home furnishings | 735 | 729 | 6 | 38 |
| Hotels | 625 | 610 | 15 | 84 |
| Groceries | 410 | 394 | 16 | 50 |
| Live entertainment | 286 | 278 | 8 | 55 |
| Tourist attractions | 231 | 231 | 0 | 19 |
| Other | 193 | 188 | 5 | 39 |
| Ambiguous | 118 | 118 | 0 | 118 |
| Bars and lounges | 104 | 104 | 0 | 21 |
| Travel agencies | 101 | 87 | 14 | 9 |
| Movie theaters | 76 | 72 | 4 | 12 |
| Bakeries | 69 | 69 | 0 | 2 |
| Home repair and contractors | 69 | 69 | 0 | 8 |
| Specialty food stores | 63 | 63 | 0 | 21 |
| Record stores | 46 | 46 | 0 | 2 |
| Car rental | 42 | 33 | 9 | 5 |
| Airfare | 36 | 13 | 23 | 1 |
| Parking | 35 | 33 | 2 | 4 |
| Entertainment | 34 | 34 | 0 | 10 |
| Wholesale | 33 | 30 | 3 | 33 |
| Department stores | 23 | 17 | 6 | 0 |
| Vacation rentals | 23 | 21 | 2 | 8 |
| Tours and activities | 22 | 22 | 0 | 11 |
| Streaming | 18 | 0 | 18 | 0 |
| Amusement parks | 15 | 12 | 3 | 7 |
| Rideshare and taxis | 13 | 11 | 2 | 1 |
| Private campgrounds | 10 | 10 | 0 | 7 |
| Catering | 9 | 9 | 0 | 4 |
| Discount superstores | 9 | 3 | 6 | 2 |
| Convenience stores | 7 | 6 | 1 | 4 |
| Shared platform | 7 | 2 | 5 | 7 |
| Meal kits | 5 | 5 | 0 | 2 |
| Cruises | 4 | 1 | 3 | 1 |
| Food delivery | 4 | 0 | 4 | 0 |
| Gas | 4 | 0 | 4 | 3 |
| Phone service | 3 | 0 | 3 | 3 |
| Local transit | 3 | 1 | 2 | 0 |
| Drugstores | 2 | 0 | 2 | 1 |
| Internet service | 2 | 0 | 2 | 2 |
| Passenger rail | 2 | 0 | 2 | 0 |
| Cable and satellite TV | 1 | 1 | 0 | 0 |
| Gym and fitness memberships | 1 | 1 | 0 | 0 |
| Timeshares | 1 | 1 | 0 | 0 |
| Boat rentals | 0 | 0 | 0 | 0 |
| EV charging | 0 | 0 | 0 | 0 |
| Ferries | 0 | 0 | 0 | 0 |
| RV rentals | 0 | 0 | 0 | 0 |
| Tolls | 0 | 0 | 0 | 0 |
| Truck rentals | 0 | 0 | 0 | 0 |
| Home utilities | 0 | 0 | 0 | 0 |

The sample uses 43 of the 50 types. The original Overture extraction targeted nine broad categories, so the absence of merchants in some groups reflects the original selection as well as the predictions. Reclassification cannot add missing merchants.
