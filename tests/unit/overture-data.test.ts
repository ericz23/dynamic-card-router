import { describe, expect, it } from 'vitest'
import { importDomain } from '@router/merchants'
import { CategorySchema, merchantCategories } from '@router/contracts'
import { resolveObservation } from '../../apps/extension/lib/overture'
import domains from '../../data/overture-us.json'
import policy from '../../data/overture-policy-v2.json'
import { affinity, type Candidate, validEntry } from '../../tools/overture/select'

describe('Overture import', () => {
  it('checks the packaged data for ordering, scope, curated collisions and reachability', () => {
    expect(domains.length).toBeGreaterThanOrEqual(10_000)
    expect(domains.length).toBeLessThanOrEqual(50_000)
    let last = ''
    for (const row of domains) {
      const [domain, name, category] = row
      const url = 'https://' + domain
      if (
        row.length !== 3 ||
        domain <= last ||
        !validEntry([domain, name, CategorySchema.parse(category)]) ||
        importDomain(url) !== domain
      )
        throw Error('Invalid domain row ' + domain)
      const result = resolveObservation('lookup', url)
      const found = result?.merchant
      const rule = policy[domain as keyof typeof policy]
      const estimated = rule?.kind === 'mixed' || rule?.kind === 'excursion'
      const unresolved = rule?.kind === 'ambiguous' || rule?.kind === 'shared_platform'
      const expectedCategory = !rule
        ? category
        : estimated && 'category' in rule
          ? rule.category
          : 'other'
      if (
        !found ||
        found.id !== 'overture' ||
        result?.review?.kind !== rule?.kind ||
        found.confidence !== (rule && !estimated ? 'unknown' : 'likely') ||
        found.name !== (unresolved ? domain : name) ||
        found.category !== expectedCategory ||
        found.portal ||
        found.country
      )
        throw Error('Invalid imported result for ' + domain)
      last = domain
    }
  })

  it('filters shared, ambiguous and unsafe domains', () => {
    for (const host of [
      'toasttab.com',
      'linktr.ee',
      'example.com.evil.org',
      'a b.com',
      'bad-.com',
      'bad.com/path',
      'clinic.medical.com',
    ])
      expect(validEntry([host, 'Store', 'dining'])).toBe(false)
    for (const name of ['Fake\u202Ecom', '<input>', 'https://bad.org', 'a'.repeat(81)])
      expect(validEntry(['example.com', name, 'dining'])).toBe(false)
    const listing: Candidate = {
      domain: 'louisbistro.com',
      name: 'Louis’ Bistro',
      category: 'dining',
      total: 10,
      score: 0.92,
      sample_label: 'bistro',
      votes: 7,
      mapped: 9,
      consistent: true,
    }
    expect(affinity(listing)).toBe(2)
    for (const change of [
      { consistent: false },
      { score: 0.65 },
      { votes: 4 },
      { mapped: 7 },
      { domain: 'orderingprovider.com' },
      { total: 1, votes: 1, mapped: 1 },
    ])
      expect(affinity({ ...listing, ...change })).toBe(0)
  })
})

it('accepts the 50 review labels, preserves snapshots and keeps review outcomes out of purchases', () => {
  expect(merchantCategories).toHaveLength(50)
  expect(merchantCategories).toContain('other')
  for (const category of merchantCategories) {
    expect(validEntry(['example.com', 'Example', category])).toBe(true)
    const found = resolveObservation('lookup', 'https://example.com', [
      ['example.com', 'Example', category],
    ])?.merchant
    expect(found).toEqual({ id: 'overture', name: 'Example', category, confidence: 'likely' })
  }
  for (const legacy of ['travel', 'online-grocery', 'online-retail']) {
    expect(merchantCategories).not.toContain(legacy)
    expect(CategorySchema.parse(legacy)).toBe(legacy)
  }
  for (const outcome of ['ambiguous', 'shared_platform', 'unknown', 'unverified']) {
    expect(CategorySchema.safeParse(outcome).success).toBe(false)
  }
})
