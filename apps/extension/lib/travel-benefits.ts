import type { Benefits } from './benefit-types'

// US personal cards reviewed against each product's card.source on 2026-12-27.
// Recurring renewal-year amounts only. A night certificate's redemption ceiling
// and an award-ticket discount are not a deposit of redeemable points.
const traveler = {
  label: 'Global Entry or TSA PreCheck',
  dollars: 120,
  years: 4,
  group: 'trusted-traveler',
  condition: 'Assumes $120 Global Entry every four years. PreCheck pays up to $85 instead.',
}
const chaseTraveler = {
  ...traveler,
  label: 'Global Entry, TSA PreCheck or NEXUS',
  condition: 'One eligible application fee charged to the card every four years, up to $120.',
}
const deltaRides = {
  label: 'U.S. rideshare',
  dollars: 10,
  times: 12,
  condition: 'Enroll and pay a participating U.S. rideshare provider each month.',
}
const resy = (dollars: number) => ({
  label: 'Resy dining',
  dollars,
  times: 12,
  condition: 'Enroll and pay at qualifying U.S. Resy restaurants each month.',
})
const deltaStays = (dollars: number) => ({
  label: 'Delta Stays',
  dollars,
  condition: 'Prepay eligible hotels or vacation rentals through Delta Stays on delta.com.',
})
const unitedRental = (dollars: number) => ({
  label: 'Avis or Budget TravelBank credit',
  dollars,
  times: 2,
  condition:
    'First two eligible rentals per card year. Sign in to MileagePlus Travel, book at least two days each and pay in full with the card.',
})
const jsx = (dollars: number) => ({
  label: 'JSX flights',
  dollars,
  condition: 'Book flights directly with JSX during the card year.',
})
const companion =
  'Annual Delta companion certificate after renewal. Route and fare restrictions, taxes and fees apply.'
const limitedInstacart = 'Monthly Instacart credits with active Instacart+ through December 2027.'
const limitedDoorDash =
  'DoorDash discounts on eligible non-restaurant orders with qualifying DashPass through December 2027.'

