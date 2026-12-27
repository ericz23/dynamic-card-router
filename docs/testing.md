# Testing Topdeck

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
| `ROUTER_PUBLIC_STORE=1 pnpm test:e2e` | Include public Apple Store, Nike and Rouses Markets checks on macOS or Linux. |

## Checking the artwork preview on a Mac

With the existing installation in `~/Developer/dynamic-card-router`, save the helper outside the checkout so you can use the same copy to switch back.

```sh
cd ~/Developer/dynamic-card-router &&
git fetch origin ui/card-art-checkout &&
git show FETCH_HEAD:tools/setup/preview-mac.sh > ~/Downloads/card-router-preview-mac.sh &&
/bin/bash ~/Downloads/card-router-preview-mac.sh
```

Reload Topdeck at `chrome://extensions` and refresh open checkout tabs. The helper uses the same unpacked extension path. To return, run `/bin/bash ~/Downloads/card-router-preview-mac.sh main` and reload again.

## Browser coverage

The standard tests use local data and intercept merchant traffic. They never require an account or submit a purchase.

| Scenario | What must work |
| --- | --- |
| Startup | Check the Topdeck name, toolbar icons and window titles. Load the Manifest V3 worker and report local model availability without a download. |
| Offline demo | Choose the right winner in all three modes, switch winners at the spending cap and keep a dismissed suggestion hidden. |
| Simulated checkout | Detect a total change from $120 to $300, show one suggestion, set the Prime Visa badge and keep the synthetic payment-field marker out of local and session storage. |
| Wallet and popup | Add cards through the UI, reload saved preferences, check estimates and muting, switch the Nike recommendation with Apple Pay, keep Amazon's badge independent and clear the Nike suggestion on sign-in. |
| Card catalog | Reopen the catalog with empty search and all issuers. Clicking **In wallet** leaves the wallet unchanged. Open the card’s options with the keyboard, dismiss with Escape, then use **Add another account** and verify that both accounts survive a reload. |
| Settings | Check that rewards, checkout and privacy controls share a page. Cancel a reset without losing cards, then confirm it in the synthetic profile. |
| Wallet save feedback | Check that card confirmations expire independently of pending settings. Scroll to both ends at desktop and narrow widths. Test validation, Discard and Save settings while the edited inputs are offscreen. |
| Merchant categories | Check the six Customized Cash choices, ten Custom Cash billing totals and 50 merchant types. Confirm that saved spending affects the recommendation, payment online affects eligibility, and Other differs from Unclassified. |
| Overture | Open a bundled dining domain in a simulated tab, check the badge, estimate and Cashback winner, save a correction, reload and reject a lookalike domain. |
| Sapphire cards | Search for CSR and Chase Sapphire Reserve, add it alongside Preferred, then compare their estimates and badges on simulated Delta, Chase Travel and Expedia pages. |
| Wallet order | Drag a handle and reverse direction. Check that neighbors fill the gap before release and the saved order stays unchanged until drop. Test Escape, keyboard and menu moves, reload, and exact ties at checkout. |
| Foreign transaction fees | Check that Sapphire Reserve and Freedom Unlimited show read-only fees of 0% and 3%. Edit a custom card’s fee and verify it after reloading the wallet. |
| Row removal | Remove one of two accounts for the same product without opening it. Check that Undo restores its saved state, expires after 10 seconds, and stays visible on narrow screens. Confirm or cancel custom card deletion. |
| Atlas comparison | Check winners for the four default purchase examples. Edit categories, reload to confirm they persist and change saved point values. Check the table and compact layout. |
| Try my wallet | Check the two header shortcuts, same-tab navigation and return link at desktop and narrow widths. Compare the three Chase cards on a $120 Delta purchase offline with no payment selector. Add Apple Card, check the four payment choices and switch to Apple Pay. Remove and restore Apple Card in another tab to check that the selection resets to Direct card. Check keyboard selection, read-only access and live settings updates. |
| Spending prototype | Explore synthetic purchases offline with an empty wallet. Check both themes, narrow screens, keyboard chart navigation, filters, merchant search and potential extra rewards. Change demo point values and verify that local and session storage stay unchanged and that reloading restores the sample. |
| Spending credits | Use the Wallet and Overview shortcuts, and switch tabs by keyboard without losing the selected month. Check dark and light layouts, unsupported balances, reminder previews and unchanged storage. Step through Grubhub, the United purchase, its reimbursement and the late December dining credit. The travel estimate stays at $20 when Chase reimburses it and January still has $10 for dining. |
| Your next card | Compare the annual recommendations on desktop and at 375px. Check the break-even amount, benefit conditions and second card. Toggle credits, change Prime eligibility and raise the minimum until the existing wallet wins. Verify that opting in to a saved wallet excludes owned cards and leaves storage unchanged. |
| Extension themes | Change appearance with the keyboard, check the popup at 390 × 600, expand both estimates, reload the wallet and check the demo and on-page message. Confirm the wallet data stays unchanged. |
| Card artwork and checkout details | Decode all 50 local product images in Chrome. On a simulated hotel checkout with external images blocked, check the name, return, two alternatives, keyboard controls, updated total, narrow window and dismissal. |
| Larger wallets | Add the winner last. Check that the popup shows the best three cards, expands to reveal the rest and keeps the same recommendation after collapsing. |
| Custom cards | Start with a previous wallet, validate inputs, create a category card, check its badge and popup, edit it and delete it without disturbing the existing account. |
| Hidden frames and currencies | Keep a recommendation on a frame-only Delta checkout, display a Spanish-formatted EUR total, enter a USD equivalent and invalidate it on a cart update. |
| Hosted payments | Follow Nike to simulated PayPal, verify the new funding recommendation and switch back to direct payment. |
| Same-page changes | Replace a checkout with a sign-in, account or receipt view. Verify the suggestion and badge clear. |

