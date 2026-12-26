import { useId, useState } from 'react'
import { artwork, artZoom } from '../lib/artwork'
import type { Card } from '@router/contracts'

// Catalog badges belong to products. Account nicknames never affect the artwork.
const steel = ['#111721', '#395266', '#172831', '#101e26', '#355358', '#0a1419']
const cobalt = ['#2186d9', '#2447a0', '#192b70', '#2274c4']
const horizon = ['#204794', '#0c2a55', '#134673', '#0d6abc']
const azure = ['#0277ae', '#06a7c3', '#075599', '#092158']
const jade = ['#00596c', '#118674', '#064046', '#1c687d']
const berry = ['#511f62', '#823f95', '#311d50', '#704b82']
const ember = ['#761d31', '#c02b40', '#77223b', '#d34d34']
const gold = ['#c58449', '#f6cf92', '#fae6bf', '#c28d4f', '#f2c48b']
const platinum = ['#a2abb9', '#dadee7', '#edf1f5', '#a0a6b3', '#d7dce3']

const finishes: Record<string, string[]> = {
  CSR: steel,
  CSP: cobalt,
  APPL: ['#fff', '#e6e7fb', '#f7f3f7', '#cdcee4'],
  PRME: ['#45596b', '#35445a', '#182631', '#081423'],
  AMZN: ['#255960', '#277c7e', '#29666e', '#16344b'],
  FLEX: azure,
  CFU: horizon,
  DASH: ['#7a0d0c', '#df3830', '#aa2026', '#7d0d18'],
  GOLD: gold,
  PLAT: platinum,
  GRN: ['#65ad86', '#b4d9ac', '#78b990', '#95c998'],
  BCE: azure,
  BCP: horizon,
  VX: ['#192944', '#153662', '#061932', '#214365'],
  VENT: horizon,
  VONE: azure,
  SAV: ['#67311b', '#c87037', '#863f21', '#a3582d'],
  QS: platinum,
  DC: ['#105192', '#1981bc', '#85bc2f', '#248568'],
  CCC: ['#1f4580', '#216aaf', '#102a51', '#173258'],
  COST: platinum,
  CSPM: cobalt,
  CSEL: steel,
  BCCR: ember,
  BUCR: platinum,
  BTR: horizon,
  BPR: steel,
  WF: ['#641849', '#b21e46', '#dc393f', '#aa163d'],
  AUTO: ['#2e2267', '#1b3680', '#192956', '#20328e'],
  JRNY: steel,
  DISC: ['#68391a', '#cb7245', '#83411f', '#db8353'],
  STUD: jade,
  CHRM: platinum,
  PP: cobalt,
  DLBU: cobalt,
  DLGD: gold,
  DLPT: platinum,
  DLRV: berry,
  HHON: azure,
  HHSU: horizon,
  HHAS: steel,
  MBBL: horizon,
  MBBR: steel,
  HYAT: jade,
  IHGP: horizon,
  UAEX: horizon,
  UAGW: azure,
  UAQT: berry,
  SWPL: cobalt,
  SWPR: ember,
}

function finishFor(card: Card) {
  if (card.issuer !== 'Custom' && card.issuer !== 'Demo' && finishes[card.alias])
    return finishes[card.alias]
  const choices = [berry, jade, cobalt, ember, steel, azure]
  const index = Array.from(card.id).reduce((total, ch) => total + ch.charCodeAt(0), 0)
  return choices[index % choices.length]
}

// Combine the engraving into a single path per card. At thumbnail size draw
// fewer, wider strokes to keep the lines from blurring into a solid surface.
function engraving(foil: boolean, step: number) {
  const lines = []
  for (let i = 0; i < (foil ? 66 : 54); i += step) {
    lines.push(
      foil
        ? `M${-120 + 4 * i} 212 C${85 + 3 * i} ${158 - 2 * i} ${95 + 4 * i} ${29 + 3 * i} ${242 + 2.5 * i} -10`
        : `M-10 ${54 + 3 * i} C70 ${162 + 2 * i} 196 ${154 - 3 * i} 340 ${4 + 4 * i}`,
    )
  }
  return lines.join(' ')
}
const waves = [engraving(false, 1), engraving(false, 5)]
const foil = [engraving(true, 1), engraving(true, 5)]