export const travelBenefits: Record<string, Benefits> = {
  'us-amex-delta-skymiles-blue': {
    fee: 0,
    perks: ['20% back on eligible in-flight food and drinks on Delta.'],
  },
  'us-amex-delta-skymiles-gold': {
    fee: 150,
    credits: [
      deltaStays(100),
      { ...deltaRides, condition: 'After first renewal. ' + deltaRides.condition },
    ],
    perks: [
      '$200 Delta flight credit after $10,000 in eligible calendar-year card spending.',
      'First checked bag free on eligible Delta flights.',
    ],
  },
  'us-amex-delta-skymiles-platinum': {
    fee: 350,
    credits: [deltaStays(150), deltaRides, resy(10), traveler],
    perks: [companion, 'First checked bag free on eligible Delta flights.'],
  },
  'us-amex-delta-skymiles-reserve': {
    fee: 650,
    credits: [deltaStays(200), deltaRides, resy(20), traveler],
    perks: [companion, '15 eligible Delta Sky Club visits per Medallion year.'],
  },
  'us-amex-hilton-honors': {
    fee: 0,
    perks: ['Hilton Honors Silver status.'],
  },
  'us-amex-hilton-honors-surpass': {
    fee: 150,
    credits: [
      {
        label: 'Hilton property purchases',
        dollars: 50,
        times: 4,
        condition: 'Pay a participating Hilton property directly each calendar quarter.',
      },
    ],
    perks: [
      'Hilton Honors Gold status.',
      'Free night after $15,000 in eligible calendar-year card spending.',
    ],
  },
  'us-amex-hilton-honors-aspire': {
    fee: 550,
    credits: [
      {
        label: 'Hilton resorts',
        dollars: 200,
        times: 2,
        condition: 'Pay participating Hilton resorts directly each half of the calendar year.',
      },
      {
        label: 'Flights',
        dollars: 50,
        times: 4,
        condition: 'Buy airfare directly from airlines or through Amex Travel each calendar quarter.',
      },
      {
        label: 'CLEAR+ membership',
        dollars: 219,
        group: 'clear-plus',
        condition: 'Pay for a CLEAR+ membership with the card each calendar year. Auto-renewal applies.',
      },
    ],
    perks: [
      'Hilton Honors Diamond status and an annual free night.',
      'Up to $100 per eligible Waldorf Astoria or Conrad stay of 2+ nights at the Aspire benefit rate.',
    ],
  },
  'us-chase-marriott-bonvoy-boundless': {
    fee: 95,
    perks: [
      'Anniversary night at a participating Marriott property, up to 35,000 points.',
      'Marriott Bonvoy Silver Elite status.',
      limitedDoorDash,
      limitedInstacart,
    ],
  },
  'us-amex-marriott-bonvoy-brilliant': {
    fee: 650,
    credits: [
      {
        label: 'Restaurant dining',
        dollars: 25,
        times: 12,
        condition: 'Use the card at eligible restaurants worldwide each month.',
      },
      traveler,
    ],
    perks: [
      'Annual night after renewal, up to 85,000 points. Marriott Bonvoy Platinum Elite status.',
      'Up to $100 per direct Ritz-Carlton or St. Regis stay of 2+ nights at a qualifying rate.',
    ],
  },
  'us-chase-world-of-hyatt': {
    fee: 95,
    perks: [
      'Category 1–4 anniversary night and another after $15,000 in eligible calendar-year spending.',
      limitedDoorDash,
      limitedInstacart,
    ],
  },
  'us-chase-ihg-premier': {
    fee: 150,
    credits: [
      {
        label: 'IHG food and beverage',
        dollars: 25,
        times: 4,
        condition:
          'Use each voucher once toward eligible room charges at participating IHG hotels before quarter end.',
      },
      {
        label: 'United TravelBank',
        dollars: 25,
        times: 2,
        condition:
          'Register with IHG and MileagePlus. January and July deposits expire July 15 and January 15 respectively.',
      },
      chaseTraveler,
    ],
    perks: [
      'IHG anniversary night, up to 50,000 points.',
      '$100 annually on a qualifying $250+ direct flight purchase through December 2027.',
      limitedDoorDash,
      limitedInstacart,
    ],
  },
  'us-chase-united-explorer': {
    fee: 150,
    credits: [
      {
        label: 'United Hotels',
        dollars: 50,
        times: 2,
        condition: 'First two stays of $50+ per card year booked through United Hotels with Pay Now.',
      },
      {
        label: 'Rideshare',
        dollars: 5,
        times: 12,
        condition: 'Enroll each calendar year and pay for eligible rides each month.',
      },
      unitedRental(25),
      jsx(100),
      chaseTraveler,
    ],
    perks: [
      'Two United Club passes annually and first checked bag free on eligible flights.',
      '$100 TravelBank credit after $10,000 in eligible calendar-year spending.',
      '$100 after seven eligible United flight-related charges of $100+ each per anniversary year.',
      limitedInstacart,
    ],
  },
  'us-chase-united-gateway': {
    fee: 0,
    perks: ['Two first checked bags after $10,000 in eligible calendar-year spending.'],
  },
  'us-chase-united-quest': {
    fee: 350,
    credits: [
      {
        label: 'United TravelBank',
        dollars: 200,
        condition: 'Book eligible United flights within 12 months of issue. Cannot combine with miles.',
      },
      {
        label: 'Renowned Hotels and Resorts',
        dollars: 150,
        condition: 'Use Pay Now through Renowned Hotels and Resorts for United cardmembers each year.',
      },
      {
        label: 'Rideshare',
        dollars: 100,
        condition:
          'Enroll each calendar year. Up to $8 monthly from January through November and $12 in December.',
      },
      unitedRental(40),
      jsx(150),
      chaseTraveler,
    ],
    perks: [
      '10,000-mile anniversary discount on eligible United award flights above 10,000 miles.',
      'First and second bags free on eligible United flights.',
      limitedInstacart,
    ],
  },
  'us-chase-southwest-plus': {
    fee: 99,
    credits: [
      { label: 'Rapid Rewards points', points: 3000, condition: 'At each card anniversary.' },
    ],
    perks: [
      'First bag free on eligible flights and an annual 10% base-fare discount excluding Basic.',
      limitedDoorDash,
      limitedInstacart,
    ],
  },
  'us-chase-southwest-priority': {
    fee: 229,
    credits: [
      { label: 'Rapid Rewards points', points: 7500, condition: 'At each card anniversary.' },
    ],
    perks: [
      'First checked bag free on eligible flights and preferred seating at booking when available.',
      limitedDoorDash,
      limitedInstacart,
    ],
  },
}
