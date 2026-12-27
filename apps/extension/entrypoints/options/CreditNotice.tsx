import { ArrowRight, CalendarClock } from 'lucide-react'
import { creditDate, creditSnapshot } from '../../lib/credits'
import { dollars } from '../../lib/state'

export const creditAmount = (cents: number) => dollars(cents).replace(/\.00$/, '')

export function CreditNotice({ step, wallet = false, open }: {
  step: number
  wallet?: boolean
  open: () => void
}) {
  const next = creditSnapshot(step).groups[0]
  if (!next || (wallet && next.days > 7)) return null
  return (
    <button className="credit-notice row spread" onClick={open}>
      <span className="row">
        <CalendarClock size={19} aria-hidden />
        <span>
          {wallet && <span className="credit-sample">Demo · </span>}
          <strong>{creditAmount(next.total)} in unused credits</strong> · Use by {creditDate(next.by, true)}
        </span>
      </span>
      <span className="row">{wallet ? 'View demo credits' : 'View credits'} <ArrowRight size={16} aria-hidden /></span>
    </button>
  )
}
