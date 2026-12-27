# M4 merchant review · December 26, 2026

**All 15,000 merchants reviewed.** The [100-domain pilot](https://github.com/ericz23/dynamic-card-router/actions/runs/51985742116) used GPT-6 Luna for the first decision and GPT-6.1 Terra for a blind second opinion. A [recheck](https://github.com/ericz23/dynamic-card-router/actions/runs/51985998817) added four second opinions. The [full run](https://github.com/ericz23/dynamic-card-router/actions/runs/51986136946) reused that work and completed another 14,900 first opinions and 3,603 second opinions with no failed API requests.

## Results

| Existing category | Keep | Proposed change | Abstain | Inspect | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| airfare | 12 | 0 | 0 | 0 | 12 |
| car-rental | 32 | 0 | 0 | 2 | 34 |
| dining | 6149 | 5 | 11 | 335 | 6500 |
| entertainment | 592 | 2 | 11 | 101 | 706 |
| hotel | 608 | 0 | 3 | 49 | 660 |
| online-grocery | 307 | 1 | 3 | 141 | 452 |
| online-retail | 4274 | 4 | 1323 | 899 | 6500 |
| transit | 39 | 0 | 1 | 7 | 47 |
| travel | 74 | 1 | 0 | 14 | 89 |
| **Total** | **12,087** | **13** | **1,352** | **1,548** | **15,000** |

The models agreed on 2,850 of the 3,629 escalations (78.5%). The agreement rate measures consistency on selected difficult cases. No issuer settlement codes were available to measure accuracy. No shared-platform exclusions reached the two-model threshold.

We obtained public homepage text for 7,584 sites. The other 7,416 had Overture evidence alone. Online retail accounts for 1,323 of the 1,352 abstentions. A physical store or studio can have a website without selling goods online. Those sites need better evidence before changing their classifications.

## Pilot and budget

The pilot covered all nine categories. Luna initially accepted Casey’s as dining with confidence 95. The revised process escalates sparse category coverage and guards against mixed fuel, convenience and food businesses. Terra marked Casey's ambiguous. The rechecked pilot kept 78 records, abstained on 9 and sent 13 for inspection. It cost about $0.0164 including the extra opinions, with a conservative standard-rate projection of $2.46.

| Model | Reviews | Input tokens | Output tokens |
| --- | ---: | ---: | ---: |
| GPT-6 Luna | 15,000 | 4,348,355 | 515,857 |
| GPT-6.1 Terra | 3,629 | 1,028,229 | 118,489 |

The cumulative usage ledger estimates **$1.17 of $10** ($1.172884 after rounding each request up to a microdollar). It includes standard pilot requests and discounted Batch API calls. Actual billing can differ slightly. The maximum first-stage and second-stage batch reservations were $2.1940 and $5.2311. The 100-row full-run spot check overlaps the pilot. These checks do not establish ground truth.

## Manual review of all 13 proposed changes

The [candidate overrides](../data/merchant-overrides.json) include four supported category changes and one omission for the mixed business above. The [archived decisions](../data/merchant-reviews.jsonl) are separate from the shipping catalog. No deployment or issuer-specific bonus is implied.

| Domain | Model suggestion | Decision and evidence |
| --- | --- | --- |
| [boscos.com](https://boscos.com/) | Retail → entertainment | Keep retail. The shop sells comics, cards and games. |
| [drawbridgegames.com](https://www.drawbridgegames.com/) | Retail → entertainment | Keep retail. Selling tabletop games differs from selling event tickets. |
| [getinthewild.com](https://getinthewild.com/) | Travel → entertainment | Hold. The operator sells guided adventures. Neither label is clearly supported at checkout. |
| [hkexpress.com](https://www.hkexpress.com/destinations) | Dining → airfare | **Stage airfare.** The site belongs to an airline. No direct-booking benefit is inferred. |
| [losportalesvenue.com](https://www.losportalesvenue.com/) | Dining → entertainment | Hold. Venue rental and ticketed entertainment can code differently. |
| [macstavernandgrill.com](https://macstavernandgrill.com/) | Entertainment → dining | **Stage dining.** The neighborhood bar serves a full menu and offers karaoke. |
| [mariachivivamexicochicago.com](https://www.mariachivivamexicochicago.com/) | Dining → entertainment | Hold. A private musician booking is a service and may not qualify as entertainment. |
| [mifamiliaatparkside.com](https://hippopress.com/tag/250626/) | Grocery → dining | **Stage dining.** Local reporting corroborates the takeout business. |
| [petroglyph.com](https://www.petroglyph.com/about) | Retail → entertainment | Hold. The studio combines ceramics and activities. |
| [pokesaladus.com](https://www.menupix.com/oakland/restaurants/30568688/Poke-Salad-Alameda-CA) | Dining → retail | Hold. A restaurant listing conflicts with the models' cookware description. Check domain ownership. |
| [songbirdparlour.com](https://www.songbirdparlour.com/) | Entertainment → dining | **Stage dining.** The site presents a restaurant and wine bar. |
| [southbroadwaycc.com](https://www.southbroadwaycc.com/company) | Dining → entertainment | Hold. The site mixes indoor golf, lessons and a bar. |
| [thepotterylounge.com](https://thepotterylounge.com/faq) | Retail → entertainment | Hold. The studio offers both supplies and painting activities. |

See [review instructions](merchant-review.md) for the workflow and release procedure. The final [GitHub checkpoint](https://github.com/ericz23/dynamic-card-router/actions/runs/51986136946/artifacts/17928878097) is retained for 60 days. The archive in Git retains the review decisions beyond that period.
