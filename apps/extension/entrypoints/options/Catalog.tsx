import { useState, type ReactNode } from 'react'
import { Check, Plus, Search } from 'lucide-react'
import type { Card } from '@router/contracts'
import { cards } from '@router/catalog'
import { CardArt } from '../../ui/CardArt'
import { WalletDialog } from './WalletDialog'

const issuers = [...new Set(cards.map((card) => card.issuer))].sort((a, b) => a.localeCompare(b))

export function Catalog({ mine, full, status, add, custom, close }: {
  mine: Card[]
  full: boolean
  status: ReactNode
  add: (c: Card) => void
  custom: () => void
  close: () => void
}) {
  const [search, setSearch] = useState('')
  const [issuer, setIssuer] = useState('')
  const words = search.toLowerCase().trim().split(/\s+/)
  const visible = cards.filter((card) => {
    if (issuer && card.issuer !== issuer) return false
    const text = [card.issuer, card.name, card.network, card.alias, card.program].join(' ').toLowerCase()
    return words.every((word) => text.includes(word))
  })
  return (
    <WalletDialog title="Card catalog" close={close}>
      <div className="row spread catalog-info">
        <span aria-live="polite">
          {issuer || search.trim() ? visible.length + ' of ' : ''}
          {cards.length} US products
        </span>
        {status}
      </div>
      <div className="catalog-filters">
        <div className="search">
          <Search size={17} />
          <input
            id="catalog-search"
            aria-label="Search cards"
            type="search"
            autoComplete="off"
            spellCheck={false}
            placeholder="Search cards or badges"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          aria-label="Filter by issuer"
          value={issuer}
          onChange={(e) => setIssuer(e.target.value)}
        >
          <option value="">All issuers</option>
          {issuers.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      <div
        className="catalog-list"
        key={issuer + ':' + search}
        role="region"
        aria-label="Card results"
      >
        {visible.map((c) => {
          const added = mine.includes(c)
          return (
            <div key={c.id} className="catalog row">
              <CardArt card={c} mini />
              <span className="grow">
                <b>{c.name}</b>
                <small>
                  {c.issuer} · {c.network}
                </small>
              </span>
              <button
                aria-label={(added ? 'Add another ' : 'Add ') + c.name}
                disabled={full}
                onClick={() => add(c)}
                className={'add ' + (added ? 'added' : '')}
                title={
                  added ? 'Already in wallet. Click to add another account.' : 'Add to wallet'
                }
              >
                {added ? (
                  <>
                    <Check size={14} /> Added
                  </>
                ) : (
                  <>
                    <Plus size={14} /> Add
                  </>
                )}
              </button>
            </div>
          )
        })}
        {!visible.length && (
          <div className="empty">
            <p>
              {issuer
                ? 'No ' + issuer + ' cards match your search.'
                : 'No matching cards. Try a shorter name.'}
            </p>
            <button
              className="link"
              onClick={() => {
                setSearch('')
                setIssuer('')
                document.getElementById('catalog-search')?.focus()
              }}
            >
              {issuer ? 'Clear filters' : 'Clear search'}
            </button>
            {!full && (
              <button className="link" onClick={custom}>
                Create a custom card
              </button>
            )}
          </div>
        )}
      </div>
      <div className="row spread dialog-actions">
        <button className="link" onClick={custom} disabled={full}>Add custom card</button>
        <button className="primary" onClick={close}>Done</button>
      </div>
    </WalletDialog>
  )
}
