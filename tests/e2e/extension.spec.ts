import { fileURLToPath } from 'node:url'
import type { TabState } from '../../apps/extension/lib/state'
import {
  chromium,
  expect,
  test as base,
  type BrowserContext,
  type Page,
  type Worker,
} from '@playwright/test'

const extensionDir = fileURLToPath(new URL('../../apps/extension/.output/chrome-mv3', import.meta.url))
const checkout = 'https://www.amazon.com/checkout'
const nike = 'https://www.nike.com/checkout'
const signIn = 'https://www.nike.com/login'
const delta = 'https://www.delta.com/checkout'
const chaseTravel = 'https://www.chasetravel.com/checkout'
const expedia = 'https://www.expedia.com/checkout'
const mockUrls = new Set([checkout, nike, signIn, delta, chaseTravel, expedia])
const marker = 'ROUTER_TEST_NEVER_STORE'
const merchantPage = `<!doctype html><html lang="en"><body>
  <h1>Checkout</h1>
  <section>
    <h2>Order summary</h2>
    <p>Order total <strong>$120.00</strong></p>
    <label>Payment field<input autocomplete="cc-number" value="${marker}"></label>
    <button type="button">Place order</button>
  </section>
</body></html>`

type Extension = { context: BrowserContext; worker: Worker; origin: string }

const test = base.extend<{ extension: Extension }>({
  extension: async ({ browserName }, use) => {
    expect(browserName).toBe('chromium')
    // Ephemeral profile. No system browser or existing user wallet is involved.
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      headless: true,
      args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
    })
    try {
      // Use fabricated merchant documents. Fail closed for every
      // other HTTP(S) request, including images and form submissions.
      await context.route(/^https?:\/\//, (route) => {
        const req = route.request()
        return mockUrls.has(req.url()) && req.isNavigationRequest() && req.method() === 'GET'
          ? route.fulfill({ contentType: 'text/html', body: merchantPage })
          : route.abort()
      })
      const isExtension = (worker: Worker) => worker.url().startsWith('chrome-extension://')
      const worker =
        context.serviceWorkers().find(isExtension) ??
        (await context.waitForEvent('serviceworker', { predicate: isExtension, timeout: 12_000 }))
      const id = new URL(worker.url()).hostname
      await use({ context, worker, origin: `chrome-extension://${id}` })
    } finally {
      await context.close()
    }
  },
})

test('unpacked MV3 worker loads and reports local model readiness without downloading it', async ({
  extension,
}, info) => {
  const report = await extension.worker.evaluate(async () => {
    type LocalAPI = { availability(): Promise<string> }
    const model = (globalThis as typeof globalThis & { LanguageModel?: LocalAPI }).LanguageModel
    const manifest = chrome.runtime.getManifest()
    return {
      name: manifest.name,
      manifestVersion: manifest.manifest_version,
      browser: navigator.userAgent,
      platform: navigator.platform,
      model: model?.availability ? await model.availability() : 'unsupported',
    }
  })
  console.log('Chromium extension runtime', JSON.stringify(report))
  expect(report.name).toBe('Dynamic Card Router')
  expect(report.manifestVersion).toBe(3)
  expect(['unsupported', 'unavailable', 'downloadable', 'downloading', 'available']).toContain(
    report.model,
  )
  await info.attach('runtime.json', {
    body: JSON.stringify(report, null, 2),
    contentType: 'application/json',
  })
})

test('offline demo switches among three winners and respects a dismissed cap recommendation', async ({
  extension,
}) => {
  const { context, origin } = extension
  // Chrome may reuse a newly created tab for the installation welcome page.
  // Wait for onboarding, then use the same offline demo link as a new user.
  const wallet = () => context.pages().find((p) => p.url() === origin + '/options.html')
  await expect.poll(() => Boolean(wallet()), { timeout: 12_000 }).toBe(true)
  const page = wallet()!
  const demoLink = page.getByRole('link', { name: 'Try the demo' })
  await expect(demoLink).toBeVisible()
  await context.setOffline(true)
  await demoLink.click()
  await expect(page).toHaveURL(origin + '/demo.html')
  const winner = page.getByTestId('winner')
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true })
  await expect(page.getByLabel('Order total (USD)')).toHaveValue('100')
  for (const [mode, card] of [
    ['Cash equivalent', 'Atlas'],
    ['Guaranteed cashback', 'Plain'],
    ['Preferred currency', 'Harbor'],
  ]) {
    await button(mode).click()
    await expect(winner).toHaveText(card)
  }

  await button(/^02\s+Spending cap$/).click()
  await expect(page.getByLabel('Order total (USD)')).toHaveValue('120')
  await expect(winner).toHaveText('Flex')
  await button('$300').click()
  await expect(winner).toHaveText('Flat')
  await button('Dismiss suggestion').click()
  await button('$120').click()
  await expect(winner).toHaveText('Flex')
  await expect(button('Dismiss suggestion')).toHaveCount(0)
  await expect(button('Show suggestion')).toBeVisible()
})

