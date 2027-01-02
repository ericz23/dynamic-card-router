import { onCanonicalHost, settings } from '@/lib/config'
import { database } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const cfg = settings()
  let ready = false
  if (cfg && onCanonicalHost(cfg, request.headers)) {
    try {
      await database().$queryRaw`SELECT 1 FROM "User", "LoginGrant", "ExtensionSession" LIMIT 0`
      ready = true
    } catch {
      // Do not expose connection details or SQL diagnostics on a public endpoint.
    }
  }
  return Response.json({ ready }, {
    status: ready ? 200 : 503, headers: { 'Cache-Control': 'no-store' },
  })
}
