import type { Benefits } from './benefit-types'

// US consumer terms checked Dec 27, 2026. Each card's catalog source is the issuer
// link unless overridden below. Prices are recurring amounts for one primary user.
// Temporary partner offers and per-stay credits have no dependable annual amount.
const security = (dollars = 120) => ({
  label: 'Global Entry or TSA PreCheck',
  dollars,
  years: 4,
  group: 'trusted-traveler',
  condition: 'One application fee every four years. Assumes the highest eligible fee.',
})

const chaseSecurity = { ...security(), label: 'Global Entry, TSA PreCheck or NEXUS' }

const clear = {
  label: 'CLEAR+',
  dollars: 219,
  group: 'clear-plus',
  condition: 'Pay for an eligible auto-renewing membership. Taxes excluded.',
}

const disney = (dollars: number) => ({
  label: 'Disney streaming',
  dollars,
  times: 12,
  group: 'disney',
  condition: 'Enroll and pay monthly for eligible U.S. Disney+, Hulu or ESPN streaming directly.',
})

// Uber Cash and Resy credits can be used on separate purchases. A single
// subscription or application fee is shared across cards via the group field.
export const generalBenefits: Record<string, Benefits> = {
  'us-amex-gold': {
    fee: 325,
    credits: [
      {
        label: 'Dining partners',
        dollars: 10,
        times: 12,
        condition:
          'Enroll and pay participating U.S. partners such as Grubhub or Five Guys monthly.',
      },
      {
        label: 'Uber Cash',
        dollars: 10,
        times: 12,
        condition:
          'Add Gold to Uber and pay with an Amex card for U.S. rides or orders each month.',
      },
      {
        label: 'Resy',
        dollars: 50,
        times: 2,
        condition: 'Enroll and pay eligible U.S. Resy restaurants once or more each half-year.',
      },
      {
        label: 'Dunkin’',
        dollars: 7,
        times: 12,
        condition: 'Enroll and make eligible purchases at U.S. Dunkin’ locations each month.',
      },
    ],
    perks: ['The Hotel Collection benefits on qualifying stays', 'Trip delay insurance'],
  },
  'us-amex-blue-cash-everyday': {
    fee: 0,
    source: 'https://global.americanexpress.com/card-benefits/terms/blue-cash-everyday',
    credits: [
      disney(7),
      {
        label: 'Home Chef',
        dollars: 15,
        times: 12,
        condition:
          'Enroll and subscribe at homechef.com/blue-cash-everyday. Monthly charges, contiguous U.S. only.',
      },
    ],
  },
  'us-apple-card': { fee: 0 },
  'us-capital-one-venture-x': {
    fee: 395,
    credits: [
      {
        label: 'Capital One Travel',
        dollars: 300,
        condition:
          'Book through Capital One Travel each account year. The credited portion earns no miles.',
      },
      {
        label: 'Anniversary miles',
        points: 10000,
        condition:
          'Starts at the first account anniversary. Uses the selected value of Capital One miles.',
      },
      security(),
    ],
    perks: ['Airport lounge access subject to program restrictions'],
  },
  'us-chase-amazon-prime': { fee: 0, perks: ['Requires an eligible Prime membership'] },
  'us-chase-freedom-flex': { fee: 0, perks: ['Limited-time DoorDash offers with DashPass'] },
  'us-chase-freedom-unlimited': { fee: 0, perks: ['Limited-time DoorDash offers with DashPass'] },
  'us-chase-sapphire-preferred': {
    fee: 95,
    credits: [
      {
        label: 'Chase Travel hotels',
        dollars: 100,
        condition:
          'Book through Chase Travel each account year. The credited portion earns no points.',
      },
      chaseSecurity,
    ],
    perks: ['Trip cancellation and interruption coverage', 'Limited-time DashPass offers'],
  },
  'us-chase-sapphire-reserve': {
    fee: 795,
    credits: [
      {
        label: 'Travel',
        dollars: 300,
        condition: 'Eligible travel each account year. The credited portion earns no points.',
      },
      {
        label: 'The Edit hotels',
        dollars: 250,
        times: 2,
        condition:
          'Up to $250 per prepaid stay of at least two nights, twice a year. Credited amounts earn no points.',
      },
      {
        label: 'Exclusive Tables dining',
        dollars: 150,
        times: 2,
        condition: 'Participating Sapphire Reserve Exclusive Tables restaurants each half-year.',
      },
      chaseSecurity,
    ],
    perks: [
      'Airport lounge access',
      'Time-limited offers with StubHub, Lyft, Peloton, Apple and DoorDash',
    ],
  },
  'us-discover-it-cash-back': { fee: 0 },
  'us-wells-fargo-active-cash': { fee: 0 },

  // https://global.americanexpress.com/card-benefits/terms/platinum
  // https://www.americanexpress.com/en-us/benefits/travel/expedite-your-travel/
  'us-amex-platinum': {
    fee: 895,
    credits: [
      {
        label: 'Amex Travel hotels',
        dollars: 300,
        times: 2,
        condition:
          'Prepay Fine Hotels + Resorts or The Hotel Collection through Amex Travel each half-year. Two-night minimum for both from January 2027.',
      },
      {
        label: 'Resy',
        dollars: 100,
        times: 4,
        condition: 'Enroll and pay eligible U.S. Resy restaurants each quarter.',
      },
      {
        label: 'Digital entertainment',
        dollars: 25,
        times: 12,
        condition:
          'Enroll and pay participating providers directly each month. Assumes separate charges from any Disney credit.',
      },
      {
        label: 'lululemon',
        dollars: 75,
        times: 4,
        condition:
          'Enroll and shop eligible U.S. stores or lululemon.com each quarter. Outlets excluded.',
      },
      {
        label: 'Equinox',
        dollars: 300,
        condition: 'Enroll and pay for a qualifying club membership or Equinox+ subscription.',
      },
      clear,
      {
        label: 'Airline incidentals',
        dollars: 200,
        condition:
          'Select one qualifying airline. Covers eligible fees such as checked bags, excluding airfare.',
      },
      {
        label: 'Uber Cash',
        dollars: 200,
        condition:
          '$15 monthly plus $20 in December. Add Platinum to Uber and pay with Amex for U.S. rides or orders.',
      },
      {
        label: 'Oura Ring',
        dollars: 200,
        condition: 'Enroll and buy an eligible ring directly at ouraring.com each year.',
      },
      {
        label: 'Walmart+',
        dollars: 12.95,
        times: 12,
        group: 'walmart-plus',
        condition:
          'Pay for an eligible auto-renewing monthly Walmart+ plan. Estimate excludes taxes.',
      },
      {
        label: 'Uber One',
        dollars: 120,
        group: 'uber-one',
        condition: 'Pay for an eligible auto-renewing Uber One membership.',
      },
      security(),
    ],
    perks: ['Global Lounge Collection access', 'Eligible hotel status with enrollment'],
  },
  // Classic Green closed to applications in July 2026. Keep benefits for existing wallets.
  // https://www.nerdwallet.com/credit-cards/reviews/american-express-green
  'us-amex-green': {
    fee: 150,
    credits: [clear],
    unavailable: 'Classic Green is closed to new applications.',
    source: 'https://global.americanexpress.com/card-benefits/view-all/amex-green',
  },
  'us-amex-blue-cash-preferred': { fee: 95, credits: [disney(10)] },
  'us-capital-one-venture': {
    fee: 95,
    credits: [security()],
    perks: ['Lifestyle Collection benefits on eligible hotel stays'],
  },
  'us-capital-one-ventureone': { fee: 0 },
  'us-capital-one-savor': { fee: 0 },
  'us-capital-one-quicksilver': { fee: 0 },
  'us-citi-double-cash': { fee: 0 },
  'us-citi-custom-cash': {
    fee: 0,
    unavailable: 'Citi closed Custom Cash to new applications in May 2026.',
  },
  'us-citi-costco-anywhere-visa-card-by-citi': {
    fee: 0,
    perks: ['Requires a paid Costco membership'],
  },
  'us-citi-strata-premier': {
    fee: 95,
    source: 'https://www.citi.com/credit-cards/citi-strata-premier-credit-card',
    credits: [
      {
        label: 'Citi Travel hotel stay',
        dollars: 100,
        condition:
          'One Citi Travel hotel stay of $500 or more before taxes and fees per calendar year.',
      },
    ],
  },
  'us-bank-of-america-customized-cash-rewards': { fee: 0 },
  'us-bank-of-america-unlimited-cash-rewards': { fee: 0 },
  'us-bank-of-america-travel-rewards': { fee: 0 },
  'us-bank-of-america-premium-rewards': {
    fee: 95,
    credits: [
      {
        label: 'Airline incidentals',
        dollars: 100,
        condition: 'Eligible charges such as seat upgrades, checked bags and airline lounge fees.',
      },
      security(100),
    ],
  },
  'us-wells-fargo-autograph': { fee: 0 },
  'us-wells-fargo-autograph-journey': {
    fee: 95,
    credits: [
      {
        label: 'Airline purchase',
        dollars: 50,
        condition: 'Make a qualifying airline purchase of $50 or more each year.',
      },
    ],
  },
  'us-discover-it-student-cash-back': { fee: 0, perks: ['Requires qualifying student status'] },
  'us-discover-it-chrome': { fee: 0 },
  'us-chase-doordash-rewards-mastercard': {
    fee: 0,
    perks: ['DashPass renewal with $10,000 annual card spend'],
  },
  'us-citi-strata-elite': {
    fee: 595,
    credits: [
      {
        label: 'Citi Travel hotel stay',
        dollars: 300,
        condition: 'One hotel stay of two or more nights via Citi Travel per calendar year.',
      },
      {
        label: 'Splurge',
        dollars: 200,
        condition: 'Choose up to two eligible brands. They share a single $200 yearly allowance.',
      },
      {
        label: 'Blacklane',
        dollars: 100,
        times: 2,
        condition: 'Qualifying Blacklane chauffeur bookings each half-year.',
      },
      security(),
    ],
    perks: ['Priority Pass Select', 'Four eligible Admirals Club passes per calendar year'],
  },
  'us-chase-amazon-visa': { fee: 0 },
  'us-synchrony-paypal-cashback-mastercard': { fee: 0 },
}