test('mock checkout shows one recommendation, sets the badge and never saves field data', async ({
  extension,
}) => {
  const { context, worker, origin } = extension
  const profile = {
    version: 1,
    wallet: [{ id: 'p', cardId: 'us-chase-amazon-prime', member: true }],
    prefs: { mode: 'value' },
    stamps: {},
    overrides: {},
    overlays: true,
    muted: [],
  }
  await worker.evaluate((p) => chrome.storage.local.set({ profile: p }), profile)

  // Installation opens options, which may already have read the empty wallet.
  // Keep its worker cache in sync through the normal trusted message channel.
  const options = await context.newPage()
  await options.goto(origin + '/options.html')
  const saved = await options.evaluate(
    (p) => chrome.runtime.sendMessage({ type: 'save', profile: p }),
    profile,
  )
  expect(saved.ok).toBe(true)
  await options.close()

  const page = await context.newPage()
  await page.goto(checkout)
  await expect(page.getByLabel('Payment field')).toHaveValue(marker)
  const overlay = page.locator('[data-card-router]')
  await expect(overlay).toHaveCount(1)
  await expect(overlay).toBeVisible()

  const snapshot = await worker.evaluate(async () => {
    const session = (await chrome.storage.session.get(null)) as Record<string, TabState>
    const key = Object.keys(session).find(
      (k) => k.startsWith('tab:') && session[k].host === 'www.amazon.com',
    )
    if (!key) throw new Error('No merchant observation')
    const tabId = Number(key.slice(4))
    return {
      tabId,
      session,
      local: await chrome.storage.local.get(null),
      badge: await chrome.action.getBadgeText({ tabId }),
    }
  })
  expect(snapshot.badge).toBe('PRME')
  expect(JSON.stringify(snapshot)).not.toContain(marker)
  const key = 'tab:' + snapshot.tabId
  expect(snapshot.session[key].purchase).toMatchObject({ merchant: 'amazon', amountCents: 12000 })
  await page.locator('section strong').evaluate((node) => {
    node.textContent = '$300.00'
  })
  await expect
    .poll(() =>
      worker.evaluate(async (k) => {
        const state = (await chrome.storage.session.get(k)) as Record<string, TabState>
        return state[k]?.purchase.amountCents
      }, key),
    )
    .toBe(30000)
  await expect(overlay).toHaveCount(1)
})

async function setupWallet({ context, origin }: Extension, names: string[]) {
  const options = () => context.pages().find((p) => p.url() === origin + '/options.html')
  await expect.poll(() => Boolean(options()), { timeout: 12000 }).toBe(true)
  const page = options()!
  const saved = () => expect(page.getByRole('status')).toHaveText('Saved locally')
  for (const name of names) {
    await page.getByRole('button', { name: 'Add ' + name, exact: true }).click()
    await saved()
  }
  if (names.includes('Prime Visa')) {
    await page.locator('details.account summary').filter({ hasText: 'Prime Visa' }).click()
    await page.getByLabel('Eligible Prime membership').check()
    await saved()
  }
  await page.reload()
  await expect(page.locator('details.account')).toHaveCount(names.length)
  return page
}

// Keep the merchant active while loading the extension's own popup document.
// A foreground tab would make chrome.tabs.query select the popup itself.
async function popupFor({ context, worker, origin }: Extension, merchant: Page) {
  await merchant.bringToFront()
  const url = origin + '/popup.html'
  const created = context.waitForEvent('page')
  await worker.evaluate(async (url) => {
    await chrome.tabs.create({ active: false, url })
  }, url)
  const page = await created
  await expect(page).toHaveURL(url)
  await expect(page.getByTestId('winner')).toBeVisible()
  return page
}

