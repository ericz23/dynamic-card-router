import { cards } from '@router/catalog'
import { rank } from '@router/router'
import { catalogFor, resolvePurchase, type Info, type Profile, type TabState } from './state'

export function quote(profile: Profile, tab?: TabState): Info {
  if (!tab) return { profile }
  const actual = resolvePurchase(tab, profile)
  const result = rank({
    cards: catalogFor(profile, cards),
    wallet: profile.wallet,
    preferences: profile.prefs,
    purchase: actual,
    asOf: new Date().toISOString(),
  })
  return { profile, tab, actual, result }
}
