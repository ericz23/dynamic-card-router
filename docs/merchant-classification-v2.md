# Merchant classification V2

The [50 merchant types](../packages/contracts/src/categories.json) describe what a business does. A separate [card rule](catalog.md) determines how a purchase may earn rewards. The same bakery can count under groceries or dining, depending on the card. A website cannot certify an issuer's merchant code, a specific checkout, or a cardholder's remaining bonus allowance.

## How the review works

1. Match all 15,000 Overture records to the frozen source by domain, name and original category. Read the 250 manually curated identities from the TypeScript catalog. Keep each curated service ID, URL and aliases together, including distinct services within the same company. A portal stays identifiable.
2. Combine the listing label and counts with saved homepage hints. On eligible public sites, also try the homepage body and a linked About or Services page. Collect at most 600 extra characters of business descriptions, headings or structured data. Check robots, HTTPS, host, destination IP and redirects. Skip bank portals, authentication and private paths. This step has no API key.
3. Prioritize searches for mixed businesses, name and business-type conflicts, sparse listings, weak evidence and previously disputed predictions. A precise store name matching the listing type can be sufficient without a working homepage. The earlier model's verdict influences this priority only. A deterministic tie break and the budget limit the number of searches.
4. For each selected record, ask GPT-6 Luna to perform one low-context search by name and official domain. Ask for factual business details. Only pass along a usable description accompanied by source URLs. An inconclusive search leaves the original evidence intact.
5. Give GPT-6.1 Terra one independent classification request per merchant. Withhold the old rewards category and prior model conclusions. The schema accepts the 50 type IDs plus two review outcomes. Each decision includes confidence, a mixed-business flag and a short explanation. Confidence is a model estimate. The request fingerprint covers the evidence actually submitted.
6. Preserve the classification and any inspection flag separately. The review never overwrites a curated identity, custom correction or the packaged Overture snapshot.

## Reading the export

See the [full results](merchant-results-v2.md) and [15,250 decisions](../data/merchant-classifications-v2.csv). The [Overture policy](merchants.md#flagged-overture-domains) uses the 1,039 flagged imports. The [curated review](curated-inspection-v2.md) lists the 42 flagged curated entries separately.

The CSV keeps the previous category for comparison. The Overture type is one sample from business listings. A blank Overture type on a curated service is expected. Website text indicates that at least one saved hint or supplementary excerpt was available. Web search indicates whether a lookup was skipped, inconclusive or contributed sourced facts. Source URLs have query strings and fragments removed. Some links may change after the review.

| Field or value | Interpretation |
| --- | --- |
| `classification` | One proposed merchant type or a review outcome |
| `other` | A known business outside the specific types. Independent payment or merchant rules can still apply. |
| `ambiguous` | No reliable single business type or insufficient identity evidence |
| `shared_platform` | A shared host does not identify the seller |
| `review = inspect` | Mixed business, confidence below 85, either review outcome, or a category boundary identified in the pilot |
| `review = candidate` | Eligible for review as a proposed mapping. No payout guarantee or automatic promotion. |

The pilot showed three distinctions that deserve inspection even at high confidence. Industrial distributors may lack warehouse-club eligibility, a sightseeing cruise may be an excursion, and a mural commission may be a specialized service. The final review flags these cases based on the short reason and leaves the raw classification intact. Some cases can escape text-based checks.

## Cost and recovery

A 100-record pilot deliberately includes earlier disagreements, named examples and uncommon categories. It uses standard requests. Expansion needs a completed pilot, a quality check and an explicit matching run ID. The remaining classifications use sequential Batch API jobs. The 100 decisions are reused, and the one-time ceiling is **$50 across all stages**, including up to 2,100 lookup attempts.

The ledger uses integer microdollars. It counts uncached token prices, includes cache-write headroom and rounds up per request. The classifier reserves against the serialized request's byte length plus framing and its full output limit. Each research request reserves $0.028 for one search, the [search context limit](https://developers.openai.com/api/docs/guides/tools-web-search) and bounded output. The ledger releases unused reserves as usage arrives. It stops optional research before it can consume the remaining classification allowance. Check [OpenAI rates](https://developers.openai.com/api/docs/pricing) before any future paid run. A provider invoice can differ from these estimates.

The [V2 workflow](../.github/workflows/reclassify-v2.yml) is manual. It uses the merchant-review environment and depends on the original [V1 evidence checkpoint](https://github.com/ericz23/dynamic-card-router/actions/runs/51986136946) while that artifact is retained. A new pilot spends money on a new ledger. A normal build or push never starts one. For `full`, enter the inspected pilot run ID as both source and approval. For `resume`, supply the latest interrupted full checkpoint. A resume validates record identities and request fingerprints and polls any known job ID. Unknown paid submissions and quarantined responses require reconciliation before proceeding. Never resume from an earlier checkpoint after later charges.

The durable CSV excludes website excerpts, provider job IDs and credentials. To verify it from the project root, use Node 24 and Python 3.12.

```sh
python3 -m unittest discover -s tools/overture/review
python3 tools/overture/review/export_v2.py
```

To reproduce the CSV, extract the completed `merchant-v2` artifact and use `python3 tools/overture/review/export_v2.py --checkpoint PATH`. These verification and export commands are offline. Keep the raw artifacts out of Git. See [data attribution](../apps/extension/public/licenses/NOTICE.txt) and the [historical review](review-report.md).
