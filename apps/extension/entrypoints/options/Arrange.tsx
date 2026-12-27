import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from 'lucide-react'
import { WalletDialog } from './WalletDialog'
import { startRowDrag } from './rowDrag'
import './arrange.css'

type Props = {
  label: string
  custom: boolean
  index: number
  count: number
  move: (index: number) => void
  remove: () => void
  children: ReactNode
}

// Siblings of <details> keep drag and remove actions out of its interactive summary.
export function Arrange({ label, custom, index, count, move, remove, children }: Props) {
  const handle = useRef<HTMLButtonElement>(null)
  const cancel = useRef<() => void>(undefined)
  const dragged = useRef(false)
  const [menu, setMenu] = useState<'above' | 'below'>()
  const [confirm, setConfirm] = useState(false)

  useEffect(() => () => cancel.current?.(), [index, count])
  useEffect(() => {
    if (!menu) return
    function outside(event: Event) {
      if (!handle.current?.parentElement?.contains(event.target as Node)) setMenu(undefined)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [menu])

  function step(by: number) {
    setMenu(undefined)
    const target = index + by
    if (target >= 0 && target < count) move(target)
    requestAnimationFrame(() => {
      handle.current?.focus({ preventScroll: true })
      handle.current?.scrollIntoView({ block: 'nearest' })
    })
  }

  return (
    <div className="arrange">
      {count > 1 && (
        <div
          className="move-zone"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setMenu(undefined)
              handle.current?.focus()
            }
          }}
        >
          <button
            ref={handle}
            className="grip"
            aria-label={'Reorder ' + label}
            aria-expanded={!!menu}
            aria-description={`Position ${index + 1} of ${count}. Use up or down arrows to move. Earlier cards win exact ties.`}
            title="Drag to reorder or click for options. Earlier cards win exact ties."
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return
              dragged.current = false
              cancel.current = startRowDrag(e, () => {
                dragged.current = true
                setMenu(undefined)
              }, move)
            }}
            onClick={(e) => {
              if (e.detail && dragged.current) return
              const below = window.innerHeight - e.currentTarget.getBoundingClientRect().bottom
              setMenu(menu ? undefined : below < 120 ? 'above' : 'below')
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                step(e.key === 'ArrowUp' ? -1 : 1)
              }
            }}
          >
            <GripVertical size={19} aria-hidden />
          </button>
          {menu && (
            <div className={'move-choices ' + menu}>
              <button disabled={index === 0} onClick={() => step(-1)}>
                <ArrowUp size={15} aria-hidden /> Move up
              </button>
              <button disabled={index === count - 1} onClick={() => step(1)}>
                <ArrowDown size={15} aria-hidden /> Move down
              </button>
            </div>
          )}
        </div>
      )}
      {children}
      <button
        className="row-trash"
        aria-label={'Remove ' + label}
        title={custom ? 'Delete custom card' : 'Remove from wallet'}
        onClick={() => custom ? setConfirm(true) : remove()}
      >
        <Trash2 size={17} aria-hidden />
      </button>
      {confirm && (
        <WalletDialog title="Delete custom card?" close={() => setConfirm(false)}>
          <p>This permanently removes <b>{label}</b> and its custom reward rules from this device.</p>
          <div className="row spread dialog-actions">
            <button onClick={() => setConfirm(false)}>Cancel</button>
            <button className="primary delete-card" onClick={remove}>Delete card</button>
          </div>
        </WalletDialog>
      )}
    </div>
  )
}
