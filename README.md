# Dynamic Card Router

A local Chrome extension for choosing a card at checkout. Pick products by name, set your reward preferences and see a short card alias in the toolbar. Open it to compare the estimated value of every card and see why one won. You choose and enter the payment method yourself.

**M4 preview** · 50 US rewards cards · 250 curated merchants + 15,000 estimated domains · Local custom cards · 3 optimization modes · No accounts, banking connections, AI downloads or API keys required.

[Coverage report](docs/coverage.md) · [Card selection and search-interest ranks](docs/selection.md) · [Browser testing](docs/testing.md)

See the [V2 results](docs/merchant-results-v2.md) and [decision CSV](data/merchant-classifications-v2.csv). The [50-category classifier](docs/merchant-classification-v2.md) reviews 15,000 public domains and 250 curated merchants offline. This preview applies a [routing policy for 1,039 flagged Overture domains](docs/merchants.md#flagged-overture-domains). It also applies [42 approved curated defaults](docs/curated-inspection-v2.md). The other 14,169 identities still use their previous classifications.

The selection uses US search interest within a measured shortlist. Merchant counts describe identity matches. Of the 250 curated fixtures, 246 have simulated checkouts and 218 include a readable total. Real layouts and merchant coding can vary.

## Install

With a built ZIP, extract it into a permanent folder. Go to `chrome://extensions` in desktop Chrome, enable **Developer mode**, choose **Load unpacked** and select the folder that directly contains `manifest.json`. Keep that folder in place. Pin Dynamic Card Router in the Extensions menu. Refresh shopping tabs already open before installation.

If you cloned the repo, build it first. Use Node 24 and pnpm 11.25.0. The GitHub source archive needs this build step.

```sh
git clone https://github.com/ericz23/dynamic-card-router.git
cd dynamic-card-router
npm install --global pnpm@11.25.0
pnpm install --frozen-lockfile
pnpm check
```

Load `apps/extension/.output/chrome-mv3` from the project directory. After code changes, run `pnpm build`, press **Reload** on the extensions page, then refresh the merchant tab. For a local ZIP run `pnpm zip`.

## Updating an existing installation

In your existing checkout, run `git pull --ff-only`, `pnpm install --frozen-lockfile` and `pnpm check`. In `chrome://extensions`, reload the existing unpacked extension and refresh any open store tabs. Keeping the same directory and Chrome profile preserves your wallet. Version 0.4 retains your local wallet and saved host corrections.

## Try the Vault layout

The extension starts in dark mode. Select the sun in the popup, wallet or demo to switch to light mode. Select the moon to switch back. The choice is saved on this device and applies to the checkout suggestion too. Resetting all local data restores dark mode.

At checkout, the popup shows the recommended card, estimated rewards and the next two cards. If you have more, expand the list to compare the rest. Select the winner or another card to see the calculation, any fees and applicable conditions. If the amount is missing, select **Add USD** to enter an estimate. Open **Correct checkout details** to adjust the category or payment method.

## Customize your wallet

Open **Wallet** and select **Add card** to search by name, issuer or badge. Select a card under **Your cards** to review its settings. Artwork is illustrative. Use the name and badge to tell similar cards apart.

For a card outside the catalog, choose **Add custom card**. Give it a nickname, reward type, base rate and foreign fee. Add individual category rates as totals. For example, enter 4 for a total 4% dining reward. Points and miles accept separate estimated and fixed cash values. Custom cards cover flat and category rates. Built-in products also model features such as caps, portals, quarterly activation and membership. Keep card numbers, credentials and security codes out of every field.

For a chosen category or billing-cycle limit, expand the account to set the details you know. Calendar limits reset automatically. Enter the first day of the new period for account years and billing cycles. Without that date, update those balances manually. The extension does not track spending.

## Two-minute test

Choose **Try the demo** from the wallet page. The demo uses synthetic accounts and the same scoring library as the popup. It never writes demo cards into your wallet. Disconnect from the network to check offline behavior.

| Scenario | Action | Expected result |
| --- | --- | --- |
| Three modes | Set the order to $100 and choose Value | Atlas, estimated $6 |
| Three modes | Choose Cashback | Plain, $3 |
| Three modes | Choose Preferred and select Harbor | Harbor, 300 miles valued at $4.20 |
| Spending cap | Keep $60 of bonus spend remaining and enter $120 | Flex, $3.60 |
| Spending cap | Change the order to $240, then $300 | Tie at $240. Flat wins $6 at $300. |
| Dismissal | Dismiss the suggestion, then change the total | It stays closed until you show it or reset. |

## Try a real website without placing an order

1. Open **Wallet**. Add Prime Visa and Active Cash as sample products. Expand Prime Visa and turn on the eligible Prime membership setting for this example.
2. Visit or reload Amazon's US home page. Look for **PRME** on the extension badge. Open the popup and enter `120` in USD, then press Enter. In Value mode the current sample predicts $6 for an eligible Prime purchase and $2.40 for Active Cash.
3. Expand **Correct checkout details**, select another category and choose **Remember for this merchant**. Reopen the popup after a refresh to verify the correction. Merchant-specific rules can still take priority over the category.
4. If you reach a recognized checkout, an on-page suggestion appears. Dismiss it with the × or mute it for this site. Stop before paying. Remove sample accounts or use **Reset all local data** before adding your own.

To try an imported shop, add Sapphire Reserve and Active Cash and visit [Jersey Mike’s](https://www.jerseymikes.com/). Open the popup and look for **Dining · Estimated**. In Value mode with default settings, enter $120 to compare $3.60 against $2.40. Switch to Cashback to see Active Cash win when the unconfirmed dining bonus drops out. You can try this without ordering.

The general shopping badge can work even if the checkout form is hidden in an iframe or uses an unfamiliar layout. Enter an order total manually when it is missing or stale. For a foreign total, the popup shows the original currency and compares rates until you enter an estimated USD equivalent. A changed checkout total clears a previous USD edit. No exchange rate is fetched. The popup uses direct card payment by default and lets you select another method.

## Scoring

- **Value** maximizes this purchase's estimated dollar rewards less foreign fees. Set your personal cents per point or mile in Wallet.
- **Cashback** uses documented cash and fixed statement-credit redemption values, omitting unconfirmed bonuses. A merchant might still post under a different category.
- **Preferred** prioritizes a selected program after fees and shows any cash-equivalent tradeoff. If no eligible card earns the program, the router falls back to Value.

Activation, eligibility, foreign fees and remaining spend are manual. Adding a card does not enroll you in offers. Caps do not decrement from browsing or purchases. The router clears old period entries from calculations at rollover. Update your balances yourself. Issuer posting and rounding may differ from estimates. Current quarterly rules end March 31, 2027.

See [card coverage and sources](docs/catalog.md) for the supported subset, [merchant fixtures and limitations](docs/merchants.md) for domains, and [test instructions](docs/testing.md) for validation.

## Privacy

Chrome requests broad website access because the top-frame script looks for shopping cues and visible final prices. It avoids payment fields and payment frames. It does not submit purchases. The M4 build has no analytics, remote classifier, bank sync or external requests during ranking.

Wallet choices, estimates per point, settings and saved corrections live in local extension storage. Per-tab observations use session storage. The router stops reusing them after 15 minutes without an update. Closing a tab removes its entry. A checkout message exposes an alias and an estimate on a merchant page. Switch off **Show checkout suggestions** to use only the badge and popup. Muting hides the message and still allows classification. Manage site access through Chrome for stronger limits.

## Development

Run `pnpm exec playwright install chromium --no-shell` once after installing dependencies and again when Playwright changes. Run **`pnpm verify`** before handing off a change. It runs the code checks, builds the extension once and loads that build into fresh Chrome profiles.

[Verify extension](https://github.com/ericz23/dynamic-card-router/actions/workflows/check.yml) runs on every push and pull request. Pushes to `main` and manual runs also check the public Apple Store. See [Testing](docs/testing.md) for the scenarios, screenshots and local commands.

The WXT/React extension is under `apps/extension`. Independent TypeScript packages contain runtime contracts, routing, merchant logic and the card catalog. Data refresh is a manual, review-only CLI operation. The [Overture import](docs/merchants.md) uses a checked-in category map and packaged data. No API key or Python installation is needed to build or run the extension.

The [OpenCard DB](https://github.com/thedavidweng/opencard-db/tree/v0.4.5) extract is adapted from thedavidweng and contributors under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It is filtered, normalized and corrected against issuer information as described in the catalog review. This project has no affiliation with the issuers.

The [estimated domains](data/overture-us.json) are derived from Overture Maps Places. See [attribution, changes and licenses](apps/extension/public/licenses/NOTICE.txt).