function badgeFor(worker: Worker, host: string) {
  return worker.evaluate(async (host) => {
    const store = await chrome.storage.session.get(null)
    const key = Object.keys(store).find(
      (k) => k.startsWith('tab:') && (store[k] as TabState).host === host,
    )
    if (!key) return undefined
    const tabId = Number(key.slice(4))
    return { tabId, text: await chrome.action.getBadgeText({ tabId }) }
  }, host)
}

test('Chrome enables Card Router and the saved wallet drives the popup across tabs', async ({
  extension,
}, info) => {
  const { context, worker } = extension
  const wallet = await setupWallet(extension, ['Prime Visa', 'Active Cash', 'Apple Card'])
  const self = await worker.evaluate(async () => {
    const { enabled, name, version } = await chrome.management.getSelf()
    return { enabled, name, version, popup: chrome.runtime.getManifest().action?.default_popup }
  })
  expect(self).toMatchObject({ enabled: true, name: 'Dynamic Card Router', popup: 'popup.html' })
  console.log('QA enabled', self)
  await wallet.locator('details.account summary').filter({ hasText: 'Prime Visa' }).click()
  await expect(wallet.getByLabel('Eligible Prime membership')).toBeChecked()
  await wallet.screenshot({ path: info.outputPath('synthetic', 'wallet.png'), fullPage: true })

  const amazon = await context.newPage()
  await amazon.goto(checkout)
  const suggestion = amazon.locator('[data-card-router]')
  await expect(suggestion).toBeVisible()
  const amazonBadge = () => badgeFor(worker, 'www.amazon.com')
  await expect.poll(amazonBadge).toMatchObject({ text: 'PRME' })
  const popup = await popupFor(extension, amazon)
  await expect(popup.getByTestId('winner')).toHaveText('Prime Visa')
  await expect(popup.locator('.reward strong')).toHaveText('$6.00')
  await expect(popup.getByRole('button', { name: /Active Cash/ })).toContainText('$2.40')
  await popup.locator('.popup').screenshot({ path: info.outputPath('synthetic', 'amazon-popup.png') })
  console.log('QA Amazon fixture • $120 total • Prime Visa $6.00 • Active Cash $2.40 • PRME')
  await popup.getByLabel('Total in USD').fill('300')
  await popup.getByLabel('Total in USD').press('Enter')
  await expect(popup.locator('.reward strong')).toHaveText('$15.00')
  await popup.getByLabel('Mute checkout messages here').check()
  await expect(suggestion).toHaveCount(0)
  await expect.poll(amazonBadge).toMatchObject({ text: 'PRME' })
  await popup.getByLabel('Mute checkout messages here').uncheck()
  await expect(suggestion).toBeVisible()
  await popup.close()
  console.log('QA $300 manual total • Prime Visa $15.00 • mute and unmute kept the badge')

  const shoeStore = await context.newPage()
  await shoeStore.goto(nike)
  await expect(shoeStore.locator('[data-card-router]')).toBeVisible()
  const shoePopup = await popupFor(extension, shoeStore)
  await shoePopup.getByText('Correct checkout details').click()
  await shoePopup.getByLabel('Merchant location').selectOption('US')
  await expect(shoePopup.getByTestId('winner')).toHaveText('Active Cash')
  await expect(shoePopup.locator('.reward strong')).toHaveText('$2.40')
  const nikeBadge = () => badgeFor(worker, 'www.nike.com')
  await expect.poll(nikeBadge).toMatchObject({ text: 'WF' })
  await shoePopup.getByLabel('Payment method').selectOption('apple-pay')
  await expect(shoePopup.getByTestId('winner')).toHaveText('Apple Card')
  await expect(shoePopup.locator('.reward strong')).toHaveText('$3.60')
  await expect.poll(nikeBadge).toMatchObject({ text: 'APPL' })
  await expect.poll(amazonBadge).toMatchObject({ text: 'PRME' })
  await shoePopup.locator('.popup').screenshot({ path: info.outputPath('synthetic', 'nike-popup.png') })
  const nikeTab = (await nikeBadge())!.tabId
  await shoePopup.close()
  console.log(
    'QA Nike fixture • Direct Active Cash $2.40 → Apple Pay Apple Card $3.60 • APPL and PRME on separate tabs',
  )

  await shoeStore.goto(signIn)
  await expect.poll(nikeBadge).toBeUndefined()
  await expect
    .poll(() => worker.evaluate((tabId) => chrome.action.getBadgeText({ tabId }), nikeTab))
    .toBe('')
  await expect(shoeStore.locator('[data-card-router]')).toHaveCount(0)
  console.log('QA Sign-in cleared recommendation and badge')
})

