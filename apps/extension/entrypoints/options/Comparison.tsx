import { useEffect, useState, type ReactNode } from 'react'
import {
  Bike, BusFront, ChevronDown, Columns3, Fuel, Hotel, Info, LockKeyhole, Package,
  Pill, Plane, Plus, ShoppingBag, ShoppingBasket, TvMinimalPlay, Utensils,
} from 'lucide-react'
import type { Account, Card } from '@router/contracts'
import {
  atlasColumns, compareColumn, defaultAtlasMode, defaultColumns, savedColumns,
  type AtlasCell, type AtlasId, type AtlasMode,
} from '../../lib/atlas'
import type { Profile } from '../../lib/state'
import { WalletDialog } from './WalletDialog'

const icons = {
  airfare: Plane, dining: Utensils, grocery: ShoppingBasket, streaming: TvMinimalPlay,
  hotel: Hotel, gas: Fuel, drugstore: Pill, transit: BusFront, 'online-retail': ShoppingBag,
  delivery: Bike, other: Package,
}

function ColumnPicker({ columns, close }: { columns: AtlasId[]; close: () => void }) {
  const [draft, setDraft] = useState(columns)
  const [error, setError] = useState(false)
  const [saving, setSaving] = useState(false)
  async function apply() {
    setSaving(true)
    try {
      await chrome.storage.local.set({ atlasColumns: draft })
      close()
    } catch {
      setSaving(false)
      setError(true)
    }
  }
  return (
    <WalletDialog title="Edit categories" close={close}>
      <p>Choose up to four $100 US purchases. Uncheck a category to make room for another.</p>
      <div className="category-choices">
        {atlasColumns.map(({ id, label, hint }) => {
          const checked = draft.includes(id)
          return (
            <label className="row" key={id}>
              <input
                type="checkbox"
                aria-label={label}
                checked={checked}
                disabled={saving || (!checked && draft.length >= 4)}
                onChange={() => setDraft(checked ? draft.filter((v) => v !== id) : [...draft, id])}
              />
              <span>{label}<small>{hint}</small></span>
            </label>
          )
        })}
      </div>
      {error && <p role="alert">Could not save categories. Try again.</p>}
      <div className="row spread dialog-actions">
        <button className="link" disabled={saving} onClick={() => setDraft(defaultColumns)}>
          Restore defaults
        </button>
        <button className="primary" disabled={saving || !draft.length} onClick={apply}>Apply</button>
      </div>
    </WalletDialog>
  )
}

export type Rate = { label: string; cell?: AtlasCell }

export function Rates({ rates }: { rates: Rate[] }) {
  return rates.map(({ label, cell }) => (
    <span key={label} className="rate" title={cell && [cell.detail, ...cell.warnings].join('\n')}>
      <span className="rate-label">{label}</span>
      <span className={cell?.best ? 'win' : undefined}>
        {cell?.best && <span className="sr-only">Highest </span>}
        {cell?.text ?? '—'}
      </span>
    </span>
  ))
}

export function Comparison({ profile, catalog, full, add, status, children, renderAccount }: {
  profile: Profile
  catalog: Card[]
  full: boolean
  add: () => void
  status: ReactNode
  children: ReactNode
  renderAccount: (a: Account, rates: Rate[], index: number) => ReactNode
}) {
  const [columns, setColumns] = useState(defaultColumns)
  const [editing, setEditing] = useState(false)
  const [override, setOverride] = useState<AtlasMode>()
  const { wallet } = profile
  const defaultMode = defaultAtlasMode(profile, catalog)
  const mode = override ?? defaultMode
  useEffect(() => {
    let pending = true
    const storage = chrome.storage.local
    function changed(changes: Record<string, chrome.storage.StorageChange>) {
      if (changes.atlasColumns) {
        pending = false
        setColumns(savedColumns(changes.atlasColumns.newValue))
      }
    }
    storage.onChanged.addListener(changed)
    void storage.get('atlasColumns').then((saved) => {
      if (pending) setColumns(savedColumns(saved.atlasColumns))
    }).catch(() => { /* Default columns work without saved presentation preferences. */ })
    return () => {
      pending = false
      storage.onChanged.removeListener(changed)
    }
  }, [])
  const now = new Date()
  const comparison = columns.map((id) => ({
    ...atlasColumns.find((column) => column.id === id)!,
    cells: compareColumn(profile, catalog, id, mode, now),
  }))
  const mixed = defaultMode === 'value'
  const rawLabel = mixed ? 'Highest rates' : catalog.some((c) =>
    c.unit === 'cash' && wallet.some((a) => a.cardId === c.id && !a.disabled)
  ) ? 'Highest cash back' : 'Highest multiplier'
  return (
    <>
      <div className="wallet-intro row spread">
        <div className="row wallet-title">
          <h2>My wallet</h2>
          {wallet.length > 0 && (
            <label className="legend row">
              <span>{mode === 'rate' ? rawLabel : 'Estimated value'}</span>
              <ChevronDown size={14} />
              <select aria-label="Compare by" value={mode}
                onChange={(e) => setOverride(e.target.value as AtlasMode)}>
                <option value="rate">{rawLabel}</option>
                <option value="value">Estimated value</option>
              </select>
            </label>
          )}
        </div>
        <div className="row wallet-actions">
          {wallet.length > 0 && (
            <button onClick={() => setEditing(true)}><Columns3 size={17} />Edit categories</button>
          )}
          <button className="primary" onClick={add} disabled={full}><Plus size={18} />Add card</button>
        </div>
      </div>
      {editing && <ColumnPicker columns={columns} close={() => setEditing(false)} />}
      {children}
      {wallet.length > 0 && (
        <div className="comparison" data-count={columns.length}>
          <div className="comparison-row column-headings" aria-hidden="true">
            <span>Card</span>
            {comparison.map(({ id, label, hint }) => {
              const Icon = icons[id]
              return <span key={id} title={hint}><Icon size={19} strokeWidth={1.65} />{label}</span>
            })}
          </div>
          {wallet.map((a, index) => renderAccount(a, comparison.map(({label, cells}) =>
            ({ label, cell: cells.get(a.id) })
          ), index))}
        </div>
      )}
      <div className="row spread wallet-hint">
        {wallet.length > 0 && (
          <span className="row">
            <Info size={16} />
            {mode === 'value'
              ? 'Estimated return on a $100 US purchase using your saved point values. Caps and exclusions apply.'
              : mixed
                ? 'Points and cash back are highlighted separately. Choose Estimated value to compare them.'
                : '$100 US examples' + (columns.includes('grocery') ? ' with in-store supermarket rates' : '') +
                  '. Caps, credits and exclusions apply.'}
          </span>
        )}
        {status || <span className="row"><LockKeyhole size={14} />Saved on this device</span>}
      </div>
    </>
  )
}
