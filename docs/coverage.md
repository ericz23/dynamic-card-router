# Card Router coverage · 2026-12-26.1

Regenerate locally with `pnpm coverage:report`. The catalog audit checks that this file matches the bundled rules and merchant fixtures.

**50 US products** · **250 curated merchants** · **15,000 [estimated domains](merchants.md)** · **246 simulated checkouts** · **218 simulated totals**

## Cards

Product links open issuer information. Base rates apply per US dollar. FX is the modeled foreign transaction fee. Values show the editable estimate and the fixed cash value per point or mile. Unverified cash values contribute zero in Cashback mode. User-defined cards stay on the device and are excluded.

Rates can depend on merchant coding, account eligibility and available spending limits. See [selection evidence](selection.md), [review notes](catalog.md) and [airline and hotel rules](travel-cards.md).

| Product | Reviewed | Base | FX | Value / cash | Conditions and assumptions |
| --- | --- | --- | --- | --- | --- |
| [Amex Gold](https://www.americanexpress.com/us/credit-cards/card/gold-card/) · GOLD | 2026-12-26 | 1× · Membership Rewards | 0% | 1¢ / 0.6¢ | dining $50000 spend per year · US · merchant restrictions · grocery $25000 spend per year · direct booking · amex-travel · prepayment · Requires a linked Airbnb account and an eligible prepaid Airbnb stay. · The dining and U.S. supermarket caps reset separately. Eligible statement credits use 0.6¢ per point. |
| [Blue Cash Everyday](https://www.americanexpress.com/us/credit-cards/card/blue-cash-everyday/) · BCE | 2026-12-26 | 1% · Cash | 2.7% | Cash | merchant restrictions · US · grocery $6000 spend per year · online payment · online $6000 spend per year · Assumes physical merchandise sold directly by the retailer and paid for online. · gas $6000 spend per year · Separate annual limits for supermarkets, eligible online purchases of physical goods and gas. |
| [Apple Card](https://www.apple.com/apple-card/) · APPL | 2026-12-26 | 1% · Cash | 0% | Cash | merchant restrictions · US · apple-pay · Select Apple Pay only if you plan to use it. Entering a card number at most stores earns 1%. |
| [Venture X](https://www.capitalone.com/credit-cards/venture-x/) · VX | 2026-12-26 | 2× · Capital One Miles | 0% | 1¢ / unverified | capital-one-travel · merchant restrictions · Travel credit value is an estimate. No fixed cash redemption rate has been verified. |
| [Prime Visa](https://creditcards.chase.com/cash-back-credit-cards/amazon-prime-rewards) · PRME | 2026-12-26 | 1% · Cash | 0% | Cash | merchant restrictions · US · membership · chase-travel · Confirm eligible Prime membership for 5%. Amazon Pay at unrelated stores is excluded. |
| [Freedom Flex](https://creditcards.chase.com/cash-back-credit-cards/freedom/flex) · FLEX | 2026-12-26 | 1× · Ultimate Rewards | 0% | 1¢ / 1¢ | chase-travel · merchant restrictions · activation · quarter $1500 spend per quarter · 2026-10-01 to 2027-01-01 (end exclusive) · 2027-01-01 to 2027-04-01 (end exclusive) · Only confirm if you activated with Chase by its deadline. Quarterly bonuses are loaded through March 2027. |
| [Freedom Unlimited](https://creditcards.chase.com/cash-back-credit-cards/freedom/unlimited) · CFU | 2026-12-26 | 1.5× · Ultimate Rewards | 3% | 1¢ / 1¢ | chase-travel |
| [Sapphire Preferred](https://creditcards.chase.com/rewards-credit-cards/sapphire/preferred) · CSP | 2026-12-26 | 1× · Ultimate Rewards | 0% | 1¢ / 1¢ | chase-travel · merchant restrictions · online payment · Specialty food orders require eligible grocery coding. Subscription fees are excluded. · direct booking · Only direct charges by the eligible brand count. Property managers may bill separately. · 5x requires an eligible Chase Travel booking. Hotel costs covered by the annual credit earn no points. |
| [Sapphire Reserve](https://creditcards.chase.com/rewards-credit-cards/sapphire/reserve) · CSR | 2026-12-26 | 1× · Ultimate Rewards | 0% | 1¢ / 1¢ | chase-travel · Assumes no travel credit applies. Amounts covered by the annual travel credit or The Edit credit earn no points. · merchant restrictions · direct booking · 8× through Chase Travel, 4× on direct flights and hotels, 3× on dining. The router does not track your $300 travel credit or The Edit credits. |
| [Discover it Cash Back](https://www.discover.com/credit-cards/cash-back/it-card.html) · DISC | 2026-12-26 | 1% · Cash | 0% | Cash | US · activation · quarter $1500 spend per quarter · 2026-10-01 to 2027-01-01 (end exclusive) · Entertainment and utility exclusions apply, including third-party amusement park tickets. · online payment · merchant restrictions · 2027-01-01 to 2027-04-01 (end exclusive) · Quarterly bonus purchases must follow activation. Categories loaded through March 2027. |
| [Active Cash](https://creditcards.wellsfargo.com/active-cash-credit-card/) · WF | 2026-12-26 | 2% · Cash | 3% | Cash | Standard earning rate |
| [Amex Platinum](https://www.americanexpress.com/us/credit-cards/card/platinum/) · PLAT | 2026-12-26 | 1× · Membership Rewards | 0% | 1¢ / 0.6¢ | merchant restrictions · direct booking · flights $500000 spend per year · amex-travel · prepayment · Requires an eligible Airbnb reservation with linked accounts. · Flights share an annual limit. Confirm prepayment for qualifying stays, cruises and car rentals through Amex Travel. |
| [Amex Green](https://global.americanexpress.com/card-benefits/detail/earn-membership-rewards-points/amex-green) · GRN | 2026-12-26 | 1× · Membership Rewards | 0% | 1¢ / 0.6¢ | US |
| [Blue Cash Preferred](https://www.americanexpress.com/us/credit-cards/card/blue-cash-preferred/) · BCP | 2026-12-26 | 1% · Cash | 2.7% | Cash | merchant restrictions · US · supermarkets $6000 spend per year · Assumes an eligible subscription billed by the provider. · Only US supermarkets qualify. Select streaming services must bill you directly. |
| [Venture Rewards](https://www.capitalone.com/credit-cards/venture/) · VENT | 2026-12-26 | 2× · Capital One Miles | 0% | 1¢ / unverified | capital-one-travel · merchant restrictions · Travel value is an estimate. No fixed cash conversion included. |
| [VentureOne](https://www.capitalone.com/credit-cards/ventureone/) · VONE | 2026-12-26 | 1.25× · Capital One Miles | 0% | 1¢ / unverified | capital-one-travel · merchant restrictions · Travel value is an estimate. No fixed cash conversion included. |
| [Savor](https://www.capitalone.com/credit-cards/savor/) · SAV | 2026-12-26 | 1% · Cash | 0% | Cash | capital-one-travel · merchant restrictions · Assumes eligible entertainment. Golf and collegiate sporting events are excluded. · Assumes an eligible subscription billed by the provider. |
| [Quicksilver](https://www.capitalone.com/credit-cards/quicksilver/) · QS | 2026-12-26 | 1.5% · Cash | 0% | Cash | capital-one-travel · merchant restrictions |
| [Citi Double Cash](https://www.citi.com/credit-cards/citi-double-cash-credit-card) · DC | 2026-12-26 | 1% · Cash | 3% | Cash | citi-travel · Only eligible hotel, car rental and attraction bookings qualify. · repayment · Extra 1% earned as you pay. Guaranteed cash counts purchase rewards only. |
| [Citi Custom Cash](https://www.citi.com/credit-cards/citi-custom-cash-credit-card) · CCC | 2026-12-26 | 1% · Cash | 3% | Cash | citi-travel · Only eligible hotel, car rental and attraction bookings qualify. · merchant restrictions · direct booking · cycle spending · cycle $500 spend per cycle · Assumes eligible merchant coding, including select travel, transit, streaming or live events. Later spending may change the leading category. · Existing accounts. Enter eligible cycle totals only. Rental cars count toward transit. Movies and third-party dining delivery are excluded. |
| [Costco Anywhere Visa](https://www.citi.com/credit-cards/costco-anywhere-visa-card) · COST | 2026-12-26 | 1% · Cash | 0% | Cash | merchant restrictions · fuel $7000 spend per year · The two fuel tiers share one annual limit. Set Gas manually for a Costco fuel charge. |
| [Citi Strata Premier](https://www.citi.com/credit-cards/citi-premier-credit-card) · CSPM | 2026-12-26 | 1× · Citi ThankYou | 0% | 1¢ / 0.75¢ | citi-travel · Only eligible hotel, car rental and attraction bookings qualify. · merchant restrictions · Assumes 1¢ toward travel or 0.75¢ cash for a standalone account. Citi Travel bonuses exclude airfare. |
| [Customized Cash Rewards](https://www.bankofamerica.com/credit-cards/products/cash-back-credit-card/) · BCCR | 2026-12-26 | 1% · Cash | 3% | Cash | category choice · combined $2500 spend per quarter · online payment · Requires eligible online or in-app payment. Orders paid in store are excluded. · merchant restrictions · Set your current choice. The six options share a quarterly cap with groceries and wholesale clubs. Introductory and relationship bonuses are excluded. |
| [Unlimited Cash Rewards](https://www.bankofamerica.com/credit-cards/products/unlimited-cash-back-credit-card/) · BUCR | 2026-12-26 | 1.5% · Cash | 3% | Cash | Standard rate after any introductory offer. Relationship bonuses excluded. |
| [Bank of America Travel Rewards](https://www.bankofamerica.com/credit-cards/products/travel-rewards-credit-card/) · BTR | 2026-12-26 | 1.5× · BofA Travel Rewards | 0% | 1¢ / 0.6¢ | bofa-travel-center · Travel and dining credits valued at 1¢. Cash conversion is 0.6¢. Only confirmed Travel Center bookings earn the portal rate. |
| [Bank of America Premium Rewards](https://www.bankofamerica.com/credit-cards/products/premium-rewards-credit-card/) · BPR | 2026-12-26 | 1.5× · BofA Premium Rewards | 0% | 1¢ / 1¢ | Relationship bonuses excluded. |
| [Autograph](https://creditcards.wellsfargo.com/autograph-visa-credit-card/) · AUTO | 2026-12-26 | 1× · Wells Fargo Rewards | 0% | 1¢ / 1¢ | merchant restrictions · Bundled subscriptions or third-party bills may be ineligible. · Assumes an eligible subscription billed by the provider. · Phone plans include cell and landline service. Streaming and pay TV require eligible billing. |
| [Autograph Journey](https://creditcards.wellsfargo.com/autograph-journey-visa-credit-card) · JRNY | 2026-12-26 | 1× · Wells Fargo Rewards | 0% | 1¢ / 1¢ | merchant restrictions · direct booking |
| [Discover it Student Cash Back](https://www.discover.com/credit-cards/student-credit-card/it-card/) · STUD | 2026-12-26 | 1% · Cash | 0% | Cash | US · activation · quarter $1500 spend per quarter · 2026-10-01 to 2027-01-01 (end exclusive) · Entertainment and utility exclusions apply, including third-party amusement park tickets. · online payment · merchant restrictions · 2027-01-01 to 2027-04-01 (end exclusive) · Same activation and quarterly schedule as Discover it Cash Back. No first-year match included. |
| [Discover it Chrome](https://www.discover.com/credit-cards/cash-back/chrome/) · CHRM | 2026-12-26 | 1% · Cash | 0% | Cash | merchant restrictions · combined $1000 spend per quarter |
| [DoorDash Rewards Mastercard](https://creditcards.chase.com/cash-back-credit-cards/doordash) · DASH | 2026-12-26 | 1% · Cash | 0% | Cash | merchant restrictions |
| [Citi Strata Elite](https://www.citi.com/credit-cards/citi-strata-elite-credit-card) · CSEL | 2026-12-26 | 1.5× · Citi ThankYou | 0% | 1¢ / 0.75¢ | citi-travel · Only eligible hotel, car rental and attraction bookings qualify. · Assumes authorization during Citi Nights, Friday or Saturday from 6 pm to 6 am Eastern. · Citi Nights depends on the authorization time. Assumes 1¢ toward travel or 0.75¢ cash for a standalone account. |
| [Amazon Visa](https://creditcards.chase.com/cash-back-credit-cards/amazon-rewards) · AMZN | 2026-12-26 | 1% · Cash | 0% | Cash | merchant restrictions · US · chase-travel · Standard version without Prime benefits. Amazon Pay at other stores is excluded. |
| [PayPal Cashback Mastercard](https://www.paypal.com/us/digital-wallet/manage-money/paypal-cashback-mastercard) · PP | 2026-12-26 | 1.5% · Cash | 3% | Cash | paypal · Requires this card as the PayPal funding source. · Choose PayPal as the payment method and fund the purchase with this card. |
| [Delta SkyMiles Blue](https://www.americanexpress.com/us/credit-cards/card/delta-skymiles-blue-american-express-card/) · DLBU | 2026-12-26 | 1× · Delta SkyMiles | 0% | 1¢ / unverified | merchant restrictions · direct booking · US · Book with Delta directly. Restaurant delivery bonuses apply in the US. |
| [Delta SkyMiles Gold](https://www.americanexpress.com/us/credit-cards/card/delta-skymiles-gold-american-express-card/) · DLGD | 2026-12-26 | 1× · Delta SkyMiles | 0% | 1¢ / unverified | merchant restrictions · direct booking · US · Book with Delta directly. Supermarket and restaurant delivery bonuses apply in the US. |
| [Delta SkyMiles Platinum](https://www.americanexpress.com/us/credit-cards/card/delta-skymiles-platinum-american-express-card/) · DLPT | 2026-12-26 | 1× · Delta SkyMiles | 0% | 1¢ / unverified | merchant restrictions · direct booking · US · Book directly with Delta or a hotel for 3×. Supermarket and delivery bonuses apply in the US. |
| [Delta SkyMiles Reserve](https://www.americanexpress.com/us/credit-cards/card/delta-skymiles-reserve-american-express-card/) · DLRV | 2026-12-26 | 1× · Delta SkyMiles | 0% | 1¢ / unverified | merchant restrictions · direct booking · The 3× rate applies to eligible purchases made directly with Delta. |
| [Hilton Honors](https://www.americanexpress.com/us/credit-cards/card/hilton-honors/) · HHON | 2026-12-26 | 3× · Hilton Honors | 0% | 0.5¢ / unverified | merchant restrictions · direct booking · US · The 7× rate requires a participating Hilton property. Everyday bonus categories are US only. |
| [Hilton Honors Surpass](https://www.americanexpress.com/us/credit-cards/card/hilton-honors-surpass/) · HHSU | 2026-12-26 | 3× · Hilton Honors | 0% | 0.5¢ / unverified | merchant restrictions · direct booking · US · direct · online payment · Assumes physical merchandise paid for online directly with a retailer outside a marketplace. · Online retail requires a qualifying US merchant selling physical goods directly to you. |
| [Hilton Honors Aspire](https://www.americanexpress.com/us/credit-cards/card/hilton-honors-aspire/) · HHAS | 2026-12-26 | 3× · Hilton Honors | 0% | 0.5¢ / unverified | merchant restrictions · direct booking · amex-travel · US · The travel bonus covers direct flights, Amex Travel airfare and select direct rentals. |
| [Marriott Bonvoy Boundless](https://creditcards.chase.com/travel-credit-cards/marriott-bonvoy/boundless) · MBBL | 2026-12-26 | 2× · Marriott Bonvoy | 0% | 0.7¢ / unverified | merchant restrictions · direct booking · everyday $6000 spend per anniversary · Gas, grocery and dining share one $6,000 limit. Reset it after the December statement closes. |
| [Marriott Bonvoy Brilliant](https://www.americanexpress.com/us/credit-cards/card/marriott-bonvoy-brilliant/) · MBBR | 2026-12-26 | 2× · Marriott Bonvoy | 0% | 0.7¢ / unverified | merchant restrictions · direct booking · Counts the card portion at participating Marriott hotels. Flights must be booked directly. |
| [World of Hyatt](https://creditcards.chase.com/travel-credit-cards/world-of-hyatt-credit-card) · HYAT | 2026-12-26 | 1× · World of Hyatt | 0% | 1¢ / unverified | merchant restrictions · direct booking · Assumes a qualifying club membership. Personal training and equipment are excluded. · Counts card points at participating Hyatt hotels. Introductory bonuses are omitted. |
| [IHG One Rewards Premier](https://creditcards.chase.com/travel-credit-cards/ihg-rewards-club/premier) · IHGP | 2026-12-26 | 3× · IHG One Rewards | 0% | 0.5¢ / unverified | merchant restrictions · direct booking · 2026-10-01 to open (end exclusive) · Assumes your card has the updated IHG grocery terms. · open to 2027-01-01 (end exclusive) · Travel must post by December 31, 2026. Afterward only direct flights and rental agencies retain 5×. · 2027-01-01 to open (end exclusive) · Check your issuer notice for the grocery start date. The broad travel bonus ends with 2026 postings. |
| [United Explorer](https://creditcards.chase.com/travel-credit-cards/united/united-explorer) · UAEX | 2026-12-26 | 1× · United MileagePlus | 0% | 1¢ / unverified | merchant restrictions · direct booking · Shows the miles earned by paying with the card. United may award additional miles for flying. |
| [United Gateway](https://creditcards.chase.com/travel-credit-cards/united/united-gateway) · UAGW | 2026-12-26 | 1× · United MileagePlus | 0% | 1¢ / unverified | merchant restrictions · direct booking · Shows the miles earned by paying with the card. United may award additional miles for flying. |
| [United Quest](https://creditcards.chase.com/travel-credit-cards/united/united-quest) · UAQT | 2026-12-26 | 1× · United MileagePlus | 0% | 1¢ / unverified | merchant restrictions · direct booking · united-renowned-prepaid · Shows the miles earned by paying with the card. United may award additional miles for flying. Only eligible prepaid Renowned Hotels bookings qualify for 5×. |
| [Southwest Rapid Rewards Plus](https://creditcards.chase.com/travel-credit-cards/southwest/plus) · SWPL | 2026-12-26 | 1× · Southwest Rapid Rewards | 0% | 1¢ / unverified | merchant restrictions · direct booking · everyday $5000 spend per anniversary · Gas and groceries share a $5,000 limit per account anniversary year. |
| [Southwest Rapid Rewards Priority](https://creditcards.chase.com/travel-credit-cards/southwest/priority) · SWPR | 2026-12-26 | 1× · Southwest Rapid Rewards | 0% | 1¢ / unverified | merchant restrictions · direct booking · Counts redeemable Rapid Rewards points only. Tier qualifying points do not add cash value. |

## Merchants

Each linked storefront has a [fixture test](../tests/unit/merchants-coverage.test.ts). Aliases and additional services on the same storefront count once. Confidence describes the predicted category. Actual issuer codes can differ.

Synthetic means a controlled top-level checkout or amount test. 4 merchants have no verified checkout fixture. 32 fixtures lack totals. Manual means the popup can accept a USD estimate. Hidden payment frames, conflicting prices and unrecognized currency formats can also leave any merchant without a usable total. The toolbar can still compare rates.

These dates describe fixture review. See [merchant limitations](merchants.md) for live-site testing and privacy boundaries.

| Merchant | Category | Confidence | Checkout | Total | Reviewed |
| --- | --- | --- | --- | --- | --- |
| [United Airlines](https://united.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Delta Air Lines](https://delta.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [American Airlines](https://aa.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Southwest Airlines](https://southwest.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [JetBlue](https://jetblue.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Alaska Airlines](https://alaskaair.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Allegiant Air](https://allegiantair.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Frontier Airlines](https://flyfrontier.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [British Airways](https://britishairways.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Air Canada](https://aircanada.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Lufthansa](https://lufthansa.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Air France](https://airfrance.us) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Emirates](https://emirates.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Virgin Atlantic](https://virginatlantic.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Singapore Airlines](https://singaporeair.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Qatar Airways](https://qatarairways.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Turkish Airlines](https://turkishairlines.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Air New Zealand](https://airnewzealand.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [EVA Air](https://evaair.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Japan Airlines](https://jal.co.jp) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [KLM](https://klm.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Cathay Pacific](https://cathaypacific.com) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [All Nippon Airways](https://ana.co.jp) | airfare | high | synthetic | synthetic | 2026-12-25 |
| [Hilton](https://hilton.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Marriott](https://marriott.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Hyatt](https://hyatt.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [IHG Hotels & Resorts](https://ihg.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Wyndham Hotels](https://wyndhamhotels.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Choice Hotels](https://choicehotels.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Best Western](https://bestwestern.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Four Seasons](https://fourseasons.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Omni Hotels](https://omnihotels.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Accor](https://all.accor.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Motel 6](https://motel6.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Extended Stay America](https://extendedstayamerica.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [MGM Resorts](https://mgmresorts.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Caesars](https://caesars.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Loews Hotels](https://loewshotels.com) | hotel | high | synthetic | synthetic | 2026-12-25 |
| [Hertz](https://hertz.com) | car-rental | high | synthetic | synthetic | 2026-12-25 |
| [Alamo](https://alamo.com) | car-rental | high | synthetic | synthetic | 2026-12-25 |
| [Enterprise Rent-A-Car](https://enterprise.com) | car-rental | high | synthetic | synthetic | 2026-12-25 |
| [Avis](https://avis.com) | car-rental | high | synthetic | synthetic | 2026-12-25 |
| [Budget](https://budget.com) | car-rental | high | synthetic | synthetic | 2026-12-25 |
| [National Car Rental](https://nationalcar.com) | car-rental | high | synthetic | synthetic | 2026-12-25 |
| [Dollar Car Rental](https://dollar.com) | car-rental | high | synthetic | synthetic | 2026-12-25 |
| [Thrifty](https://thrifty.com) | car-rental | high | synthetic | synthetic | 2026-12-25 |
| [SIXT](https://sixt.com) | car-rental | high | synthetic | synthetic | 2026-12-25 |
| [Lyft](https://ride.lyft.com) | transit | likely | synthetic | synthetic | 2026-12-25 |
| [Uber](https://m.uber.com) | transit | likely | synthetic | synthetic | 2026-12-25 |
| [Amtrak](https://amtrak.com) | transit | likely | synthetic | synthetic | 2026-12-25 |
| [Greyhound](https://greyhound.com) | transit | likely | synthetic | synthetic | 2026-12-25 |
| [FlixBus](https://flixbus.com) | transit | likely | synthetic | synthetic | 2026-12-25 |
| [SpotHero](https://spothero.com) | transit | likely | synthetic | synthetic | 2026-12-25 |
| [ParkWhiz](https://parkwhiz.com) | transit | likely | synthetic | synthetic | 2026-12-25 |
| [Brightline](https://gobrightline.com) | transit | likely | synthetic | synthetic | 2026-12-25 |
| [Expedia](https://expedia.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Booking.com](https://booking.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Hotels.com](https://hotels.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Airbnb](https://airbnb.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Vrbo](https://vrbo.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Priceline](https://priceline.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [KAYAK](https://kayak.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Travelocity](https://travelocity.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Hotwire](https://hotwire.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Agoda](https://agoda.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Viator](https://viator.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [GetYourGuide](https://getyourguide.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Royal Caribbean](https://royalcaribbean.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Carnival Cruise Line](https://carnival.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Norwegian Cruise Line](https://ncl.com) | travel | likely | synthetic | synthetic | 2026-12-25 |
| [Shell](https://shell.us) | gas | likely | unverified | manual | 2026-12-25 |
| [Exxon & Mobil](https://exxon.com) | gas | likely | unverified | manual | 2026-12-25 |
| [Chevron](https://chevronwithtechron.com) | gas | likely | unverified | manual | 2026-12-25 |
| [bp](https://bp.com) | gas | likely | unverified | manual | 2026-12-25 |
| [Costco](https://costco.com) | wholesale | high | synthetic | synthetic | 2026-12-25 |
| [Sam’s Club](https://samsclub.com) | wholesale | high | synthetic | synthetic | 2026-12-25 |
| [BJ’s Wholesale Club](https://bjs.com) | wholesale | high | synthetic | synthetic | 2026-12-25 |
| [Target](https://target.com) | retail | high | synthetic | synthetic | 2026-12-25 |
| [Walmart](https://walmart.com) | retail | high | synthetic | synthetic | 2026-12-25 |
| [Dollar General](https://dollargeneral.com) | retail | high | synthetic | synthetic | 2026-12-25 |
| [Dollar Tree](https://dollartree.com) | retail | high | synthetic | synthetic | 2026-12-25 |
| [Five Below](https://fivebelow.com) | retail | high | synthetic | synthetic | 2026-12-25 |
| [Amazon](https://amazon.com) | online-retail | likely | synthetic | synthetic | 2026-12-25 |
| [eBay](https://ebay.com) | online-retail | likely | synthetic | synthetic | 2026-12-25 |
| [Etsy](https://etsy.com) | online-retail | likely | synthetic | synthetic | 2026-12-25 |
| [Mercari](https://mercari.com) | online-retail | likely | synthetic | synthetic | 2026-12-25 |
| [Poshmark](https://poshmark.com) | online-retail | likely | synthetic | synthetic | 2026-12-25 |
| [Depop](https://depop.com) | online-retail | likely | synthetic | synthetic | 2026-12-25 |
| [StockX](https://stockx.com) | online-retail | likely | synthetic | synthetic | 2026-12-25 |
| [GOAT](https://goat.com) | online-retail | likely | synthetic | synthetic | 2026-12-25 |
| [AliExpress](https://aliexpress.com) | online-retail | likely | synthetic | synthetic | 2026-12-25 |
| [Temu](https://temu.com) | online-retail | likely | synthetic | synthetic | 2026-12-25 |
| [Best Buy](https://bestbuy.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Newegg](https://newegg.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [B&H Photo](https://bhphotovideo.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Adorama](https://adorama.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Micro Center](https://microcenter.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Dell](https://dell.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Lenovo](https://lenovo.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [HP](https://hp.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Samsung](https://samsung.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Bose](https://bose.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Sonos](https://sonos.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [GameStop](https://gamestop.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Macy’s](https://macys.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Bloomingdale’s](https://bloomingdales.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Nordstrom](https://nordstrom.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Kohl’s](https://kohls.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [JCPenney](https://jcpenney.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Dillard’s](https://dillards.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [T.J. Maxx](https://tjmaxx.tjx.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Marshalls](https://marshalls.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [The Home Depot](https://homedepot.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Lowe’s](https://lowes.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Ace Hardware](https://acehardware.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [IKEA](https://ikea.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Wayfair](https://wayfair.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Williams Sonoma](https://williams-sonoma.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Pottery Barn](https://potterybarn.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Crate & Barrel](https://crateandbarrel.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [West Elm](https://westelm.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Harbor Freight](https://harborfreight.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Staples](https://staples.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Office Depot](https://officedepot.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Michaels](https://michaels.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Chewy](https://chewy.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Petco](https://petco.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [PetSmart](https://petsmart.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Nike](https://nike.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [adidas](https://adidas.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [lululemon](https://shop.lululemon.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [REI](https://rei.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Dick’s Sporting Goods](https://dickssportinggoods.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Under Armour](https://underarmour.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Patagonia](https://patagonia.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [The North Face](https://thenorthface.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [New Balance](https://newbalance.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Foot Locker](https://footlocker.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Zappos](https://zappos.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [UNIQLO](https://uniqlo.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [ZARA](https://zara.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [H&M](https://hm.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Gap](https://gap.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Old Navy](https://oldnavy.gap.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Banana Republic](https://bananarepublic.gap.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Levi’s](https://levi.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [SHEIN](https://us.shein.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Sephora](https://sephora.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Ulta Beauty](https://ulta.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Bath & Body Works](https://bathandbodyworks.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Victoria’s Secret](https://victoriassecret.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Warby Parker](https://warbyparker.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Barnes & Noble](https://barnesandnoble.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [LEGO](https://lego.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Disney Store](https://disneystore.com) | online-retail | high | synthetic | synthetic | 2026-12-25 |
| [Whole Foods Market](https://wholefoodsmarket.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Instacart](https://instacart.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Shipt](https://shipt.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Kroger](https://kroger.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Safeway](https://safeway.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Albertsons](https://albertsons.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Vons](https://vons.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Publix](https://publix.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Wegmans](https://wegmans.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [H-E-B](https://heb.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Food Lion](https://foodlion.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Meijer](https://meijer.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [ALDI](https://aldi.us) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Stop & Shop](https://stopandshop.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [ShopRite](https://shoprite.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Giant Food](https://giantfood.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Harris Teeter](https://harristeeter.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Sprouts](https://sprouts.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [FreshDirect](https://freshdirect.com) | online-grocery | likely | synthetic | synthetic | 2026-12-25 |
| [Walgreens](https://walgreens.com) | drugstore | likely | synthetic | synthetic | 2026-12-25 |
| [CVS](https://cvs.com) | drugstore | likely | synthetic | synthetic | 2026-12-25 |
| [DoorDash](https://doordash.com) | delivery | likely | synthetic | synthetic | 2026-12-25 |
| [Uber Eats](https://ubereats.com) | delivery | likely | synthetic | synthetic | 2026-12-25 |
| [Grubhub](https://grubhub.com) | delivery | likely | synthetic | synthetic | 2026-12-25 |
| [Gopuff](https://gopuff.com) | delivery | likely | synthetic | synthetic | 2026-12-25 |
| [Slice](https://slicelife.com) | delivery | likely | synthetic | synthetic | 2026-12-25 |
| [Starbucks](https://starbucks.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Dunkin’](https://dunkindonuts.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Chipotle](https://chipotle.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [sweetgreen](https://sweetgreen.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [CAVA](https://cava.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Panera Bread](https://panerabread.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Subway](https://subway.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Taco Bell](https://tacobell.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Burger King](https://bk.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Wendy’s](https://wendys.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [McDonald’s](https://mcdonalds.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Chick-fil-A](https://chick-fil-a.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Shake Shack](https://shakeshack.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Five Guys](https://fiveguys.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Domino’s](https://dominos.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Pizza Hut](https://pizzahut.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Papa Johns](https://papajohns.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Panda Express](https://pandaexpress.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Wingstop](https://wingstop.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Olive Garden](https://olivegarden.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [The Cheesecake Factory](https://thecheesecakefactory.com) | dining | likely | synthetic | synthetic | 2026-12-25 |
| [Netflix](https://netflix.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [Spotify](https://spotify.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [Disney+](https://disneyplus.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [ESPN+](https://plus.espn.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [Fubo](https://fubo.tv) | streaming | high | synthetic | manual | 2026-12-25 |
| [HBO Max](https://hbomax.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [Hulu](https://hulu.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [Pandora](https://pandora.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [Paramount+](https://paramountplus.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [Peacock](https://peacocktv.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [SiriusXM](https://siriusxm.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [Sling TV](https://sling.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [Fandango at Home](https://athome.fandango.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [TIDAL](https://tidal.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [Crunchyroll](https://crunchyroll.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [SoundCloud](https://soundcloud.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [STARZ](https://starz.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [YouTube TV](https://tv.youtube.com) | streaming | high | synthetic | manual | 2026-12-25 |
| [Ticketmaster](https://ticketmaster.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [StubHub](https://stubhub.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [SeatGeek](https://seatgeek.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [Vivid Seats](https://vividseats.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [Eventbrite](https://eventbrite.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [AXS](https://axs.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [Live Nation](https://livenation.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [Fandango](https://fandango.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [AMC Theatres](https://amctheatres.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [Regal](https://regmovies.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [Cinemark](https://cinemark.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [Universal Orlando](https://universalorlando.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [Walt Disney World](https://disneyworld.disney.go.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [Six Flags](https://sixflags.com) | entertainment | likely | synthetic | synthetic | 2026-12-25 |
| [The New York Times](https://nytimes.com/subscription) | other | likely | synthetic | manual | 2026-12-25 |
| [The Wall Street Journal](https://store.wsj.com) | other | likely | synthetic | manual | 2026-12-25 |
| [Adobe](https://adobe.com/creativecloud/plans.html) | other | likely | synthetic | manual | 2026-12-25 |
| [Dropbox](https://dropbox.com/plans) | other | likely | synthetic | manual | 2026-12-25 |
| [Zoom](https://zoom.us/pricing) | other | likely | synthetic | manual | 2026-12-25 |
| [AT&T](https://att.com) | other | likely | synthetic | manual | 2026-12-25 |
| [Verizon](https://verizon.com) | other | likely | synthetic | manual | 2026-12-25 |
| [T-Mobile](https://t-mobile.com) | other | likely | synthetic | manual | 2026-12-25 |
| [Xfinity](https://xfinity.com) | other | likely | synthetic | manual | 2026-12-25 |
| [Spectrum](https://spectrum.com) | other | likely | synthetic | manual | 2026-12-25 |
| [Chase Travel](https://chasetravel.com) | travel · booking portal | high | synthetic | synthetic | 2026-12-25 |
| [American Express Travel](https://amextravel.com) | travel · booking portal | high | synthetic | synthetic | 2026-12-25 |
| [Capital One Travel](https://capitalonetravel.com) | travel · booking portal | high | synthetic | synthetic | 2026-12-25 |
| [Citi Travel](https://cititravel.com) | travel · booking portal | high | synthetic | synthetic | 2026-12-25 |
| [Capital One Entertainment](https://entertainment.capitalone.com) | entertainment · booking portal | high | synthetic | synthetic | 2026-12-25 |
| [Apple](https://apple.com/store) | online-retail | high | synthetic | synthetic | 2026-12-25 |
