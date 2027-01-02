# Topdeck

**Your best card, every time.**

A local Chrome extension for choosing a card at checkout. Pick products by name, set your reward preferences and see a short card alias in the toolbar. Open it to compare the estimated value of every card and see why one won. You choose and enter the payment method yourself.

**Version 0.5** · 50 US rewards cards · 250 curated merchants + 15,000 estimated domains · Local custom cards · 3 optimization modes · No accounts, banking connections, AI downloads or API keys required.

[Coverage report](docs/coverage.md) · [Card selection and search-interest ranks](docs/selection.md) · [Browser testing](docs/testing.md)

See the [V2 results](docs/merchant-results-v2.md) and [decision CSV](data/merchant-classifications-v2.csv). The [50-category classifier](docs/merchant-classification-v2.md) reviews 15,000 public domains and 250 curated merchants offline. Checkout and **Try my wallet** use all 14,169 unflagged results plus a [routing policy for 1,039 flagged Overture domains](docs/merchants.md#flagged-overture-domains) and [42 approved curated defaults](docs/curated-inspection-v2.md). Unresolved classifications withhold category bonuses until you confirm the purchase type.

The selection uses US search interest within a measured shortlist. Merchant counts describe identity matches. Of the 250 curated fixtures, 246 have simulated checkouts and 218 include a readable total. Real layouts and merchant coding can vary.

## Install

With a built ZIP, extract it into a permanent folder. Go to `chrome://extensions` in desktop Chrome, enable **Developer mode**, choose **Load unpacked** and select the folder that directly contains `manifest.json`. Keep that folder in place. Pin Topdeck in the Extensions menu. Refresh shopping tabs already open before installation.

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

In your existing checkout, run `git pull --ff-only`, `pnpm install --frozen-lockfile` and `pnpm check`. In `chrome://extensions`, reload the existing unpacked extension and refresh any open store tabs. Keeping the same directory and Chrome profile preserves your wallet. Version 0.5 retains your local wallet and saved host corrections.

## Optional Google sign-in

Follow [Topdeck account setup](docs/accounts.md) to deploy the Next.js backend, connect Neon and sign in from **Settings → Account**. The Chrome extension works without it. Signing in stores your Google identity and a revocable session on your own server. Your wallet and checkout calculations remain local. Spending and Credits still use sample data.

## Try the Atlas wallet

The extension starts in dark mode. Select the sun in the popup, wallet or demo to switch to light mode. Select the moon to switch back. The choice is saved on this device and applies to the checkout suggestion too. Resetting all local data restores dark mode.

On a recognized checkout, the small on-page suggestion shows the winning product and an estimated return. A known USD amount puts the dollar value first. Otherwise it shows the rate and category when available. Click the card or press Enter on it to see the calculation, the next two eligible cards and any qualifications. Press Escape to collapse the details, then Escape again to dismiss. The × dismisses it directly.

The toolbar popup shows the recommended card, estimated rewards and the next two cards. If you have more, expand the list to compare the rest. Select the winner or another card to see the calculation, any fees and applicable conditions. If the amount is missing, select **Add USD** to enter an estimate. Open **Correct checkout details** to adjust the category or payment method.

## Customize your wallet

Open **Wallet** and select **Add card** to search by name, issuer or badge. Combine search with **All issuers** to narrow the catalog to one company. Select **Add** to put a card in your wallet. Cards you already have show **✓ In wallet**. For a second account, open **⋯** next to the status and choose **Add another account**. Topdeck assigns a separate badge, such as `CSP2`. Choose **Done** when you finish. The next time you open the catalog, search is blank and all issuers are shown.

Select a row under **My wallet** to review rates or edit a card's badge. Catalog cards show the foreign transaction fee below the base rate. Topdeck uses the catalog fee even if you previously entered a different value. To change a custom card's fee, select **Edit custom card**. The [product images](docs/artwork.md) are bundled locally. Designs can differ from a particular physical card. Custom cards keep their illustrations.

Drag the six-dot handle to the left of a card to move it. Press Escape to cancel. You can also click the handle for **Move up** and **Move down**, or focus it and use the arrow keys. Topdeck saves the order automatically. Earlier cards win exact ties at checkout.

To remove a card without opening it, hover over the row or focus it with the keyboard and select the trash icon on the right. Touch devices show the icon all the time. For a catalog card, select **Undo** within 10 seconds to restore its position and account settings. You can undo multiple removals in reverse order while each is still available. Deleting a custom card and its rules requires confirmation and cannot be undone.

Choose **Edit categories** to compare one to four examples. Atlas remembers the columns on this device. Each column models a $100 US purchase at the merchant shown in the picker. Hover over a rate for the assumptions and exclusions. A checkout can produce a different result based on the store, amount or payment method.

The menu next to **My wallet** switches between earn rates and **Estimated value** for this visit. If you have both cash and points cards, Atlas starts with estimated value using your saved point values. In the raw rates view, points or miles per dollar and cash percentages are highlighted separately. Changing the view leaves checkout preferences alone.

Open **Settings** to manage how Topdeck recommends cards. **Rewards optimization** includes your strategy, preferred currency and point values. **Checkout experience** controls on-page suggestions, muted merchants and category overrides. **Privacy & data** explains local storage and lets you reset the wallet after confirmation.

The **Unsaved settings** bar stays visible as you scroll or return to **Wallet**. Choose **Save settings** to apply all pending changes or **Discard** to restore your saved settings. Card edits save automatically and show **Card changes saved**. Theme changes and quick changes in the popup save separately.

For a card outside the catalog, choose **Add card** followed by **Add custom card**. Give it a nickname, reward type, base rate and foreign fee. Add individual category rates as totals. For example, enter 4 for a total 4% dining reward. Points and miles accept separate estimated and fixed cash values. Custom cards cover flat and category rates. Built-in products also model features such as caps, portals, quarterly activation and membership. Keep card numbers, credentials and security codes out of every field.

For a chosen category or billing-cycle limit, expand the account to set the details you know. Calendar limits reset automatically. Enter the first day of the new period for account years and billing cycles. Without that date, update those balances manually. The extension does not track spending.

## Try my wallet

Select **Try my wallet** beside **Try the demo** in the top right. The simulator opens in the same tab. Enter a USD amount and type a store name or paste a shopping URL. Use the arrow keys and Enter to select a suggestion. **Payment method** appears only if an active card has rewards that depend on how you pay. Choose Direct card, Apple Pay, PayPal or Other wallet. Expand any result to see the rule, point value and fees behind it. Select **My wallet** to return.

Choose a domain if several stores share a name. An unconfirmed suggestion stays out of the calculation until you accept it. Topdeck shows the category alongside any saved correction. Try a different **Category** or **Merchant location** to check an assumption, including for an unknown store. Switching merchants clears the temporary category. **Reset example** restores the $120 Delta purchase.

The simulator works offline and uses your saved optimization settings. Open the shortcut in a separate tab to keep your example visible while editing your wallet. The recommendation updates when you save. Reloading the simulator resets the example. It never opens a store, changes your saved corrections or deducts simulated spending from a cap.

## Spending prototype

Open **Spending → Overview** to explore 596 synthetic purchases across three sample cards from December 2025 through November 2026. Filter by month, card or category. Select a transaction to compare estimated rewards across the three cards, or choose **Review purchases** to see where switching cards could have earned more.

Select **Estimated rewards** and then **Adjust point values** to experiment with the demo. Choose **About this demo** → **Reset demo** or reload the page to restore the original values. Spending works offline, even with an empty wallet. It never connects to a bank or records purchases.

### Credits

Select **View credits** on Overview or switch to the **Credits** tab. Wallet also shows a demo shortcut when sample credits expire within seven days. Credits has its own six updates from December 27, 2026 through January 2, 2027. The Overview filters stay in place while you explore the separate sample.

Choose **Play demo** or step through the updates with the arrows. A likely purchase sets aside part of an allowance. A matching statement credit replaces the estimate, including when it arrives in the next month. Each row shows the amount left, how much was used and any pending reimbursement. Open a row to see its activity and conditions. Uber Cash and The Edit show deadlines only because the example transactions cannot establish their balances.

This preview uses fictional, pre-matched transactions on two sample cards. It works without Plaid, saved cards or manual logging. Reminder and checkout previews stay in this tab. They never send notifications or affect shopping recommendations.

### Your next card

Choose **Compare cards** beneath the monthly rewards opportunity. Topdeck replays the whole year with the sample cards, then adds one eligible card at a time. The two results are alternatives. Each must add at least $50 a year by default. **Comparison settings** lets you change that minimum, cap annual fees, exclude an issuer and adjust eligibility. Turn on **Use my wallet** to substitute your saved cards and preferences for the sample cards in this comparison only. The purchases remain fictional and the comparison never changes your wallet.

**Include credits and perks** starts on. The estimate adds the full value of [recurring benefits](docs/catalog.md#annual-comparison) to the extra rewards above the best routing with your existing cards, then subtracts the new annual fee. This assumes you use every included benefit, even when the sample lacks qualifying purchases. Expand the breakdown to see the conditions. **Break-even** shows how much benefit value you need to cover the fee after extra rewards. Turn credits off to rank by extra purchase rewards minus the fee alone.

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

Activation, eligibility and remaining spend are manual. Adding a card does not enroll you in offers. Caps do not decrement from browsing or purchases. The router clears old period entries from calculations at rollover. Update your balances yourself. Issuer posting and rounding may differ from estimates. Current quarterly rules end March 31, 2027.

See [card coverage and sources](docs/catalog.md) for the supported subset, [merchant fixtures and limitations](docs/merchants.md) for domains, and [test instructions](docs/testing.md) for validation.

## Privacy

Chrome requests broad website access because the top-frame script looks for shopping cues and visible final prices. It avoids payment fields and payment frames. It does not submit purchases. The extension has no analytics, remote classifier, bank sync or external requests during ranking.

Starting sign-in asks Chrome for permission to reach your chosen backend. Google credentials stay with Google. Your server checks the verified email and stores the Google subject, name, email and hashes of one-time grants and sessions. Chrome stores the session token separately from your wallet in trusted extension storage. Sign out to clear it and revoke the session while online.

Wallet choices, estimates per point, settings and saved corrections live in local extension storage. Per-tab observations use session storage. The router stops reusing them after 15 minutes without an update. Closing a tab removes its entry. The suggestion shows the winning product and estimate on the merchant page. A comparison with up to two alternatives is requested only when you expand it. A closed shadow root separates the UI from store styles, but treat anything shown on a store page as visible there. Artwork is loaded inside the extension without contacting issuers. Switch off **Show checkout suggestions** to use only the badge and popup. Muting hides the message and still allows classification. Manage site access through Chrome for stronger limits.

## Development

Run `pnpm exec playwright install chromium --no-shell` once after installing dependencies and again when Playwright changes. Run **`pnpm verify`** before handing off a change. It runs the code checks, builds the extension once and loads that build into fresh Chrome profiles.

[Verify extension](https://github.com/ericz23/dynamic-card-router/actions/workflows/check.yml) runs on every push and pull request. Pushes to `main` and `release/*` and manual runs also check public storefronts at Apple, Nike and Rouses Markets. See [Testing](docs/testing.md) for the scenarios, screenshots and local commands.

The Next.js app in `apps/web` includes the database schema, migrations, Google sign-in and session API. See [backend testing and deployment](docs/accounts.md). The WXT/React extension is under `apps/extension`. Independent TypeScript packages contain runtime contracts, routing, merchant logic and the card catalog. Data refresh is a manual, review-only CLI operation. The [Overture import](docs/merchants.md) uses a checked-in category map and packaged data. No API key or Python installation is needed to build or run the extension.

The [OpenCard DB](https://github.com/thedavidweng/opencard-db/tree/v0.4.5) extract is adapted from thedavidweng and contributors under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It is filtered, normalized and corrected against issuer information as described in the catalog review. This project has no affiliation with the issuers.

The [estimated domains](data/overture-us.json) are derived from Overture Maps Places. See [attribution, changes and licenses](apps/extension/public/licenses/NOTICE.txt).
