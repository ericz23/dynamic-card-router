import { fileURLToPath } from 'node:url'
import type { TabState } from '../../apps/extension/lib/state'
import { chromium, expect, test as base, type BrowserContext, type Worker } from '@playwright/test'

const extensionDir = fileURLToPath(new URL('../../apps/extension/.output/chrome-mv3', import.meta.url))
const checkout = 'https://www.amazon.com/checkout'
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
      // Fulfill exactly one fabricated merchant page. Fail closed for every
      // other HTTP(S) request, including images and form submissions.
      await context.route(/^https?:\/\//, (route) => {
        const req = route.request()
        return req.url() === checkout && req.isNavigationRequest() && req.method() === 'GET'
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
