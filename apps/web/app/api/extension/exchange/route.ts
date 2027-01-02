import { z } from 'zod'
import { extensionEndpoint, failure } from '@/lib/api'
import { opaque } from '@/lib/config'
import { exchangeGrant } from '@/lib/sessions'

const body = z.strictObject({ code: opaque, verifier: opaque })

export const POST = extensionEndpoint(async (request, cfg) => {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return failure(415)
  if (Number(request.headers.get('content-length')) > 1024) return failure(413)
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return failure(400)
  const { code, verifier } = parsed.data
  const result = await exchangeGrant(code, verifier, cfg.TOPDECK_OWNER_EMAIL)
  return result ? Response.json(result) : failure(401)
})
