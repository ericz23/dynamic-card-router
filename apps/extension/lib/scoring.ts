import { cards } from '@router/catalog'
import { onlinePayment, type Card, type Purchase } from '@router/contracts'
import { merchantCoverage } from '@router/merchants'
import { rank } from '@router/router'
import { catalogFor, resolvePurchase, type Info, type Profile, type TabState } from './state'

// Translate legacy custom rates only for equivalent defaults on the same
// curated service. Never rewrite saved cards or supersede a more specific rate.
export function cardsForPurchase(catalog: Card[], purchase: Purchase): Card[] {
  if (!catalog.some((card) => card.issuer === 'Custom')) return catalog
  const row = merchantCoverage.find((m) => m.id === purchase.merchant)
  const old = row?.previousCategory
  const category = purchase.category
  if (row?.category !== category || !old || old === category) return catalog
  const onlineOnly = old === 'online-retail' || old === 'online-grocery'
  if (onlineOnly && !onlinePayment(purchase)) return catalog
  if (
    !(
      old === 'online-retail' &&
      ['retail', 'furniture', 'department-store', 'home-improvement'].includes(category)
    ) &&
    !(old === 'online-grocery' && category === 'grocery') &&
    !(old === 'travel' && ['travel-agency', 'vacation-rental', 'cruise'].includes(category))
  )
    return catalog
  return catalog.map((card) => {
    if (card.issuer !== 'Custom' || card.rules.some((r) => r.id === category)) return card
    return {
      ...card,
      rules: card.rules.map((r) =>
        r.id === old ? { ...r, categories: [category], ...(onlineOnly && { online: true }) } : r,
      ),
    }
  })
}

export function quote(profile: Profile, tab?: TabState): Info {
  if (!tab) return { profile }
  const actual = resolvePurchase(tab, profile)
  const result = rank({
    cards: cardsForPurchase(catalogFor(profile, cards), actual),
    wallet: profile.wallet,
    preferences: profile.prefs,
    purchase: actual,
    asOf: new Date().toISOString(),
  })
  return { profile, tab, actual, result }
}
