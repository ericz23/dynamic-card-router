# Testing the M2 build

Install dependencies as described in the [README](../README.md). No real checkout or bank account is required.

| Command | Purpose |
| --- | --- |
| `pnpm test` | Run Vitest on the packages, period rollover, synthetic cards, catalog corrections, merchant recognition and DOM fixtures. |
| `pnpm check` | Type-check, lint, run unit tests, audit the bundled catalog and build a production directory. |
| `pnpm exec playwright install chromium --no-shell` | Download the full extension-capable Chromium binary for browser tests. |
| `pnpm test:e2e` | Build and run three Playwright journeys using isolated temporary profiles. |
| `pnpm dev` | Run WXT with a development profile. |
| `pnpm zip` | Create an installable archive in `apps/extension/.output`. |

The browser suite loads the actual unpacked extension through a persistent Chromium context. It reads the manifest, checks whether the local LanguageModel API exists, exercises the offline demo and intercepts the test merchant document. The fixture contains a synthetic payment-field marker. Assertions verify that neither local storage nor session storage contains that marker. No purchase is submitted. The model probe does not download anything and M2 does not use the model.

For a second manual check, add Apple Card and Active Cash and open the Nike US store. Set the country to United States. Switch between direct checkout and Apple Pay in the popup. Watch how the winner changes. A visible wallet button alone is insufficient evidence that Apple Pay is selected.

## What remains to verify on a real device

Browser tests use deterministic fixtures. They do not measure coverage on live checkout variants, actual issuer categorization, or completed transactions. Recheck a representative set of merchant pages and unsupported routes in a clean profile before enabling this preview for day-to-day purchases.

When testing a new release, compare the product list, check the quarterly schedules, run the commands above and test the extension with the model unavailable. A Chrome installation may have different model support from the test runner. Keep test credentials, account details, real transaction history and saved web pages out of the repository.
