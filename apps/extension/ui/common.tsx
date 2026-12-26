import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import type { Preferences } from '@router/contracts'
import { deckPath } from './mark'
import './style.css'

export function Brand({ tagline = false }: { tagline?: boolean }) {
  return (
    <span className="brand">
      <svg width="26" height="26" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">
        <path d={deckPath} />
      </svg>
      <span>
        Topdeck
        {tagline && <small>Your best card, every time.</small>}
      </span>
    </span>
  )
}

export const titles = {
  value: 'Cash equivalent',
  cash: 'Guaranteed cashback',
  preferred: 'Preferred currency',
}
export function Modes({
  prefs,
  programs,
  onChange,
  dropdown,
}: {
  prefs: Preferences
  programs: string[]
  onChange: (p: Preferences) => void
  dropdown?: boolean
}) {
  const modes = ['value', 'cash', 'preferred'] as const
  const options = programs.length ? programs : ['Cash']
  function choose(mode: Preferences['mode']) {
    onChange({
      ...prefs,
      mode,
      preferred: prefs.preferred && options.includes(prefs.preferred) ? prefs.preferred : options[0],
    })
  }
  if (dropdown) {
    return (
      <label className="row">
        <SlidersHorizontal size={15} />
        <span>{titles[prefs.mode]}</span>
        <ChevronDown size={14} />
        <select
          aria-label="Optimization mode"
          value={prefs.mode}
          onChange={(e) => choose(e.target.value as Preferences['mode'])}
        >
          {modes.map((mode) => (
            <option key={mode} value={mode}>
              {titles[mode]}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <div className="modes">
      <div className="seg" role="group" aria-label="Optimization mode">
        {modes.map((mode, i) => (
          <button
            type="button"
            key={mode}
            aria-label={titles[mode]}
            title={titles[mode]}
            aria-pressed={prefs.mode === mode}
            onClick={() => choose(mode)}
          >
            {['Value', 'Cashback', 'Preferred'][i]}
          </button>
        ))}
      </div>
      <PreferredCurrency prefs={prefs} programs={options} onChange={onChange} />
    </div>
  )
}
export function PreferredCurrency({
  prefs,
  programs: options,
  onChange,
}: {
  prefs: Preferences
  programs: string[]
  onChange: (p: Preferences) => void
}) {
  if (prefs.mode !== 'preferred') return null
  return (
    <label className="row inline">
      Earn first
      <select
        value={prefs.preferred || options[0]}
        onChange={(e) => onChange({ ...prefs, preferred: e.target.value })}
      >
        {[...new Set([...options, ...(prefs.preferred ? [prefs.preferred] : [])])].map((program) => (
          <option key={program}>{program}</option>
        ))}
      </select>
    </label>
  )
}
