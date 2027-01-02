// Test-only preload for the child Next process. No provider traffic may leave this process.
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { env } from 'node:process'

const issuer = 'https://accounts.google.com'
const provider = 'https://oidc.example.invalid'
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')

globalThis.fetch = async (input, init) => {
  const req = new globalThis.Request(input, init)
  if (req.url === issuer + '/.well-known/openid-configuration') {
    return globalThis.Response.json({
      issuer,
      authorization_endpoint: issuer + '/o/oauth2/v2/auth',
      token_endpoint: provider + '/token',
      userinfo_endpoint: provider + '/userinfo',
      jwks_uri: provider + '/keys',
      code_challenge_methods_supported: ['S256'],
    })
  }
  if (req.url === provider + '/keys') {
    return globalThis.Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test' }] })
  }
  if (req.url !== provider + '/token') throw new Error('Unexpected request in OIDC test')
  const body = await req.formData()
  assert.equal(req.method, 'POST')
  assert.equal(body.get('grant_type'), 'authorization_code')
  assert.equal(body.get('redirect_uri'), env.AUTH_URL + '/api/auth/callback/google')
  const client = Buffer.from(env.AUTH_GOOGLE_ID + ':' + env.AUTH_GOOGLE_SECRET).toString('base64')
  assert.equal(req.headers.get('authorization'), 'Basic ' + client)
  // The fake authorization code links the token request to the intercepted Google redirect.
  const { nonce, challenge, email } = JSON.parse(Buffer.from(body.get('code'), 'base64url').toString())
  assert.equal(createHash('sha256').update(body.get('code_verifier')).digest('base64url'), challenge)
  const now = Math.floor(Date.now() / 1000)
  const claims = {
    iss: issuer, aud: env.AUTH_GOOGLE_ID, nonce, iat: now, exp: now + 300,
    sub: 'test-' + email, email, email_verified: true, name: 'Test owner',
  }
  const data = encode({ alg: 'RS256', kid: 'test' }) + '.' + encode(claims)
  const signature = sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url')
  return globalThis.Response.json({
    token_type: 'Bearer', access_token: 'mock-access', id_token: data + '.' + signature,
  })
}
