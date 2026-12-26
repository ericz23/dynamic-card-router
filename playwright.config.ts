import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: !!process.env.CI,
  grepInvert: process.env.ROUTER_PUBLIC_STORE === '1' ? undefined : /@live/,
  timeout: 30_000,
  workers: 1,
  reporter: 'list',
  expect: { timeout: 7_500 },
})
