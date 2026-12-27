# Approved curated merchant defaults

**All 42 flagged curated merchants have approved defaults in the M4 preview.** The 37 mixed-business classifications include 22 changes and 15 retained labels. Five marketplaces received manual defaults, bringing the total to 27 changes. The [policy](../data/curated-policy-v2.json) applies by service ID and leaves the original review data intact.

Scores measure the model’s confidence in its decision on a 0–100 scale. Even a score of 100 cannot tell us how an issuer will classify a particular charge. The reasons below summarize the [original review](../data/merchant-classifications-v2.csv). Merchant links open the exact URLs reviewed.

## Five manually assigned marketplace defaults

The model returned `shared_platform` when the site alone could not identify the seller. The score reflects confidence in that finding. Three marketplaces also received the mixed-business flag. We estimate a default for each platform and allow corrections for one checkout. For supported Instacart store paths, the retailer can refine the category. The purchase keeps its Instacart identity.

| Merchant | Previous | Approved default | Score | Also mixed? | Why flagged |
| --- | --- | --- | ---: | --- | --- |
| [AliExpress](https://aliexpress.com) | `online-retail` | `retail` | 99 | No | The same site hosts many independent sellers. |
| [eBay](https://ebay.com) | `online-retail` | `retail` | 99 | Yes | Unrelated sellers offer goods across many categories. |
| [Etsy](https://etsy.com) | `online-retail` | `retail` | 99 | Yes | Each shop is independent and sells its own range of goods. |
| [Instacart](https://instacart.com) | `online-grocery` | `grocery` | 99 | No | An order can come from a supermarket or another retailer. |
| [Mercari](https://mercari.com) | `online-retail` | `retail` | 99 | Yes | Individual sellers list goods across many categories. |

## 37 mixed businesses with an approved default

Every row here has the mixed-business flag. A specific [service path](../packages/merchants/src/services.ts) can refine the default. For example, the [existing merchant rules](../packages/merchants/src/index.ts) already distinguish Amazon from Prime Video and Apple Store from Apple Music. The [curated catalog](../packages/merchants/src/reviewed.ts) also separates Uber from Uber Eats.

| Merchant | Previous | Approved default | Score | Why flagged |
| --- | --- | --- | ---: | --- |
| [Amazon](https://amazon.com) | `online-retail` | `retail` | 98 | General merchandise, third-party sales and subscriptions share the brand. |
| [Apple](https://apple.com/store) | `online-retail` | `retail` | 95 | The store sells devices and accessories. Apple also bills for digital services. |
| [PetSmart](https://petsmart.com) | `online-retail` | `retail` | 99 | Pet supplies, grooming, training and boarding are distinct purchases. |
| [IKEA](https://ikea.com) | `online-retail` | `furniture` | 99 | Furniture and home décor purchases differ from meals at the restaurant. |
| [Meijer](https://meijer.com) | `online-grocery` | `superstore` | 96 | A single superstore sells groceries, general merchandise and pharmacy items. |
| [Walmart](https://walmart.com) | `retail` | `superstore` | 100 | The superstore also offers groceries, fuel and pharmacy services. |
| [BJ’s Wholesale Club](https://bjs.com) | `wholesale` | `wholesale` | 100 | Some warehouse locations also sell fuel. |
| [Costco](https://costco.com) | `wholesale` | `wholesale` | 100 | The membership warehouse also sells fuel and other services separately. |
| [Sam’s Club](https://samsclub.com) | `wholesale` | `wholesale` | 99 | The warehouse club has separate fuel and pharmacy services. |
| [Giant Food](https://giantfood.com) | `online-grocery` | `grocery` | 99 | The supermarket also operates pharmacies. |
| [Harris Teeter](https://harristeeter.com) | `online-grocery` | `grocery` | 99 | Some supermarkets have fuel centers. |
| [H-E-B](https://heb.com) | `online-grocery` | `grocery` | 99 | Some supermarkets also sell fuel and other services. |
| [Kroger](https://kroger.com) | `online-grocery` | `grocery` | 99 | The supermarket also operates fuel centers and pharmacies. |
| [ShopRite](https://shoprite.com) | `online-grocery` | `grocery` | 99 | The supermarket also offers pharmacy services. |
| [Stop & Shop](https://stopandshop.com) | `online-grocery` | `grocery` | 99 | Some supermarkets also sell fuel. |
| [CVS](https://cvs.com) | `drugstore` | `drugstore` | 99 | A MinuteClinic visit differs from a drugstore purchase. |
| [bp](https://bp.com) | `gas` | `gas` | 95 | A convenience store purchase can be separate from fuel at the pump. |
| [Exxon & Mobil](https://exxon.com) | `gas` | `gas` | 98 | Stations may take separate payments for fuel and convenience store items. |
| [Shell](https://shell.us) | `gas` | `gas` | 98 | Stations can offer convenience stores and EV charging alongside fuel. |
| [AT&T](https://att.com) | `other` | `phone` | 90 | Wireless and internet services can have separate bills. |
| [T-Mobile](https://t-mobile.com) | `other` | `phone` | 99 | The mobile carrier also sells home internet. |
| [Verizon](https://verizon.com) | `other` | `phone` | 95 | Wireless, internet and TV are distinct services. |
| [Spectrum](https://spectrum.com) | `other` | `internet` | 99 | The internet provider also sells cable TV and mobile plans. |
| [Xfinity](https://xfinity.com) | `other` | `internet` | 95 | The provider sells internet, mobile, TV, home phone and security services. |
| [British Airways](https://britishairways.com) | `airfare` | `airfare` | 100 | The airline sells flights and other separately priced travel services. |
| [Budget](https://budget.com) | `car-rental` | `car-rental` | 99 | Budget rents both cars and trucks. |
| [Uber](https://m.uber.com) | `transit` | `rideshare` | 99 | Ride bookings differ from food and grocery deliveries. |
| [Caesars](https://caesars.com) | `hotel` | `hotel` | 95 | A resort visit can involve a room, gambling, meals or shows. |
| [Four Seasons](https://fourseasons.com) | `hotel` | `hotel` | 98 | Dining and travel experiences can be billed separately from a room. |
| [Hilton](https://hilton.com) | `hotel` | `hotel` | 99 | Guests may pay for dining and other services separately from lodging. |
| [Hyatt](https://hyatt.com) | `hotel` | `hotel` | 100 | A restaurant charge can be separate from the hotel stay. |
| [MGM Resorts](https://mgmresorts.com) | `hotel` | `hotel` | 98 | The hotels also offer casinos, dining and entertainment. |
| [Omni Hotels](https://omnihotels.com) | `hotel` | `hotel` | 99 | Guests may pay for meals and other resort services separately. |
| [Walt Disney World](https://disneyworld.disney.go.com) | `entertainment` | `amusement-park` | 99 | Park tickets, hotels, restaurants and shops share the resort. |
| [Six Flags](https://sixflags.com) | `entertainment` | `amusement-park` | 99 | Admission, events and food can be separate purchases. |
| [Universal Orlando](https://universalorlando.com) | `entertainment` | `amusement-park` | 100 | Park admission, hotel stays and meals can be billed separately. |
| [Eventbrite](https://eventbrite.com) | `entertainment` | `live-entertainment` | 96 | Tickets cover concerts and festivals as well as workshops and classes. |