test('Sapphire Reserve and Preferred rank differently by travel booking channel', async ({
  extension,
}, info) => {
  const wallet = await setupWallet(extension, ['Sapphire Preferred'])
  const search = wallet.getByLabel('Search cards')
  const add = wallet.getByRole('button', { name: 'Add Sapphire Reserve', exact: true })
  for (const query of ['CSR', 'Chase Sapphire Reserve']) {
    await search.fill(query)
    await expect(wallet.locator('.catalog')).toHaveCount(1)
    await expect(add).toBeVisible()
  }
  await add.click()
  await expect(wallet.getByRole('status')).toHaveText('Saved locally')
  await wallet.reload()
  await expect(wallet.locator('details.account')).toHaveCount(2)

  const store = await extension.context.newPage()
  for (const [url, badge, reserve, preferred] of [
    [delta, 'CSR', '$4.80', '$2.40'],
    [chaseTravel, 'CSR', '$9.60', '$6.00'],
    [expedia, 'CSP', '$1.20', '$2.40'],
  ]) {
    await store.goto(url)
    const host = new URL(url).hostname
    await expect.poll(() => badgeFor(extension.worker, host)).toMatchObject({ text: badge })
    const popup = await popupFor(extension, store)
    await expect(popup.getByTestId('winner')).toHaveText(
      badge === 'CSR' ? 'Sapphire Reserve' : 'Sapphire Preferred',
    )
    await expect(popup.getByRole('button', { name: /Sapphire Reserve/ })).toContainText(reserve)
    await expect(popup.getByRole('button', { name: /Sapphire Preferred/ })).toContainText(preferred)
    if (url === delta) {
      await popup.locator('.popup').screenshot({ path: info.outputPath('synthetic', 'delta-popup.png') })
    }
    await popup.close()
    console.log('QA', host, '• $120 total • Reserve', reserve, '• Preferred', preferred, '•', badge)
  }
})

test('public Apple Store landing page in a fresh profile', { tag: '@live' }, async ({ extension }) => {
  const { context, worker } = extension
  await setupWallet(extension, ['Apple Card', 'Active Cash'])
  const url = 'https://www.apple.com/shop'
  const page = await context.newPage()
  // One anonymous top-level GET. No third-party resources, cart or payment actions.
  await page.route(url, (route) => {
    const req = route.request()
    return req.method() === 'GET' && req.isNavigationRequest() && req.frame() === page.mainFrame()
      ? route.continue()
      : route.abort()
  })
  const response = await page
    .goto(url, { waitUntil: 'domcontentloaded', timeout: 12000 })
    .catch((error: Error) => {
      if (error.name !== 'TimeoutError' && !error.message.includes('net::ERR_')) throw error
      return null
    })
  if (!response?.ok() || !/Apple Store/i.test(await page.title())) {
    const status = response ? 'HTTP ' + response.status() : 'navigation unavailable'
    console.log('Skipping public store check •', status)
    test.skip(true, 'Public store unavailable • ' + status)
  }
  const destination = new URL(page.url())
  console.log('QA Apple Store navigation', destination.hostname, destination.pathname)
  await expect.poll(() => badgeFor(worker, 'www.apple.com')).toMatchObject({ text: 'APPL' })
  await expect(page.locator('[data-card-router]')).toHaveCount(0)
  const popup = await popupFor(extension, page)
  await expect(popup.getByTestId('winner')).toHaveText('Apple Card')
  await popup.getByLabel('Total in USD').fill('120')
  await popup.getByLabel('Total in USD').press('Enter')
  await expect(popup.locator('.reward strong')).toHaveText('$3.60')
  console.log(
    'QA Public Apple Store • HTTP',
    response?.status(),
    '• APPL • Apple Card $3.60 for manual $120',
  )
})
