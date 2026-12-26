// Short US product names, reviewed eligibility predicates and corrections to
// OpenCard DB v0.4.5 (CC BY 4.0). See docs/catalog.md for evidence and limits.
import { CardSchema, type Card, type Category, type Rule } from '@router/contracts'
import source from '../../../data/opencard-v0.4.5.json'

export const catalogVersion = '2026-12-25.2'

type Review = Pick<Card, 'name' | 'alias' | 'rules' | 'notes'> &
  Partial<Pick<Card, 'program' | 'unit' | 'cpp' | 'cashCpp' | 'feePct'>>

const networks: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'Amex',
  discover: 'Discover',
}

// Import only approved records. tools/catalog keeps new data in staging.
// Tier predicates are reviewed explicitly. A missing cap never means unlimited.
function card(id: string, review: Review): Card {
  const record = source.find((c) => c.id === 'us-' + id)
  if (!record) throw new Error('Missing source data for ' + id)
  return CardSchema.parse({
    id: record.id,
    issuer: record.issuer,
    network: networks[record.network],
    source: record.source,
    verified: '2026-12-25',
    base: record.base,
    feePct: record.fee,
    unit: 'cash',
    program: 'Cash',
    cpp: 1,
    cashCpp: 1,
    ...review,
  })
}

const airlines = ['united', 'delta', 'american-airlines', 'southwest', 'jetblue', 'alaska-airlines']
const groceries: Category[] = ['grocery', 'online-grocery']
const restaurants: Category[] = ['dining', 'delivery']
const superstores = ['target', 'walmart', 'costco', 'sams-club', 'bjs']
const streaming = [
  'apple-music',
  'apple-tv',
  'disney-plus',
  'espn-plus',
  'fubo',
  'max',
  'hulu',
  'netflix',
  'pandora',
  'paramount-plus',
  'peacock',
  'showtime',
  'siriusxm',
  'sling',
  'spotify',
  'youtube-premium',
  'youtube-tv',
  'vudu',
]
const annual = (group: string, dollars: number) => ({
  group,
  limitCents: dollars * 100,
  period: 'year' as const,
})
const quarterly = { group: 'quarter', limitCents: 150000, period: 'quarter' as const }
const q4 = { starts: '2026-10-01', ends: '2027-01-01', activation: true, cap: quarterly }
const q1 = { starts: '2027-01-01', ends: '2027-04-01', activation: true, cap: quarterly }
const flexQ4 = { ...q4, activationDeadline: '2026-12-14', rate: 4, incremental: true }
const flexQ1 = { ...q1, activationDeadline: '2027-03-14', rate: 4, incremental: true }

const ultimate = { program: 'Ultimate Rewards', unit: 'points' as const }
const reserveCredit =
  'Assumes no travel credit applies. Amounts covered by the annual travel credit or The Edit credit earn no points.'
const chaseTravel: Rule = {
  id: 'portal',
  label: 'Chase Travel',
  rate: 5,
  portal: 'chase-travel',
  priority: 20,
}
const chaseDining: Rule = {
  id: 'dining',
  label: 'Dining or eligible delivery',
  rate: 3,
  categories: restaurants,
}
const freedom: Rule[] = [
  chaseTravel,
  chaseDining,
  { id: 'pharmacy', label: 'Drugstores', rate: 3, categories: ['drugstore'] },
]
const primeStores = { merchants: ['amazon', 'whole-foods', 'prime-video'], countries: ['US'] }
const primeTravel = { portal: 'chase-travel' }

