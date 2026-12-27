import type { Card, Category, Rule } from '@router/contracts'
import { directAirlines, directHotels } from '@router/merchants'
import { type CardFactory, chaseBookings, commuting as commute, entertainment } from './factory'

const groceries: Category[] = ['grocery', 'online-grocery']
const restaurants: Category[] = ['dining', 'delivery', 'bar']
const diningWithCatering: Category[] = [...restaurants, 'catering']
const selectTravel: Category[] = ['travel', 'airfare', 'hotel', 'cruise', 'travel-agency']
const travel: Category[] = [...selectTravel, 'car-rental']
const travelWithCamping: Category[] = [...travel, 'campground']
const boaTravel: Category[] = [
  ...travelWithCamping,
  ...commute,
  'vacation-rental',
  'activities',
  'amusement-park',
  'attraction',
  'rv-rental',
  'truck-rental',
  'boat-rental',
]
const fuel: Category[] = ['gas', 'ev-charging']
const home: Category[] = ['home-improvement', 'furniture', 'home-services']
const live: Category[] = ['live-entertainment', 'amusement-park']
const citiTransit: Category[] = [...commute, 'car-rental', 'rv-rental']
// Keep the ten Custom Cash buckets disjoint. Only the issuer's select transit
// bucket includes car rentals. The broader entertainment category includes movies.
const customCashBuckets: Category[][] = [
  ['dining', 'bar'],
  ['gas'],
  [...groceries, 'bakery', 'specialty-food', 'convenience'],
  selectTravel,
  citiTransit,
  ['streaming'],
  ['drugstore'],
  ['home-improvement'],
  ['fitness'],
  live,
]
const superstores = ['walmart', 'target', 'costco', 'sams-club', 'bjs', 'amazon']
const grocery = { categories: groceries, excludeMerchants: superstores }
const mr = { unit: 'points' as const, program: 'Membership Rewards', cashCpp: 0.6 }
const miles = {
  unit: 'miles' as const,
  program: 'Capital One Miles',
  cashCpp: 0,
  notes: 'Travel value is an estimate. No fixed cash conversion included.',
}
const wells = { unit: 'points' as const, program: 'Wells Fargo Rewards' }
const annual = (group: string, dollars: number) => ({
  group,
  limitCents: 100 * dollars,
  period: 'year' as const,
})
const quarter = (group: string, dollars: number) => ({
  group,
  limitCents: 100 * dollars,
  period: 'quarter' as const,
})
const flightCap = annual('flights', 500000)
const fuelCap = annual('fuel', 7000)
const boaCap = quarter('combined', 2500)
const popular = ['netflix', 'hulu', 'disney-plus']
const citiStreams = [
  'prime-video',
  'amazon-music',
  'apple-music',
  'disney-plus',
  'espn-plus',
  'fubo',
  'max',
  'netflix',
  'pandora',
  'sling',
  'spotify',
  'starz',
  'siriusxm',
  'vudu',
  'youtube-tv',
  'tidal',
]
const amexStreams = [
  ...popular,
  'apple-music',
  'apple-tv',
  'espn-plus',
  'max',
  'pandora',
  'paramount-plus',
  'peacock',
  'siriusxm',
  'sling',
  'spotify',
  'youtube-premium',
  'youtube-tv',
]
const category = (id: string, label: string, rate: number, categories: Category[]): Rule => ({
  id,
  label,
  rate,
  categories,
})
const dining = (rate: number, types = restaurants) => category('dining', 'Restaurants', rate, types)
const streaming = (rate: number, merchants: string[]): Rule => ({
  ...category('streaming', 'Select streaming subscriptions', rate, ['streaming']),
  merchants,
  notice: 'Assumes an eligible subscription billed by the provider.',
})
const capital = (rate = 5): Rule[] => [
  {
    ...category('travel', 'Capital One Travel stays, rental cars and activities', 5, [
      'hotel',
      'vacation-rental',
      'car-rental',
      'activities',
      'attraction',
      'amusement-park',
    ]),
    portal: 'capital-one-travel',
    priority: 10,
  },
  {
    id: 'events',
    label: 'Capital One Entertainment',
    rate,
    merchants: ['capital-one-entertainment'],
    priority: 20,
  },
]
const citiTravel = (rate: number): Rule => ({
  ...category('portal', 'Eligible Citi Travel bookings', rate, [
    'hotel',
    'car-rental',
    'activities',
    'attraction',
    'amusement-park',
  ]),
  portal: 'citi-travel',
  priority: 10,
  notice: 'Only eligible hotel, car rental and attraction bookings qualify.',
})
const chaseTravel: Rule = {
  id: 'portal',
  label: 'Chase Travel',
  rate: 5,
  portal: 'chase-travel',
  categories: chaseBookings,
  priority: 10,
}

