# US airline and hotel card rules

Reviewed 2026-12-25 for M3. These 16 personal cards use the [pinned OpenCard data](../data/opencard-v0.4.5.json) and [reviewed mappings](../packages/catalog/src/travel.ts). See [catalog attribution and review procedure](catalog.md). The product links below lead to issuer terms. Existing cardholders should check their own agreement and change notices.

## What counts toward a recommendation

Rates below are total card points or miles per eligible US dollar. A $100 qualifying purchase directly with United earns 300 card miles on Explorer. A passenger could also earn miles for flying. The router leaves those miles out because the airfare, passenger, status and fare class determine the flight award. The same approach excludes hotel membership points, elite bonuses, status credits, introductory offers, annual benefits, reimbursements and app-only promotions.

All 16 products have a 0% foreign transaction fee. See also Chase's fee information for [Boundless](https://marriott.chase.com/boundless/benefits), [Hyatt](https://creditcards.chase.com/travel-credit-cards/world-of-hyatt-credit-card?CELL=6266&list=1), [Explorer](https://www.chase.com/personal/credit-cards/united/united-explorer-card) and [Quest](https://www.chase.com/personal/credit-cards/united/united-quest-card). Annual fees are outside the marginal purchase calculation.

The starting point values are editable routing assumptions. No unrestricted cash redemption rate was verified for these programs, so guaranteed cash uses 0¢ per unit. A flight discount or a travel redemption is excluded from that floor.

| Program | Unit | Starting estimate per unit |
| --- | --- | --- |
| Delta SkyMiles, United MileagePlus | Mile | 1¢ |
| Southwest Rapid Rewards, World of Hyatt | Point | 1¢ |
| Marriott Bonvoy | Point | 0.7¢ |
| Hilton Honors, IHG One Rewards | Point | 0.5¢ |

## Reviewed products

