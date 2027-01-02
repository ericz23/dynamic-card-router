import { afterEach, describe, expect, it, vi } from 'vitest'
import { getAccount, readCode, serverOrigin, signOut } from '../../apps/extension/lib/account'

const origin = 'https://topdeck.example.com'
const target = 'https://' + 'b'.repeat(32) + '.chromiumapp.org/topdeck'
const code = 'x'.repeat(43)
const state = 'y'.repeat(43)

describe('Topdeck extension account', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('accepts only an exact HTTPS origin or the development server', () => {
    expect(serverOrigin(origin + '/')).toBe(origin)
    expect(serverOrigin('http://localhost:3000')).toBe('http://localhost:3000')
    for (const bad of ['http://example.com', 'http://localhost:3000.evil', 'http://localhost:3001',
      'https://user@topdeck.example.com', 'https://*.example.com', origin + '/api', origin + '?x',
      origin + '#x', 'data:text/html,x', 'chrome-extension://fake', 'invalid'])
      expect(() => serverOrigin(bad)).toThrow()
  })
  it('accepts only a fresh state and an opaque code delivered to the exact callback', () => {
    const url = target + '#code=' + code + '&state=' + state
    expect(readCode(url, target, state)).toBe(code)
    for (const bad of [url.replace(state, 'other'), url.replace(target, origin), url.replace(code, 'x'),
      url.replace('#', '?'), url.replace(target, target + '/more'), 'invalid'])
      expect(() => readCode(bad, target, state)).toThrow()
  })
  it('never calls the server while signed out, and signs out locally during outages', async () => {
    let data: Record<string, unknown> = {}
    const local = {
      get: async () => data,
      set: async (next: typeof data) => { Object.assign(data, next) },
      remove: async (key: string) => { delete data[key] },
    }
    vi.stubGlobal('chrome', { storage: { local, session: local }, runtime: { id: 'a'.repeat(32) } })
    vi.stubGlobal('navigator', { locks: { request: (_: string, run: () => unknown) => run() } })
    const endpoint = vi.fn().mockRejectedValue(Error('offline'))
    vi.stubGlobal('fetch', endpoint)
    expect((await getAccount()).state).toBe('signedOut')
    expect(endpoint).not.toHaveBeenCalled()
    data = { profile: { cards: ['demo'] }, topdeckAccount: { origin, token: code } }
    expect((await getAccount()).state).toBe('offline')
    expect((await signOut()).warning).toContain('could not confirm revocation')
    expect(data).toEqual({ profile: { cards: ['demo'] }, topdeckAccount: { origin } })
    data.topdeckAccount = { origin, token: code }
    endpoint.mockResolvedValueOnce(new Response(null, { status: 401 }))
    expect((await getAccount()).state).toBe('signedOut')
    expect(data.topdeckAccount).toEqual({ origin })
    await signOut(true)
    expect(data).toEqual({ profile: { cards: ['demo'] } })
  })
})
