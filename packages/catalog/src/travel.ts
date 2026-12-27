import type { Card, Rule } from '@router/contracts'
import { directAirlines, directHotels, directCarRentals } from '@router/merchants'
import { chaseStreaming, chaseTravelTypes as travel, commuting, type CardFactory } from './factory'

// December 2026 US personal products. Count only incremental card earnings.
// See docs/travel-cards.md for issuer sources, posting dates and exceptions.
function program(name: string, cpp: number, unit: 'points' | 'miles' = 'points') {
  return { program: name, cpp, unit, cashCpp: 0 }
}
const delta = program('Delta SkyMiles', 1, 'miles')
const hilton = program('Hilton Honors', 0.5)
const marriott = program('Marriott Bonvoy', 0.7)
const united = program('United MileagePlus', 1, 'miles')
const southwest = program('Southwest Rapid Rewards', 1)
const superstores = ['target', 'walmart', 'costco', 'sams-club', 'bjs', 'amazon']
const brands = {
  delta: 'Delta',
  united: 'United',
  southwest: 'Southwest',
  hilton: 'Hilton',
  ihg: 'IHG',
  marriott: 'Marriott',
  hyatt: 'Hyatt',
}

function airline(rate: number, carrier?: 'delta' | 'united' | 'southwest'): Rule {
  return {
    id: 'direct-flight',
    label: carrier ? 'Direct ' + brands[carrier] + ' purchase' : 'Direct airline fare',
    rate,
    categories: ['airfare'],
    merchants: carrier ? [carrier] : directAirlines,
    portal: null,
    priority: 10,
  }
}

function hotel(rate: number, chain?: 'hilton' | 'ihg' | 'marriott' | 'hyatt'): Rule {
  return {
    id: 'direct-hotel',
    label: chain ? 'Participating ' + brands[chain] + ' hotel' : 'Direct hotel stay',
    rate,
    categories: ['hotel'],
    merchants: chain ? [chain] : directHotels,
    portal: null,
    priority: 10,
  }
}

function rental(rate: number, merchants: string[]): Rule {
  return {
    id: 'direct-rental',
    label: 'Eligible direct car rental',
    rate,
    categories: ['car-rental'],
    merchants,
    portal: null,
    priority: 10,
  }
}

// Amex lists individual providers. Keep the intersection with covered merchants
// so a new rental-company mapping cannot silently turn on the bonus.
const aspireRentals = directCarRentals.filter((id) =>
  [
    'alamo',
    'avis',
    'budget',
    'dollar',
    'enterprise',
    'ez',
    'fox',
    'hertz',
    'national',
    'payless',
    'sixt',
    'thrifty',
  ].includes(id),
)
function dining(rate: number): Rule {
  return {
    id: 'dining',
    label: 'Dining and eligible delivery',
    rate,
    categories: ['dining', 'delivery'],
  }
}
function grocery(rate: number): Rule {
  return {
    id: 'grocery',
    label: 'Grocery stores',
    rate,
    categories: ['grocery', 'online-grocery'],
    excludeMerchants: superstores,
  }
}
function gas(rate: number): Rule {
  return { id: 'gas', label: 'Gas stations', rate, categories: ['gas'], excludeMerchants: superstores }
}
function domestic(rule: Rule): Rule {
  return { ...rule, label: 'US ' + rule.label, countries: ['US'] }
}
const deltaDining: Rule[] = [
  { id: 'dining', label: 'Restaurants', rate: 2, categories: ['dining'] },
  domestic({ id: 'delivery', label: 'restaurant delivery', rate: 2, categories: ['delivery'] }),
]
const transit: Rule = {
  id: 'transit',
  label: 'Local transit and commuting',
  rate: 2,
  categories: commuting,
}
const unitedNote =
  'Shows the miles earned by paying with the card. United may award additional miles for flying.'
const ihgChange = '2027-01-01'

