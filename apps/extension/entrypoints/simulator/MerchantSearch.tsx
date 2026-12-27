import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import type { MerchantSuggestion } from '../../lib/simulatorMerchants'
import { labels } from '../../lib/state'

type Props = {
  value: string
  matched: boolean
  ambiguous?: boolean
  suggestions: MerchantSuggestion[]
  change: (store: string) => void
}

export function MerchantSearch({ value, matched, ambiguous, suggestions, change }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(-1)
  const visible = open && suggestions.length > 0 && (!matched || suggestions.length > 1 || index >= 0)
  const selected = visible && suggestions[index] ? 'store-' + index : undefined
  useEffect(() => {
    if (selected) document.getElementById(selected)?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  function close() {
    setOpen(false)
    setIndex(-1)
  }
  function choose(item: MerchantSuggestion) {
    // Imported listings share the same generic ID and may share a name.
    change(item.merchant.id === 'overture' ? item.address : item.merchant.name)
    close()
    input.current?.focus()
  }

  return (
    <div className="store-search">
      <label htmlFor="store-query">Merchant</label>
      <div className="store-input">
        <Search size={18} aria-hidden />
        <input
          id="store-query"
          autoComplete="off"
          spellCheck={false}
          ref={input}
          value={value}
          role="combobox"
          aria-expanded={visible}
          aria-autocomplete="list"
          aria-controls={visible ? 'store-list' : undefined}
          aria-activedescendant={selected}
          aria-describedby="store-match"
          placeholder="Name or website"
          onFocus={(e) => e.target.select()}
          onBlur={close}
          onChange={(e) => {
            change(e.target.value)
            setOpen(true)
            setIndex(-1)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            const count = suggestions.length
            if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && count) {
              e.preventDefault()
              setOpen(true)
              setIndex(e.key === 'ArrowDown' ? (index + 1) % count : index <= 0 ? count - 1 : index - 1)
            } else if (e.key === 'Escape') {
              close()
            } else if (visible && e.key === 'Enter') {
              e.preventDefault()
              if (ambiguous && index < 0) return
              if (matched && index < 0) close()
              else choose(suggestions[index] ?? suggestions[0])
            }
          }}
        />
        {value && (
          <button
            className="icon"
            aria-label="Clear merchant"
            onClick={() => {
              change('')
              close()
              input.current?.focus()
            }}
          >
            <X size={16} />
          </button>
        )}
      </div>
      {visible && (
        <ul id="store-list" role="listbox" aria-label="Matching merchants">
          {suggestions.map((item, i) => (
            <li
              key={item.address}
              id={'store-' + i}
              role="option"
              aria-selected={index === i}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(item)}
            >
              <div className="grow">
                {item.merchant.name}
                <small>{item.address}</small>
              </div>
              <small>
                {item.merchant.confidence === 'unknown' ? 'Unclassified' : labels[item.merchant.category]}
              </small>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
