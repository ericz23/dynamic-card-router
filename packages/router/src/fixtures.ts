import type { Card } from '@router/contracts'

// Synthetic records for the sandbox only. Never include them in wallet search.
function fixture(id: string, name: string, base: number): Card {
  return {
    id,
    alias: name,
    name,
    base,
    issuer: 'Demo',
    network: 'Demo',
    unit: 'cash',
    program: 'Cash',
    cpp: 1,
    cashCpp: 1,
    feePct: 0,
    rules: [],
    verified: '2026-12-25',
    source: 'https://example.com/',
  }
}

export const demoCards: Card[] = [
  { ...fixture('atlas', 'Atlas', 4), program: 'Atlas', unit: 'points', cpp: 1.5, cashCpp: 0.5 },
  fixture('plain', 'Plain', 3),
  { ...fixture('harbor', 'Harbor', 3), program: 'Harbor', unit: 'miles', cpp: 1.4, cashCpp: 0 },
  {
    ...fixture('flex', 'Flex', 1),
    rules: [
      {
        id: 'grocery',
        label: 'Activated groceries',
        categories: ['grocery'],
        rate: 5,
        activation: true,
        cap: { group: 'flex', limitCents: 150_000, period: 'quarter' },
      },
    ],
  },
  fixture('flat', 'Flat', 2),
]
