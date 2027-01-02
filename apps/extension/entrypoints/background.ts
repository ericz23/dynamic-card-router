import { defineBackground } from 'wxt/utils/define-background'
import { cards } from '@router/catalog'
import { PurchaseSchema } from '@router/contracts'
import { quote } from '../lib/scoring'
import { suggestion, breakdown } from '../lib/suggestion'
import { thumbnail } from '../lib/thumbnail'
import { signOut } from '../lib/account'
import { applySettings } from '../lib/settings'
import { applyWalletAction, WalletActionSchema } from '../lib/wallet'
import {
  currentProfile,
  emptyProfile,
  isMarketplace,
  isMerchantHost,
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
function canShow(profile: Profile, tab: TabState) {
  return tab.checkout && !tab.dismissed && profile.overlays && !profile.muted.includes(tab.key)
}
async function render(tabId: number, info: Info, notify = false) {
  const display = suggestion(info, theme)
  const { tab, profile } = info
  const visible = tab && canShow(profile, tab) ? display : undefined
  if (visible && info.result?.winner) visible.pixels = await thumbnail(info.result.winner.cardId)
  try {
    await Promise.all([
      chrome.action.setBadgeText({ tabId, text: display?.alias ?? '' }),
      chrome.action.setBadgeBackgroundColor({ tabId, color: display?.warning ? '#94530d' : '#126354' }),
      chrome.action.setTitle({
        tabId,
        title: display
          ? `Topdeck · ${tab?.name} · ${display.title} · ${display.rate} est.${display.warning ? ' · ' + display.warning : ''}`
          : 'Topdeck',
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
  // The simulator needs the saved wallet only. Keep tab state and edits out of its API.
  if (sender.url === chrome.runtime.getURL('simulator.html')) {
    return msg.type === 'get' && msg.tabId === undefined
      ? { ok: true, info: { profile } }
      : { ok: false }
  }
  if (trusted) {
    const id = typeof msg.tabId === 'number' ? msg.tabId : undefined
    const tab = id === undefined ? undefined : await readTab(id)
    if (msg.type === 'get') return { ok: true, info: quote(profile, tab) }
    // Apply row actions inside the worker's write queue so a stale wallet tab
    // cannot undo another tab's edits when adding, reordering or restoring an account.
    const action = msg.type === 'walletAction'
      ? applyWalletAction(profile, WalletActionSchema.parse(msg.action))
      : undefined
    if (action || msg.type === 'save' || msg.type === 'reset' || msg.type === 'saveSettings') {
      const next = msg.type === 'reset'
        ? emptyProfile()
        : ProfileSchema.parse(
            msg.type === 'saveSettings' ? applySettings(profile, msg.patch) : action?.profile ?? msg.profile,
          )
      if (msg.type === 'reset') {
        await signOut(true)
        await chrome.storage.local.remove(['theme', 'atlasColumns'])
        theme = 'dark'
      }
      // Initialize new accounts' reward periods before persisting. Reads and Undo
      // must see exactly the profile that the caller received after adding a card.
      const current = currentProfile(next, cards)
      await chrome.storage.local.set({ profile: current })
      cached = current
      await refreshTabs(current)
      if (msg.type === 'reset') await chrome.storage.session.clear()
      const info = quote(current, tab)
      if (action?.removed) info.removed = action.removed
      return { ok: true, info }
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
  if (msg.type === 'details') {
    if (!prev || prev.doc !== sender.documentId || !canShow(profile, prev)) return { ok: false }
    const info = quote(profile, prev)
    const current = suggestion(info, theme)
    if (!current || current.title !== msg.title || current.reward !== msg.reward)
      return { ok: false }
    return { ok: true, details: breakdown(info) }
  }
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
