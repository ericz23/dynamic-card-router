import { defineBackground } from 'wxt/utils/define-background'
import { cards } from '@router/catalog'
import { CategorySchema, PurchaseSchema } from '@router/contracts'
import { z } from 'zod'
import { quote } from '../lib/scoring'
import {
  currentProfile,
  emptyProfile,
  isMerchantHost,
  pct,
  ProfileSchema,
  type Info,
  type Profile,
  type Reply,
  type TabState,
} from '../lib/state'

const observation = z.strictObject({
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
  currency: PurchaseSchema.shape.currency,
})
const edits = PurchaseSchema.pick({
  category: true,
  amountCents: true,
  country: true,
  method: true,
}).partial()
const lifetime = 15 * 60_000
const keyFor = (tabId: number) => 'tab:' + tabId
let cached: Profile | undefined

async function loadProfile() {
  if (!cached) {
    const saved = (await chrome.storage.local.get('profile')).profile
    cached = ProfileSchema.parse(saved ?? emptyProfile())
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
  const c = cards.find((c) => c.id === q?.cardId)
  if (!q || !c) return
  const account = info.profile.wallet.find((a) => a.id === q.accountId)
  const alias = (account?.alias || c.alias).slice(0, 4)
  const warning =
    info.result?.warnings[0] ||
    q.warnings[0] ||
    (info.actual?.confidence !== 'high' ? 'Estimated category. Check the popup.' : undefined)
  return { alias, netPct: q.netPct, value: q.netCents, warning, reason: q.reasons[0] }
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
      await chrome.storage.local.set({ profile: next })
      cached = next
      const current = currentProfile(next, cards)
      await refreshTabs(current)
      if (msg.type === 'reset') await chrome.storage.session.clear()
      return { ok: true, info: quote(current, tab) }
    }
    if (msg.type === 'edit' && id !== undefined && tab && msg.doc === tab.doc && msg.key === tab.key) {
      tab.edits = edits.parse(msg.edits)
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
  if (msg.value === null) {
    await storeTab(id)
    await render(id, { profile })
    return { ok: true }
  }
  const seen = observation.parse(msg.value)
  const host = url.hostname
  const carried =
    seen.hosted && prev && (prev.checkout || prev.hosted) && prev.purchase.merchant !== 'unknown'
      ? prev
      : undefined
  const key = carried?.key ?? (seen.merchant.id === 'unknown' ? host : seen.merchant.id)
  const same = prev?.key === key && (prev.checkout === seen.checkout || !!carried)
  const merchant = seen.merchant
  const purchase = PurchaseSchema.parse({
    merchant: carried?.purchase.merchant ?? merchant.id,
    category: carried?.purchase.category ?? merchant.category,
    portal: carried?.purchase.portal ?? merchant.portal,
    confidence: carried ? 'likely' : merchant.confidence,
    country: carried?.purchase.country ?? merchant.country,
    method: seen.hosted ? (host.endsWith('paypal.com') ? 'paypal' : 'unknown') : 'direct',
    amountCents: seen.amountCents,
    currency: seen.currency,
  })
  const saved = same ? { ...prev.edits } : {}
  if (
    prev?.purchase.amountCents !== purchase.amountCents ||
    prev?.purchase.currency !== purchase.currency
  )
    delete saved.amountCents
  if (carried && prev?.host !== host) delete saved.method
  const tab: TabState = {
    doc: sender.documentId,
    host,
    key,
    name: carried?.name ?? merchant.name,
    checkout: seen.checkout,
    hosted: seen.hosted,
    purchase,
    edits: saved,
    dismissed: same && prev.dismissed,
    updated: Date.now(),
  }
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
  chrome.tabs.onRemoved.addListener((id) => {
    queue = queue.then(() => storeTab(id)).catch(() => undefined)
  })
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void chrome.runtime.openOptionsPage()
  })
})
