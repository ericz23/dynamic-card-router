import { z } from 'zod'

export type AccountStatus = {
  state: 'signedOut' | 'signedIn' | 'offline'
  origin: string
  name?: string
  email?: string
  warning?: string
}

const key = 'topdeckAccount'
const pending = 'topdeckLogin'
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const user = z.object({ email: z.email(), name: z.string().max(256).nullish() })
const login = z.object({ token, user })
type Saved = { origin: string; token?: string }
const locked = <T>(work: () => Promise<T>) => navigator.locks.request(key, work)

function parseUrl(value: string) {
  try { return new URL(value) } catch { return null }
}

export function serverOrigin(value: string) {
  const url = parseUrl(value)
  if (!url || (url.protocol !== 'https:' && url.origin !== 'http://localhost:3000') ||
      (value !== url.origin && value !== url.origin + '/') || url.hostname.includes('*'))
    throw new Error('Use your HTTPS server address without a path, or http://localhost:3000.')
  return url.origin
}

async function saved(): Promise<Saved> {
  const value = z.object({ origin: z.string(), token: token.optional() })
    .safeParse((await chrome.storage.local.get(key))[key]).data
  if (!value?.origin) return { origin: '' }
  try { return { origin: serverOrigin(value.origin), token: value.token } }
  catch { return { origin: '' } }
}

function call(origin: string, path: 'session' | 'exchange', init: RequestInit) {
  return fetch(origin + '/api/extension/' + path, {
    ...init, headers: { 'X-Topdeck-Extension': chrome.runtime.id, ...init.headers },
    cache: 'no-store', credentials: 'omit', redirect: 'error',
    referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12_000),
  })
}

function session({ origin, token }: Saved, method: 'GET' | 'DELETE') {
  return call(origin, 'session', { method, headers: { Authorization: 'Bearer ' + token } })
}

function signedIn(origin: string, profile: z.infer<typeof user>): AccountStatus {
  return { state: 'signedIn', origin, email: profile.email, name: profile.name ?? undefined }
}

export async function getAccount(): Promise<AccountStatus> {
  const current = await saved()
  const { origin } = current
  if (!current.token) return { state: 'signedOut', origin }
  try {
    const response = await session(current, 'GET')
    if (response.status === 401) {
      await locked(async () => {
        if ((await saved()).token === current.token) await chrome.storage.local.set({ [key]: { origin } })
      })
      return { state: 'signedOut', origin, warning: 'Session expired. Sign in again.' }
    }
    if (response.ok) return signedIn(origin, user.parse((await response.json()).user))
  } catch { /* Never delete a valid session on a network failure. */ }
  return { state: 'offline', origin, warning: 'Can’t reach Topdeck. Your local wallet still works.' }
}

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
  .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
const random = () => encode(crypto.getRandomValues(new Uint8Array(32)))

export function readCode(result: string, target: string, state: string) {
  const url = parseUrl(result)
  const reply = new URLSearchParams(url?.hash.slice(1))
  const code = token.safeParse(reply.get('code'))
  if (!url || url.href.split('#')[0] !== target || reply.get('state') !== state || !code.success)
    throw new Error('Could not verify this sign-in. Check your extension ID and try again.')
  return code.data
}

export async function signIn(value: string): Promise<AccountStatus> {
  const origin = serverOrigin(value)
  // Request only the selected host, while the click is still a user gesture.
  const url = new URL(origin)
  const origins = [url.protocol + '//' + url.hostname + '/*']
  if (!await chrome.permissions.request({ origins }).catch(() => false))
    throw new Error('Allow Topdeck to connect to your server to sign in.')

  const state = random()
  const verifier = random()
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  const query = new URLSearchParams({
    state, challenge: encode(new Uint8Array(digest)), extension: chrome.runtime.id,
  })
  await locked(async () => {
    if ((await saved()).token) throw new Error('Already signed in. Reload Settings.')
    await chrome.storage.session.set({ [pending]: state })
  })

  try {
    const callback = await chrome.identity.launchWebAuthFlow({
      url: origin + '/connect?' + query, interactive: true,
    }).catch(() => undefined)
    if (!callback) throw new Error('Sign-in closed. Check the server address and try again.')
    const code = readCode(callback, chrome.identity.getRedirectURL('topdeck'), state)
    const response = await call(origin, 'exchange', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, verifier }),
    }).catch(() => undefined)
    const result = response?.ok ? login.safeParse(await response.json().catch(() => null)) : null
    if (!result?.success)
      throw new Error('Could not start a session. Check your server and extension ID, then retry.')
    const next = { origin, token: result.data.token }
    // A reset or another tab starting sign-in invalidates this handoff.
    const accepted = await locked(async () => {
      if ((await chrome.storage.session.get(pending))[pending] !== state) return false
      await chrome.storage.local.set({ [key]: next })
      return true
    })
    if (!accepted) {
      await session(next, 'DELETE').catch(() => undefined)
      throw new Error('Sign-in was superseded. Try again from Settings.')
    }
    return signedIn(origin, result.data.user)
  } finally {
    await locked(async () => {
      if ((await chrome.storage.session.get(pending))[pending] === state)
        await chrome.storage.session.remove(pending)
    })
  }
}

export async function signOut(reset = false): Promise<AccountStatus> {
  const current = await locked(async () => {
    const previous = await saved()
    await chrome.storage.session.remove(pending)
    if (reset) await chrome.storage.local.remove(key)
    else await chrome.storage.local.set({ [key]: { origin: previous.origin } })
    return previous
  })
  const status: AccountStatus = { state: 'signedOut', origin: reset ? '' : current.origin }
  if (current.token) {
    const revoked = await session(current, 'DELETE').catch(() => undefined)
    if (!revoked?.ok && revoked?.status !== 401)
      status.warning = 'Signed out on this device. The server could not confirm revocation.'
  }
  return status
}
