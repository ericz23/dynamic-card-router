import { CategorySchema, PurchaseSchema } from '@router/contracts'
import { z } from 'zod'
import type { TabState } from './state'

export const observation = z.strictObject({
  merchant: z.strictObject({
    id: z.string().regex(/^[a-z0-9-]{1,50}$/),
    name: z.string().min(1).max(80),
    category: CategorySchema,
    confidence: PurchaseSchema.shape.confidence,
    portal: z.string().max(64).optional(),
    country: PurchaseSchema.shape.country,
  }),
  checkout: z.boolean(),
  hosted: z.boolean().optional(),
  amountCents: PurchaseSchema.shape.amountCents,
  foreignMinor: PurchaseSchema.shape.amountCents,
  currency: PurchaseSchema.shape.currency,
})

// The worker selects the previous state by tab and expires it after 15 min.
// Never carry totals into a new document, even at the same payment provider.
export function observeCheckout(
  seen: z.infer<typeof observation> & Pick<TabState, 'review'>,
  host: string,
  doc: string,
  prev?: TabState,
): TabState {
  const merchant = seen.merchant
  const continuing = prev?.doc === doc && prev.host === host
  const carried =
    seen.hosted &&
    prev &&
    (prev.hosted ? continuing : prev.checkout) &&
    prev.purchase.merchant !== 'unknown'
      ? prev
      : undefined
  // Imported estimates keep the pre-import hostname key. This preserves
  // corrections and mutes and keeps different imported merchants separate.
  const byHost = merchant.id === 'unknown' || merchant.id === 'overture'
  const key = carried?.key ?? (byHost ? host : merchant.id)
  const same = prev?.key === key && ((continuing && prev.checkout === seen.checkout) || !!carried)
  const purchase = PurchaseSchema.parse({
    merchant: carried?.purchase.merchant ?? merchant.id,
    category: carried?.purchase.category ?? merchant.category,
    portal: carried?.purchase.portal ?? merchant.portal,
    // A payment provider cannot supply a missing merchant classification.
    confidence: carried
      ? carried.purchase.confidence === 'unknown'
        ? 'unknown'
        : 'likely'
      : merchant.confidence,
    country: carried?.purchase.country ?? merchant.country,
    online: seen.checkout || undefined,
    method: seen.hosted
      ? host === 'paypal.com' || host.endsWith('.paypal.com')
        ? 'paypal'
        : 'unknown'
      : 'direct',
    amountCents: seen.amountCents,
    currency: seen.currency,
  })
  const edits = same ? { ...prev.edits } : {}
  // In-page navigation between services can keep the same merchant and total.
  if (
    same &&
    prev.purchase.category !== purchase.category &&
    (seen.review?.kind === 'mixed' ||
      seen.review?.kind === 'marketplace' ||
      merchant.id === 'costco-travel')
  )
    delete edits.category
  const changed =
    !continuing ||
    prev.purchase.amountCents !== purchase.amountCents ||
    prev.purchase.currency !== purchase.currency ||
    prev.foreignMinor !== seen.foreignMinor
  const amountInvalidated = !!(
    same &&
    (prev.amountInvalidated || (changed && edits.amountCents != null))
  )
  if (changed) delete edits.amountCents
  if (!continuing) {
    delete edits.online
    delete edits.method
  }
  if (
    !continuing ||
    prev.purchase.category !== purchase.category ||
    prev.purchase.portal !== purchase.portal
  ) {
    delete edits.prepaid
  }
  return {
    doc,
    host,
    key,
    name: carried?.name ?? merchant.name,
    review: carried?.review ?? seen.review,
    checkout: seen.checkout,
    hosted: seen.hosted,
    foreignMinor: seen.foreignMinor,
    amountInvalidated,
    purchase,
    edits,
    dismissed: !!(same && prev.dismissed),
    updated: Date.now(),
  }
}
