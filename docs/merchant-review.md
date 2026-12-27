# Original offline merchant review

For the 50-category review of both the curated and Overture merchants, see [Merchant classification V2](merchant-classification-v2.md). This page records the earlier two-model process.

The 15,000 Overture domains are estimates. This process checks whether the business model fits the proposed rewards category. It cannot verify an issuer's merchant category code, an active checkout or a bonus. No card details, browsing history, customer data or extension traffic are part of the process.

See the [December 2026 results and proposed changes](review-report.md). Use [Merchant batch progress](../.github/workflows/merchant-progress.yml) for a read-only progress check. It reports aggregate counts from recent merchant batches without submitting any inference requests.

## How a decision is made

1. Join public listing counts, a sample label, the most common name and the domain from the pinned Overture export. Check the name and original category against the packaged data.
2. Collect a bounded title, description and Open Graph description from the public homepage when available. Workers honor robots exclusions and only follow HTTPS redirects within the same bare host and its www alias. HTML is discarded. Missing pages stay empty.
3. Send one public record to GPT-6 Luna. Withhold the existing prediction. A model can select one of nine source categories, choose `other`, abstain or flag a shared platform. The model receives no browsing tools. The response must satisfy a strict JSON schema.
4. GPT-6.1 Terra independently sees the same evidence if the first answer differs from the current category, confidence is below 90, fewer than 90% of eligible locations are mapped or a mixed business is detected. Confidence is a model judgment, not a calibrated probability. The second model never sees Luna's answer.
5. Keep strong confirmations. Two confident matching changes create a proposed correction or shared-site exclusion. Ambiguous results can produce an abstention. Hold conflicting, mixed or unresolved decisions for inspection. The code uses a separate guard for Casey's, whose [business description](https://investor.caseys.com/) includes both prepared food and fuel.

## When to use Other

Use `other` for an identified purchase outside the specific spending categories, such as a mural commission or an appliance lease. Use `ambiguous` when the evidence is weak or conflicting, the seller is mixed, or a known app category is unavailable in the reviewer. Online stores selling physical goods such as bikes and pet supplies can qualify as online retail.

An approved `other` value keeps the merchant in the candidate. A null override omits it. Merchant-specific, payment-method and custom card rules can still apply to Other. The previous review had no Other option. Its decisions remain archived. The revised schema changes request fingerprints, so use a new pilot before any new full run.

## Run on GitHub

The [workflow](../.github/workflows/merchant-review.yml) has no push, schedule or pull request trigger. GitHub shows the manual button once the workflow is on the default branch. Keep the OpenAI key in the `merchant-review` GitHub environment as `OPENAI_API_KEY`. Only the classification and read-only batch progress steps receive it. Use trusted branches. GitHub Actions artifacts and logs in this public project must contain public data only.

| Phase | Source run ID | What happens |
| --- | --- | --- |
| `evidence` | 0 | Rebuild the listing evidence via the pinned extractor. No model calls. |
| `pilot` | Evidence | Review 100 repeatable domains, including three per smaller category and one known mixed merchant. |
| `recheck` | Pilot checkpoint | Apply revised checks to the same pilot. Only uncached decisions call the API. |
| `full` | Approved pilot or recheck | After checking the sample and projection, repeat the same run ID in the approval field. The workflow partitions homepage collection across eight jobs and reuses pilot judgments. |
| `resume` | Latest full checkpoint | Continue the same run with its cumulative ledger, matching requests and existing batch IDs. |

A source run ID is the number after `/actions/runs/` on the run page. The pilot uses standard Responses requests and the full run uses the Batch API. Every submitted batch contains a single model. Requests are matched by fingerprint and can finish in any order. The estimated USD cost is based on the returned token counts using [OpenAI rates](https://developers.openai.com/api/docs/pricing). Check rates before another review. The ledger rounds up to microdollars and reserves a conservative input allowance and maximum output tokens before each paid stage. The pilot projection extrapolates its standard-rate charges to the entire dataset. A new pilot is a separate budget, so use the latest checkpoint to continue an existing run.

A runner stops polling after 150 minutes so it can upload its checkpoint. A pending batch can continue on OpenAI. Resume the latest checkpoint rather than starting over. If submission status is uncertain, inspect the provider dashboard for the recorded file or review tag first. Reconcile quarantined IDs and their charges before another submission. Never restart from a superseded checkpoint.

## Inspect, archive and approve

Download the **merchant-checkpoint** artifact within 60 days. It contains the public evidence, the API usage ledger, the two reviewers' decisions, the proposed changes and the report. The temporary homepage partitions expire separately. No normal build uses those artifacts.

After extracting the checkpoint under `.merchant-candidates/review/`, run these commands at the repository root with Python 3.12.

```sh
python3 -m unittest discover -s tools/overture/review
python3 tools/overture/review/archive.py
python3 tools/overture/review/overrides.py
```

The archive script validates the entire dataset and writes `data/merchant-reviews.jsonl` for future reuse. Changing the prompt, model IDs, schema or evidence invalidates the corresponding fingerprint. Inspect the diff before committing it. Do not commit the raw artifact. The overrides script writes a release candidate under `.merchant-candidates/review/overture-us.json` and leaves the extension unchanged.

Keep approvals in [merchant-overrides.json](../data/merchant-overrides.json), keyed by domain. Each value must include the exact `name`, review `fingerprint`, a short human `reason` and a `category`. Only a confirmed correction can set a replacement category. Use JSON null to omit an inspected ambiguous site or platform. Unapproved entries keep their existing category. Review the candidate diff, update the coverage counts and run `pnpm coverage:report` and `pnpm verify` before releasing a changed snapshot. The extension only loads the final three-column dataset.
