import { cards } from '@router/catalog'
import { AccountSchema } from '@router/contracts'
import { z } from 'zod'
import { updateCustom } from './custom'
import type { Profile } from './state'

const accountId = AccountSchema.shape.id
const removedAccount = z.strictObject({
  account: AccountSchema,
  index: z.int().min(0).max(59),
  stamps: z.record(z.string().min(1).max(255), z.string()).optional(),
})
export const WalletActionSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('add'),
    accountId,
    cardId: AccountSchema.shape.cardId,
    another: z.boolean(),
  }),
  z.strictObject({ kind: z.literal('move'), accountId, targetId: accountId }),
  z.strictObject({ kind: z.literal('remove'), accountId }),
  z.strictObject({ kind: z.literal('restore'), entry: removedAccount }),
])
export type RemovedAccount = z.infer<typeof removedAccount>
export type WalletAction = z.infer<typeof WalletActionSchema>

// Resolve account IDs against the latest profile. Two rows can share a product.
export function applyWalletAction(
  profile: Profile,
  action: WalletAction,
): { profile: Profile; removed?: RemovedAccount } {
  const wallet = [...profile.wallet]
  if (action.kind === 'add') {
    const card = cards.find((c) => c.id === action.cardId)
    if (!card) throw Error('Unknown catalog card.')
    // The worker may already have processed an Add from another tab or a rapid click.
    const owned = wallet.some((a) => a.cardId === card.id)
    if ((owned && !action.another) || wallet.some((a) => a.id === action.accountId)) return { profile }
    if (wallet.length >= 60) throw Error('Wallet full.')
    let alias: string | undefined
    if (owned) {
      const catalog = [...cards, ...(profile.custom ?? [])]
      const taken = new Set(wallet.map((a) =>
        (a.alias ?? catalog.find((c) => c.id === a.cardId)?.alias)?.toUpperCase(),
      ))
      // Removing one account can leave a gap in the numbered badges.
      for (let n = 2; !alias; n++) {
        const badge = card.alias.slice(0, 4 - String(n).length) + n
        if (!taken.has(badge.toUpperCase())) alias = badge
      }
    }
    wallet.push({ id: action.accountId, cardId: card.id, alias })
    return { profile: { ...profile, wallet } }
  }
  if (action.kind === 'restore') {
    const { account, index, stamps } = action.entry
    if (wallet.length >= 60) throw Error('Wallet full.')
    if (account.cardId.startsWith('custom-') || wallet.some((a) => a.id === account.id))
      throw Error('Cannot restore this card.')
    // Only restore the removed row. Keep intervening edits, additions and settings.
    wallet.splice(index, 0, account)
    return {
      profile: {
        ...profile,
        wallet,
        stamps: stamps ? { ...profile.stamps, [account.id]: stamps } : profile.stamps,
      },
    }
  }

  const index = wallet.findIndex((a) => a.id === action.accountId)
  if (index < 0) throw Error('Card no longer in wallet.')
  const account = wallet[index]
  if (action.kind === 'move') {
    // The original target position inserts before on upward moves and after on downward moves.
    const target = wallet.findIndex((a) => a.id === action.targetId)
    if (target < 0) throw Error('Destination no longer in wallet.')
    wallet.splice(index, 1)
    wallet.splice(target, 0, account)
    return { profile: { ...profile, wallet } }
  }

  const custom = profile.custom?.find((card) => card.id === account.cardId)
  if (custom) return { profile: { ...profile, ...updateCustom(profile, custom) } }

  wallet.splice(index, 1)
  const stamps = { ...profile.stamps }
  delete stamps[account.id]
  return {
    profile: { ...profile, wallet, stamps },
    removed: { account, index, stamps: profile.stamps[account.id] },
  }
}