export function everydayCards(card: CardFactory, rotations: Rule[]): Card[] {
  return [
    card('amex-platinum', {
      name: 'Amex Platinum',
      alias: 'PLAT',
      ...mr,
      notes:
        'Flights share an annual limit. Confirm prepayment for qualifying stays, cruises and car rentals through Amex Travel.',
      rules: [
        {
          ...category('airline', 'Flights booked directly with airlines', 5, ['airfare']),
          merchants: directAirlines,
          portal: null,
          cap: flightCap,
        },
        {
          ...category('portal-air', 'Amex Travel airfare', 5, ['airfare']),
          portal: 'amex-travel',
          cap: flightCap,
        },
        {
          ...category('hotel', 'Prepaid Amex Travel hotels', 5, ['hotel']),
          portal: 'amex-travel',
          prepaid: true,
        },
        {
          ...category('homes', 'Prepaid Airbnb through Amex Travel', 5, ['vacation-rental']),
          merchants: ['airbnb', 'amex-travel'],
          portal: 'amex-travel',
          prepaid: true,
          notice: 'Requires an eligible Airbnb reservation with linked accounts.',
        },
        {
          ...category('prepaid', 'Prepaid Amex Travel car rentals and cruises', 2, [
            'car-rental',
            'cruise',
          ]),
          portal: 'amex-travel',
          prepaid: true,
        },
      ],
    }),
    card('amex-green', {
      name: 'Amex Green',
      alias: 'GRN',
      ...mr,
      source:
        'https://global.americanexpress.com/card-benefits/detail/earn-membership-rewards-points/amex-green',
      rules: [
        category('travel', 'Travel and transit', 3, [
          ...travelWithCamping,
          ...commute,
          'vacation-rental',
          'activities',
        ]),
        category('dining', 'Restaurants', 3, ['dining']),
        { ...category('delivery', 'US restaurant delivery', 3, ['delivery']), countries: ['US'] },
      ],
    }),
    card('amex-blue-cash-preferred', {
      name: 'Blue Cash Preferred',
      alias: 'BCP',
      notes: 'Only US supermarkets qualify. Select streaming services must bill you directly.',
      rules: [
        {
          id: 'groceries',
          label: 'US supermarkets',
          rate: 6,
          ...grocery,
          countries: ['US'],
          cap: annual('supermarkets', 6000),
        },
        { ...streaming(6, amexStreams), countries: ['US'] },
        {
          ...category('gas', 'US gas stations', 3, ['gas']),
          countries: ['US'],
          excludeMerchants: superstores,
        },
        category('transit', 'Transit', 3, commute),
      ],
    }),
    card('capital-one-venture', { name: 'Venture Rewards', alias: 'VENT', ...miles, rules: capital() }),
    card('capital-one-ventureone', { name: 'VentureOne', alias: 'VONE', ...miles, rules: capital() }),
    card('capital-one-savor', {
      name: 'Savor',
      alias: 'SAV',
      rules: [
        ...capital(8),
        {
          id: 'groceries',
          label: 'Grocery stores',
          rate: 3,
          categories: [...groceries, 'specialty-food'],
          excludeMerchants: superstores,
        },
        dining(3, [...restaurants, 'bakery']),
        {
          ...category('events-other', 'Eligible entertainment', 3, entertainment),
          notice: 'Assumes eligible entertainment. Golf and collegiate sporting events are excluded.',
        },
        streaming(3, popular),
      ],
    }),
    card('capital-one-quicksilver', { name: 'Quicksilver', alias: 'QS', rules: capital() }),
    card('citi-double-cash', {
      name: 'Citi Double Cash',
      alias: 'DC',
      base: 1,
      notes: 'Extra 1% earned as you pay. Guaranteed cash counts purchase rewards only.',
      rules: [
        citiTravel(4),
        { id: 'payment', label: 'Cash back as you pay', rate: 1, incremental: true, onPayment: true },
      ],
    }),
    card('citi-custom-cash', {
      name: 'Citi Custom Cash',
      alias: 'CCC',
      notes:
        'Existing accounts. Enter eligible cycle totals only. Rental cars count toward transit. Movies and third-party dining delivery are excluded.',
      rules: [
        // Price eligible portal bookings once. Do not assume that the portal
        // bonus stacks with the cycle bonus or consumes its spending limit.
        citiTravel(5),
        {
          id: 'highest',
          label: 'Highest eligible spend this cycle',
          rate: 4,
          incremental: true,
          highest: true,
          categories: customCashBuckets.flat(),
          groups: customCashBuckets.filter((group) => group.length > 1),
          portal: null,
          merchantsByCategory: { streaming: citiStreams },
          excludeMerchantsByCategory: {
            dining: superstores,
            bar: superstores,
            bakery: superstores,
            'specialty-food': superstores,
            convenience: superstores,
            gas: superstores,
            grocery: superstores,
            'online-grocery': superstores,
          },
          cap: { period: 'cycle', limitCents: 50000, group: 'cycle' },
          notice:
            'Assumes eligible merchant coding, including select travel, transit, streaming or live events. Later spending may change the leading category.',
        },
      ],
    }),
    card('citi-costco-anywhere-visa-card-by-citi', {
      name: 'Costco Anywhere Visa',
      alias: 'COST',
      notes: 'The two fuel tiers share one annual limit. Set Gas manually for a Costco fuel charge.',
      rules: [
        {
          ...category('costco-gas', 'Costco gas', 5, ['gas']),
          merchants: ['costco'],
          cap: fuelCap,
          priority: 10,
        },
        {
          ...category('fuel', 'Other eligible gas or EV charging', 4, fuel),
          excludeMerchantsByCategory: {
            gas: superstores,
            'ev-charging': superstores.filter((id) => id !== 'costco'),
          },
          cap: fuelCap,
        },
        {
          ...category('travel', 'Restaurants and eligible travel', 3, ['dining', 'bar', ...travel]),
          excludeMerchantsByCategory: { dining: superstores, bar: superstores },
        },
        {
          id: 'costco',
          label: 'Other Costco purchases',
          merchants: ['costco'],
          categories: ['wholesale', 'online-retail', 'retail', 'grocery', 'online-grocery', 'other'],
          rate: 2,
        },
      ],
    }),
    card('citi-strata-premier', {
      name: 'Citi Strata Premier',
      alias: 'CSPM',
      unit: 'points',
      program: 'Citi ThankYou',
      cashCpp: 0.75,
      notes:
        'Assumes 1¢ toward travel or 0.75¢ cash for a standalone account. Citi Travel bonuses exclude airfare.',
      rules: [
        citiTravel(10),
        { id: 'groceries', label: 'Supermarkets', rate: 3, ...grocery },
        dining(3),
        category('travel', 'Airfare and hotels', 3, ['airfare', 'hotel']),
        category('fuel', 'Gas and EV charging', 3, fuel),
      ],
    }),
    card('bank-of-america-customized-cash-rewards', {
      name: 'Customized Cash Rewards',
      alias: 'BCCR',
      notes:
        'Set your current choice. The six options share a quarterly cap with groceries and wholesale clubs. Introductory and relationship bonuses are excluded.',
      rules: [
        {
          ...category('choice', 'Chosen category', 3, [
            ...fuel,
            ...diningWithCatering,
            ...boaTravel,
            'drugstore',
            ...home,
          ]),
          groups: [fuel, diningWithCatering, boaTravel, home],
          selected: true,
          cap: boaCap,
          priority: 5,
        },
        {
          ...category('online', 'Online shopping', 3, [
            'online-retail',
            'retail',
            'superstore',
            'record-store',
            'department-store',
            'home-improvement',
            'furniture',
            'drugstore',
            ...groceries,
            'specialty-food',
            'meal-kit',
            'wholesale',
            'phone',
            'cable',
            'internet',
            'streaming',
            'live-entertainment',
          ]),
          selected: true,
          choice: 'online-retail',
          online: true,
          cap: boaCap,
          priority: 10,
          notice: 'Requires eligible online or in-app payment. Orders paid in store are excluded.',
        },
        {
          ...category('grocery', 'Groceries and wholesale clubs', 2, [...groceries, 'wholesale']),
          cap: boaCap,
          excludeMerchants: ['walmart', 'target', 'amazon'],
        },
      ],
    }),
    card('bank-of-america-unlimited-cash-rewards', {
      name: 'Unlimited Cash Rewards',
      alias: 'BUCR',
      notes: 'Standard rate after any introductory offer. Relationship bonuses excluded.',
      rules: [],
    }),
    card('bank-of-america-travel-rewards', {
      name: 'Bank of America Travel Rewards',
      alias: 'BTR',
      unit: 'points',
      program: 'BofA Travel Rewards',
      cashCpp: 0.6,
      notes:
        'Travel and dining credits valued at 1¢. Cash conversion is 0.6¢. Only confirmed Travel Center bookings earn the portal rate.',
      rules: [
        { id: 'portal', label: 'Bank of America Travel Center', portal: 'bofa-travel-center', rate: 3 },
      ],
    }),
    card('bank-of-america-premium-rewards', {
      name: 'Bank of America Premium Rewards',
      alias: 'BPR',
      unit: 'points',
      program: 'BofA Premium Rewards',
      notes: 'Relationship bonuses excluded.',
      rules: [category('travel', 'Travel and dining', 2, [...boaTravel, 'timeshare', ...restaurants])],
    }),
    card('wells-fargo-autograph', {
      name: 'Autograph',
      alias: 'AUTO',
      ...wells,
      notes:
        'Phone plans include cell and landline service. Streaming and pay TV require eligible billing.',
      rules: [
        dining(3, diningWithCatering),
        {
          ...category('travel', 'Travel, transit, gas and EV charging', 3, [
            ...travelWithCamping,
            'timeshare',
            ...commute,
            ...fuel,
          ]),
          // The older generic transit tag includes buses, which the issuer's
          // list omits. Preserve only known rides, railways and parking sites.
          merchantsByCategory: {
            transit: ['uber', 'lyft', 'amtrak', 'brightline', 'spothero', 'parkwhiz'],
          },
        },
        category('phone', 'Cell phone and landline plans', 3, ['phone']),
        {
          ...category('cable', 'Cable and pay television', 3, ['cable']),
          notice: 'Bundled subscriptions or third-party bills may be ineligible.',
        },
        streaming(3, popular),
      ],
    }),
    card('wells-fargo-autograph-journey', {
      name: 'Autograph Journey',
      alias: 'JRNY',
      ...wells,
      rules: [
        {
          ...category('hotel', 'Direct hotel purchases', 5, ['hotel']),
          merchants: directHotels,
          portal: null,
          priority: 5,
        },
        {
          ...category('air', 'Direct airline purchases', 4, ['airfare']),
          merchants: directAirlines,
          portal: null,
          priority: 5,
        },
        category('travel', 'Other travel', 3, [...travelWithCamping, 'timeshare']),
        dining(3, diningWithCatering),
      ],
    }),
    card('discover-it-student-cash-back', {
      name: 'Discover it Student Cash Back',
      alias: 'STUD',
      feePct: 0,
      notes:
        'Same activation and quarterly schedule as Discover it Cash Back. No first-year match included.',
      rules: rotations,
    }),
    card('discover-it-chrome', {
      name: 'Discover it Chrome',
      alias: 'CHRM',
      rules: [
        {
          ...category('fuel', 'Gas stations and restaurants', 2, ['gas', 'dining']),
          excludeMerchants: superstores,
          cap: quarter('combined', 1000),
        },
      ],
    }),
    card('chase-doordash-rewards-mastercard', {
      name: 'DoorDash Rewards Mastercard',
      alias: 'DASH',
      rules: [
        {
          id: 'doordash',
          label: 'DoorDash or Caviar',
          merchants: ['doordash', 'caviar'],
          rate: 4,
          priority: 10,
        },
        category('direct', 'Dining directly with restaurants', 3, ['dining']),
        { id: 'grocery', label: 'Grocery stores', rate: 2, ...grocery },
      ],
    }),
    card('citi-strata-elite', {
      name: 'Citi Strata Elite',
      alias: 'CSEL',
      unit: 'points',
      program: 'Citi ThankYou',
      cashCpp: 0.75,
      timeZone: 'America/New_York',
      notes:
        'Citi Nights depends on the authorization time. Assumes 1¢ toward travel or 0.75¢ cash for a standalone account.',
      rules: [
        citiTravel(12),
        { ...category('flight', 'Citi Travel airfare', 6, ['airfare']), portal: 'citi-travel' },
        {
          ...dining(6),
          id: 'nights',
          label: 'Citi Nights dining',
          priority: 10,
          overnight: { days: [5, 6], from: 18, until: 6 },
          notice:
            'Assumes authorization during Citi Nights, Friday or Saturday from 6 pm to 6 am Eastern.',
        },
        dining(3),
      ],
    }),
    card('chase-amazon-visa', {
      name: 'Amazon Visa',
      alias: 'AMZN',
      notes: 'Standard version without Prime benefits. Amazon Pay at other stores is excluded.',
      rules: [
        {
          id: 'stores',
          label: 'Amazon, Whole Foods or Prime Video',
          rate: 3,
          countries: ['US'],
          merchants: ['amazon', 'whole-foods', 'prime-video'],
          priority: 5,
        },
        { ...chaseTravel, rate: 3 },
        category('everyday', 'Gas, dining and local transit', 2, [
          'dining',
          'delivery',
          'gas',
          ...commute,
        ]),
      ],
    }),
    card('synchrony-paypal-cashback-mastercard', {
      name: 'PayPal Cashback Mastercard',
      alias: 'PP',
      notes: 'Choose PayPal as the payment method and fund the purchase with this card.',
      rules: [
        {
          id: 'paypal',
          label: 'PayPal checkout',
          rate: 3,
          methods: ['paypal'],
          notice: 'Requires this card as the PayPal funding source.',
        },
      ],
    }),
  ]
}