export const cards: Card[] = [
  card('amex-gold', {
    name: 'Amex Gold',
    alias: 'GOLD',
    unit: 'points',
    program: 'Membership Rewards',
    cpp: 1,
    cashCpp: 0.6,
    feePct: 0,
    notes:
      'The dining and U.S. supermarket caps reset separately. Eligible statement credits use 0.6¢ per point.',
    rules: [
      {
        id: 'dining',
        label: 'Restaurants',
        rate: 4,
        categories: ['dining'],
        cap: annual('dining', 50000),
      },
      {
        id: 'delivery',
        label: 'U.S. restaurant delivery',
        rate: 4,
        categories: ['delivery'],
        countries: ['US'],
        cap: annual('dining', 50000),
      },
      {
        id: 'grocery',
        label: 'U.S. supermarkets',
        rate: 4,
        categories: groceries,
        excludeMerchants: [...superstores, 'amazon'],
        countries: ['US'],
        cap: annual('grocery', 25000),
      },
      {
        id: 'direct-flight',
        label: 'Direct airline fare',
        rate: 3,
        categories: ['airfare'],
        merchants: airlines,
      },
      {
        id: 'portal-flight',
        label: 'Amex Travel airfare',
        rate: 3,
        categories: ['airfare'],
        portal: 'amex-travel',
        priority: 10,
      },
    ],
  }),
  card('amex-blue-cash-everyday', {
    name: 'Blue Cash Everyday',
    alias: 'BCE',
    notes:
      'Separate annual limits for supermarkets, eligible online purchases of physical goods and gas.',
    rules: [
      {
        id: 'grocery',
        label: 'U.S. supermarkets',
        rate: 3,
        countries: ['US'],
        categories: groceries,
        excludeMerchants: [...superstores, 'amazon'],
        cap: annual('grocery', 6000),
      },
      {
        id: 'online',
        label: 'U.S. online retail',
        rate: 3,
        countries: ['US'],
        categories: ['online-retail'],
        cap: annual('online', 6000),
      },
      {
        id: 'gas',
        label: 'U.S. gas stations',
        rate: 3,
        countries: ['US'],
        categories: ['gas'],
        cap: annual('gas', 6000),
      },
    ],
  }),
  card('apple-card', {
    name: 'Apple Card',
    alias: 'APPL',
    notes:
      'Select Apple Pay only if you plan to use it. Entering a card number at most stores earns 1%.',
    rules: [
      { id: 'apple', label: 'Apple purchases', rate: 3, merchants: ['apple'], priority: 20 },
      {
        id: 'partners',
        label: 'Eligible Apple Pay partner',
        rate: 3,
        methods: ['apple-pay'],
        merchants: ['nike', 'uber', 'uber-eats', 'walgreens'],
        countries: ['US'],
        priority: 10,
      },
      { id: 'apple-pay', label: 'Apple Pay', rate: 2, methods: ['apple-pay'] },
    ],
  }),
  card('capital-one-venture-x', {
    name: 'Venture X',
    alias: 'VX',
    program: 'Capital One Miles',
    unit: 'miles',
    cpp: 1,
    cashCpp: 0,
    notes: 'Travel credit value is an estimate. No fixed cash redemption rate has been verified.',
    rules: [
      {
        id: 'hotels-cars',
        label: 'Capital One Travel hotels and rental cars',
        rate: 10,
        portal: 'capital-one-travel',
        categories: ['hotel', 'car-rental'],
      },
      {
        id: 'flights',
        label: 'Capital One Travel flights',
        rate: 5,
        portal: 'capital-one-travel',
        categories: ['airfare'],
      },
      {
        id: 'events',
        label: 'Capital One Entertainment',
        rate: 5,
        merchants: ['capital-one-entertainment'],
        priority: 10,
      },
    ],
  }),
  card('chase-amazon-prime', {
    name: 'Prime Visa',
    alias: 'PRME',
    notes: 'Confirm eligible Prime membership for 5%. Amazon Pay at unrelated stores is excluded.',
    rules: [
      {
        id: 'stores-prime',
        label: 'Eligible purchase with Prime',
        rate: 5,
        member: true,
        ...primeStores,
        priority: 21,
      },
      { id: 'stores', label: 'Amazon or Whole Foods', rate: 3, ...primeStores, priority: 20 },
      {
        id: 'travel-prime',
        label: 'Chase Travel with Prime',
        rate: 5,
        member: true,
        ...primeTravel,
        priority: 31,
      },
      { id: 'travel', label: 'Chase Travel', rate: 3, ...primeTravel, priority: 30 },
      {
        id: 'everyday',
        label: 'Gas, dining or local transit',
        rate: 2,
        categories: [...restaurants, 'gas', 'transit'],
      },
    ],
  }),
  card('chase-freedom-flex', {
    name: 'Freedom Flex',
    alias: 'FLEX',
    ...ultimate,
    feePct: 0,
    notes:
      'Only confirm if you activated with Chase by its deadline. Quarterly bonuses are loaded through March 2027.',
    rules: [
      ...freedom,
      // One shared pool. Dining receives 3x + 4x on the eligible part only.
      {
        ...flexQ4,
        id: 'q426',
        label: 'Q4 dining or groceries',
        categories: [...groceries, ...restaurants],
        excludeMerchants: [...superstores, 'amazon', 'red-cross-chase'],
      },
      {
        ...flexQ4,
        id: 'q426-red-cross',
        label: 'Eligible Red Cross donation',
        merchants: ['red-cross-chase'],
      },
      {
        ...flexQ1,
        id: 'q127-grocery',
        label: 'Q1 groceries',
        categories: groceries,
        excludeMerchants: [...superstores, 'amazon', ...streaming],
      },
      {
        ...flexQ1,
        id: 'q127-streaming',
        label: 'Q1 select streaming',
        merchants: streaming,
        categories: ['streaming'],
      },
    ],
  }),
  card('chase-freedom-unlimited', {
    name: 'Freedom Unlimited',
    alias: 'CFU',
    ...ultimate,
    rules: freedom,
  }),
  card('chase-sapphire-preferred', {
    name: 'Sapphire Preferred',
    alias: 'CSP',
    ...ultimate,
    notes:
      'The 5x travel rate requires eligible Chase Travel bookings. Direct flights generally earn 2x.',
    rules: [
      chaseTravel,
      chaseDining,
      {
        id: 'online-grocery',
        label: 'Online grocery',
        rate: 3,
        categories: ['online-grocery'],
        excludeMerchants: superstores,
      },
      {
        id: 'streaming',
        label: 'Select streaming',
        rate: 3,
        categories: ['streaming'],
        merchants: streaming,
      },
      { id: 'gas', label: 'Gas stations', rate: 3, categories: ['gas'] },
      {
        id: 'travel',
        label: 'Other eligible travel',
        rate: 2,
        categories: ['airfare', 'hotel', 'car-rental', 'travel', 'transit'],
      },
    ],
  }),
  card('chase-sapphire-reserve', {
    name: 'Sapphire Reserve',
    alias: 'CSR',
    ...ultimate,
    notes:
      '8× through Chase Travel, 4× on direct flights and hotels, 3× on dining. The router does not track your $300 travel credit or The Edit credits.',
    rules: [
      { ...chaseTravel, rate: 8, notice: reserveCredit },
      {
        id: 'direct-flight',
        label: 'Direct airline fare',
        rate: 4,
        categories: ['airfare'],
        merchants: airlines,
        portal: null,
        notice: reserveCredit,
      },
      {
        id: 'direct-hotel',
        label: 'Direct hotel booking',
        rate: 4,
        categories: ['hotel'],
        merchants: ['hilton', 'marriott'],
        portal: null,
        notice: reserveCredit,
      },
      chaseDining,
    ],
  }),
  card('discover-it-cash-back', {
    name: 'Discover it Cash Back',
    alias: 'DISC',
    notes: 'Quarterly bonus purchases must follow activation. Categories loaded through March 2027.',
    rules: [
      {
        ...q4,
        id: 'q426',
        label: 'Q4 restaurants or entertainment',
        rate: 5,
        categories: [...restaurants, 'entertainment'],
      },
      {
        ...q1,
        id: 'q127',
        label: 'Q1 grocery stores',
        rate: 5,
        categories: groceries,
        excludeMerchants: [...superstores, 'amazon'],
      },
    ],
  }),
  card('wells-fargo-active-cash', {
    name: 'Active Cash',
    alias: 'WF',
    rules: [],
  }),
]
