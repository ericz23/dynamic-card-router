import { afterEach, describe, expect, it, vi } from 'vitest'
import { googleOwner, intentSchema, settings } from '../lib/config'
import { extensionEndpoint } from '../lib/api'

const email = 'test@example.com'
const id = 'b'.repeat(32)
const config = {
  AUTH_URL: 'https://topdeck.example.com',
  AUTH_SECRET: 'y'.repeat(43),
  AUTH_GOOGLE_ID: 'fake-id',
  AUTH_GOOGLE_SECRET: 'not-real',
  TOPDECK_OWNER_EMAIL: email,
  TOPDECK_EXTENSION_ID: id,
  DATABASE_URL: 'postgresql://localhost/topdeck_test',
}

describe('account configuration', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('requires a verified owner and the permanent Google subject', () => {
    const profile = { sub: '123', email: 'Test@example.com', email_verified: true }
    expect(googleOwner(profile, email)).toEqual({ googleSubject: '123', name: null, email })
    for (const override of [{ sub: undefined }, { email_verified: false }, { email_verified: 'true' },
      { email: 'test@example.com.evil' }, { email: 'other@example.com' }])
      expect(googleOwner({ ...profile, ...override }, email)).toBeNull()
  })
  it('fails closed on missing keys, invalid hosts, wildcards and insecure cloud URLs', () => {
    expect(settings(config)).toEqual(config)
    for (const key of Object.keys(config)) expect(settings({ ...config, [key]: '' })).toBeNull()
    for (const AUTH_URL of ['http://topdeck.example.com', 'https://me@example.com', 'https://example.com/t'])
      expect(settings({ ...config, AUTH_URL })).toBeNull()
    expect(settings({ ...config, TOPDECK_EXTENSION_ID: '*' })).toBeNull()
    const local = { ...config, AUTH_URL: 'http://localhost:3000' }
    expect(settings(local)).toEqual(local)
    expect(settings({ ...local, VERCEL: '1' })).toBeNull()
    expect(intentSchema.safeParse({ state: '', challenge: 'no' }).success).toBe(false)
  })
  it('checks the host and extension before dispatch and suppresses internal error details', async () => {
    for (const [key, value] of Object.entries(config)) vi.stubEnv(key, value)
    const handler = vi.fn(async () => { throw new Error('private database detail') })
    const api = extensionEndpoint(handler)
    const headers = { host: 'topdeck.example.com', origin: 'chrome-extension://' + id, 'x-topdeck-extension': id }
    for (const change of [{ host: 'another.example.com' }, { origin: 'https://shop.example.com' },
      { 'x-topdeck-extension': 'c'.repeat(32) }]) {
      const req = new Request(config.AUTH_URL, { headers: { ...headers, ...change } })
      expect((await api(req)).status).toBe(403)
    }
    expect(handler).not.toHaveBeenCalled()
    const failure = await api(new Request(config.AUTH_URL, { headers }))
    expect(failure.status).toBe(503)
    expect(await failure.text()).toBe('')
  })
})