export function travelCards(card: CardFactory): Card[] {
  return [
    card('amex-delta-skymiles-blue', {
      ...delta,
      name: 'Delta SkyMiles Blue',
      alias: 'DLBU',
      notes: 'Book with Delta directly. Restaurant delivery bonuses apply in the US.',
      rules: [airline(2, 'delta'), ...deltaDining],
    }),
    card('amex-delta-skymiles-gold', {
      ...delta,
      name: 'Delta SkyMiles Gold',
      alias: 'DLGD',
      notes: 'Book with Delta directly. Supermarket and restaurant delivery bonuses apply in the US.',
      rules: [airline(2, 'delta'), ...deltaDining, domestic(grocery(2))],
    }),
    card('amex-delta-skymiles-platinum', {
      ...delta,
      name: 'Delta SkyMiles Platinum',
      alias: 'DLPT',
      notes:
        'Book directly with Delta or a hotel for 3×. Supermarket and delivery bonuses apply in the US.',
      rules: [airline(3, 'delta'), hotel(3), ...deltaDining, domestic(grocery(2))],
    }),
    card('amex-delta-skymiles-reserve', {
      ...delta,
      name: 'Delta SkyMiles Reserve',
      alias: 'DLRV',
      notes: 'The 3× rate applies to eligible purchases made directly with Delta.',
      rules: [airline(3, 'delta')],
    }),
    card('amex-hilton-honors', {
      ...hilton,
      name: 'Hilton Honors',
      alias: 'HHON',
      notes:
        'The 7× rate requires a participating Hilton property. Everyday bonus categories are US only.',
      rules: [hotel(7, 'hilton'), domestic(dining(5)), domestic(grocery(5)), domestic(gas(5))],
    }),
    card('amex-hilton-honors-surpass', {
      ...hilton,
      name: 'Hilton Honors Surpass',
      alias: 'HHSU',
      notes: 'Online retail requires a qualifying US merchant selling physical goods directly to you.',
      rules: [
        hotel(12, 'hilton'),
        domestic(dining(6)),
        domestic(grocery(6)),
        domestic(gas(6)),
        domestic({
          id: 'retail',
          label: 'online retail',
          rate: 4,
          categories: [
            'online-retail',
            'retail',
            'superstore',
            'record-store',
            'home-improvement',
            'department-store',
            'furniture',
          ],
          online: true,
          excludeMerchants: [
            'amazon',
            'ebay',
            'etsy',
            'instacart',
            'mercari',
            'poshmark',
            'depop',
            'stockx',
            'goat',
            'temu',
            'aliexpress',
          ],
          methods: ['direct'],
          notice:
            'Assumes physical merchandise paid for online directly with a retailer outside a marketplace.',
        }),
      ],
    }),
    card('amex-hilton-honors-aspire', {
      ...hilton,
      name: 'Hilton Honors Aspire',
      alias: 'HHAS',
      notes: 'The travel bonus covers direct flights, Amex Travel airfare and select direct rentals.',
      rules: [
        hotel(14, 'hilton'),
        airline(7),
        {
          id: 'amex-flight',
          label: 'Amex Travel airfare',
          rate: 7,
          categories: ['airfare'],
          portal: 'amex-travel',
        },
        rental(7, aspireRentals),
        domestic(dining(7)),
      ],
    }),
    card('chase-marriott-bonvoy-boundless', {
      ...marriott,
      name: 'Marriott Bonvoy Boundless',
      alias: 'MBBL',
      notes:
        'Gas, grocery and dining share one $6,000 limit. Reset it after the December statement closes.',
      rules: [
        hotel(6, 'marriott'),
        ...[dining(3), grocery(3), gas(3)].map(
          (rule): Rule => ({
            ...rule,
            cap: { group: 'everyday', limitCents: 600000, period: 'anniversary' },
          }),
        ),
      ],
    }),
    card('amex-marriott-bonvoy-brilliant', {
      ...marriott,
      name: 'Marriott Bonvoy Brilliant',
      alias: 'MBBR',
      notes:
        'Counts the card portion at participating Marriott hotels. Flights must be booked directly.',
      rules: [
        hotel(6, 'marriott'),
        airline(3),
        { id: 'restaurants', label: 'Restaurants', rate: 3, categories: ['dining'] },
      ],
    }),
    card('chase-world-of-hyatt', {
      ...program('World of Hyatt', 1),
      name: 'World of Hyatt',
      alias: 'HYAT',
      notes: 'Counts card points at participating Hyatt hotels. Introductory bonuses are omitted.',
      rules: [
        hotel(4, 'hyatt'),
        airline(2),
        dining(2),
        transit,
        {
          id: 'fitness',
          label: 'Fitness club and gym memberships',
          rate: 2,
          categories: ['fitness'],
          notice: 'Assumes a qualifying club membership. Personal training and equipment are excluded.',
        },
      ],
    }),
    card('chase-ihg-premier', {
      ...program('IHG One Rewards', 0.5),
      name: 'IHG One Rewards Premier',
      alias: 'IHGP',
      notes:
        'Check your issuer notice for the grocery start date. The broad travel bonus ends with 2026 postings.',
      rules: [
        hotel(10, 'ihg'),
        dining(5),
        gas(5),
        {
          ...grocery(5),
          starts: '2026-10-01',
          notice: 'Assumes your card has the updated IHG grocery terms.',
        },
        {
          id: 'travel-2026',
          label: 'Travel through December 2026',
          rate: 5,
          categories: travel,
          ends: ihgChange,
          notice:
            'Travel must post by December 31, 2026. Afterward only direct flights and rental agencies retain 5×.',
        },
        { ...airline(5), starts: ihgChange },
        { ...rental(5, directCarRentals), starts: ihgChange },
      ],
    }),
    card('chase-united-explorer', {
      ...united,
      name: 'United Explorer',
      alias: 'UAEX',
      notes: unitedNote,
      rules: [airline(3, 'united'), hotel(2), dining(2)],
    }),
    card('chase-united-gateway', {
      ...united,
      name: 'United Gateway',
      alias: 'UAGW',
      notes: unitedNote,
      rules: [airline(2, 'united'), gas(2), transit],
    }),
    card('chase-united-quest', {
      ...united,
      name: 'United Quest',
      alias: 'UAQT',
      notes: unitedNote + ' Only eligible prepaid Renowned Hotels bookings qualify for 5×.',
      rules: [
        airline(4, 'united'),
        {
          id: 'renowned',
          label: 'Prepaid Renowned Hotels',
          rate: 5,
          categories: ['hotel'],
          portal: 'united-renowned-prepaid',
          priority: 10,
        },
        { id: 'travel', label: 'Travel', rate: 2, categories: travel },
        dining(2),
        {
          id: 'streaming',
          label: 'Select streaming',
          rate: 2,
          categories: ['streaming'],
          merchants: chaseStreaming,
        },
      ],
    }),
    card('chase-southwest-plus', {
      ...southwest,
      name: 'Southwest Rapid Rewards Plus',
      alias: 'SWPL',
      notes: 'Gas and groceries share a $5,000 limit per account anniversary year.',
      rules: [
        airline(2, 'southwest'),
        ...[gas(2), grocery(2)].map(
          (rule): Rule => ({
            ...rule,
            cap: { group: 'everyday', limitCents: 500000, period: 'anniversary' },
          }),
        ),
      ],
    }),
    card('chase-southwest-priority', {
      ...southwest,
      name: 'Southwest Rapid Rewards Priority',
      alias: 'SWPR',
      notes:
        'Counts redeemable Rapid Rewards points only. Tier qualifying points do not add cash value.',
      rules: [airline(4, 'southwest'), gas(2), dining(2)],
    }),
  ]
}
