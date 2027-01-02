import type { NextRequest } from 'next/server'
import { cookies } from 'next/headers'
import { cookieName, googleFlow } from '@/lib/auth'
import { intentSchema, onCanonicalHost, settings } from '@/lib/config'

export async function GET(request: NextRequest) {
  const cfg = settings()
  if (!cfg || !onCanonicalHost(cfg, request.headers))
    return new Response('Sign-in unavailable', { status: 503 })
  const jar = await cookies()
  const key = cookieName(cfg)
  const [state, challenge, extra] = (jar.get(key)?.value ?? '').split('.')
  // Chrome also requires Secure and Path=/ when expiring a __Host- cookie.
  jar.set(key, '', {
    httpOnly: true, sameSite: 'lax', secure: cfg.AUTH_URL.startsWith('https:'),
    path: '/', maxAge: 0,
  })
  const intent = intentSchema.safeParse({ state, challenge })
  const failure = () => Response.redirect(cfg.AUTH_URL + '/problem', 303)
  if (!intent.success || extra !== undefined) return failure()
  try {
    // Only expose this exact callback. Neither browser cookies alone nor
    // arbitrary OAuth sign-in requests can access the extension session API.
    const result = await googleFlow(cfg, intent.data).handlers.GET(request)
    const location = result.headers.get('location')
    if (!location?.startsWith('https://' + cfg.TOPDECK_EXTENSION_ID + '.chromiumapp.org/topdeck#'))
      return failure()
    return result
  } catch {
    return failure()
  }
}
