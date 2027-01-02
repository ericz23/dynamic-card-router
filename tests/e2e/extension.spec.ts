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
      toolbarTitle: manifest.action?.default_title,
      icons: manifest.icons,
      toolbarIcons: manifest.action?.default_icon,
      manifestVersion: manifest.manifest_version,
      browser: navigator.userAgent,
      platform: navigator.platform,
      model: model?.availability ? await model.availability() : 'unsupported',
    }
  })
  console.log('Chromium extension runtime', JSON.stringify(report))
  expect(report.name).toBe('Topdeck')
  expect(report.toolbarTitle).toBe('Topdeck')
  expect(report.toolbarIcons).toEqual(report.icons)
  for (const size of [16, 32, 48, 128]) {
    expect(report.icons?.[size]).toBe(`icon/${size}.png`)
  }
  expect(report.manifestVersion).toBe(3)
  expect(['unsupported', 'unavailable', 'downloadable', 'downloading', 'available']).toContain(
    report.model,
  )
  await info.attach('runtime.json', {
    body: JSON.stringify(report, null, 2),
    contentType: 'application/json',
  })
})

test('Topdeck wallet shows the motto and loadable icon set at desktop and narrow widths', async ({
  extension,
}, info) => {
  const wallet = await setupWallet(extension, [])
  await expect(wallet).toHaveTitle('Topdeck · Wallet')
  const header = wallet.locator('.wallet-header')
  await expect(header.locator('.brand')).toContainText('Topdeck')
  await expect(header.locator('.brand svg')).toBeVisible()
  await expect(wallet.getByRole('heading', { name: 'Your best card, every time.' })).toBeVisible()
  await expect(wallet.getByRole('heading', { name: 'My wallet' })).toBeVisible()
  const horizon = await wallet.locator('.mountains').evaluate(async (node) => {
    const image = new Image()
    image.src = chrome.runtime.getURL('atlas/horizon.webp')
    await image.decode()
    return getComputedStyle(node).backgroundImage.includes(image.src)
  })
  expect(horizon).toBe(true)
  const sizes = await wallet.evaluate(async () => {
    const icons = chrome.runtime.getManifest().icons!
    return Promise.all(
      Object.entries(icons).map(async ([size, path]) => {
        const icon = new Image()
        icon.src = chrome.runtime.getURL(path)
        await icon.decode()
        return Number(size) === icon.naturalWidth && Number(size) === icon.naturalHeight
      }),
    )
  })
  expect(sizes.every(Boolean)).toBe(true)
  await expect(header.locator('.shortcuts .simulator-link + .demo-link')).toHaveCount(1)
  await expect(header.getByRole('navigation').getByText('Try my wallet')).toHaveCount(0)
  for (const width of [1280, 1024, 940, 860, 781, 768, 520, 441, 390, 375, 320]) {
    await wallet.setViewportSize({ width, height: 640 })
    await expect(header.getByRole('link', { name: 'Try my wallet' })).toBeVisible()
    await expect(header.getByRole('link', { name: 'Try the demo' })).toBeVisible()
    expect(await header.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    expect(
      await header.evaluate((el) => {
        const rect = (selector: string) => el.querySelector(selector)!.getBoundingClientRect()
        const brand = rect('.brand')
        const simulator = rect('.simulator-link')
        const demo = rect('.demo-link')
        const nav = rect('nav')
        return (
          brand.right <= simulator.left &&
          simulator.right <= demo.left &&
          demo.right <= rect('.theme-toggle').left &&
          Math.max(brand.top, simulator.top, demo.top) < Math.min(brand.bottom, simulator.bottom, demo.bottom) &&
          (nav.top >= Math.max(brand.bottom, simulator.bottom, demo.bottom) ||
            (brand.right <= nav.left && nav.right <= simulator.left))
        )
      }),
      `Keep the simulator beside the demo without overlapping other controls at ${width}px`,
    ).toBe(true)
    if (width === 860 || width === 390)
      await header.screenshot({ path: info.outputPath('synthetic', `topdeck-header-${width}.png`) })
  }
  await header.screenshot({ path: info.outputPath('synthetic', 'topdeck-narrow-header.png') })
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
  await expect(page).toHaveTitle('Topdeck · Demo')
  await expect(page.locator('.brand')).toHaveText('Topdeck')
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

function cardConfirmation(page: Page) {
  return page.getByRole('status').filter({ hasText: 'Card changes saved' })
}

async function openCatalog(page: Page) {
  await page.getByRole('button', { name: 'Add card', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Card catalog' })).toBeVisible()
  await expect(page.getByLabel('Search cards')).toBeFocused()
}

async function closeCatalog(page: Page) {
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Card catalog' })).toBeHidden()
}

async function section(page: Page, name: 'Wallet' | 'Spending' | 'Settings') {
  const tab = page.getByRole('navigation').getByRole('button', { name, exact: true })
  await tab.click()
  await expect(tab).toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveTitle('Topdeck · ' + name)
}

async function openSimulator(page: Page, origin: string) {
  await page.getByRole('link', { name: 'Try my wallet', exact: true }).click()
  await expect(page).toHaveURL(origin + '/simulator.html')
  await expect(page).toHaveTitle('Topdeck · Try my wallet')
  await expect(page.getByRole('navigation', { name: 'Wallet sections' })).toHaveCount(0)
}

async function addCards(page: Page, names: string[]) {
  await openCatalog(page)
  for (const name of names) {
    await page.getByLabel('Search cards').fill(name)
    await page.getByRole('button', { name: 'Add ' + name, exact: true }).click()
    await expect(cardConfirmation(page)).toBeVisible()
  }
  await closeCatalog(page)
}

async function setupWallet({ context, origin }: Extension, names: string[]) {
  const options = () => context.pages().find((p) => p.url() === origin + '/options.html')
  await expect.poll(() => Boolean(options()), { timeout: 12000 }).toBe(true)
  const page = options()!
  if (names.length) await addCards(page, names)
  if (names.includes('Prime Visa')) {
    await page.locator('details.account summary').filter({ hasText: 'Prime Visa' }).click()
    await page.getByLabel('Eligible Prime membership').check()
    await expect(cardConfirmation(page)).toBeVisible()
  }
  await page.reload()
  await expect(page.getByRole('heading', { name: 'My wallet' })).toBeVisible()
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
    return {
      tabId,
      text: await chrome.action.getBadgeText({ tabId }),
      amountCents: (store[key] as TabState).purchase.amountCents,
    }
  }, host)
}

test('Chrome enables Topdeck and the saved wallet drives the popup across tabs', async ({
  extension,
}, info) => {
  const { context, worker } = extension
  const wallet = await setupWallet(extension, ['Prime Visa', 'Active Cash', 'Apple Card'])
  const self = await worker.evaluate(async () => {
    const { enabled, name, version } = await chrome.management.getSelf()
    return { enabled, name, version, popup: chrome.runtime.getManifest().action?.default_popup }
  })
  expect(self).toMatchObject({ enabled: true, name: 'Topdeck', popup: 'popup.html' })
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
  const saved = () => expect(cardConfirmation(wallet)).toBeVisible()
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
  await openCatalog(wallet)
  const search = wallet.getByLabel('Search cards')
  const add = wallet.getByRole('button', { name: 'Add Sapphire Reserve', exact: true })
  for (const query of ['CSR', 'Chase Sapphire Reserve']) {
    await search.fill(query)
    await expect(wallet.locator('.catalog')).toHaveCount(1)
    await expect(add).toBeVisible()
  }
  await add.click()
  await expect(cardConfirmation(wallet)).toBeVisible()
  await closeCatalog(wallet)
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

test('Try my wallet ranks saved cards offline and supports temporary merchant corrections', async ({
  extension,
}, info) => {
  const wallet = await setupWallet(extension, [
    'Sapphire Reserve',
    'Sapphire Preferred',
    'Freedom Unlimited',
  ])
  await extension.context.setOffline(true)
  const stored = () =>
    extension.worker.evaluate(async () => {
      const local = await chrome.storage.local.get(null)
      delete local.theme // The appearance toggle is intentionally persistent.
      return { local, session: await chrome.storage.session.get(null) }
    })
  const before = await stored()
  await openSimulator(wallet, extension.origin)
  const simulator = wallet.locator('#simulator')
  const merchant = simulator.getByRole('combobox', { name: 'Merchant', exact: true })
  const amount = simulator.getByLabel('Amount in USD')
  const winner = simulator.getByTestId('winner')
  const reward = simulator.locator('.reward strong')
  await expect(merchant).toHaveValue('Delta Air Lines')
  await expect(simulator.getByLabel('Payment method')).toHaveCount(0)
  await expect(amount).toHaveCSS('width', await merchant.evaluate((el) => getComputedStyle(el).width))
  await expect(winner).toHaveText('Sapphire Reserve')
  await expect(reward).toHaveText('$4.80')
  await expect(simulator.getByRole('button', { name: /Sapphire Preferred/ })).toContainText('$2.40')
  await expect(simulator.getByRole('button', { name: /Freedom Unlimited/ })).toContainText('$1.80')

  const capture = async (name: string, width: number) => {
    await wallet.setViewportSize({ width, height: 820 })
    expect(await wallet.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await wallet.screenshot({
      path: info.outputPath('synthetic', 'simulator-' + name + '.png'),
      fullPage: true,
      animations: 'disabled',
    })
  }
  await capture('dark', 1280)
  await capture('narrow', 320)
  await wallet.getByRole('button', { name: 'Dark mode' }).click()
  await expect(wallet.locator('html')).toHaveAttribute('data-theme', 'light')
  await capture('light', 1280)

  await amount.fill('240')
  await expect(reward).toHaveText('$9.60')
  await amount.fill('120.123')
  await expect(winner).toBeHidden()
  await amount.fill('120')
  await merchant.fill('expedia.com')
  await expect(winner).toHaveText('Sapphire Preferred')
  await expect(reward).toHaveText('$2.40')
  await merchant.fill('Unlisted test shop')
  await expect(simulator).toContainText('Unknown store')
  await expect(winner).toHaveText('Freedom Unlimited')
  const category = simulator.getByRole('combobox', { name: 'Category', exact: true })
  await expect(category).toHaveValue('')
  await category.selectOption('dining')
  await expect(simulator.locator('.best')).toContainText('Tied for best')
  await expect(reward).toHaveText('$3.60')

  // Choosing a different merchant clears the temporary category correction.
  await merchant.fill('delt')
  await merchant.press('ArrowDown')
  await expect(simulator.getByRole('option', { name: /Delta Air Lines/ })).toBeVisible()
  await capture('search', 1280)
  await merchant.press('Enter')
  await expect(merchant).toHaveValue('Delta Air Lines')
  await expect(category).toHaveValue('airfare')
  await expect(reward).toHaveText('$4.80')
  await simulator.locator('.best').click()
  await expect(simulator.locator('.detail')).toContainText('480 earned')
  await merchant.fill('exped')
  await simulator.getByRole('option', { name: /Expedia/ }).click()
  await expect(winner).toHaveText('Sapphire Preferred')
  // Use the same domain and service decisions as actual checkout, even offline.
  await merchant.fill('caseys.com/fuel/checkout')
  await expect(category).toHaveValue('gas')
  await merchant.fill('instacart.com/store/costco/checkout')
  await expect(category).toHaveValue('wholesale')
  await merchant.fill('rouses.com')
  await expect(category).toHaveValue('grocery')
  await merchant.fill('birdnbun.com')
  await expect(category).toHaveValue('')
  await expect(winner).toHaveText('Freedom Unlimited')
  await merchant.press('Escape')
  await simulator.getByRole('button', { name: 'Use Dining' }).click()
  await expect(category).toHaveValue('dining')
  await expect(reward).toHaveText('$3.60')
  await simulator.getByRole('button', { name: 'Reset example' }).click()
  await expect(merchant).toHaveValue('Delta Air Lines')
  await expect(reward).toHaveText('$4.80')
  // The simulator can read the profile but cannot request tab-specific data or edit the wallet.
  for (const message of [{ type: 'get', tabId: 1 }, { type: 'reset' }]) {
    const reply = await wallet.evaluate((msg) => chrome.runtime.sendMessage(msg), message)
    expect(reply.ok).toBe(false)
  }
  expect(await stored()).toEqual(before)
  await wallet.getByRole('link', { name: 'My wallet', exact: true }).click()
  await expect(wallet).toHaveURL(extension.origin + '/options.html')
  await expect(wallet.locator('details.account')).toHaveCount(3)
})

test('Try my wallet updates the winner for the payment method and handles an empty wallet', async ({
  extension,
}, info) => {
  const wallet = await setupWallet(extension, [])
  const simulator = wallet.locator('#simulator')
  await openSimulator(wallet, extension.origin)
  await expect(simulator.getByTestId('winner')).toBeHidden()
  await simulator.getByRole('link', { name: 'Go to wallet' }).click()
  await expect(wallet).toHaveURL(extension.origin + '/options.html')
  await addCards(wallet, ['Freedom Unlimited', 'Apple Card'])
  await openSimulator(wallet, extension.origin)
  const merchant = simulator.getByRole('combobox', { name: 'Merchant', exact: true })
  const amount = simulator.getByLabel('Amount in USD')
  const winner = simulator.getByTestId('winner')
  const method = simulator.getByLabel('Payment method')
  await merchant.fill('amazon.com')
  await method.focus()
  await expect(simulator.getByRole('listbox')).toBeHidden()
  await expect(method).toHaveValue('direct')
  await expect(method.locator('option')).toHaveText(['Direct card', 'Apple Pay', 'PayPal', 'Other wallet'])
  await expect(winner).toHaveText('Freedom Unlimited')
  await method.selectOption('paypal')
  await expect(winner).toHaveText('Freedom Unlimited')
  await method.selectOption('apple-pay')
  await expect(winner).toHaveText('Apple Card')
  await expect(simulator.locator('.reward strong')).toHaveText('$2.40')
  await wallet.screenshot({
    path: info.outputPath('synthetic', 'simulator-payment.png'),
    fullPage: true,
    animations: 'disabled',
  })

  // Removing the only method-sensitive card clears Apple Pay but keeps the purchase.
  await amount.fill('240')
  await expect(simulator.locator('.reward strong')).toHaveText('$4.80')
  const edit = await extension.context.newPage()
  await edit.goto(extension.origin + '/options.html')
  await edit.getByRole('button', { name: 'Remove Apple Card', exact: true }).click()
  await expect(method).toHaveCount(0)
  await expect(winner).toHaveText('Freedom Unlimited')
  await edit.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(method).toHaveValue('direct')
  await expect(merchant).toHaveValue('amazon.com')
  await expect(amount).toHaveValue('240')
  await edit.close()
})

test('Spending explores synthetic purchases offline with an empty wallet', async ({
  extension,
}, info) => {
  const wallet = await setupWallet(extension, [])
  await extension.context.setOffline(true)
  await section(wallet, 'Spending')
  await expect(wallet.getByRole('button', { name: 'About this demo' })).toBeVisible()
  await expect(wallet.locator('.shortcuts a')).toHaveCount(0)
  const spending = wallet.locator('#spending')
  await expect(spending.getByRole('heading', { level: 1 })).toHaveText('Spending')
  await expect(spending).toContainText(
    'All data is synthetic. Personal spending tracking is planned for a future release.',
  )
  await expect(spending).toContainText('52 purchases')
  await expect(spending).toContainText('$3,942.50')
  await expect(spending).toContainText('$126.58')
  const capture = async (theme: string, width: number) => {
    await wallet.setViewportSize({ width, height: 820 })
    await expect(wallet.locator('html')).toHaveAttribute('data-theme', theme)
    expect(await wallet.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await wallet.screenshot({
      path: info.outputPath('synthetic', `spending-${theme}-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    })
  }
  await capture('dark', 1360)
  await wallet.getByRole('button', { name: 'Dark mode' }).click()
  await capture('light', 320)
  await capture('light', 1360)

  const trend = spending.getByRole('slider', { name: 'Cumulative spend' })
  await trend.press('Home')
  await expect(trend).toHaveAttribute('aria-valuetext', /Nov 1 \$185\.99/)
  await trend.press('End')
  await expect(trend).toHaveAttribute('aria-valuetext', /Nov 30 \$3,942\.50/)
  const month = spending.getByLabel('Month', { exact: true })
  const card = spending.getByLabel('Filter by card')
  await month.selectOption('10')
  await expect(spending).toContainText('$4,645.00')
  await month.selectOption('11')
  await spending.getByRole('button', { name: /^Travel / }).click()
  await expect(spending).toContainText('3 purchases')
  await card.selectOption('reserve')
  await expect(spending).toContainText('$989.00')
  await spending.getByRole('button', { name: 'Clear filter', exact: true }).click()
  await expect(spending).toContainText('$1,195.00')
  await card.selectOption('all')
  await spending.getByLabel('Search transactions').fill('Alaska')
  await expect(spending).toContainText('Alaska Airlines')
  await expect(spending).not.toContainText('Whole Foods Market')
  await section(wallet, 'Wallet')
  await expect(wallet.locator('details.account')).toHaveCount(0)
})

test('Spending switches between Overview and Credits without losing the selected month', async ({
  extension,
}, info) => {
  const wallet = await setupWallet(extension, [])
  await extension.context.setOffline(true)
  await section(wallet, 'Spending')
  const overview = wallet.getByRole('tab', { name: 'Overview' })
  const credits = wallet.getByRole('tab', { name: 'Credits' })
  const panel = wallet.locator('#credits-panel')
  await expect(overview).toHaveAttribute('aria-selected', 'true')
  const month = wallet.getByLabel('Month', { exact: true })
  await month.selectOption('10')
  const notice = wallet.getByRole('button', { name: /View credits/i })
  await expect(notice).toContainText('$65 in unused credits')
  await notice.click()
  await expect(credits).toHaveAttribute('aria-selected', 'true')
  await expect(panel.getByRole('heading', { name: 'Unused credits' })).toBeVisible()
  await expect(panel).toContainText('$65 left')
  const dining = panel.locator('.credit-row').filter({ hasText: 'Exclusive Tables' })
  await expect(dining).toContainText('$40 left')
  await expect(dining).toContainText('$110 of $150 used')
  await credits.press('ArrowLeft')
  await expect(overview).toBeFocused()
  await expect(month).toHaveValue('10')
  await overview.press('ArrowRight')
  await expect(credits).toBeFocused()
  await expect(panel).toBeVisible()
  for (const [theme, width] of [['dark', 1360], ['light', 375]] as const) {
    if (theme === 'light') await wallet.getByRole('button', { name: 'Dark mode' }).click()
    await wallet.setViewportSize({ width, height: 900 })
    await expect(wallet.locator('html')).toHaveAttribute('data-theme', theme)
    expect(await wallet.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await wallet.screenshot({
      path: info.outputPath('synthetic', `credits-${theme}-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    })
  }
})

test('Wallet opens demo credits and late reimbursements leave the next period intact', async ({
  extension,
}) => {
  const wallet = await setupWallet(extension, ['Sapphire Reserve'])
  const stored = () =>
    extension.worker.evaluate(async () => ({
      local: await chrome.storage.local.get(null),
      session: await chrome.storage.session.get(null),
    }))
  const before = await stored()
  await wallet.getByRole('button', { name: /View demo credits/i }).click()
  await expect(wallet.getByRole('tab', { name: 'Credits' })).toHaveAttribute('aria-selected', 'true')
  const panel = wallet.locator('#credits-panel')
  const row = (hasText: string) => panel.locator('.credit-row').filter({ hasText })
  const next = panel.getByRole('button', { name: 'Next update' })
  const previous = panel.getByRole('button', { name: 'Previous update' })
  await expect(previous).toBeDisabled()
  await panel.getByRole('button', { name: /Uber Cash/ }).click()
  await expect(wallet.getByRole('dialog', { name: 'Uber Cash' })).toContainText(/unknown|unavailable/i)
  await wallet.keyboard.press('Escape')
  await panel.getByRole('button', { name: /Reminders/ }).click()
  await wallet.getByLabel('When to remind me').selectOption('3')
  await wallet.getByRole('button', { name: 'Save for demo' }).click()
  await next.click()
  await expect(panel).toContainText('Grubhub')
  await expect(panel).toContainText('$10 expected')
  await expect(row('Dining partners')).toHaveCount(0)
  await next.click()
  const travel = row('Travel credit')
  await expect(travel).toContainText('$20 left')
  await expect(travel).toContainText('$65 pending')
  await travel.click()
  await expect(wallet.getByRole('dialog', { name: 'Travel credit' })).toContainText('United Airlines')
  await wallet.keyboard.press('Escape')
  await next.click()
  await expect(travel).toContainText('$20 left')
  await expect(travel).toContainText('$280 of $300 used')
  await expect(travel).not.toContainText('$65 pending')
  await next.click()
  await expect(row('Dining partners')).toContainText('$10 left')
  await next.click()
  await expect(next).toBeDisabled()
  await expect(row('Dining partners')).toContainText('$10 left')
  await expect(row('Dining partners')).toContainText('$0 of $10 used')
  await previous.click()
  await expect(panel).toContainText('$10 expected')
  await wallet.getByRole('tab', { name: 'Overview' }).click()
  await expect(wallet.getByRole('button', { name: /View credits/i })).toContainText('$17 in unused credits')
  expect(await stored()).toEqual(before)
})

test('Spending explains missed rewards and keeps demo point values out of storage', async ({
  extension,
}) => {
  const wallet = await setupWallet(extension, ['Sapphire Reserve'])
  const stored = () =>
    extension.worker.evaluate(async () => ({
      local: await chrome.storage.local.get(null),
      session: await chrome.storage.session.get(null),
    }))
  const before = await stored()
  await section(wallet, 'Spending')
  const spending = wallet.locator('#spending')
  await expect(spending).toContainText('$6.14')
  await spending.getByRole('button', { name: /Review purchases/ }).click()
  const review = wallet.getByRole('dialog', { name: 'Potential extra rewards' })
  await review.getByRole('button', { name: /Whole Foods Market/ }).click()
  await expect(wallet.getByRole('dialog', { name: 'Whole Foods Market' })).toContainText('$1.65 more')
  await wallet.keyboard.press('Escape')
  await spending.getByRole('button', { name: 'View estimated rewards and point values' }).click()
  const rewards = wallet.getByRole('dialog', { name: 'Estimated rewards' })
  await rewards.getByRole('button', { name: 'Adjust point values' }).click()
  const demo = wallet.getByRole('dialog', { name: 'Demo settings' })
  await demo.getByLabel('Ultimate Rewards cents per point').fill('1.5')
  await demo.getByRole('button', { name: 'Apply to demo' }).click()
  await expect(spending).toContainText('$149.21')
  expect(await stored()).toEqual(before)
  await wallet.reload()
  await section(wallet, 'Spending')
  await expect(spending).toContainText('$126.58')
})

async function openNextCard(wallet: Page) {
  await section(wallet, 'Spending')
  await wallet.getByRole('button', { name: 'Compare cards', exact: true }).click()
  const dialog = wallet.getByRole('dialog', { name: 'Your next card' })
  const candidates = dialog.locator('button[data-candidate]')
  await expect(candidates.first()).toHaveAttribute('data-candidate', 'us-amex-platinum')
  return { dialog, candidates }
}

test('Spending reranks next cards as credits, Prime and the minimum change without saving', async ({
  extension,
}, info) => {
  const wallet = await setupWallet(extension, [])
  const stored = () =>
    extension.worker.evaluate(async () => ({
      local: await chrome.storage.local.get(null),
      session: await chrome.storage.session.get(null),
    }))
  const before = await stored()
  await wallet.setViewportSize({ width: 1360, height: 900 })
  const { dialog, candidates } = await openNextCard(wallet)
  const credits = dialog.getByRole('switch', { name: 'Include credits and perks' })
  await expect(credits).toBeChecked()
  await expect(candidates.first()).toContainText('$2,182')
  await expect(dialog.getByText('Break-even', { exact: true })).toBeVisible()
  await expect(dialog).toContainText('Use $812.30 of $2,994.40 in annual benefits (27.2%) to break even.')
  await expect(dialog).toContainText('Without credits −$812.30')
  await expect(wallet.locator('html')).toHaveAttribute('data-theme', 'dark')
  for (const width of [1360, 375]) {
    await wallet.setViewportSize({ width, height: 900 })
    expect(
      await dialog.evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return rect.left >= 0 && rect.right <= innerWidth && element.scrollWidth <= element.clientWidth
      }),
    ).toBe(true)
    await wallet.screenshot({
      path: info.outputPath('synthetic', 'next-card-dark-' + width + '.png'),
      animations: 'disabled',
    })
  }

  const breakdown = dialog.locator('summary').filter({ hasText: 'Credits and perks' })
  await breakdown.click()
  await expect(dialog.getByText(/Equinox/).first()).toBeVisible()
  await breakdown.click()
  await candidates.nth(1).click()
  await expect(candidates.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog).toContainText('Without credits −$350.00')
  await credits.click()
  await expect(credits).not.toBeChecked()
  await expect(candidates.first()).toHaveAttribute('aria-pressed', 'true')
  await expect(candidates.first()).toHaveAttribute('data-candidate', 'us-chase-amazon-prime')
  await expect(candidates.first()).toContainText('$108')
  await expect(dialog).toContainText(/no credits needed/i)
  await dialog.locator('summary').filter({ hasText: 'Comparison settings' }).click()
  const prime = dialog.getByRole('switch', { name: 'Have Prime' })
  await expect(prime).toBeChecked()
  await prime.click()
  await expect(prime).not.toBeChecked()
  await expect(dialog.locator('button[data-candidate="us-chase-amazon-prime"]')).toHaveCount(0)
  await expect(candidates.first()).toBeVisible()
  await dialog.getByLabel('Minimum per year').selectOption('250')
  await expect(dialog.getByText('Keep your current wallet')).toBeVisible()
  await expect(candidates).toHaveCount(0)
  expect(await stored()).toEqual(before)
})

test('Spending excludes held cards only when the user opts into comparing their wallet', async ({
  extension,
}) => {
  const wallet = await setupWallet(extension, ['Amex Platinum'])
  const { dialog, candidates } = await openNextCard(wallet)
  const useWallet = dialog.getByRole('switch', { name: 'Use my wallet' })
  await expect(useWallet).not.toBeChecked()
  await useWallet.click()
  await expect(useWallet).toBeChecked()
  await expect(dialog.locator('button[data-candidate="us-amex-platinum"]')).toHaveCount(0)
  await expect(candidates.first()).toBeVisible()
  await wallet.reload()
  const accounts = wallet.locator('details.account')
  await expect(accounts).toHaveCount(1)
  await expect(accounts.locator(':scope > summary')).toContainText('American Express Platinum')
})

test('all catalog images load locally and the same artwork follows the card to checkout', async ({
  extension,
}, info) => {
  const { context } = extension
  const wallet = await setupWallet(extension, [
    'Freedom Unlimited',
    'Sapphire Preferred',
    'Sapphire Reserve',
  ])
  const path = (name: string) => info.outputPath('synthetic', name + '.png')
  await openCatalog(wallet)
  const images = wallet.locator('.catalog-list .card-art img')
  await expect(images).toHaveCount(50)
  const sources = await images.evaluateAll(async (nodes: HTMLImageElement[]) =>
    Promise.all(nodes.map(async (img) => {
      await img.decode()
      return { source: img.src, width: img.naturalWidth }
    })),
  )
  expect(new Set(sources.map((row) => row.source)).size).toBe(50)
  for (const { source, width } of sources) {
    expect(source.startsWith(extension.origin + '/cards/')).toBe(true)
    expect(width).toBeGreaterThan(200)
  }
  await closeCatalog(wallet)
  const preferredRow = wallet.locator('.account').filter({ hasText: 'Sapphire Preferred' })
  const face = preferredRow.locator('summary .card-art img')
  const preferred = await face.getAttribute('src')
  expect(preferred).toContain('sapphire-preferred')
  await preferredRow.locator('summary').first().click()
  await expect(preferredRow.locator('.account-preview .card-art img')).toHaveAttribute('src', preferred!)
  await preferredRow.locator('summary').first().click()
  await wallet.locator('#wallet .comparison').screenshot({ path: path('chase-wallet') })

  const page = await context.newPage()
  await page.route(expedia, (route) =>
    route.fulfill({
      headers: { 'content-security-policy': "default-src 'none'; img-src 'none'" },
      contentType: 'text/html',
      body: merchantPage.replace('$120.00', '$898.56'),
    }),
  )
  await page.goto(expedia)
  const panel = page.locator('[data-card-router]')
  await expect(panel).toBeVisible()
  const browser = await context.newCDPSession(page)
  // Check what assistive technology can read without opening the shadow root to stores.
  const accessible = async () =>
    (await browser.send('Accessibility.getFullAXTree')).nodes
      .filter((node) => node.role?.value === 'StaticText')
      .map((node) => node.name?.value)
      .join(' ')
  await expect.poll(accessible).toContain('Chase Sapphire Preferred')
  const summary = await accessible()
  expect(summary).toContain('$17.97 est. rewards')
  expect(summary).not.toMatch(/Merchant coding|Recommended card|Sapphire Reserve|Freedom Unlimited/)
  expect(await panel.evaluate((host) => host.shadowRoot)).toBeNull()
  // The only canvas on this fixture is the decoded card thumbnail. A text-only
  // fallback would otherwise pass all the accessible-name assertions.
  const tree = await browser.send('DOM.getDocument', { depth: -1, pierce: true })
  expect(JSON.stringify(tree.root)).toContain('"nodeName":"CANVAS"')
  expect(JSON.stringify(tree.root)).toContain('Topdeck · Show or hide reward details')
  await panel.screenshot({ path: path('hotel-suggestion') })
  await panel.click({ position: { x: 47, y: 34 } })
  await expect.poll(accessible).toContain('Other cards')
  const comparison = await accessible()
  expect(comparison).toContain('How it adds up')
  expect(comparison).toContain('Chase Sapphire Reserve')
  expect(comparison).toContain('Chase Freedom Unlimited')
  expect(comparison).toContain('1,797.12')
  expect(comparison).not.toContain('Merchant coding may vary')
  await panel.screenshot({ path: path('hotel-comparison') })
  await page.keyboard.press('Escape')
  await expect.poll(accessible).not.toContain('Other cards')
  await expect(panel).toBeVisible()
  await page.keyboard.press('Enter')
  await expect.poll(accessible).toContain('Other cards')
  await page.locator('section strong').evaluate((el) => {
    el.textContent = '$300.00'
  })
  await expect.poll(accessible).toContain('$6.00 est. rewards')
  expect(await accessible()).not.toContain('$17.97')
  await page.setViewportSize({ width: 350, height: 400 })
  await panel.click({ position: { x: 40, y: 30 } })
  await expect.poll(accessible).toContain('Other cards')
  const bounds = (await panel.boundingBox())!
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(350)
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(400)
  await panel.screenshot({ path: path('hotel-narrow') })
  await panel.click({ position: { x: bounds.width - 20, y: 18 } })
  await expect(panel).toHaveCount(0)
  await page.locator('section strong').evaluate((el) => {
    el.textContent = '$900.00'
  })
  // The badge is unchanged. Wait for the latest total before reading the popup.
  await expect.poll(() => badgeFor(extension.worker, 'www.expedia.com')).toMatchObject({
    text: 'CSP',
    amountCents: 90000,
  })
  const popup = await popupFor(extension, page)
  await expect(popup.locator('.featured .card-art img')).toHaveAttribute('src', preferred!)
  await expect(popup.locator('.reward strong')).toHaveText('$18.00')
  await expect(panel).toHaveCount(0)
  await popup.close()
  await browser.detach()
})

test('Atlas compares real card rates and remembers the chosen categories', async ({
  extension,
}, info) => {
  const wallet = await setupWallet(extension, ['Sapphire Reserve', 'Amex Gold', 'Sapphire Preferred'])
  const screenshot = (name: string) => info.outputPath('synthetic', name + '.png')
  const mode = wallet.getByLabel('Compare by')
  const rows = wallet.locator('.account > summary')
  const reserve = rows.filter({ hasText: 'Sapphire Reserve' })
  const preferred = rows.filter({ hasText: 'Sapphire Preferred' })
  await wallet.setViewportSize({ width: 1360, height: 868 })
  await expect(mode).toHaveValue('rate')
  await expect(reserve.locator('.win')).toContainText(['4×'])
  await expect(rows.filter({ hasText: 'Gold' }).locator('.win')).toContainText(['4×', '4×'])
  await expect(preferred.locator('.win')).toContainText(['3×'])
  await expect(rows.locator('.win')).toHaveCount(4)
  await wallet.screenshot({ path: screenshot('atlas-dark-wallet') })
  await wallet.getByRole('button', { name: 'Dark mode' }).click()
  await expect(wallet.locator('html')).toHaveAttribute('data-theme', 'light')
  await wallet.screenshot({ path: screenshot('atlas-light-wallet'), animations: 'disabled' })

  for (const width of [1024, 768, 390, 320]) {
    await wallet.setViewportSize({ width, height: 720 })
    expect(
      await wallet.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `Wallet should fit the viewport at ${width}px`,
    ).toBe(true)
  }
  await wallet.screenshot({ path: screenshot('atlas-narrow-wallet'), fullPage: true })
  await wallet.getByRole('button', { name: 'Edit categories' }).click()
  const dialog = wallet.getByRole('dialog', { name: 'Edit categories' })
  const hotels = dialog.getByRole('checkbox', { name: 'Direct hotels' })
  await expect(hotels).toBeDisabled()
  await dialog.getByRole('checkbox', { name: 'Select streaming' }).uncheck()
  await hotels.check()
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(dialog).toBeHidden()
  await wallet.reload()
  await wallet.setViewportSize({ width: 1360, height: 868 })
  await expect(wallet.locator('.column-headings')).toContainText('Direct hotels')
  await expect(preferred.locator('.win')).toHaveCount(0)
  await expect(reserve.locator('.win')).toContainText(['4×', '4×'])

  // A saved point value should change the comparison without changing the raw earn rates.
  await mode.selectOption('value')
  await expect(reserve.locator('.win')).toContainText(['4%', '4%'])
  await section(wallet, 'Settings')
  await wallet.getByLabel('Ultimate Rewards cents per point').fill('1.5')
  // Open the shortcut in a second tab while leaving the unsaved draft in Settings.
  const simulator = await extension.context.newPage()
  await simulator.goto(extension.origin + '/simulator.html')
  const estimate = simulator.locator('#simulator .reward strong')
  await expect(estimate).toHaveText('$4.80')
  await wallet.bringToFront()
  await wallet.getByRole('button', { name: 'Save settings' }).click()
  await expect(wallet.getByText('Settings saved', { exact: true })).toBeVisible()
  await expect(estimate).toHaveText('$7.20')
  await simulator.close()
  await section(wallet, 'Wallet')
  await expect(reserve.locator('.win')).toContainText(['6%', '4.5%', '6%'])
  await mode.selectOption('rate')
  await expect(reserve.locator('.win')).toContainText(['4×', '4×'])
})

test('drag, keyboard and move controls save wallet order and break exact checkout ties', async ({
  extension,
}, info) => {
  const { context, worker } = extension
  const wallet = await setupWallet(extension, ['Sapphire Preferred', 'Sapphire Reserve'])
  await wallet.setViewportSize({ width: 1280, height: 960 })
  const names = wallet.locator('.account > summary .product b')
  const reserve = wallet.getByRole('button', { name: /^Reorder .*Sapphire Reserve/ })
  const preferred = wallet.getByRole('button', { name: /^Reorder .*Sapphire Preferred/ })
  const initial = ['Sapphire Preferred', 'Sapphire Reserve']
  const reversed = [...initial].reverse()
  const store = await context.newPage()
  await store.goto(nike)
  const badge = () => badgeFor(worker, 'www.nike.com')
  await expect.poll(badge).toMatchObject({ text: 'CSP' })
  await wallet.bringToFront()

  // Cross the first row's midpoint while the lower handle owns pointer capture.
  const from = (await reserve.boundingBox())!
  const to = (await preferred.boundingBox())!
  const lower = from.y + from.height / 2
  const upper = to.y + 4 // Off-center so the dragged card still has to settle on release.
  const moveTo = (y: number) => wallet.mouse.move(from.x + from.width / 2, y, { steps: 8 })
  const expectSlot = (handle: typeof reserve, y: number) =>
    expect.poll(() => handle.evaluate((el) => el.getBoundingClientRect().top)).toBeCloseTo(y, 0)
  const savedOrder = () =>
    worker.evaluate(async () =>
      ((await chrome.storage.local.get('profile')).profile as Profile).wallet.map((a) => a.id),
    )
  const before = await savedOrder()
  for (const cancel of [true, false]) {
    await moveTo(lower)
    await wallet.mouse.down()
    await moveTo(upper)
    // Preferred should fill the old slot before release, then follow a change in direction.
    await expectSlot(preferred, from.y)
    expect(await savedOrder()).toEqual(before)
    if (cancel) {
      await wallet.screenshot({ path: info.outputPath('synthetic', 'wallet-drag.png') })
      await moveTo(lower)
      await expectSlot(preferred, to.y)
      await moveTo(upper)
      await expectSlot(preferred, from.y)
      await wallet.keyboard.press('Escape')
    }
    await wallet.mouse.up()
    await expect(names).toContainText(cancel ? initial : reversed)
    await expectSlot(preferred, cancel ? to.y : from.y)
    await expectSlot(reserve, cancel ? from.y : to.y)
    await expect.poll(savedOrder).toEqual(cancel ? before : [...before].reverse())
    await expect(wallet.locator('.account[open]')).toHaveCount(0)
  }
  await expect.poll(badge).toMatchObject({ text: 'CSR' })
  await wallet.reload()
  await expect(names).toContainText(reversed)
  const preview = await context.newPage()
  await preview.goto(extension.origin + '/simulator.html')
  const simulator = preview.locator('#simulator')
  const merchant = simulator.getByRole('combobox', { name: 'Merchant', exact: true })
  await merchant.fill('nike.com')
  await expect(simulator.locator('.best')).toContainText('Tied for best')
  await expect(simulator.getByTestId('winner')).toHaveText('Sapphire Reserve')
  await wallet.bringToFront()
  await reserve.press('ArrowDown')
  await expect(names).toContainText(initial)
  await expect.poll(badge).toMatchObject({ text: 'CSP' })
  await reserve.press('ArrowUp')
  await expect(names).toContainText(reversed)
  await expect.poll(badge).toMatchObject({ text: 'CSR' })
  await reserve.click()
  await expect(wallet.getByRole('button', { name: 'Move up' })).toBeDisabled()
  await wallet.screenshot({ path: info.outputPath('synthetic', 'wallet-move.png') })
  await wallet.getByRole('button', { name: 'Move down' }).click()
  await expect(names).toContainText(initial)
  await expect.poll(badge).toMatchObject({ text: 'CSP' })
  await expect(simulator.getByTestId('winner')).toHaveText('Sapphire Preferred')
  await expect(merchant).toHaveValue('nike.com')
  await preview.close()
  // The higher-earning card still wins even in second place.
  await store.goto(delta)
  await expect.poll(() => badgeFor(worker, 'www.delta.com')).toMatchObject({ text: 'CSR' })

  // A tall, expanded row only needs to cross the shorter neighbor's midpoint.
  await wallet.bringToFront()
  await wallet.locator('.account > summary').nth(1).click()
  await reserve.dragTo(preferred)
  await expect(names).toContainText(reversed)
  await expect(wallet.locator('.account[open]')).toContainText('Sapphire Reserve')
  await expect.poll(savedOrder).toEqual([...before].reverse())
})

test('quick removal targets one account, restores its settings and position, then expires', async ({
  extension,
}, info) => {
  const { worker } = extension
  const wallet = await setupWallet(extension, ['Sapphire Reserve'])
  const stored = () =>
    worker.evaluate(async () => (await chrome.storage.local.get('profile')).profile as Profile)
  await openCatalog(wallet)
  await wallet.getByRole('button', { name: 'More options for Sapphire Reserve' }).click()
  await wallet.getByRole('button', { name: 'Add another account' }).click()
  await expect(cardConfirmation(wallet)).toBeVisible()
  await wallet.getByRole('button', { name: 'Add Apple Card', exact: true }).click()
  await expect.poll(async () => (await stored()).wallet.length).toBe(3)
  await closeCatalog(wallet)
  const before = await stored()
  const [first, duplicate, apple] = before.wallet
  expect(duplicate.cardId).toBe(first.cardId)
  expect(duplicate.alias).toBeTruthy()
  await wallet.setViewportSize({ width: 1280, height: 960 })
  await wallet.getByRole('button', { name: 'Dark mode' }).click()
  const rows = wallet.locator('.arrange')
  const remove = rows.nth(1).locator('.row-trash')
  await rows.nth(1).hover()
  await expect(remove).toHaveCSS('opacity', '1')
  await wallet.screenshot({ path: info.outputPath('synthetic', 'wallet-remove.png') })
  await remove.click()
  const undo = wallet.getByRole('button', { name: 'Undo', exact: true })
  await expect(undo).toBeVisible()
  await expect(wallet.locator('.account[open]')).toHaveCount(0)
  await expect.poll(async () => (await stored()).wallet).toEqual([first, apple])
  await undo.click()
  await expect.poll(stored).toEqual(before)
  await wallet.reload()
  await expect(rows.nth(1)).toContainText(duplicate.alias!)

  await wallet.setViewportSize({ width: 320, height: 620 })
  await wallet.mouse.move(0, 0)
  const last = rows.last().locator('.row-trash')
  await last.focus()
  await expect(last).toHaveCSS('opacity', '1')
  await wallet.clock.install()
  await last.press('Enter')
  await expect(undo).toBeVisible()
  await expect.poll(async () => (await stored()).wallet).toEqual([first, duplicate])
  await expect(undo).toBeInViewport({ ratio: 1 })
  await wallet.screenshot({ path: info.outputPath('synthetic', 'wallet-undo-narrow.png') })
  await wallet.clock.fastForward(5_000)
  await expect(undo).toBeVisible()
  await wallet.clock.fastForward(6_000)
  await expect(undo).toBeHidden()
  await wallet.reload()
  await expect(rows).toHaveCount(2)
  await expect(rows.filter({ hasText: 'Apple Card' })).toHaveCount(0)
})

test('a collapsed custom card requires confirmation before its definition is deleted', async ({
  extension,
}) => {
  const wallet = await setupWallet(extension, [])
  await openCatalog(wallet)
  await wallet.getByRole('button', { name: 'Add custom card' }).click()
  await wallet.getByLabel('Card name').fill('Sample cash')
  await wallet.getByRole('button', { name: 'Save card' }).click()
  const remove = wallet.getByRole('button', { name: /^Remove .*Sample cash/ })
  const dialog = wallet.getByRole('dialog', { name: 'Delete custom card?' })
  await expect(wallet.locator('.grip')).toHaveCount(0)
  await remove.click()
  await expect(dialog).toContainText('Sample cash')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(wallet.locator('.account[open]')).toHaveCount(0)
  await remove.click()
  await dialog.getByRole('button', { name: 'Delete card', exact: true }).click()
  await expect(wallet.getByRole('heading', { name: 'Start with the cards you carry' })).toBeVisible()
  await expect(wallet.getByRole('button', { name: 'Undo', exact: true })).toHaveCount(0)
  await expect
    .poll(() => extension.worker.evaluate(async () => (await chrome.storage.local.get('profile')).profile))
    .toMatchObject({ wallet: [], custom: [] })
})

test('Atlas switches appearance across the wallet, popup, checkout and demo without changing the wallet', async ({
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
  await expect(wallet.getByLabel('Compare by')).toHaveValue('value')
  await openCatalog(wallet)
  await wallet.keyboard.press('Escape')
  await expect(wallet.getByRole('dialog')).toBeHidden()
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
  await expect(popup).toHaveTitle('Topdeck')
  await expect(popup.locator('.brand')).toHaveText('Topdeck')
  await expect(popup.locator('.brand svg')).toBeVisible()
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
  await openCatalog(wallet)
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
  await closeCatalog(wallet)
  await wallet.screenshot({ path: screenshot('vault-light-wallet') })
  const demo = await context.newPage()
  await demo.goto(origin + '/demo.html')
  await expectTheme(demo, 'light')
  await toggle(wallet).click()
  await expectTheme(wallet, 'dark')
  await expectTheme(demo, 'dark')
  expect(await stored()).toEqual(before)
})

test('an owned product needs an explicit second account action in the catalog', async ({
  extension,
}, info) => {
  const wallet = await setupWallet(extension, [])
  const session = await extension.context.newCDPSession(wallet)
  const deprecations: string[] = []
  session.on('Log.entryAdded', ({ entry }) => {
    if (entry.source === 'deprecation') deprecations.push(entry.text)
  })
  await session.send('Log.enable')
  await wallet.setViewportSize({ width: 390, height: 680 })
  await openCatalog(wallet)
  await wallet.getByLabel('Search cards').fill('Sapphire')
  const preferred = wallet.locator('.catalog').filter({ hasText: 'Sapphire Preferred' })
  await preferred.getByRole('button', { name: 'Add Sapphire Preferred' }).click()
  await expect(cardConfirmation(wallet)).toBeVisible()
  const status = preferred.getByText('In wallet', { exact: true })
  await expect(preferred.getByRole('button', { name: /^(Add|In wallet)/ })).toHaveCount(0)
  await status.click()

  const options = preferred.getByRole('button', { name: 'More options for Sapphire Preferred' })
  const another = wallet.getByRole('button', { name: 'Add another account' })
  await expect(another).toBeHidden()
  await options.press('Enter')
  await expect(another).toBeFocused()
  await expect(another).toBeInViewport({ ratio: 1 })
  await wallet.screenshot({ path: info.outputPath('synthetic', 'catalog-account-menu.png') })
  await wallet.keyboard.press('Escape')
  await expect(another).toBeHidden()
  await expect(options).toBeFocused()
  await closeCatalog(wallet)
  await expect(wallet.locator('details.account')).toHaveCount(1)

  await openCatalog(wallet)
  await options.press('Enter')
  await expect(another).toBeFocused()
  await wallet.keyboard.press('Enter')
  await expect(another).toBeHidden()
  await expect(options).toBeFocused()
  await expect(cardConfirmation(wallet)).toBeVisible()
  await closeCatalog(wallet)
  await wallet.reload()
  await expect(wallet.locator('details.account')).toHaveCount(2)
  await expect(wallet.locator('.arrange').nth(1)).toContainText('CSP2')
  expect(deprecations.join('\n')).not.toContain('position-visibility')
})

test('catalog filters by issuer and search without changing the wallet or its settings', async ({
  extension,
}, info) => {
  const wallet = await setupWallet(extension, ['Sapphire Reserve'])
  await openCatalog(wallet)
  const issuer = wallet.getByLabel('Filter by issuer')
  const search = wallet.getByLabel('Search cards')
  const results = wallet.getByRole('region', { name: 'Card results' })
  const rows = results.locator('.catalog')
  const save = wallet.getByRole('button', { name: 'Save settings' })
  const count = await rows.count()
  await expect(issuer).toHaveValue('')
  await issuer.selectOption({ label: 'Chase' })
  await expect(results.getByText('Prime Visa', { exact: true })).toBeVisible()
  await expect(results.getByText('Amex Gold', { exact: true })).toHaveCount(0)
  await search.fill('sapphire')
  await expect(rows).toHaveCount(2)
  await expect(rows).toContainText(['Sapphire Preferred', 'Sapphire Reserve'])
  await expect(wallet.getByText('2 of ' + count + ' US products')).toBeVisible()
  await expect(save).toBeHidden()
  await wallet.screenshot({ path: info.outputPath('synthetic', 'catalog-issuer.png'), fullPage: true })
  await closeCatalog(wallet)
  await openCatalog(wallet)
  await expect(issuer).toHaveValue('')
  await expect(search).toHaveValue('')
  await expect(rows).toHaveCount(count)
  await search.fill('sapphire')
  await issuer.selectOption({ label: 'American Express' })
  await expect(rows).toHaveCount(0)
  await wallet.getByRole('button', { name: 'Clear filters' }).click()
  await expect(issuer).toHaveValue('')
  await expect(search).toHaveValue('')
  await expect(rows).toHaveCount(count)
  await closeCatalog(wallet)
  await expect(wallet.locator('details.account')).toHaveCount(1)
  await expect(save).toBeHidden()
})

test('optional Google sign-in survives a reload and leaves the local wallet usable offline', async ({
  extension,
}, info) => {
  const wallet = await setupWallet(extension, ['Sapphire Reserve', 'Amex Gold'])
  const stored = () =>
    extension.worker.evaluate(async () => (await chrome.storage.local.get('profile')).profile)
  const before = await stored()
  const origin = 'http://localhost:3000'
  const email = 'maya@example.com'

  // Exercise the real extension client without contacting Google or any server on the test host.
  await wallet.addInitScript(({ origin, email }) => {
    const user = { name: 'Maya Lee', email }
    const code = 'A'.repeat(43)
    const token = 'E'.repeat(43)
    let challenge: string | null = null
    let staleReply = true
    Object.assign(chrome.permissions, { request: async () => true, contains: async () => true })
    Object.assign(chrome.identity, {
      async launchWebAuthFlow({ url, interactive }: { url: string; interactive: boolean }) {
        const login = new URL(url)
        const state = login.searchParams.get('state')
        challenge = login.searchParams.get('challenge')
        if (!interactive || login.origin !== origin || login.pathname !== '/connect' || !state || !challenge)
          throw Error('Invalid sign-in request')
        const reply = new URLSearchParams({ state: staleReply ? 'stale' : state, code })
        staleReply = false
        return chrome.identity.getRedirectURL('topdeck') + '#' + reply
      },
    })
    const original = window.fetch
    window.fetch = async (input, init) => {
      const req = new Request(input, init)
      if (!req.url.startsWith(origin + '/')) return original(input, init)
      if (sessionStorage.getItem('offline')) throw TypeError('Offline')
      if (req.url === origin + '/api/extension/exchange' && req.method === 'POST') {
        const body = await req.json()
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body.verifier))
        const proof = btoa(String.fromCharCode(...new Uint8Array(digest)))
          .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
        if (proof === challenge && body.code === code && Object.keys(body).length === 2)
          return Response.json({ token, user })
      }
      if (req.url === origin + '/api/extension/session' &&
          req.headers.get('authorization') === 'Bearer ' + token) {
        if (req.method === 'GET') return Response.json({ user })
        if (req.method === 'DELETE') {
          sessionStorage.setItem('revoked', 'yes')
          return new Response(null, { status: 204 })
        }
      }
      return new Response(null, { status: 401 })
    }
  }, { origin, email })
  await wallet.reload()
  await section(wallet, 'Settings')
  const account = wallet.getByRole('region', { name: 'Account', exact: true })
  const button = (name: string) => account.getByRole('button', { name, exact: true })
  await button('Set up sign-in').click()
  await wallet.setViewportSize({ width: 375, height: 760 })
  await expect(account).toContainText(new URL(extension.origin).hostname)
  await account.getByLabel('Topdeck server URL').fill(origin)
  expect(await wallet.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await account.screenshot({ path: info.outputPath('synthetic', 'account-setup.png') })
  // A callback from another sign-in attempt must never sign in or change the wallet.
  await button('Sign in with Google').click()
  await expect(account.getByRole('alert')).toBeVisible()
  await expect(account).not.toContainText(email)
  expect(await stored()).toEqual(before)
  await button('Sign in with Google').click()
  await expect(account).toContainText(email)
  await wallet.setViewportSize({ width: 1280, height: 820 })
  await wallet.reload()
  await section(wallet, 'Settings')
  await expect(account).toContainText(email)
  await account.screenshot({ path: info.outputPath('synthetic', 'account-signed-in.png') })
  await wallet.evaluate(() => sessionStorage.setItem('offline', 'yes'))
  await wallet.reload()
  await expect(wallet.locator('details.account')).toHaveCount(2)
  await section(wallet, 'Settings')
  await expect(button('Retry')).toBeVisible()
  await wallet.evaluate(() => sessionStorage.removeItem('offline'))
  await button('Retry').click()
  await expect(button('Retry')).toBeHidden()
  await expect(account).toContainText(email)
  await button('Sign out').click()
  await expect(button('Change server')).toBeVisible()
  expect(await wallet.evaluate(() => sessionStorage.getItem('revoked'))).toBe('yes')
  await wallet.reload()
  await section(wallet, 'Settings')
  await expect(button('Sign in with Google')).toBeVisible()
  await expect(account).not.toContainText(email)
  expect(await stored()).toEqual(before)

  // Only the explicit full reset should forget the user's selected server.
  await wallet.getByRole('button', { name: 'Reset all local data' }).click()
  await wallet.getByRole('button', { name: 'Clear wallet and settings' }).click()
  await expect(button('Set up sign-in')).toBeVisible()
})

test('Settings keeps rewards and checkout changes in one draft until saved', async ({
  extension,
}, info) => {
  const { context, worker } = extension
  const wallet = await setupWallet(extension, ['Sapphire Reserve', 'Amex Gold'])
  const stored = () =>
    worker.evaluate(async () => (await chrome.storage.local.get('profile')).profile as Profile)
  const before = { ...(await stored()), muted: ['nike'], overrides: { amazon: 'dining' } }
  const seeded = await wallet.evaluate(
    (profile) => chrome.runtime.sendMessage({ type: 'save', profile }),
    before,
  )
  expect(seeded.ok).toBe(true)
  await wallet.reload()
  const bar = wallet.locator('.settings-actions')
  const save = wallet.getByRole('button', { name: 'Save settings' })
  const discard = wallet.getByRole('button', { name: 'Discard', exact: true })
  const value = wallet.getByLabel('Ultimate Rewards cents per point')
  const program = wallet.getByLabel('Earn first')
  const suggestions = wallet.getByLabel('Show checkout suggestions')
  await expect(wallet.getByRole('navigation').getByRole('button')).toHaveText([
    'Wallet',
    'Spending',
    'Settings',
  ])
  await section(wallet, 'Settings')
  await expect(wallet.getByRole('heading', { level: 1 })).toHaveText('Settings')
  await expect(wallet.getByRole('heading', { level: 2 })).toHaveText([
    'Account',
    'Rewards optimization',
    'Checkout experience',
    'Privacy & data',
  ])
  await expect(value).toBeVisible()
  await expect(suggestions).toBeVisible()
  await expect(wallet.getByText(/Saved locally|Card changes saved|Settings saved/)).toHaveCount(0)
  await expect(bar).toBeHidden()
  const captureSettings = async (theme: 'light' | 'dark', width: number) => {
    await wallet.setViewportSize({ width, height: 720 })
    await expect(wallet.locator('html')).toHaveAttribute('data-theme', theme)
    expect(await wallet.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await wallet.screenshot({
      path: info.outputPath('synthetic', `settings-${theme}-${width}.png`),
      fullPage: true,
    })
  }
  await captureSettings('dark', 1280)
  await wallet.getByRole('button', { name: 'Dark mode' }).click()
  await captureSettings('light', 320)
  await captureSettings('light', 1280)
  await wallet.getByRole('button', { name: 'Preferred currency' }).click()
  await program.selectOption('Ultimate Rewards')
  await value.fill('1.5')
  await suggestions.uncheck()
  await wallet.getByRole('button', { name: 'Unmute nike' }).click()
  await wallet.getByRole('button', { name: /Forget amazon/ }).click()
  await expect(bar).toContainText('Unsaved settings')
  expect(await stored()).toEqual(before)

  // Focus changes and an unrelated card save must neither publish nor erase the draft.
  const store = await context.newPage()
  await store.goto(delta)
  const overlay = store.locator('[data-card-router]')
  await expect(overlay).toBeVisible()
  await wallet.bringToFront()
  await section(wallet, 'Wallet')
  await openCatalog(wallet)
  await wallet.getByLabel('Search cards').fill('Active Cash')
  await wallet.getByRole('button', { name: 'Add Active Cash', exact: true }).click()
  await expect(cardConfirmation(wallet)).toBeVisible()
  await closeCatalog(wallet)
  await expect(cardConfirmation(wallet)).toBeVisible()
  await expect(bar).toContainText('Unsaved settings')
  await expect.poll(async () => (await stored()).wallet.length).toBe(3)
  const afterAdd = await stored()
  expect(afterAdd.prefs).toEqual(before.prefs)
  expect(afterAdd).toMatchObject({
    overlays: before.overlays,
    muted: before.muted,
    overrides: before.overrides,
  })
  await expect(cardConfirmation(wallet)).toBeHidden()
  await section(wallet, 'Settings')
  await expect(value).toHaveValue('1.5')
  await expect(suggestions).not.toBeChecked()
  await expect(overlay).toBeVisible()
  await section(wallet, 'Wallet')

  // The actions should remain reachable even when the edited fields are offscreen.
  for (const width of [320, 1280]) {
    await wallet.setViewportSize({ width, height: width === 320 ? 540 : 720 })
    for (const edge of ['bottom', 'top']) {
      await wallet.evaluate((edge) => scrollTo(0, edge === 'top' ? 0 : document.body.scrollHeight), edge)
      await expect(bar).toBeInViewport({ ratio: 1 })
      await expect(discard).toBeInViewport({ ratio: 1 })
      await expect(save).toBeInViewport({ ratio: 1 })
    }
    const name = width === 320 ? 'settings-draft-narrow.png' : 'settings-draft.png'
    await wallet.screenshot({ path: info.outputPath('synthetic', name) })
  }

  await expect(suggestions).not.toBeInViewport()
  await save.click()
  await expect(wallet.getByText('Settings saved', { exact: true })).toBeVisible()
  await expect(bar).toBeHidden()
  await expect(overlay).toHaveCount(0)
  const saved = await stored()
  expect(saved.prefs).toMatchObject({
    mode: 'preferred',
    preferred: 'Ultimate Rewards',
    values: { 'Ultimate Rewards': 1.5 },
  })
  expect(saved.overlays).toBe(false)
  expect(saved.muted).toEqual([])
  expect(saved.overrides).toEqual({})
  await wallet.reload()
  await section(wallet, 'Settings')
  await expect(program).toHaveValue('Ultimate Rewards')
  await expect(value).toHaveValue('1.5')
  await expect(suggestions).not.toBeChecked()
  await expect(save).toBeHidden()
})

test('Fix point value returns to Settings from Wallet and Discard restores both sections', async ({
  extension,
}) => {
  const wallet = await setupWallet(extension, ['Sapphire Reserve'])
  const value = wallet.getByLabel('Ultimate Rewards cents per point')
  const save = wallet.getByRole('button', { name: 'Save settings' })
  const suggestions = wallet.getByLabel('Show checkout suggestions')
  await section(wallet, 'Settings')
  await suggestions.uncheck()
  await expect(save).toBeEnabled()
  const original = await value.inputValue()
  await value.fill('0')
  await value.blur()
  await expect(save).toBeDisabled()
  await section(wallet, 'Wallet')
  await expect(value).toBeHidden()
  await wallet.getByText('Fix point value', { exact: true }).click()
  await expect(value).toBeFocused()
  await expect(value).toBeInViewport()
  await wallet.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(value).toHaveValue(original)
  await expect(suggestions).toBeChecked()
  await expect(wallet.locator('.settings-actions')).toBeHidden()
  await expect(wallet.getByText('Settings saved', { exact: true })).toHaveCount(0)
})

test('Privacy & data requires confirmation before resetting the wallet and settings', async ({
  extension,
}) => {
  const wallet = await setupWallet(extension, ['Sapphire Reserve'])
  const stored = () =>
    extension.worker.evaluate(async () => (await chrome.storage.local.get('profile')).profile as Profile)
  await section(wallet, 'Settings')
  const suggestions = wallet.getByLabel('Show checkout suggestions')
  await suggestions.uncheck()
  await wallet.getByRole('button', { name: 'Save settings' }).click()
  await expect(wallet.getByText('Settings saved', { exact: true })).toBeVisible()
  const before = await stored()
  expect(before.overlays).toBe(false)
  const reset = wallet.getByRole('button', { name: 'Reset all local data' })
  const confirm = wallet.getByRole('button', { name: 'Clear wallet and settings' })
  await reset.click()
  await expect(confirm).toBeVisible()
  await wallet.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(confirm).toBeHidden()
  expect(await stored()).toEqual(before)
  await reset.click()
  await confirm.click()
  await expect.poll(stored).toMatchObject({ wallet: [], overlays: true, prefs: { mode: 'value' } })
  await wallet.reload()
  await expect(wallet.getByRole('heading', { name: 'Start with the cards you carry' })).toBeVisible()
  await expect(wallet.locator('details.account')).toHaveCount(0)
  await section(wallet, 'Settings')
  await expect(suggestions).toBeChecked()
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

test('catalog cards show their foreign transaction fee without an override', async ({
  extension,
}, info) => {
  const wallet = await setupWallet(extension, ['Sapphire Reserve', 'Freedom Unlimited'])
  for (const [name, fee] of [['Sapphire Reserve', '0%'], ['Freedom Unlimited', '3%']]) {
    const account = wallet.locator('details.account').filter({ hasText: name })
    await account.locator('summary.comparison-row').click()
    const display = account.locator('.account-fee')
    await expect(display).toBeVisible()
    await expect(display).toContainText('Foreign transaction fee')
    await expect(display).toContainText(fee)
    await expect(account.getByRole('spinbutton', { name: /foreign/i })).toHaveCount(0)
    await expect(account.getByLabel('Badge alias')).toBeEditable()
  }
  await wallet.screenshot({ path: info.outputPath('synthetic', 'catalog-fee.png'), fullPage: true })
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
  const fee = dialog.getByLabel('Foreign fee (%)')
  await openCatalog(wallet)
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
  await fee.fill('2.75')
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
  await expect(custom.locator('.win')).toContainText(['5%'])
  await custom.locator('summary').click()
  await custom.getByRole('button', { name: 'Edit custom card' }).click()
  await expect(rate).toHaveValue('4')
  await expect(fee).toHaveValue('2.75')
  await expect(dialog.getByLabel(/Your value/)).toHaveValue('1.25')
  await dialog.screenshot({ path: info.outputPath('synthetic', 'custom-editor.png') })
  await rate.fill('3')
  await fee.fill('1.5')
  await badge.fill('JET')
  await save.click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(deltaBadge).toMatchObject({ text: 'JET' })
  expect((await stored()).wallet).toEqual(original)
  await wallet.reload()
  await custom.locator('summary').click()
  await expect(custom).toContainText('1.5% foreign fee')
  await expect(custom.locator('.custom-rate')).toContainText('3×')
  await expect(custom.locator('.win')).toContainText(['3.75%'])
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

// Exercise both the curated directory and the imported V2 overlay. No
// account, cart or payment actions. A live run may only request public HTML.
for (const [store, url, title, name, category, badge, winner, value] of [
  ['Apple Store', 'https://www.apple.com/shop', /Apple Store/i, 'Apple', 'Retail', 'APPL', 'Apple Card', '$3.60'],
  ['Nike', 'https://www.nike.com/', /Nike/i, 'Nike', 'Retail', 'WF', 'Active Cash', '$2.40'],
  ['Rouses Markets', 'https://www.rouses.com/', /Rouses/i, 'Rouses Markets', 'Groceries', 'BCE', 'Blue Cash Everyday', '$3.60'],
] as const) {
  test('public ' + store + ' landing page in a fresh profile', { tag: '@live' }, async ({ extension }) => {
    const { context, worker } = extension
    await setupWallet(extension, [badge === 'BCE' ? 'Blue Cash Everyday' : 'Apple Card', 'Active Cash'])
    const page = await context.newPage()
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
    if (!response?.ok() || !title.test(await page.title())) {
      const status = response ? 'HTTP ' + response.status() : 'navigation unavailable'
      console.log('Skipping public store check', store, status)
      test.skip(true, 'Public store unavailable • ' + status)
    }
    const host = new URL(url).hostname
    expect(new URL(page.url()).hostname).toBe(host)
    await expect.poll(() => badgeFor(worker, host)).toMatchObject({ text: badge })
    await expect(page.locator('[data-card-router]')).toHaveCount(0)
    const popup = await popupFor(extension, page)
    await expect(popup.locator('.merchant h2')).toHaveText(name)
    await expect(popup.locator('.merchant small')).toHaveText(category + ' · Estimated')
    await expect(popup.getByTestId('winner')).toHaveText(winner)
    await popup.getByLabel('Total in USD').fill('120')
    await popup.getByLabel('Total in USD').press('Enter')
    await expect(popup.locator('.reward strong')).toHaveText(value)
    console.log('QA Public', store, '• HTTP', response?.status(), '•', category, badge, winner, value, 'for manual $120')
  })
}
