import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Profile, TabState } from '../../apps/extension/lib/state'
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
    await page.getByLabel('Search cards').fill(name)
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
  await expect(popup.locator('.advantage')).toHaveText('$3.60 more than Active Cash')
  expect(await popup.locator('.popup').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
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

test('issuer buckets, category corrections and online payment drive different rewards', async ({
  extension,
}, info) => {
  const { context } = extension
  const wallet = await setupWallet(extension, [
    'Customized Cash Rewards',
    'Citi Custom Cash',
    'Active Cash',
  ])
  const edit = (name: string) =>
    wallet.locator('details.account summary').filter({ hasText: name }).first().click()
  const saved = () => expect(wallet.getByRole('status')).toHaveText('Saved locally')
  await edit('Customized Cash Rewards')
  const selection = wallet.getByLabel('Category selected with issuer')
  await expect(selection.locator('option')).toHaveCount(7) // six choices and one unset
  await selection.selectOption('online-retail')
  await saved()
  await edit('Citi Custom Cash')
  await wallet.locator('.cycle-spend summary').click()
  await expect(wallet.locator('.cycle-spend input')).toHaveCount(10)
  const transit = wallet.getByLabel('Select transit ($)')
  await transit.fill('80')
  await transit.blur()
  await saved()
  await wallet.evaluate(() => window.scrollTo(0, 0))
  await wallet.screenshot({ path: info.outputPath('synthetic', 'category-wallet.png'), fullPage: true })
  await wallet.reload()
  await edit('Customized Cash Rewards')
  await expect(selection).toHaveValue('online-retail')
  await edit('Citi Custom Cash')
  await wallet.locator('.cycle-spend summary').click()
  await expect(transit).toHaveValue('80')

  const shop = await context.newPage()
  const url = 'https://demo-shop.example.com/checkout'
  await shop.route(url, (route) => route.fulfill({ contentType: 'text/html', body: merchantPage }))
  await shop.goto(url)
  await expect(shop.locator('[data-card-router]')).toBeVisible()
  const popup = await popupFor(extension, shop)
  const winner = popup.getByTestId('winner')
  const category = popup.getByLabel('Category', { exact: true })
  await popup.getByText('Correct checkout details').click()
  await expect(category).toHaveValue('')
  await expect(popup.getByLabel('Remember for this merchant')).toBeDisabled()
  await category.selectOption('furniture')
  await expect(category.locator('option')).toHaveCount(50)
  await expect(winner).toHaveText('Customized Cash Rewards')
  await expect(popup.locator('.reward strong')).toHaveText('$3.60')
  await popup.getByLabel('Payment channel').selectOption('false')
  await expect(winner).toHaveText('Active Cash')
  await popup.getByLabel('Payment channel').selectOption('true')
  await expect(winner).toHaveText('Customized Cash Rewards')
  await category.selectOption('fitness')
  await expect(winner).toHaveText('Citi Custom Cash')
  // $120 at 1% plus the 4% increment on the $40 that exceeds prior transit spend.
  await expect(popup.locator('.reward strong')).toHaveText('$2.80')
  await popup.locator('.popup').screenshot({ path: info.outputPath('synthetic', 'category-popup.png') })
  await category.selectOption('other')
  await expect(popup.locator('.merchant small')).toHaveText('Other · Corrected')
  await expect(winner).toHaveText('Active Cash')
  await popup.getByRole('button', { name: 'Reset temporary edits' }).click()
  await expect(category).toHaveValue('')
  await expect(popup.getByLabel('Payment channel')).toHaveValue('')
})

test('Overture estimates stay provisional and yield to a saved site correction', async ({
  extension,
}, info) => {
  const { context, worker } = extension
  await setupWallet(extension, ['Sapphire Reserve', 'Active Cash'])
  // Exercise the actual bundled index even when a refresh changes the list of merchants.
  const rows: string[][] = JSON.parse(
    readFileSync(new URL('../../data/overture-us.json', import.meta.url), 'utf8'),
  )
  const dining = rows.find(([, , category]) => category === 'dining')
  if (!dining) throw new Error('Missing Overture dining fixture')
  const [domain, name] = dining
  const host = 'www.' + domain
  const landing = 'https://' + host + '/'
  const order = landing + 'checkout'
  const lookalike = 'https://' + host + '.example.com/checkout'
  const store = await context.newPage()
  await store.route(landing, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Welcome</h1>' }),
  )
  for (const url of [order, lookalike])
    await store.route(url, (route) => route.fulfill({ contentType: 'text/html', body: merchantPage }))
  const badge = () => badgeFor(worker, host)
  const suggestion = store.locator('[data-card-router]')
  await store.goto(landing)
  await expect.poll(badge).toMatchObject({ text: 'CSR' })
  await expect(suggestion).toHaveCount(0)

  await store.goto(order)
  await expect(suggestion).toBeVisible()
  const popup = await popupFor(extension, store)
  await expect(popup.locator('.merchant h2')).toHaveText(name)
  await expect(popup.locator('.merchant small')).toHaveText('Dining · Estimated')
  const winner = popup.getByTestId('winner')
  await expect(winner).toHaveText('Sapphire Reserve')
  await expect(popup.locator('.reward strong')).toHaveText('$3.60')
  await popup.locator('.popup').screenshot({ path: info.outputPath('synthetic', 'overture-popup.png') })
  const mode = popup.getByLabel('Optimization mode')
  await mode.selectOption('cash')
  await expect(winner).toHaveText('Active Cash')
  await expect(popup.locator('.reward strong')).toHaveText('$2.40')
  await mode.selectOption('value')
  await expect(winner).toHaveText('Sapphire Reserve')

  await popup.getByText('Correct checkout details').click()
  await popup.getByLabel('Category', { exact: true }).selectOption('other')
  await expect(winner).toHaveText('Active Cash')
  await popup.getByLabel('Remember for this merchant').check()
  // Keep the same hostname key used before the store was added to the index.
  await expect
    .poll(() =>
      worker.evaluate(
        async () => ((await chrome.storage.local.get('profile')).profile as Profile).overrides,
      ),
    )
    .toEqual({ [host]: 'other' })
  await popup.close()
  await store.reload()
  await expect(suggestion).toBeVisible()
  const saved = await popupFor(extension, store)
  await expect(saved.locator('.merchant small')).toHaveText('Other · Corrected')
  await expect(saved.getByTestId('winner')).toHaveText('Active Cash')
  await saved.close()

  await store.goto(lookalike)
  await expect(suggestion).toBeVisible()
  const unknown = await popupFor(extension, store)
  await expect(unknown.locator('.merchant small')).toHaveText('Unclassified · Unknown')
})

test('flagged stores expose estimates, suggestions and seller-specific corrections', async ({
  extension,
}, info) => {
  await setupWallet(extension, ['Sapphire Reserve', 'Active Cash'])
  const page = await extension.context.newPage()
  async function visit(host: string, path = '/checkout') {
    const url = 'https://' + host + path
    await page.route(url, (route) => route.fulfill({ contentType: 'text/html', body: merchantPage }))
    await page.goto(url)
    await expect(page.locator('[data-card-router]')).toBeVisible()
    return popupFor(extension, page)
  }
  const suggested = await visit('birdnbun.com')
  await expect(suggested.locator('.merchant small')).toHaveText('Dining · Suggested')
  await expect(suggested.getByTestId('winner')).toHaveText('Active Cash')
  await expect(suggested.locator('.merchant-review')).toContainText('Category bonuses are off')
  await suggested
    .locator('.popup')
    .screenshot({ path: info.outputPath('synthetic', 'suggestion-popup.png') })
  await suggested.getByRole('button', { name: 'Use Dining' }).click()
  await expect(suggested.getByTestId('winner')).toHaveText('Sapphire Reserve')
  await expect(suggested.locator('.merchant small')).toHaveText('Dining · Corrected')
  await suggested.close()

  const mixed = await visit('caseys.com', '/dining/checkout')
  await expect(mixed.locator('.merchant small')).toHaveText('Dining · Estimated')
  await expect(mixed.locator('.merchant-review')).toContainText('several services')
  await mixed.getByRole('button', { name: 'Change category' }).click()
  await expect(mixed.getByLabel('Category', { exact: true })).toBeVisible()
  await mixed.close()

  const shared = await visit('thedublinmarket.com')
  await expect(shared.getByTestId('winner')).toHaveText('Active Cash')
  await expect(shared.locator('.merchant-review')).toContainText('Several sellers')
  await shared.getByRole('button', { name: 'Choose category' }).click()
  const category = shared.getByLabel('Category', { exact: true })
  await category.selectOption('dining')
  await expect(shared.getByTestId('winner')).toHaveText('Sapphire Reserve')
  await expect(shared.getByLabel('Remember for this merchant')).toBeDisabled()
  await page.evaluate(() => history.pushState({}, '', '/another-vendor/checkout'))
  await expect(category).toHaveValue('')
  await expect(shared.getByTestId('winner')).toHaveText('Active Cash')
  await shared.locator('.popup').screenshot({ path: info.outputPath('synthetic', 'shared-popup.png') })
})

test('curated marketplace defaults and service corrections follow the actual checkout', async ({
  extension,
}, info) => {
  await setupWallet(extension, ['Sapphire Preferred', 'Active Cash'])
  const page = await extension.context.newPage()
  async function visit(url: string) {
    await page.route(url, (route) => route.fulfill({ contentType: 'text/html', body: merchantPage }))
    await page.goto(url)
    await expect(page.locator('[data-card-router]')).toBeVisible()
    return popupFor(extension, page)
  }
  const market = await visit('https://www.instacart.com/checkout')
  await expect(market.locator('.merchant small')).toHaveText('Groceries · Estimated')
  await expect(market.getByTestId('winner')).toHaveText('Sapphire Preferred')
  await expect(market.locator('.merchant-review')).toContainText('multiple sellers')
  await market.locator('.popup').screenshot({ path: info.outputPath('synthetic', 'curated-popup.png') })
  await market.getByRole('button', { name: 'Change category' }).click()
  await expect(market.getByLabel('Remember for this merchant')).toBeDisabled()
  await market.getByLabel('Category', { exact: true }).selectOption('dining')
  await expect(market.locator('.merchant small')).toHaveText('Dining · Corrected')
  await page.evaluate(() => history.pushState({}, '', '/store/costco/checkout'))
  await expect(market.locator('.merchant h2')).toHaveText('Instacart')
  await expect(market.locator('.merchant small')).toHaveText('Wholesale · Estimated')
  await expect(market.getByTestId('winner')).toHaveText('Active Cash')
  await market.close()

  const service = await visit('https://www.xfinity.com/mobile/checkout')
  await expect(service.locator('.merchant small')).toHaveText('Phone service · Estimated')
  await service.getByRole('button', { name: 'Change category' }).click()
  await service.getByLabel('Category', { exact: true }).selectOption('cable')
  await service.getByLabel('Remember for this service').check()
  await expect
    .poll(() =>
      extension.worker.evaluate(
        async () => ((await chrome.storage.local.get('profile')).profile as Profile).overrides,
      ),
    )
    .toEqual({ 'xfinity:phone': 'cable' })
  await page.evaluate(() => history.pushState({}, '', '/checkout'))
  await expect(service.locator('.merchant small')).toHaveText('Internet service · Estimated')
  await page.evaluate(() => history.pushState({}, '', '/mobile/checkout'))
  await expect(service.locator('.merchant small')).toHaveText('Cable and satellite TV · Corrected')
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

test('Vault switches appearance across the wallet, popup, checkout and demo without changing the wallet', async ({
  extension,
}, info) => {
  const { context, origin, worker } = extension
  const wallet = await setupWallet(extension, ['Sapphire Reserve', 'Sapphire Preferred', 'Apple Card'])
  const toggle = (page: Page) => page.getByRole('button', { name: 'Dark mode' })
  const expectTheme = async (page: Page, theme: 'dark' | 'light') => {
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await expect(toggle(page)).toHaveAttribute('aria-pressed', String(theme === 'dark'))
    await expect(page.locator('html')).toHaveCSS('color-scheme', theme)
  }
  const stored = () => worker.evaluate(async () => (await chrome.storage.local.get('profile')).profile)
  const before = await stored()
  await expectTheme(wallet, 'dark')
  await wallet.getByRole('button', { name: 'Add card', exact: true }).click()
  await expect(wallet.getByLabel('Search cards')).toBeFocused()
  await wallet.getByRole('button', { name: 'Wallet', exact: true }).click()
  const reserve = wallet.locator('details.account').filter({ hasText: 'Sapphire Reserve' })
  await reserve.locator('summary').first().click()
  await reserve.getByText('Reward rates', { exact: true }).click()
  await expect(reserve.locator('.rates')).toContainText('Direct airline fare')
  await reserve.locator('summary').first().click()
  const screenshot = (name: string) => info.outputPath('synthetic', name + '.png')
  await wallet.screenshot({ path: screenshot('vault-dark-wallet') })

  const merchant = await context.newPage()
  await merchant.goto(delta)
  const suggestion = merchant.locator('[data-card-router]')
  await expect(suggestion).toBeVisible()
  const original = await suggestion.elementHandle()
  await suggestion.screenshot({ path: screenshot('vault-dark-suggestion') })
  const popup = await popupFor(extension, merchant)
  await popup.setViewportSize({ width: 390, height: 600 })
  await expectTheme(popup, 'dark')
  const surface = popup.locator('.popup')
  await expect(popup.getByTestId('winner')).toHaveText('Sapphire Reserve')
  expect(await surface.evaluate((el) => el.scrollWidth <= 390 && el.scrollHeight <= 600)).toBe(true)
  await surface.screenshot({ path: screenshot('vault-dark-popup') })
  await toggle(popup).press('Enter')
  await expectTheme(popup, 'light')
  await expectTheme(wallet, 'light')
  await expect.poll(() => original!.evaluate((el) => el.isConnected)).toBe(false)
  await expect(suggestion).toHaveCount(1)
  // The closed suggestion exposes neither checkout text nor account metadata
  // in the storefront DOM. Display text is reviewed in the synthetic captures.
  expect(await suggestion.evaluate((el) => el.shadowRoot)).toBeNull()
  expect(await suggestion.evaluate((el) => el.outerHTML)).not.toMatch(
    /Sapphire|CSR|APPL|120\.00|ROUTER_TEST/,
  )
  await suggestion.screenshot({ path: screenshot('vault-light-suggestion') })
  await surface.screenshot({ path: screenshot('vault-light-popup') })
  await popup.getByRole('button', { name: /Sapphire Reserve/ }).click()
  await expect(popup.locator('.detail')).toContainText('1¢ per point · 480 earned')
  await expect(popup.getByText(/Assumes no travel credit applies/)).toHaveCount(1)
  await popup.getByRole('button', { name: /Sapphire Preferred/ }).click()
  await expect(popup.locator('.detail')).toContainText('1¢ per point · 240 earned')
  await popup.close()

  await wallet.bringToFront()
  await wallet.reload()
  await expectTheme(wallet, 'light')
  // During reload the search box used to fade from dark on a fully light panel.
  expect(
    await wallet
      .getByLabel('Search cards')
      .evaluate((field) =>
        field
          .getAnimations()
          .some(
            (animation) =>
              animation instanceof CSSTransition && animation.transitionProperty === 'background-color',
          ),
      ),
  ).toBe(false)
  await wallet.screenshot({ path: screenshot('vault-light-wallet') })
  const demo = await context.newPage()
  await demo.goto(origin + '/demo.html')
  await expectTheme(demo, 'light')
  await toggle(wallet).click()
  await expectTheme(wallet, 'dark')
  await expectTheme(demo, 'dark')
  expect(await stored()).toEqual(before)
})

test('a larger wallet ranks every card and keeps the comparison compact', async ({ extension }) => {
  // Add the eventual winner last so a truncated ranking would give the wrong advice.
  await setupWallet(extension, ['Sapphire Preferred', 'Apple Card', 'Active Cash', 'Sapphire Reserve'])
  const merchant = await extension.context.newPage()
  await merchant.goto(delta)
  await expect(merchant.locator('[data-card-router]')).toBeVisible()
  const popup = await popupFor(extension, merchant)
  const winner = popup.getByTestId('winner')
  const alternatives = popup.locator('.rank')
  await expect(winner).toHaveText('Sapphire Reserve')
  await expect(alternatives).toHaveCount(2)
  await popup.getByRole('button', { name: 'Show 1 more card' }).press('Enter')
  await expect(alternatives).toHaveCount(3)
  await alternatives.last().getByRole('button').click()
  await expect(alternatives.last().locator('.detail')).toBeVisible()
  await popup.getByRole('button', { name: 'Show fewer cards' }).click()
  await expect(alternatives).toHaveCount(2)
  await expect(winner).toHaveText('Sapphire Reserve')
  await expect(popup.getByLabel('Optimization mode')).toBeAttached()
})

test('custom card validates, drives a checkout and leaves the existing wallet intact', async ({
  extension,
}, info) => {
  const { context, worker } = extension
  const requests: string[] = []
  context.on('request', (req) => {
    if (/^https?:/.test(req.url())) requests.push(req.method() + ' ' + req.url())
  })
  const wallet = await setupWallet(extension, [])
  // An M2 profile has no custom definitions. Keep its account ID, badge and settings.
  const legacy: Profile = {
    version: 1,
    wallet: [{ id: 'existing', cardId: 'us-wells-fargo-active-cash', alias: 'OLD' }],
    prefs: { mode: 'value' },
    stamps: {},
    overrides: { amazon: 'online-retail' },
    overlays: true,
    muted: ['nike'],
  }
  const saved = await wallet.evaluate(
    (profile) => chrome.runtime.sendMessage({ type: 'save', profile }),
    legacy,
  )
  expect(saved.ok).toBe(true)
  await wallet.reload()
  const accounts = wallet.locator('details.account')
  await expect(accounts).toContainText('Active Cash')
  const stored = () =>
    worker.evaluate(async () => (await chrome.storage.local.get('profile')).profile as Profile)
  const dialog = wallet.getByRole('dialog')
  const save = dialog.getByRole('button', { name: 'Save card' })
  const name = dialog.getByLabel('Card name')
  const badge = dialog.getByLabel('Badge')
  await wallet.getByRole('button', { name: 'Add custom card' }).click()
  await name.fill('Card 1234')
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('at most two digits')
  await name.fill('Trail rewards')
  await badge.fill('OLD')
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('already in your wallet')
  await badge.fill('TRVL')
  await dialog.getByLabel('Network').selectOption('Visa')
  await dialog.getByLabel('Reward type').selectOption('points')
  await dialog.getByLabel(/Your value/).fill('1.25')
  const addCategory = dialog.getByRole('button', { name: 'Add category' })
  await addCategory.click()
  await expect(dialog.getByLabel('Category 1', { exact: true }).locator('option')).toHaveCount(50)
  await dialog.getByLabel('Category 1', { exact: true }).selectOption('airfare')
  await wallet.setViewportSize({ width: 960, height: 540 })
  await addCategory.click()
  await expect(dialog.getByLabel('Category 2', { exact: true })).toBeFocused()
  await expect
    .poll(async () =>
      dialog.getByLabel('Category rate 2').evaluate((el) => {
        const buttonBar = el.closest('form')!.querySelector('.editor-actions')!
        const bounds = el.getBoundingClientRect()
        return bounds.top >= 0 && bounds.bottom <= buttonBar.getBoundingClientRect().top
      }),
    )
    .toBe(true)
  await expect(
    dialog.getByLabel('Category 2', { exact: true }).locator('option[value="airfare"]'),
  ).toHaveJSProperty('disabled', true)
  await dialog.getByRole('button', { name: 'Remove category 2' }).click()
  await wallet.setViewportSize({ width: 1280, height: 720 })
  const rate = dialog.getByLabel('Category rate 1')
  await rate.fill('101')
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('0 to 100')
  expect((await stored()).wallet).toEqual(legacy.wallet)
  await rate.fill('4')
  await save.click()
  await expect(dialog).toHaveCount(0)
  await wallet.reload()
  await expect(accounts).toHaveCount(2)
  const original = (await stored()).wallet
  expect(original[1]).toEqual(legacy.wallet[0])
  expect(requests).toEqual([])

  const store = await context.newPage()
  await store.goto(delta)
  const deltaBadge = () => badgeFor(worker, 'www.delta.com')
  await expect.poll(deltaBadge).toMatchObject({ text: 'TRVL' })
  const popup = await popupFor(extension, store)
  await expect(popup.getByTestId('winner')).toHaveText('Trail rewards')
  await expect(popup.locator('.reward strong')).toHaveText('$6.00')
  await popup.getByRole('button', { name: /Trail rewards/ }).click()
  await expect(popup.locator('.detail')).toContainText('1.25¢ per point · 480 earned')
  await expect(popup.locator('.detail a')).toHaveCount(0)
  await popup.locator('.popup').screenshot({ path: info.outputPath('synthetic', 'custom-popup.png') })
  await popup.close()

  await wallet.bringToFront()
  const custom = accounts.filter({ hasText: 'Trail rewards' })
  await custom.locator('summary').click()
  await custom.getByRole('button', { name: 'Edit custom card' }).click()
  await expect(rate).toHaveValue('4')
  await expect(dialog.getByLabel(/Your value/)).toHaveValue('1.25')
  await dialog.screenshot({ path: info.outputPath('synthetic', 'custom-editor.png') })
  await rate.fill('3')
  await badge.fill('JET')
  await save.click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(deltaBadge).toMatchObject({ text: 'JET' })
  expect((await stored()).wallet).toEqual(original)
  await expect(custom.locator('.custom-rate')).toContainText('3×')
  await custom.getByRole('button', { name: 'Delete custom card' }).click()
  await custom.getByRole('button', { name: 'Confirm deletion' }).click()
  await expect.poll(deltaBadge).toMatchObject({ text: 'OLD' })
  await wallet.reload()
  await expect(accounts).toHaveCount(1)
  await expect(accounts).toContainText('Active Cash')
  const { wallet: remaining, prefs, overrides, muted, custom: definitions } = await stored()
  expect({ wallet: remaining, prefs, overrides, muted, custom: definitions }).toMatchObject({
    wallet: legacy.wallet,
    prefs: legacy.prefs,
    overrides: legacy.overrides,
    muted: legacy.muted,
    custom: [],
  })
  expect(requests).toEqual(['GET ' + delta])
})

test('frame-only checkout shows rates and a changing EUR cart invalidates the manual USD total', async ({
  extension,
}, info) => {
  const { context, worker } = extension
  await setupWallet(extension, ['Sapphire Reserve', 'Active Cash'])
  const store = await context.newPage()
  // An empty sandbox gives srcdoc an opaque origin. No payment content is in the parent.
  await store.route(delta, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html lang="es"><body><iframe title="Secure payment" sandbox
      srcdoc='<p>Order total $750.00</p><input value="${marker}">'></iframe></body></html>`,
    }),
  )
  await store.goto(delta)
  expect(
    await store.locator('iframe').evaluate((el: HTMLIFrameElement) => el.contentDocument === null),
  ).toBe(true)
  await expect(store.locator('[data-card-router]')).toBeVisible()
  await expect.poll(() => badgeFor(worker, 'www.delta.com')).toMatchObject({ text: 'CSR' })
  const { tabId } = (await badgeFor(worker, 'www.delta.com'))!
  const state = () =>
    worker.evaluate(
      async (key) => (await chrome.storage.session.get(key))[key] as TabState,
      'tab:' + tabId,
    )
  expect((await state()).purchase.amountCents).toBeUndefined()
  expect(JSON.stringify(await state())).not.toContain(marker)
  const framePopup = await popupFor(extension, store)
  await expect(framePopup.getByTestId('winner')).toHaveText('Sapphire Reserve')
  await expect(framePopup.locator('.reward strong')).toHaveText('4%')
  await expect(framePopup.getByLabel('Total in USD')).toHaveValue('')
  await framePopup.close()

  await store.evaluate(() => {
    const total = document.createElement('p')
    total.textContent = 'Total a pagar 1.234,56 €'
    document.body.append(total)
  })
  await expect.poll(state).toMatchObject({ foreignMinor: 123456, purchase: { currency: 'EUR' } })
  const popup = await popupFor(extension, store)
  await expect(popup.getByText(/EUR\s+1,234\.56 detected/)).toBeVisible()
  await expect(popup.locator('.reward strong')).toHaveText('4%')
  await popup.getByLabel('Total in USD').fill('1300')
  await popup.getByLabel('Total in USD').press('Enter')
  await expect(popup.locator('.reward strong')).toHaveText('$52.00')
  await expect(popup.getByText(/Using your USD estimate/)).toBeVisible()
  await store.locator('p').evaluate((el) => {
    el.textContent = 'Total a pagar 1.334,56 €'
  })
  await expect.poll(state).toMatchObject({ foreignMinor: 133456, amountInvalidated: true })
  expect((await state()).edits.amountCents).toBeUndefined()
  await expect(popup.getByLabel('Total in USD')).toHaveValue('')
  await expect(popup.getByText(/Total changed/)).toBeVisible()
  await popup.close()
  const changed = await popupFor(extension, store)
  await expect(changed.getByText(/EUR\s+1,334\.56 detected/)).toBeVisible()
  await expect(changed.getByText(/Total changed/)).toBeVisible()
  await expect(changed.getByLabel('Total in USD')).toHaveValue('')
  await expect(changed.locator('.reward strong')).toHaveText('4%')
  await changed.locator('.popup').screenshot({ path: info.outputPath('synthetic', 'foreign-popup.png') })
})

test('same-tab PayPal checkout retains the merchant, replaces the total and allows a payment override', async ({
  extension,
}, info) => {
  const { context, worker } = extension
  await setupWallet(extension, ['Active Cash', 'PayPal Cashback Mastercard'])
  const store = await context.newPage()
  const paypal = 'https://www.paypal.com/checkoutnow'
  await store.route(paypal, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: merchantPage.replace('$120.00', '$90.00'),
    }),
  )
  await store.goto(nike)
  await expect.poll(() => badgeFor(worker, 'www.nike.com')).toMatchObject({ text: 'WF' })
  const { tabId } = (await badgeFor(worker, 'www.nike.com'))!
  await store.evaluate((url) => location.assign(url), paypal)
  await store.waitForURL(paypal)
  const hostedBadge = () => badgeFor(worker, 'www.paypal.com')
  await expect.poll(hostedBadge).toMatchObject({ tabId, text: 'PP' })
  const popup = await popupFor(extension, store)
  await expect(popup.locator('.merchant h2')).toHaveText('Nike')
  await expect(popup.locator('.merchant small')).toContainText('Estimated')
  await expect(popup.getByLabel('Total in USD')).toHaveValue('90.00')
  await expect(popup.getByTestId('winner')).toHaveText('PayPal Cashback Mastercard')
  await expect(popup.locator('.reward strong')).toHaveText('$2.70')
  await popup.getByText('Correct checkout details').click()
  const method = popup.getByLabel('Payment method')
  await expect(method).toHaveValue('paypal')
  await popup.locator('.popup').screenshot({ path: info.outputPath('synthetic', 'paypal-popup.png') })
  await method.selectOption('direct')
  await expect(popup.getByTestId('winner')).toHaveText('Active Cash')
  await expect(popup.locator('.reward strong')).toHaveText('$1.80')
  await expect.poll(hostedBadge).toMatchObject({ tabId, text: 'WF' })
})

test('same-URL sign-in, account and receipt screens clear stale checkout results even with a total', async ({
  extension,
}) => {
  const { context, worker } = extension
  await setupWallet(extension, ['Active Cash'])
  const store = await context.newPage()
  await store.goto(nike)
  const badge = () => badgeFor(worker, 'www.nike.com')
  const heading = (title: string) =>
    store.locator('h1').evaluate((el, title) => {
      el.textContent = title
    }, title)
  const suggestion = store.locator('[data-card-router]')
  for (const title of ['Sign in', 'My account', 'Order receipt']) {
    await expect(suggestion).toBeVisible()
    await expect.poll(badge).toMatchObject({ text: 'WF' })
    const { tabId } = (await badge())!
    await heading(title)
    await expect(store.locator('section strong')).toHaveText('$120.00')
    await expect(suggestion).toHaveCount(0)
    await expect.poll(badge).toBeUndefined()
    await expect
      .poll(() => worker.evaluate((tabId) => chrome.action.getBadgeText({ tabId }), tabId))
      .toBe('')
    await heading('Checkout')
  }
  await expect(suggestion).toBeVisible()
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