| Card and issuer terms | Base | Higher rates and limits |
| --- | --- | --- |
| [Delta SkyMiles Blue](https://www.americanexpress.com/us/credit-cards/card/delta-skymiles-blue-american-express-card/) | 1× | 2× direct Delta purchases and restaurants, including eligible US delivery. |
| [Delta SkyMiles Gold](https://www.americanexpress.com/us/credit-cards/card/delta-skymiles-gold-american-express-card/) | 1× | 2× direct Delta purchases, restaurants, eligible US delivery and US supermarkets. |
| [Delta SkyMiles Platinum](https://www.americanexpress.com/us/credit-cards/card/delta-skymiles-platinum-american-express-card/) | 1× | 3× direct Delta and direct hotel charges. 2× restaurants, eligible US delivery and US supermarkets. |
| [Delta SkyMiles Reserve](https://www.americanexpress.com/us/credit-cards/card/delta-skymiles-reserve-american-express-card/) | 1× | 3× direct Delta purchases. |
| [Hilton Honors](https://www.americanexpress.com/us/credit-cards/card/hilton-honors/) | 3× | 7× participating Hilton hotels. 5× US restaurants, eligible delivery, supermarkets and gas stations. |
| [Hilton Honors Surpass](https://www.americanexpress.com/us/credit-cards/card/hilton-honors-surpass/) | 3× | 12× participating Hilton hotels. 6× US restaurants, eligible delivery, supermarkets and gas stations. 4× [qualifying US online retail](https://www.americanexpress.com/en-us/account/get-started/hiltonsurpass/earn-rewards) for physical goods, excluding marketplaces and third-party payments. |
| [Hilton Honors Aspire](https://www.americanexpress.com/us/credit-cards/card/hilton-honors-aspire/) | 3× | 14× participating Hilton hotels. 7× US restaurants and eligible delivery, direct airline tickets, Amex Travel flights and [select direct car rentals](https://www.americanexpress.com/us/rewards-info/travel.html). |
| [Marriott Bonvoy Boundless](https://creditcards.chase.com/travel-credit-cards/marriott-bonvoy/boundless) | 2× | 6× participating Marriott hotels. 3× on the first $6,000 combined in gas, groceries and dining, including eligible delivery. Reset after the December statement closes. |
| [Marriott Bonvoy Brilliant](https://www.americanexpress.com/us/credit-cards/card/marriott-bonvoy-brilliant/) | 2× | 6× participating Marriott hotels. 3× direct airline tickets and restaurants worldwide. The separate delivery category is excluded. |
| [World of Hyatt](https://creditcards.chase.com/travel-credit-cards/world-of-hyatt-credit-card) | 1× | 4× participating Hyatt hotels. 2× direct airline tickets, local transit and restaurants. The model lacks a distinct category for eligible fitness memberships. |
| [IHG One Rewards Premier](https://creditcards.chase.com/travel-credit-cards/ihg-rewards-club/premier) | 3× | 10× participating IHG hotels. 5× gas, groceries, dining including eligible delivery, and qualifying travel. See the posting deadline below. |
| [United Explorer](https://creditcards.chase.com/travel-credit-cards/united/united-explorer) | 1× | 3× direct United purchases. 2× direct hotel purchases and dining including eligible delivery. |
| [United Gateway](https://creditcards.chase.com/travel-credit-cards/united/united-gateway) | 1× | 2× direct United purchases, gas stations and local transit. |
| [United Quest](https://creditcards.chase.com/travel-credit-cards/united/united-quest) | 1× | 5× eligible prepaid Renowned Hotels through Chase. 4× direct United purchases. 2× other travel, dining including eligible delivery and select streaming services. |
| [Southwest Rapid Rewards Plus](https://creditcards.chase.com/travel-credit-cards/southwest/plus) | 1× | 2× direct Southwest purchases. 2× on the first $5,000 of gas and groceries combined per account anniversary year. |
| [Southwest Rapid Rewards Priority](https://creditcards.chase.com/travel-credit-cards/southwest/priority) | 1× | 4× direct Southwest purchases. 2× gas stations and restaurants. |

## Boundaries and uncertainty

- **Travel channels.** A direct bonus needs a recognized merchant, a matching category and no known booking portal. An agency selling a Delta ticket cannot trigger the direct Delta bonus. Unclassified independent hotels or airlines may miss a bonus. Participating properties, the actual biller and the nature of an ancillary charge can be uncertain. The model does not separately identify cargo, charters, gift cards, airline events or packages.
- **Quest.** The engine requires explicit evidence of a qualifying booking (`united-renowned-prepaid`). Chrome cannot establish that condition from an ordinary Chase Travel page. A generic hotel purchase gets 2×. The higher tier replaces the ordinary travel rate.
- **IHG timing.** Grocery uses the [October 1, 2026 announcement](https://media.chase.com/news/ihg-premier-select-card-portfolio-updates) as the start for the updated offer. Existing accounts may transition later. Broad 5× travel must post by December 31, 2026. From January 1, 2027, only direct airline tickets and qualifying car rental agencies retain 5× for travel. Participating IHG hotels keep 10×. The router uses the New York purchase date and warns about posting delays.
- **Shared limits.** Boundless and Southwest Plus each use a manual yearly balance per account. The first Boundless period closes with the December statement. Southwest Plus runs through the first statement following the account anniversary and resets every 12 billing cycles thereafter. Enter the remaining eligible spend for the current period. Unknown balances assume the full cap and show a warning. A purchase crossing a limit earns base rewards on the excess.
- **Merchant coding.** [Chase's category guide](https://www.chase.com/personal/credit-cards/rewards-category-faq) limits restaurant delivery to eligible merchants, excludes superstores and wholesale clubs from grocery, and names eligible streaming services. US-only bonuses assume a US merchant when the country is missing and show a warning. Surpass online retail assumes the retailer sells qualifying goods and requires direct payment. The purchase page cannot establish the final merchant code or inspect each line item.

Run `pnpm exec vitest run tests/unit/travel.test.ts` to verify these boundaries offline.
