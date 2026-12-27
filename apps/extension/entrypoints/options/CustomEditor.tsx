import { useEffect, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { merchantCategories, type Card, type Category } from '@router/contracts'
import { labels, categoryOptions } from '../../lib/state'
import { makeCustomCard, networks, suggestedBadge } from '../../lib/custom'

export function CustomEditor({
  card,
  save,
  close,
}: {
  card?: Card
  save: (next: Card) => Promise<void>
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(card?.name ?? '')
  const [unit, setUnit] = useState<Card['unit']>(card?.unit ?? 'cash')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [rows, setRows] = useState(() =>
    (card?.rules ?? []).map((r) => ({
      key: r.id,
      category: r.categories![0],
      rate: String(r.rate),
    })),
  )
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    el.querySelector('input')?.focus()
    return () => el.close()
  }, [])

  const addedRow = useRef(false)
  useEffect(() => {
    if (!addedRow.current) return
    addedRow.current = false
    const last = dialog.current?.querySelector<HTMLElement>('.editor-row:last-child')
    last?.querySelector('select')?.focus({ preventScroll: true })
    last?.scrollIntoView({ block: 'nearest' })
  }, [rows.length])

  const cash = unit === 'cash'
  const rateLabel = cash ? '%' : unit + ' per dollar'
  const unitLabel = unit === 'miles' ? 'mile' : 'point'
  const available = (category: Category) => !rows.some((row) => row.category === category)
  function addRow() {
    const category = (['dining', 'grocery', ...merchantCategories] as Category[]).find(available)
    if (!category) return
    addedRow.current = true
    setError('')
    setRows([...rows, { key: crypto.randomUUID(), category, rate: '' }])
  }

  return (
    <dialog
      className="custom-editor"
      ref={dialog}
      aria-labelledby="editor-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <form
        autoComplete="off"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          const data = new FormData(e.currentTarget)
          const number = (value: FormDataEntryValue | null) => {
            const text = String(value ?? '').trim()
            return /^(?:\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : NaN
          }
          try {
            const next = makeCustomCard(
              {
                name,
                unit,
                alias: String(data.get('badge') ?? ''),
                network: String(data.get('network')),
                base: number(data.get('base')),
                feePct: number(data.get('fee')),
                cpp: number(data.get('value')),
                cashCpp: number(data.get('cashValue')),
                rates: rows.map((row) => ({ category: row.category, rate: number(row.rate) })),
              },
              card,
            )
            setBusy(true)
            await save(next)
            close()
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Check the rates and try again.')
            setBusy(false)
          }
        }}
      >
        <div className="row spread">
          <h2 id="editor-title">{card ? 'Edit custom card' : 'Add custom card'}</h2>
          <button
            type="button"
            className="icon"
            aria-label="Close editor"
            onClick={close}
            disabled={busy}
          >
            <X size={20} />
          </button>
        </div>
        <p>Use a nickname with at most two digits. Leave out account details.</p>
        <div className="editor-fields">
          <label>
            Card name
            <input
              maxLength={40}
              placeholder="Weekend card"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Badge
            <input
              name="badge"
              aria-describedby="badge-hint"
              maxLength={4}
              defaultValue={card?.alias}
              placeholder={suggestedBadge(name)}
            />
          </label>
          <small id="badge-hint">Leave blank to use the suggested badge.</small>
          <label>
            Reward type
            <select value={unit} onChange={(e) => setUnit(e.target.value as Card['unit'])}>
              <option value="cash">Cash back</option>
              <option value="points">Points</option>
              <option value="miles">Miles</option>
            </select>
          </label>
          <label>
            Network
            <select name="network" defaultValue={card?.network ?? 'Other'}>
              {networks.map((network) => (
                <option key={network}>{network}</option>
              ))}
            </select>
          </label>
          <label>
            Base rate ({rateLabel})
            <input
              type="number"
              aria-label="Base rate"
              name="base"
              min={0}
              max={100}
              step=".0001"
              defaultValue={card?.base ?? 1}
            />
          </label>
          <label>
            Foreign fee (%)
            <input
              type="number"
              name="fee"
              min={0}
              max={100}
              step=".01"
              defaultValue={card?.feePct ?? 0}
            />
          </label>
          {!cash && (
            <>
              <label>
                Your value (¢ per {unitLabel})
                <input
                  type="number"
                  name="value"
                  min=".0001"
                  max={100}
                  step=".0001"
                  defaultValue={card?.cpp ?? 1}
                />
              </label>
              <label>
                Cash value (¢ per {unitLabel})
                <input
                  type="number"
                  name="cashValue"
                  min={0}
                  max={100}
                  step=".0001"
                  defaultValue={card && card.unit !== 'cash' ? card.cashCpp : 0}
                />
              </label>
              <small>
                Use 0 for cash value unless your card offers a fixed cash redemption. You can set your
                own estimate separately.
              </small>
            </>
          )}
        </div>
        <div className="editor-rates">
          <div className="row spread">
            <h3>Category rates</h3>
            {merchantCategories.some(available) && (
              <button className="link" type="button" onClick={addRow}>
                <Plus size={15} /> Add category
              </button>
            )}
          </div>
          <small>Optional. Each category replaces the base rate and has no spending cap.</small>
          {rows.map((row, i) => (
            <div key={row.key} className="editor-row">
              <label>
                Category
                <select
                  aria-label={'Category ' + (i + 1)}
                  value={row.category}
                  onChange={(e) =>
                    setRows(
                      rows.map((item) =>
                        item === row ? { ...item, category: e.target.value as Category } : item,
                      ),
                    )
                  }
                >
                  {categoryOptions(row.category).map((c) => (
                    <option key={c} value={c} disabled={row.category !== c && !available(c)}>
                      {labels[c]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Rate ({rateLabel})
                <input
                  type="number"
                  aria-label={'Category rate ' + (i + 1)}
                  min={0}
                  max={100}
                  step=".0001"
                  value={row.rate}
                  onChange={(e) =>
                    setRows(
                      rows.map((item) => (item === row ? { ...item, rate: e.target.value } : item)),
                    )
                  }
                />
              </label>
              <button
                className="icon danger"
                type="button"
                aria-label={'Remove category ' + (i + 1)}
                onClick={() => setRows(rows.filter((r) => r !== row))}
              >
                <X size={17} />
              </button>
            </div>
          ))}
        </div>
        <div className="editor-actions">
          {error && (
            <p className="danger" role="alert">
              {error}
            </p>
          )}
          <div className="row spread">
            <button type="button" className="link" onClick={close} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save card'}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  )
}
