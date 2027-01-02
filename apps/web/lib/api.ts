import { onCanonicalHost, settings, type Config } from './config'

export function failure(status: number) {
  return new Response(null, { status })
}

// Host permission allows credential-free extension fetch. Require both the
// configured extension and a grant or bearer token. No cookie authentication.
export function extensionEndpoint(handler: (req: Request, cfg: Config) => Promise<Response>) {
  return async (req: Request) => {
    const cfg = settings()
    if (!cfg) return failure(503)
    const origin = req.headers.get('origin')
    if (!onCanonicalHost(cfg, req.headers) ||
        req.headers.get('x-topdeck-extension') !== cfg.TOPDECK_EXTENSION_ID ||
        (origin && origin !== 'chrome-extension://' + cfg.TOPDECK_EXTENSION_ID))
      return failure(403)
    try {
      const res = await handler(req, cfg)
      res.headers.set('Cache-Control', 'private, no-store')
      return res
    } catch {
      return failure(503)
    }
  }
}
