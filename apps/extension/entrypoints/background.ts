import { defineBackground } from 'wxt/utils/define-background'
import { cards } from '@router/catalog'
import { PurchaseSchema } from '@router/contracts'
import { quote } from '../lib/scoring'
import {
  catalogFor,
  currentProfile,
  emptyProfile,
  isMarketplace,
  isMerchantHost,
  pct,
  ProfileSchema,
  themeFor,
  type Theme,
  type Info,
  type Profile,
  type Reply,
  type TabState,
} from '../lib/state'
import { observeCheckout } from '../lib/checkout'
import { resolveObservation } from '../lib/overture'

const edits = PurchaseSchema.pick({
  category: true,
  amountCents: true,
  country: true,
  method: true,
  prepaid: true,
  online: true,
}).partial()
const lifetime = 15 * 60_000
const keyFor = (tabId: number) => 'tab:' + tabId
let cached: Profile | undefined
let theme: Theme = 'dark'

async function loadProfile() {
  if (!cached) {
    const saved = await chrome.storage.local.get(['profile', 'theme'])
    cached = ProfileSchema.parse(saved.profile ?? emptyProfile())
    theme = themeFor(saved.theme)
  }
  return currentProfile(cached, cards)
}
async function readTab(tabId: number): Promise<TabState | undefined> {
  const key = keyFor(tabId)
  const tab = (await chrome.storage.session.get(key))[key] as TabState | undefined
  if (tab && Date.now() - tab.updated < lifetime) return tab
}
async function storeTab(id: number, tab?: TabState) {
  if (tab) await chrome.storage.session.set({ [keyFor(id)]: tab })
  else await chrome.storage.session.remove(keyFor(id))
}
function view(info: Info) {
  const q = info.result?.winner
  const c = catalogFor(info.profile, cards).find((c) => c.id === q?.cardId)
  if (!q || !c) return
  const account = info.profile.wallet.find((a) => a.id === q.accountId)
  const alias = (account?.alias || c.alias).slice(0, 4)
  const warning =
    (info.tab?.amountInvalidated ? 'Order total changed. Review your estimate.' : undefined) ||
    (info.tab?.review && info.actual?.confidence === 'unknown'
      ? 'Category bonuses off. Confirm the category in the popup.'
      : undefined) ||
    // Cross-card comparisons can name other accounts. Keep those inside the popup.
    (info.result?.warnings.length ? 'Check the popup for details about this estimate.' : undefined) ||
    q.warnings[0] ||
    (info.actual?.confidence !== 'high' ? 'Estimated category. Check the popup.' : undefined)
  return { theme, alias, netPct: q.netPct, value: q.netCents, warning, reason: q.reasons[0] }
}
async function render(tabId: number, info: Info, notify = false) {
  const display = view(info)
  const { tab, profile } = info
  const visible =
    tab?.checkout && !tab.dismissed && profile.overlays && !profile.muted.includes(tab.key)
      ? display
      : undefined
  try {
    await Promise.all([
      chrome.action.setBadgeText({ tabId, text: display?.alias ?? '' }),
      chrome.action.setBadgeBackgroundColor({ tabId, color: display?.warning ? '#94530d' : '#126354' }),
      chrome.action.setTitle({
        tabId,
        title: display
          ? `${tab?.name} · ${display.alias} · ${pct(display.netPct)} est.${display.warning ? ' · ' + display.warning : ''}`
          : 'Card Router',
      }),
    ])
    if (notify && tab)
      await chrome.tabs.sendMessage(tabId, { type: 'render', display: visible }, { documentId: tab.doc })
  } catch {
    /* Tab closed or navigated while the worker was preparing the result. */
  }
  return visible
}
async function refreshTabs(profile: Profile) {
  const tabs = await chrome.storage.session.get(null)
  await Promise.all(
    Object.keys(tabs)
      .filter((k) => k.startsWith('tab:'))
      .map(async (key) => {
        const id = Number(key.slice(4))
        const tab = await readTab(id)
        if (!tab) await storeTab(id)
        await render(id, quote(profile, tab), true)
      }),
  )
}

async function handle(raw: unknown, sender: chrome.runtime.MessageSender): Promise<Reply> {
  if (sender.id !== chrome.runtime.id || !sender.url || !raw || typeof raw !== 'object')
    return { ok: false }
  const msg = raw as Record<string, unknown>
  const trusted = ['options.html', 'popup.html'].some((p) => sender.url === chrome.runtime.getURL(p))
  const profile = await loadProfile()
  if (trusted) {
    const id = typeof msg.tabId === 'number' ? msg.tabId : undefined
    const tab = id === undefined ? undefined : await readTab(id)
    if (msg.type === 'get') return { ok: true, info: quote(profile, tab) }
    if (msg.type === 'save' || msg.type === 'reset') {
      const next = msg.type === 'reset' ? emptyProfile() : ProfileSchema.parse(msg.profile)
      if (msg.type === 'reset') {
        await chrome.storage.local.remove('theme')
        theme = 'dark'
      }
      await chrome.storage.local.set({ profile: next })
      cached = next
      const current = currentProfile(next, cards)
      await refreshTabs(current)
      if (msg.type === 'reset') await chrome.storage.session.clear()
      return { ok: true, info: quote(current, tab) }
    }
    if (msg.type === 'edit' && id !== undefined && tab && msg.doc === tab.doc && msg.key === tab.key) {
      tab.edits = edits.parse(msg.edits)
      delete tab.amountInvalidated
      await storeTab(id, tab)
      const info = quote(profile, tab)
      await render(id, info, true)
      return { ok: true, info }
    }
    return { ok: false, error: 'Page changed. Close and reopen the popup.' }
  }
  const id = sender.tab?.id
  if (id === undefined || sender.frameId !== 0 || !sender.documentId || sender.tab?.incognito)
    return { ok: false }
  const url = new URL(sender.url)
  if (!['http:', 'https:'].includes(url.protocol) || !isMerchantHost(url.hostname)) return { ok: false }
  const prev = await readTab(id)
  if (msg.type === 'dismiss' && prev?.doc === sender.documentId) {
    await storeTab(id, { ...prev, dismissed: true })
    return { ok: true }
  }
  if (msg.type !== 'observe') return { ok: false }
  const seen = resolveObservation(msg.value, sender.url)
  if (!seen) {
    await storeTab(id)
    await render(id, { profile })
    return { ok: true }
  }
  // A marketplace can navigate to another seller in the same document.
  // Invalidate temporary edits on that transition without storing the URL.
  const newSeller = isMarketplace(seen.review) && msg.routeChanged === true
  const tab = observeCheckout(seen, url.hostname, sender.documentId, newSeller ? undefined : prev)
  await storeTab(id, tab)
  return { ok: true, display: await render(id, quote(profile, tab)) }
}

export default defineBackground(() => {
  // One writer keeps closely spaced checkout observations and edits in order.
  let queue: Promise<unknown> = chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    queue = queue
      .then(() => handle(message, sender))
      .then(reply)
      .catch(() => reply({ ok: false, error: 'Could not apply those details.' }))
    return true
  })
  chrome.storage.local.onChanged.addListener((changes) => {
    if (!changes.theme) return
    queue = queue
      .then(async () => {
        const profile = await loadProfile()
        theme = themeFor(changes.theme.newValue)
        await refreshTabs(profile)
      })
      .catch(() => undefined)
  })
  chrome.tabs.onRemoved.addListener((id) => {
    queue = queue.then(() => storeTab(id)).catch(() => undefined)
  })
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void chrome.runtime.openOptionsPage()
  })
})
