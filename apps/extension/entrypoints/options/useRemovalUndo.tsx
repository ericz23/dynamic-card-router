import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import type { RemovedAccount } from '../../lib/wallet'

type Removal = { entry: RemovedAccount; label: string; expires: number }

// Each removal has its own deadline. Undo consecutive removals newest first.
// Never persist these snapshots alongside the saved wallet.
export function useRemovalUndo() {
  const [history, setHistory] = useState<Removal[]>([])
  const [restoring, setRestoring] = useState(false)
  const first = history[0]
  const last = history.at(-1)
  useEffect(() => {
    if (!first) return
    const timer = window.setTimeout(() => {
      const now = Date.now()
      setHistory((items) => items.filter((item) => item.expires > now))
    }, first.expires - Date.now())
    return () => window.clearTimeout(timer)
  }, [first])

  function remember(entry: RemovedAccount, name: string) {
    const { alias } = entry.account
    const label = alias ? name + ' · ' + alias : name
    const expires = Date.now() + 10_000
    setHistory((items) => [...items, { entry, label, expires }])
  }

  function dismiss() {
    setHistory((items) => items.filter((item) => item !== last))
  }

  async function undo(restore: (entry: RemovedAccount) => Promise<boolean>) {
    if (!last || restoring) return
    if (last.expires <= Date.now()) return dismiss()
    setRestoring(true)
    try {
      if (await restore(last.entry)) dismiss()
    } finally {
      setRestoring(false)
    }
  }

  return { last, remember, dismiss, undo, restoring, clear: () => setHistory([]) }
}

export function UndoToast({ history, full, restore }: {
  history: ReturnType<typeof useRemovalUndo>
  full: boolean
  restore: (entry: RemovedAccount) => Promise<boolean>
}) {
  if (!history.last) return null
  return (
    <div className="undo-toast" role="status">
      <span>{history.last.label} removed.{full && ' Wallet full.'}</span>
      <button disabled={full || history.restoring} onClick={() => history.undo(restore)}>Undo</button>
      <button aria-label="Dismiss removal" onClick={history.dismiss}><X size={16} aria-hidden /></button>
    </div>
  )
}
