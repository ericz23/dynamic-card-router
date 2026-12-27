import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { categories, months, sum, type SpendCategory, type Transaction } from '../../lib/spending'
import { dollars } from '../../lib/state'
import './spending-charts.css'

// Keep days with no purchases in the series. Days are indexed from zero.
function dailyTotals(rows: Transaction[]) {
  if (!rows.length) return []
  const [year, month] = rows[0].date.split('-').map(Number)
  const days = new Date(year, month, 0).getDate()
  const totals = Array<number>(days).fill(0)
  for (const row of rows) totals[Number(row.date.slice(-2)) - 1] += row.cents
  for (let i = 1; i < days; i++) totals[i] += totals[i - 1]
  return totals
}

function axisTicks(max: number) {
  const steps = [100, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000]
  const step = steps.find((s) => s * 5 >= max) ?? 200000
  return Array.from({ length: Math.max(3, Math.ceil(max / step)) + 1 }, (_, i) => i * step)
}

const tickLabel = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

export function TrendChart({
  rows,
  previous,
  month,
}: {
  rows: Transaction[]
  previous: Transaction[]
  month: number
}) {
  const gradient = useId()
  const container = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 640, height: 218 })
  const [focus, setFocus] = useState<number>()

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (width && height) setSize({ width, height })
    })
    observer.observe(container.current!)
    return () => observer.disconnect()
  }, [])

  const totals = dailyTotals(rows)
  const prior = dailyTotals(previous)
  const { width, height } = size
  const compact = width < 460
  const left = compact ? 41 : 54
  const right = width - 12
  const bottom = height - 32
  const ticks = axisTicks(Math.max(totals.at(-1) ?? 0, prior.at(-1) ?? 0))
  const y = (cents: number) => bottom - ((bottom - 12) * cents) / ticks.at(-1)!
  // Compare the same fraction of each month so the two final totals line up.
  const x = (index: number, n = totals.length) => left + ((right - left) * index) / (n - 1)
  const path = (series: number[]) =>
    series.map((cents, i) => (i ? 'L' : 'M') + x(i, series.length) + ' ' + y(cents)).join(' ')
  const currentPath = path(totals)
  const last = totals.length - 1
  const days = compact ? [1, 10, 20, last + 1] : [1, 5, 10, 15, 20, 25, last + 1]
  const index = Math.min(focus ?? last, last)
  const priorIndex = Math.round(((prior.length - 1) * index) / last)
  const date = (m: number, i: number) => months[m].slice(0, 3) + ' ' + (i + 1)

  function inspect(event: PointerEvent<HTMLDivElement>) {
    const offset = event.clientX - event.currentTarget.getBoundingClientRect().left - left
    setFocus(Math.max(0, Math.min(last, Math.round((offset / (right - left)) * last))))
  }

  return (
    <div className="spend-trend" ref={container}>
      {!totals.length ? (
        <p className="spend-no-data">No spending for this selection.</p>
      ) : (
        <div
          role="slider"
          tabIndex={0}
          aria-label="Cumulative spend"
          aria-valuemin={1}
          aria-valuemax={totals.length}
          aria-valuenow={index + 1}
          aria-valuetext={
            date(month, index) + ' ' + dollars(totals[index]) +
            (prior.length ? ', ' + date(month - 1, priorIndex) + ' ' + dollars(prior[priorIndex]) : '')
          }
          onPointerMove={inspect}
          onPointerDown={inspect}
          onPointerLeave={(e) => {
            if (e.pointerType !== 'touch') setFocus(undefined)
          }}
          onFocus={(e) => {
            if (e.target.matches(':focus-visible')) setFocus(last)
          }}
          onBlur={() => setFocus(undefined)}
          onKeyDown={(e) => {
            const keys: Record<string, number> = {
              ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, ArrowDown: index - 1,
              Home: 0, End: last,
            }
            if (e.key === 'Escape') setFocus(undefined)
            if (Object.hasOwn(keys, e.key)) {
              e.preventDefault()
              setFocus(Math.min(last, Math.max(0, keys[e.key])))
            }
          }}
        >
          <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            <defs>
              <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="var(--spend-fill)" stopOpacity=".38" />
                <stop offset="1" stopColor="var(--spend-fill)" stopOpacity=".025" />
              </linearGradient>
            </defs>
            {ticks.map((tick) => (
              <g key={tick} transform={`translate(0 ${y(tick)})`}>
                <text y={4}>
                  {ticks[1] >= 100000 && tick ? '$' + tick / 100000 + 'k' : '$' + tickLabel.format(tick / 100)}
                </text>
                <line x1={left} x2={right} stroke="var(--line)" strokeDasharray={tick ? '3 5' : undefined} />
              </g>
            ))}
            {days.map((day) => (
              <text
                key={day}
                textAnchor={day === 1 ? 'start' : day === totals.length ? 'end' : 'middle'}
                x={x(day - 1)}
                y={height - 4}
              >
                {day === 1 ? date(month, 0) : day}
              </text>
            ))}
            <path d={`${currentPath} L${right} ${bottom} H${left} Z`} fill={`url(#${gradient})`} />
            <g fill="none" strokeLinejoin="round" strokeLinecap="round">
              {!!prior.length && (
                <path d={path(prior)} stroke="var(--spend-prev)" strokeWidth={2} strokeDasharray="5 6" />
              )}
              <path d={currentPath} stroke="var(--spend-plot)" strokeWidth={3} />
            </g>
            {focus !== undefined && (
              <line x1={x(index)} x2={x(index)} y1={12} y2={bottom} stroke="var(--edge)" />
            )}
            <circle
              cx={x(index)} cy={y(totals[index])} r={5}
              fill="var(--spend-plot)" stroke="var(--bg)" strokeWidth={2}
            />
          </svg>
          {focus !== undefined && (
            <div className="spend-trend-pop" style={{ left: x(index) > width - 175 ? Math.max(0, x(index) - 169) : x(index) + 11 }}>
              <div>{date(month, index)} <b>{dollars(totals[index])}</b></div>
              {!!prior.length && (
                <div>{date(month - 1, priorIndex)} <b>{dollars(prior[priorIndex])}</b></div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function CategoryChart({
  rows,
  onSelect,
}: {
  rows: Transaction[]
  onSelect: (category: SpendCategory) => void
}) {
  const [highlight, setHighlight] = useState<SpendCategory>()
  const total = sum(rows)
  if (!total) return <p className="spend-no-data">No categories in this selection.</p>

  const groups = categories
    .map((name) => ({ name, amount: sum(rows.filter((row) => row.category === name)) }))
    .filter(({ amount }) => amount > 0)
    .sort((a, b) => b.amount - a.amount)
  const selected = groups.find((g) => g.name === highlight)
  const center = selected ?? groups[0]
  let start = 0
  return (
    <div className="spend-categories">
      <div className="spend-donut" aria-hidden="true">
        <svg viewBox="0 0 200 200" onPointerLeave={() => setHighlight(undefined)}>
          {groups.map(({ name, amount }) => {
            const arc = (amount / total) * 100
            const gap = groups.length > 1 ? Math.min(0.65, arc * 0.18) : 0
            const offset = -start - gap / 2
            start += arc
            return (
              <circle
                key={name}
                cx="100" cy="100" r="82" pathLength="100" fill="none"
                stroke={`var(--spend-${name})`}
                strokeWidth="28"
                strokeDasharray={`${arc - gap} ${100 - arc + gap}`}
                strokeDashoffset={offset}
                transform="rotate(-90 100 100)"
                opacity={selected && name !== selected.name ? 0.42 : 1}
                onClick={() => onSelect(name)}
                onPointerEnter={() => setHighlight(name)}
              />
            )
          })}
        </svg>
        <div className="spend-ring-label">
          <strong>{Math.round((100 * center.amount) / total)}%</strong>
          <span>{center.name}</span>
        </div>
      </div>
      <div>
        {groups.map(({ name, amount }) => (
          <button
            type="button"
            key={name}
            className="spend-category"
            aria-label={`${name} ${dollars(amount)}, ${((100 * amount) / total).toFixed(1)}% of spend`}
            onClick={() => onSelect(name)}
            onPointerEnter={() => setHighlight(name)}
            onPointerLeave={() => setHighlight(undefined)}
            onFocus={() => setHighlight(name)}
            onBlur={() => setHighlight(undefined)}
          >
            <span className="spend-chip-dot" style={{ background: `var(--spend-${name})` }} />
            <span>{name}</span>
            <span>{dollars(amount)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
