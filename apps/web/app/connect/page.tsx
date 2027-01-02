import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cookieName, googleFlow } from '@/lib/auth'
import { intentSchema, onCanonicalHost, settings } from '@/lib/config'

async function begin(data: FormData) {
  'use server'
  const cfg = settings()
  const h = await headers()
  const intent = intentSchema.safeParse(Object.fromEntries(data))
  if (!intent.success || !cfg || !onCanonicalHost(cfg, h) || h.get('origin') !== cfg.AUTH_URL)
    redirect('/problem')

  // A short-lived, host-only cookie carries the extension handoff across Google.
  // The verifier never leaves the extension until the grant is exchanged.
  const { state, challenge } = intent.data
  const jar = await cookies()
  jar.set(cookieName(cfg), state + '.' + challenge, {
    httpOnly: true, sameSite: 'lax', secure: cfg.AUTH_URL.startsWith('https:'),
    path: '/', maxAge: 600,
  })
  await googleFlow(cfg, intent.data).signIn('google', { redirectTo: '/problem' })
}

export default async function Connect({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const cfg = settings()
  const params = await searchParams
  const intent = intentSchema.safeParse(params)
  if (!cfg || !onCanonicalHost(cfg, await headers())) return <>
    <h1>Sign-in unavailable</h1>
    <p>Check the Topdeck server URL and finish configuring the backend before signing in.</p>
  </>
  if (!intent.success) redirect('/problem')
  if (params.extension !== cfg.TOPDECK_EXTENSION_ID) return <>
    <h1>Check your <em>extension ID</em></h1>
    <p>This server is set up for a different installation. Match TOPDECK_EXTENSION_ID to the ID shown in Settings and redeploy.</p>
  </>
  return <>
    <h1>Sign in to <em>Topdeck</em></h1>
    <p>Continue with the Google account you set up for Topdeck. Your cards and preferences stay in Chrome.</p>
    <form action={begin}>
      <input type="hidden" name="state" value={intent.data.state} />
      <input type="hidden" name="challenge" value={intent.data.challenge} />
      <button type="submit">Continue with Google</button>
    </form>
  </>
}