function Motif({ card, mini }: { card: Card; mini: boolean }) {
  if (card.id === 'us-apple-card')
    return (
      <>
        <circle cx="193" cy="88" r="122" fill="#f3c9ea" opacity=".28" />
        <circle cx="30" cy="152" r="128" fill="#c7defb" opacity=".34" />
        <path
          d="M35 27q-8-6-13 1t0 14q4 6 8 3t7 0q5 2 10-6-11-6-1-12-4-5-11 0m-2-4q0-9 8-10 0 9-8 10Z"
          fill="white"
        />
      </>
    )
  if (card.id === 'us-chase-sapphire-reserve')
    return (
      <g fill="none" stroke="#cce7ec">
        <path d={foil[Number(mini)]} strokeWidth={mini ? 3.5 : 0.8} opacity=".46" />
        {!mini && (
          <path
            d="M98 200 331 4M114 200 331 20M130 200 331 36M146 200 331 52M162 200 331 68M178 200 331 84M194 200 331 100M210 200 331 116M226 200 331 132"
            opacity=".13"
            strokeWidth=".6"
          />
        )}
      </g>
    )
  if (card.issuer === 'Wells Fargo')
    return (
      <>
        <path d="M0 162C141 146 202 91 320 0V78C161 128 99 155 0 162" fill="#ffaf61" opacity=".6" />
        <path d="M0 168C183 110 219 161 320 14V135Q190 107 0 168" fill="#f1a5fa" opacity=".44" />
      </>
    )
  if (card.id.startsWith('us-chase-amazon'))
    return (
      <g fill="none" strokeLinecap="round" stroke="#ffb54f" strokeWidth="5">
        <path d="M107 84Q157 131 223 86" />
        <path d="M211 83Q223 79 229 80Q230 90 225 97" />
      </g>
    )
  if (card.id.startsWith('us-amex-delta'))
    return (
      <g fill="currentColor" opacity=".45">
        <path d="M72 164 203 59 327 158 203 98Z" />
        <path d="M72 168 203 106 327 160 203 136Z" opacity=".5" />
      </g>
    )
  if (card.issuer === 'American Express')
    return (
      <g fill="none" stroke="currentColor" opacity=".35">
        <rect x="9" y="9" width="302" height="172" rx="10" strokeWidth="2" />
        <rect x="13" y="13" width="294" height="164" rx="7" />
        <ellipse cx="160" cy="95" rx="41" ry="50" strokeWidth="3" />
        <ellipse cx="160" cy="95" rx="36" ry="45" />
        <path
          d="M135 120 Q160 114 153 111 L144 110 144 102 138 100 145 90 145 82 169 80 173 108 184 116 165 111 165 96 161 115 179 125 159 119 145 129 M141 80Q145 54 174 66 Q192 72 182 105L177 77Z"
          fill="currentColor"
        />
        <path d={waves[Number(mini)]} opacity=".4" />
      </g>
    )
  return (
    <>
      <path d="M-20 197 174 32 307 217" fill="#061339" opacity=".2" />
      <path d="M-10 206 278 75 334 228" fill="#86caff" opacity=".09" />
      <path
        d={waves[Number(mini)]}
        stroke="#b6e6fc"
        opacity=".35"
        strokeWidth={mini ? 3 : 1}
        fill="none"
      />
    </>
  )
}

function Network({ name }: { name: string }) {
  if (name === 'Mastercard')
    return (
      <g fill="white">
        <circle cx="262" cy="156" r="17" opacity=".74" />
        <circle cx="281" cy="156" r="17" opacity=".58" />
      </g>
    )
  if (name === 'Demo' || name === 'Other') return null
  return (
    <text
      x="297"
      y="168"
      textAnchor="end"
      fontSize={name === 'Visa' ? 23 : 15}
      fontWeight="800"
      fontStyle="italic"
    >
      {name.toUpperCase()}
    </text>
  )
}

