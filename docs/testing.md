# Testing Dynamic Card Router

## Standard verification

After [installing dependencies](../README.md#install), install Playwright's full Chrome for Testing build. Repeat the installation whenever Playwright changes.

```sh
pnpm exec playwright install chromium --no-shell
pnpm verify
```

On a fresh Linux runner, use `pnpm exec playwright install --with-deps chromium --no-shell` to install the system libraries too. Each test loads the unpacked production build in a temporary profile with its own extension storage. Your regular Chrome profile stays untouched.

| Command | What it covers |
| --- | --- |
| `pnpm verify` | Run `pnpm check`, then test that build in Chrome. |
| `pnpm test` | Run the unit tests, including reward rules, period rollover, catalog corrections and merchant matching. |
| `pnpm check` | Type-check, lint, run unit tests, audit the catalog and build. The Mac setup helper uses this command. |
| `pnpm test:e2e` | Rebuild and run just the browser tests. |
| `ROUTER_PUBLIC_STORE=1 pnpm test:e2e` | Include the public Apple Store check on macOS or Linux. |

## Browser coverage

The five standard tests use local data and intercept merchant traffic. They never require an account or submit a purchase.

| Scenario | What must work |
| --- | --- |
| Startup | Load the Manifest V3 worker and report local model availability without a download. |
| Offline demo | Choose the right winner in all three modes, switch winners at the spending cap and keep a dismissed suggestion hidden. |
| Simulated checkout | Detect a total change from $120 to $300, show one suggestion, set the Prime Visa badge and keep the synthetic payment-field marker out of local and session storage. |
| Wallet and popup | Add cards through the UI, reload saved preferences, check estimates and muting, switch the Nike recommendation with Apple Pay, keep Amazon's badge independent and clear the Nike suggestion on sign-in. |
| Sapphire cards | Search for CSR and Chase Sapphire Reserve, add it alongside Preferred, then compare their estimates and badges on simulated Delta, Chase Travel and Expedia pages. |

The popup test opens the extension's own popup page in a background tab so the store stays active. Check toolbar placement and native popup sizing manually on a desktop browser.

## GitHub Actions

Every push and pull request runs [Verify extension](https://github.com/ericz23/dynamic-card-router/actions/workflows/check.yml). For a manual run, open that workflow, click **Run workflow** and select a branch. A failed browser assertion fails the job.

Pushes to `main` and manual runs also visit Apple's public store in a fresh profile. After any redirect, the test checks the Apple Card badge, the absence of a checkout overlay and a $3.60 estimate for a manually entered $120. If the store is unreachable or the runner gets a different page, the test reports a skip. Review the log before counting the live check as verified.

The wallet test saves synthetic screenshots under `test-results/*/synthetic/`. In GitHub Actions, open the run and download **chrome-screenshots** under **Artifacts**. The workflow retains the images for seven days and uploads only captures from the simulated wallet and checkout tests.

## Manual checks before a release

Open the **Try the demo** flow from the wallet and compare the [expected results](../README.md#two-minute-test). On a US Nike product page, compare Apple Card and Active Cash. Set the merchant country to United States and switch from direct payment to Apple Pay. Verify that the badge changes. Stop before paying.

Live checkout layouts and issuer categorization still need separate review. Keep real account details, transaction history, credentials and saved merchant pages out of this repository.
