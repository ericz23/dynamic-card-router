# Dynamic Card Router

A local Chrome extension for choosing a card at checkout. Pick products by name, set your reward preferences and see a short card alias in the toolbar. Open it to compare the estimated value of every card and see why one won. You choose and enter the payment method yourself.

**M2 preview** · 10 US card products · 15 mapped merchant services · 3 optimization modes · No accounts, banking connections, AI downloads or API keys required.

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

The general shopping badge can work even if the checkout form is hidden in an iframe or uses an unfamiliar layout. Enter an order total manually when it is missing or stale. USD overrides are temporary. The popup uses direct card payment by default and lets you select another method.

## Scoring

- **Value** maximizes this purchase's estimated dollar rewards less foreign fees. Set your personal cents per point or mile in Wallet.
- **Cashback** uses documented cash and fixed statement-credit redemption values, omitting unconfirmed bonuses. A merchant might still post under a different category.
- **Preferred** prioritizes a selected program after fees and shows any cash-equivalent tradeoff. If no eligible card earns the program, the router falls back to Value.

Activation, eligibility, foreign fees and remaining spend are manual. Adding a card does not enroll you in offers. Caps do not decrement from browsing or purchases. The router clears old period entries from calculations at rollover. Update your balances yourself. Issuer posting and rounding may differ from estimates. Current quarterly rules end March 31, 2027.

See [card coverage and sources](docs/catalog.md) for the supported subset, [merchant fixtures and limitations](docs/merchants.md) for domains, and [test instructions](docs/testing.md) for validation.

## Privacy

Chrome requests broad website access because the top-frame script looks for shopping cues and visible final prices. It avoids payment fields and payment frames. It does not submit purchases. The M2 build has no analytics, remote classifier, bank sync or external requests during ranking.

Wallet choices, estimates per point, settings and saved corrections live in local extension storage. Per-tab observations use session storage. The router stops reusing them after 15 minutes without an update. Closing a tab removes its entry. A checkout message exposes an alias and an estimate on a merchant page. Switch off **Show checkout suggestions** to use only the badge and popup. Muting hides the message and still allows classification. Manage site access through Chrome for stronger limits.

## Development

Run `pnpm exec playwright install chromium --no-shell` once after installing dependencies and again when Playwright changes. Run **`pnpm verify`** before handing off a change. It runs the code checks, builds the extension once and loads that build into fresh Chrome profiles.

[Verify extension](https://github.com/ericz23/dynamic-card-router/actions/workflows/check.yml) runs on every push and pull request. Pushes to `main` and manual runs also check the public Apple Store. See [Testing](docs/testing.md) for the scenarios, screenshots and local commands.

The WXT/React extension is under `apps/extension`. Independent TypeScript packages contain runtime contracts, routing, merchant logic and the card catalog. Data refresh is a manual, review-only CLI operation. The next milestones expand catalog coverage, then add background classification and optional analytics.

The [OpenCard DB](https://github.com/thedavidweng/opencard-db/tree/v0.4.5) extract is adapted from thedavidweng and contributors under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It is filtered, normalized and corrected against issuer information as described in the catalog review. This project has no affiliation with the issuers.
