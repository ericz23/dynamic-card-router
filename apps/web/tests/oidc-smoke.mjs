// Run against a production build and a migrated, disposable PostgreSQL database.
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import process from 'node:process'
import { setTimeout as sleep } from 'node:timers/promises'
import { URL, URLSearchParams } from 'node:url'

const db = process.env.TOPDECK_TEST_DATABASE_URL
const local = /^postgres(?:ql)?:\/\/(?:[\w.%~-]+(?::[\w.%~-]+)?@)?(?:localhost|127\.0\.0\.1)(?::\d+)?\/topdeck_test$/
if (!db || !local.test(db)) throw new Error('Requires a local topdeck_test database')

const random = () => randomBytes(32).toString('base64url')
const origin = 'http://localhost:3000'
const email = 'owner@example.invalid'
const id = 'a'.repeat(32)
const clientId = 'local-' + random()
const server = spawn(process.execPath, [
  createRequire(import.meta.url).resolve('next/dist/bin/next'),
  'start', '--hostname', '127.0.0.1', '--port', '3000',
], {
  cwd: new URL('../', import.meta.url),
  stdio: 'inherit',
  env: {
    PATH: process.env.PATH,
    NODE_ENV: 'production',
    NODE_OPTIONS: '--import=' + new URL('./oidc-provider.mjs', import.meta.url).href,
    NEXT_TELEMETRY_DISABLED: '1',
    DATABASE_URL: db,
    AUTH_SECRET: random(),
    AUTH_GOOGLE_ID: clientId,
    AUTH_GOOGLE_SECRET: random(),
    AUTH_URL: origin,
    TOPDECK_EXTENSION_ID: id,
    TOPDECK_OWNER_EMAIL: email,
  },
})
const closed = once(server, 'close')
const request = (path, init) => globalThis.fetch(origin + path, {
  ...init, redirect: 'manual', signal: globalThis.AbortSignal.timeout(10_000),
})

async function ready() {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode != null) throw new Error('Next server exited before startup')
    const health = await request('/api/health').catch(() => null)
    if (health) {
      assert.equal(health.status, 200)
      assert.deepEqual(await health.json(), { ready: true })
      return
    }
    await sleep(100)
  }
  throw new Error('Next server did not start')
}

async function connect(account) {
  const state = random()
  const verifier = random()
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const path = '/connect?' + new URLSearchParams({ state, challenge, extension: id })
  const page = await request(path)
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.match(html, /Continue with Google/)
  const action = html.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1]
  assert.ok(action, 'Expected the server-rendered sign-in form')
  const body = new globalThis.FormData()
  body.set(action, '')
  body.set('state', state)
  body.set('challenge', challenge)
  const begin = await request(path, { method: 'POST', headers: { origin }, body })
  assert.equal(begin.status, 303)
  const google = new URL(begin.headers.get('location'))
  assert.equal(google.origin, 'https://accounts.google.com')
  const params = google.searchParams
  const callback = '/api/auth/callback/google'
  assert.equal(params.get('client_id'), clientId)
  assert.equal(params.get('redirect_uri'), origin + callback)
  assert.equal(params.get('code_challenge_method'), 'S256')
  for (const key of ['nonce', 'state', 'code_challenge']) assert.ok(params.get(key))
  const cookie = begin.headers.getSetCookie().map(value => value.split(';')[0]).join('; ')
  // Never follow the redirect to Google. Simulate the browser returning with an OIDC code.
  const code = Buffer.from(JSON.stringify({
    email: account, nonce: params.get('nonce'), challenge: params.get('code_challenge'),
  })).toString('base64url')
  const query = new URLSearchParams({ code, state: params.get('state') })
  const result = await request(callback + '?' + query, { headers: { cookie } })
  assert.ok([302, 303].includes(result.status))
  return { redirect: new URL(result.headers.get('location'), origin), state, verifier }
}

try {
  await ready()
  const denied = await connect('other@example.invalid')
  assert.equal(denied.redirect.href, origin + '/problem')
  const { redirect, state, verifier } = await connect(email)
  assert.equal(redirect.origin + redirect.pathname, 'https://' + id + '.chromiumapp.org/topdeck')
  const fragment = new URLSearchParams(redirect.hash.slice(1))
  assert.equal(fragment.get('state'), state)
  const code = fragment.get('code')
  assert.match(code, /^[a-zA-Z0-9_-]{43}$/)

  const headers = { origin: 'chrome-extension://' + id, 'x-topdeck-extension': id }
  const exchange = () => request('/api/extension/exchange', {
    method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ code, verifier }),
  })
  const response = await exchange()
  assert.equal(response.status, 200)
  const { token, user } = await response.json()
  assert.deepEqual(user, { email, name: 'Test owner' })
  assert.match(token, /^[a-zA-Z0-9_-]{43}$/)
  assert.equal((await exchange()).status, 401)
  const session = (method = 'GET') => request('/api/extension/session', {
    method, headers: { ...headers, authorization: 'Bearer ' + token },
  })
  assert.deepEqual(await (await session()).json(), { user })
  assert.equal((await session('DELETE')).status, 204)
  assert.equal((await session()).status, 401)
  process.stdout.write('Passed Google OIDC simulation, owner restriction, extension exchange, session and logout.\n')
} finally {
  server.kill()
  await closed
}