Run `python3 tools/overture/review/policy_v2.py` to verify the source identities, decision coverage and packaged V2 data offline. Unit tests compare all 15,000 imported domains between checkout and the simulator.

Run `pnpm coverage:report` to regenerate [the report](coverage.md) when updating mappings. `pnpm catalog:audit` fails on stale output. The report never includes private custom cards or user observations.

The popup test opens the extension's own popup page in a background tab so the store stays active. Check toolbar placement and native popup sizing manually on a desktop browser.

## GitHub Actions

Every push and pull request runs [Verify extension](https://github.com/ericz23/dynamic-card-router/actions/workflows/check.yml). For a manual run, open that workflow, click **Run workflow** and select a branch. A failed browser assertion fails the job.

Pushes to `main` and `release/*` and manual runs visit three public storefronts, each in a fresh profile. Each test checks the name, category, badge, absence of a checkout overlay and the estimate for a manually entered $120. Apple Store expects Apple Card at $3.60, Nike expects Active Cash at $2.40 and Rouses Markets expects Blue Cash Everyday at $3.60. If the store is unreachable or the runner gets a different page, the test reports a skip. Review the log before counting the live check as verified.

The wallet test saves synthetic screenshots under `test-results/*/synthetic/`. In GitHub Actions, open the run and download **chrome-screenshots** under **Artifacts**. The workflow retains the images for seven days and uploads only captures from the simulated wallet and checkout tests.

## Manual checks before a release

1. Add Sapphire Reserve and Sapphire Preferred to a test profile. Open **Settings** and edit the Ultimate Rewards value under **Rewards optimization**. Return to **Wallet**. Add Apple Card and check that **Card changes saved** disappears while **Unsaved settings** stays visible. Try **Discard** and confirm Apple Card stays in the wallet. Edit the value again, scroll to the top, select **Save settings** and reload to confirm the value.
2. Use the simulated Delta checkout or enter a $120 total at Delta. With direct payment and Cash equivalent selected, check the Reserve estimate of $4.80. Expand the winner to check the points calculation and expand Preferred to compare. This example assumes no travel credit applies.
3. Change the theme using the sun in the popup. Reopen the popup and check that the wallet, demo and any visible checkout suggestion are also light. Use the moon in the wallet to switch back. Check keyboard focus and visibility of the controls in both themes.

The **chase-wallet**, **hotel-suggestion**, **hotel-comparison** and **hotel-narrow** captures use synthetic data. Check that the thumbnail matches the wallet, the title fits and no disclosure obscures the close button.

Open the **Try the demo** flow from the wallet and compare the [expected results](../README.md#two-minute-test). On a US Nike product page, compare Apple Card and Active Cash. Set the merchant country to United States and switch from direct payment to Apple Pay. Verify that the badge changes. Stop before paying.

Live checkout layouts and issuer categorization still need separate review. Keep real account details, transaction history, credentials and saved merchant pages out of this repository.
