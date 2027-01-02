import { extensionEndpoint, failure } from '@/lib/api'
import { revoke, sessionUser } from '@/lib/sessions'

const session = extensionEndpoint(async (request, cfg) => {
  const token = /^Bearer ([a-zA-Z0-9_-]{43})$/.exec(request.headers.get('authorization') ?? '')?.[1]
  if (!token) return failure(401)
  if (request.method === 'DELETE') {
    await revoke(token)
    return new Response(null, { status: 204 })
  }
  const user = await sessionUser(token, cfg.TOPDECK_OWNER_EMAIL)
  return user ? Response.json({ user }) : failure(401)
})

export { session as GET, session as DELETE }
