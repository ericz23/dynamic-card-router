import { cards } from '@router/catalog'
import { onlinePayment, type Purchase } from '@router/contracts'
import { merchantCoverage } from '@router/merchants'
import { rank } from '@router/router'
import { catalogFor, resolvePurchase, type Info, type Profile, type TabState } from './state'

// A saved custom card may still use the combined merchant/channel labels.
// Only translate equivalent defaults at online checkout. A specific new rate,
// a different service or an explicit correction always takes precedence.
function checkoutCards(profile: Profile, purchase: Purchase) {
  if (!profile.custom?.length || !onlinePayment(purchase)) return catalogFor(profile, cards)
  const row = merchantCoverage.find((m) => m.id === purchase.merchant)
  const old = row?.previousCategory
  const category = purchase.category
  if (
    row?.category !== category ||
    !(
      (old === 'online-retail' && (category === 'retail' || category === 'furniture')) ||
      (old === 'online-grocery' && category === 'grocery')
    )
  )
    return catalogFor(profile, cards)
  const custom = profile.custom.map((card) => {
    if (card.rules.some((r) => r.id === category)) return card
    return {
      ...card,
      rules: card.rules.map((r) => (r.id === old ? { ...r, categories: [category], online: true } : r)),
    }
  })
  return [...cards, ...custom]
}

export function quote(profile: Profile, tab?: TabState): Info {
  if (!tab) return { profile }
  const actual = resolvePurchase(tab, profile)
  const result = rank({
    cards: checkoutCards(profile, actual),
    wallet: profile.wallet,
    preferences: profile.prefs,
    purchase: actual,
    asOf: new Date().toISOString(),
  })
  return { profile, tab, actual, result }
}
