import { useEffect, useRef, useState } from 'react'
import { cards } from '@router/catalog'
import type { Account, Card } from '@router/contracts'
import { CardArt } from '../../ui/CardArt'
import { send } from '../../lib/client'
import { isCustomCard } from '../../lib/custom'
import { removeAccount, type Profile } from '../../lib/state'

export function RemoveCard({
  profile,
  account,
  card,
  cancel,
  removed,
}: {
  profile: Profile
  account: Account
  card: Card
  cancel: () => void
  removed: (next: Profile) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const switchesMode =
    profile.prefs.mode === 'preferred' &&
    removeAccount(profile, account.id, cards).prefs.mode === 'value'

  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])

  function dismiss() {
    if (busy) return
    // Close while the trigger is still mounted so Chrome restores its focus.
    dialog.current?.close()
    cancel()
  }

  async function confirm() {
    if (busy) return
    setBusy(true)
    setError(false)
    try {
      const info = await send({ type: 'removeAccount', accountId: account.id })
      dialog.current?.close()
      removed(info.profile)
    } catch {
      setBusy(false)
      setError(true)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="remove-dialog"
      aria-labelledby="remove-title"
      aria-describedby="remove-card remove-impact"
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
    >
      <h2 id="remove-title">Remove from wallet?</h2>
      <div className="row remove-card" id="remove-card">
        <CardArt card={card} mini />
        <div>
          <b>{card.name}</b>
          <small>
            {card.issuer} · {account.alias || card.alias}
          </small>
        </div>
      </div>
      <p id="remove-impact">
        {isCustomCard(card)
          ? 'This deletes your custom card and its rates from this device.'
          : 'This clears the settings for this card. You can add it again from the catalog.'}
        {switchesMode &&
          ' This is your last card for your preferred currency. Topdeck will switch to Cash equivalent.'}
      </p>
      {error && <p role="alert">Couldn’t remove this card. Please try again.</p>}
      <div className="row remove-actions">
        <button className="quiet" disabled={busy} onClick={dismiss}>
          Cancel
        </button>
        <button className="primary" disabled={busy} onClick={confirm}>
          {busy ? 'Removing…' : 'Remove card'}
        </button>
      </div>
    </dialog>
  )
}
