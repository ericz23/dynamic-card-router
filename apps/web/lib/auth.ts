import NextAuth from 'next-auth'
import Google from 'next-auth/providers/google'
import { googleOwner, type Config, type Intent } from './config'
import { issueGrant } from './sessions'

export function cookieName(cfg: Config) {
  return cfg.AUTH_URL.startsWith('https:') ? '__Host-topdeck-intent' : 'topdeck-intent'
}

// Called only by the same-origin Connect form and the Google callback.
// Auth.js checks Google's state, PKCE and ID token. Its signIn callback
// returns a redirect so no reusable web session or Google token is stored.
export function googleFlow(cfg: Config, intent: Intent) {
  let destination: string | undefined
  return NextAuth({
    trustHost: true, // routes first verify Host against the configured AUTH_URL
    secret: cfg.AUTH_SECRET,
    providers: [Google({
      clientId: cfg.AUTH_GOOGLE_ID,
      clientSecret: cfg.AUTH_GOOGLE_SECRET,
      checks: ['pkce', 'state', 'nonce'],
      authorization: { params: { scope: 'openid email profile', prompt: 'select_account' } },
    })],
    pages: { error: '/problem', signIn: '/problem' },
    // Never log a provider response, credential, or redirect query.
    logger: { error() { console.error('Google sign-in did not complete.') } },
    callbacks: {
      async signIn({ account, profile }) {
        const owner = googleOwner(profile, cfg.TOPDECK_OWNER_EMAIL)
        if (!owner || account?.provider !== 'google' || account.providerAccountId !== owner.googleSubject)
          return false
        const code = await issueGrant(owner, intent.challenge)
        const target = new URL('https://' + cfg.TOPDECK_EXTENSION_ID + '.chromiumapp.org/topdeck')
        target.hash = new URLSearchParams({ state: intent.state, code }).toString()
        destination = target.href
        return destination
      },
      redirect({ url }) {
        // Never follow a callback URL supplied via request query or cookie.
        return destination && url === destination ? destination : cfg.AUTH_URL + '/problem'
      },
    },
  })
}
