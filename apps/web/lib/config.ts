import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  AUTH_URL: z.url().refine((value) => {
    if (!URL.canParse(value) || value.includes('*')) return false
    const url = new URL(value)
    return (value === url.origin || value === url.origin + '/') &&
      (url.protocol === 'https:' || url.origin === 'http://localhost:3000')
  }),
  AUTH_GOOGLE_ID: z.string().trim().min(1),
  AUTH_GOOGLE_SECRET: z.string().trim().min(1),
  AUTH_SECRET: z.string().trim().min(32),
  TOPDECK_OWNER_EMAIL: z.email().toLowerCase(),
  TOPDECK_EXTENSION_ID: z.string().regex(/^[a-p]{32}$/),
})

export type Config = z.infer<typeof schema>

export function settings(env: Record<string, string | undefined> = process.env): Config | null {
  const result = schema.safeParse(env)
  if (!result.success) return null
  const cfg = result.data
  const url = new URL(cfg.AUTH_URL)
  if (env.VERCEL && url.protocol !== 'https:') return null
  return { ...cfg, AUTH_URL: url.origin }
}

export function onCanonicalHost(cfg: Config, headers: Headers) {
  return headers.get('host') === new URL(cfg.AUTH_URL).host
}

export function googleOwner(profile: unknown, owner: string) {
  const result = z.object({
    sub: z.string().min(1).max(255),
    email: z.email().toLowerCase(),
    email_verified: z.literal(true),
    name: z.string().max(256).nullish(),
  }).safeParse(profile)
  if (!result.success || result.data.email !== owner) return null
  return { googleSubject: result.data.sub, email: owner, name: result.data.name ?? null }
}

export const opaque = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
export const intentSchema = z.object({ state: opaque, challenge: opaque })
export type Intent = z.infer<typeof intentSchema>
export type Owner = NonNullable<ReturnType<typeof googleOwner>>
