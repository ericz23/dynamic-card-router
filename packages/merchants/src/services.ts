import type { Merchant } from './catalog'

const fuel = { gas: 'gas', fuel: 'gas', gasoline: 'gas' } as const
const restaurant = { dining: 'dining', restaurants: 'dining', restaurant: 'dining' } as const
const park = { ...restaurant, hotels: 'hotel', resorts: 'hotel', shops: 'retail' } as const
const shows = { ...restaurant, shows: 'live-entertainment' } as const
const mobile = { mobile: 'phone', wireless: 'phone' } as const
const television = { tv: 'cable', 'cable-tv': 'cable' } as const
const internet = { internet: 'internet', 'home-internet': 'internet' } as const
const convenience = { 'convenience-store': 'convenience' } as const

// Exact public service paths only. A store within Instacart can change the
// estimated category but never confer its own identity or card-specific rates.
const services: Record<string, Record<string, Merchant['category']>> = {
  instacart: {
    'store/costco': 'wholesale',
    'store/sams-club': 'wholesale',
    'store/bjs-wholesale-club': 'wholesale',
    'store/target': 'superstore',
    'store/walmart': 'superstore',
    'store/meijer': 'superstore',
    'store/cvs': 'drugstore',
    'store/cvs-pharmacy': 'drugstore',
    'store/walgreens': 'drugstore',
    'store/petsmart': 'retail',
    'store/petco': 'retail',
    'store/best-buy': 'retail',
    'store/lowes': 'home-improvement',
    'store/home-depot': 'home-improvement',
  },
  att: { ...internet, ...television },
  verizon: { ...internet, ...television, 'home/internet': 'internet', 'home/fios-tv': 'cable' },
  't-mobile': internet,
  spectrum: { ...mobile, ...television },
  xfinity: { ...mobile, ...television, 'learn/digital-cable-tv': 'cable' },
  disney: park,
  'universal-orlando': {
    ...park,
    'places-to-stay/hotels': 'hotel',
    'things-to-do/dining': 'dining',
    'things-to-do/shopping': 'retail',
  },
  'six-flags': { ...restaurant, shops: 'retail' },
  hilton: restaurant,
  hyatt: restaurant,
  'four-seasons': restaurant,
  omni: restaurant,
  caesars: shows,
  'mgm-resorts': shows,
  ikea: restaurant,
  costco: fuel,
  'sams-club': fuel,
  bjs: fuel,
  kroger: fuel,
  'harris-teeter': fuel,
  heb: fuel,
  'stop-shop': fuel,
  walmart: fuel,
  bp: convenience,
  exxon: convenience,
  shell: { ...convenience, 'ev-charging': 'ev-charging' },
  budget: { 'truck-rental': 'truck-rental', 'truck-rentals': 'truck-rental' },
  'british-airways': { hotels: 'hotel', 'car-rental': 'car-rental', 'car-hire': 'car-rental' },
  'costco-travel': {
    hotels: 'hotel',
    hotel: 'hotel',
    'rental-cars': 'car-rental',
    'car-rentals': 'car-rental',
    'car-rental': 'car-rental',
    cruises: 'cruise',
  },
}

export function refineService(merchant: Merchant, path: string): Merchant {
  const routes = services[merchant.id]
  if (!routes) return merchant
  // Strip at most one locale and one checkout wrapper. Extra path segments
  // (including a second service), searches and product slugs keep the default.
  let service = path.replace(/^\/(?:(?:web\/)?en\/us\/|us\/en\/|en-us\/)?/, '').replace(/\/$/, '')
  service = service.replace(/^(?:checkout|payment|pay)\/|\/(?:checkout|payment|pay)$/, '')
  if (merchant.id === 'instacart') service = service.replace(/\/storefront$/, '')
  if (!Object.hasOwn(routes, service)) return merchant
  return { ...merchant, category: routes[service], confidence: 'likely' }
}