export function CardArt({ card, mini = false }: { card: Card; mini?: boolean }) {
  const path = artwork(card.id)
  const [failed, setFailed] = useState<string>()
  if (path && path !== failed) {
    return (
      <span
        className={mini ? 'card-art mini' : 'card-art'}
        aria-hidden="true"
        style={{
          display: 'inline-block',
          width: mini ? 44 : '100%',
          flexShrink: 0,
          aspectRatio: '1.586',
          borderRadius: '5% / 7.93%',
          overflow: 'hidden',
          verticalAlign: 'middle',
        }}
      >
        <img
          alt=""
          src={'/' + path}
          draggable={false}
          onError={() => setFailed(path)}
          style={{
            display: 'block',
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: 'scale(' + artZoom + ')',
          }}
        />
      </span>
    )
  }
  return <Illustration card={card} mini={mini} />
}

function Illustration({ card, mini }: { card: Card; mini: boolean }) {
  const id = useId()
  const colors = finishFor(card)
  const darkInk = colors === platinum || colors === gold || card.id === 'us-amex-green'
  const issuer = card.issuer === 'Custom' ? card.alias : card.issuer.toUpperCase()
  const label =
    card.issuer === 'Custom'
      ? card.name
      : card.name
          .replace(card.issuer + ' ', '')
          .replace(' Rapid Rewards', '')
          .replace(/ (Visa|Mastercard)$/, '')
  // Custom names can include full-width characters. Keep the art clear of
  // the network mark, with the complete accessible name in the enclosing UI.
  const fitName = card.issuer === 'Custom' && label.length > 11
  return (
    <span
      className={mini ? 'card-art mini' : 'card-art'}
      aria-hidden="true"
      style={{
        display: 'inline-block',
        width: mini ? 44 : '100%',
        flexShrink: 0,
        aspectRatio: '320 / 190',
        borderRadius: '5% / 8.42%',
        overflow: 'hidden',
        verticalAlign: 'middle',
      }}
    >
      <svg
        viewBox="0 0 320 190"
        style={{ display: 'block', width: '100%', color: darkInk ? '#172332' : 'white' }}
        fill="currentColor"
        fontFamily="Arial, sans-serif"
        fontWeight="400"
        letterSpacing="0"
      >
        <defs>
          <linearGradient id={id} x2="1" y2="1">
            {colors.map((color, i) => (
              <stop key={i} offset={i / (colors.length - 1)} stopColor={color} />
            ))}
          </linearGradient>
          <linearGradient id={id + '-chip'} x2="1" y2="1">
            <stop stopColor="#a0a9b3" />
            <stop offset=".35" stopColor="#fcfbef" />
            <stop offset=".65" stopColor="#adb5b3" />
            <stop offset="1" stopColor="#e5ede8" />
          </linearGradient>
        </defs>
        <rect width="320" height="190" fill={`url(#${id})`} />
        <Motif card={card} mini={mini} />
        {card.id !== 'us-apple-card' && (
          <>
            <g transform="translate(23 78) scale(1.07)">
              <rect width="34" height="27" rx="5" fill={`url(#${id}-chip)`} />
              {!mini && (
                <path
                  d="M0 7h9l4-7m8 0 4 7h9M0 20h9l4 7m8 0 4-7h9M9 7h16v13H9zM0 13.5h9m16 0h9"
                  fill="none"
                  stroke="#536264"
                  strokeWidth=".85"
                />
              )}
            </g>
            {!mini && (
              <>
                <text x="22" y="36" fontSize={issuer.length > 10 ? 12 : 18} fontWeight="700">
                  {issuer}
                </text>
                {card.issuer === 'Chase' && (
                  <path d="M98 26 103 21H110L115 26V33L110 38H103L98 33ZM103 26V33H110V26Z" />
                )}
                <text
                  x="22"
                  y="166"
                  fontSize={label.length > 20 ? 13 : 17}
                  letterSpacing="-.4"
                  textLength={fitName ? 185 : undefined}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {fitName && label.length > 22 ? Array.from(label).slice(0, 21).join('') + '…' : label}
                </text>
              </>
            )}
          </>
        )}
        <Network name={card.network} />
        <rect
          x=".5"
          y=".5"
          width="319"
          height="189"
          rx="16"
          fill="none"
          stroke="#e9f1ff"
          opacity=".45"
        />
      </svg>
    </span>
  )
}
