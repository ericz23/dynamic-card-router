import { useState } from 'react'
import { issuerBucket, type Account, type Card, type Category } from '@router/contracts'
import { labels, dollars, toCents } from '../../lib/state'

type Patch = (fields: Partial<Account>) => void

function Balance({
  label,
  cents,
  limit,
  save,
}: {
  label: string
  cents?: number
  limit?: number
  save: (value?: number) => void
}) {
  return (
    <label className="capitalize">
      {label} ($)
      <input
        type="number"
        step=".01"
        min={0}
        max={limit === undefined ? 999999999 : limit / 100}
        placeholder={limit == null ? '0.00' : 'Unknown · limit ' + dollars(limit)}
        defaultValue={cents != null ? cents / 100 : ''}
        onBlur={(e) => {
          const field = e.currentTarget
          const value = toCents(field.value)
          if (
            field.validity.badInput ||
            (field.value && (value === undefined || !field.validity.valid))
          ) {
            field.value = cents == null ? '' : String(cents / 100)
            return
          }
          if (value !== cents) save(value)
        }}
      />
    </label>
  )
}

const spendingLabels: Partial<Record<Category, string>> = {
  dining: 'Restaurants',
  travel: 'Select travel',
  transit: 'Select transit',
  streaming: 'Select streaming services',
  grocery: 'Grocery stores',
  gas: 'Gas stations',
  fitness: 'Fitness clubs',
}
const choiceLabels: Partial<Record<Category, string>> = {
  gas: 'Gas and EV charging',
  'home-improvement': 'Home improvement and furnishings',
  'online-retail': 'Online shopping',
}

function accountBuckets(card: Card, flag: 'selected' | 'highest') {
  const unique = new Map<Category, Category[]>()
  for (const rule of card.rules) {
    if (!rule[flag]) continue
    for (const category of rule.categories ?? []) {
      const group = issuerBucket(rule, category)
      unique.set(group[0], group)
    }
  }
  return [...unique.values()]
}

function CycleSpend({
  account,
  buckets,
  patch,
}: {
  account: Account
  buckets: Category[][]
  patch: Patch
}) {
  return (
    <details className="cycle-spend">
      <summary>Category spending this billing cycle</summary>
      <p>
        Add totals for the current cycle. Once you enter one amount, blank categories count as zero.
        Update them after purchases.
      </p>
      <div className="pair">
        {buckets.map((members) => {
          const category = members[0]
          // Old wallets may have entered related categories separately.
          const amounts = members.map((key) => account.cycleSpend?.[key]).filter((n) => n != null)
          const total = amounts.length ? amounts.reduce((a, b) => a + b, 0) : undefined
          return (
            <Balance
              key={category + '-' + total}
              label={spendingLabels[category] ?? labels[category]}
              cents={total}
              save={(value) => {
                const totals = { ...account.cycleSpend }
                for (const key of members) delete totals[key]
                if (value != null) totals[category] = value
                patch({ cycleSpend: Object.keys(totals).length ? totals : undefined })
              }}
            />
          )
        })}
      </div>
      {account.cycleSpend && (
        <button className="link" onClick={() => patch({ cycleSpend: undefined })}>
          Clear spending estimates
        </button>
      )}
    </details>
  )
}

export function AccountRules({ a, card, patch }: { a: Account; card: Card; patch: Patch }) {
  const [warning, warn] = useState('')
  const caps = new Map(card.rules.flatMap((r) => (r.cap ? [[r.cap.group, r.cap] as const] : [])))
  const choices = accountBuckets(card, 'selected')
  const selected = a.selected
  const choice = selected && choices.find((members) => members.includes(selected))?.[0]
  const highest = accountBuckets(card, 'highest')
  return (
    <>
      {card.rules.some((r) => r.member) && (
        <label className="row">
          <input
            type="checkbox"
            checked={!!a.member}
            onChange={(e) => patch({ member: e.target.checked })}
          />
          Eligible Prime membership
        </label>
      )}
      {card.rules.some((r) => r.activation) && (
        <label>
          Quarterly bonus
          <select
            value={a.activated === undefined ? '' : String(a.activated)}
            onChange={(e) =>
              patch({ activated: e.target.value === '' ? undefined : e.target.value === 'true' })
            }
          >
            <option value="">Not sure</option>
            <option value="true">Activated with issuer</option>
            <option value="false">Inactive</option>
          </select>
        </label>
      )}
      {choices.length > 0 && (
        <label>
          Category selected with issuer
          <select
            value={choice ?? ''}
            onChange={(e) =>
              patch({ selected: (e.currentTarget.value || undefined) as Category | undefined })
            }
          >
            <option value="">Not sure</option>
            {choices.map(([choice]) => (
              <option value={choice} key={choice}>
                {choiceLabels[choice] ?? labels[choice]}
              </option>
            ))}
          </select>
        </label>
      )}
      {highest.length > 0 && <CycleSpend account={a} buckets={highest} patch={patch} />}
      {[...caps].map(([name, cap]) => {
        const period = {
          month: 'month',
          quarter: 'quarter',
          year: 'year',
          cycle: 'billing cycle',
          anniversary: 'account year',
        }[cap.period]
        const basis = cap.basis === 'rewards' ? 'rewards' : 'spend'
        return (
          <div key={name}>
            <Balance
              key={a.remaining?.[name] ?? 'unset'}
              label={name.replaceAll('-', ' ') + ' · ' + basis + ' left this ' + period}
              limit={cap.limitCents}
              cents={a.remaining?.[name]}
              save={(value) => {
                const remaining = { ...a.remaining }
                if (value == null) delete remaining[name]
                else remaining[name] = value
                patch({ remaining })
              }}
            />
            {(cap.period === 'cycle' || cap.period === 'anniversary') && (
              <>
                <label>
                  Next reset date
                  <input
                    type="date"
                    key={a.resetOn?.[name] ?? 'unset'}
                    defaultValue={a.resetOn?.[name] ?? ''}
                    onBlur={(e) => {
                      const field = e.currentTarget
                      const today = new Intl.DateTimeFormat('sv-SE', {
                        timeZone: card.timeZone ?? 'America/New_York',
                      }).format(new Date())
                      if (
                        !field.validity.valid ||
                        (field.value && (field.value <= today || field.value.length !== 10))
                      ) {
                        warn('Choose a future reset date.')
                        field.value = a.resetOn?.[name] ?? ''
                        return
                      }
                      warn('')
                      const resetOn = { ...a.resetOn }
                      if (field.value) resetOn[name] = field.value
                      else delete resetOn[name]
                      patch({ resetOn })
                    }}
                  />
                </label>
                <small>
                  {a.resetOn?.[name]
                    ? 'Enter a new date each time your period changes.'
                    : 'Update manually at the next reset.'}
                </small>
              </>
            )}
          </div>
        )
      })}
      {warning && (
        <p role="alert" className="danger">
          {warning}
        </p>
      )}
    </>
  )
}
