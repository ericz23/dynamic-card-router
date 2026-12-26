import { PreferencesSchema, type Card, type Preferences } from '@router/contracts'
import { z } from 'zod'
import type { Profile } from './state'

const PatchSchema = PreferencesSchema.partial().extend({
  overlays: z.boolean().optional(),
  unmute: z.array(z.string()).optional(),
  forget: z.array(z.string()).optional(),
})
type Patch = z.infer<typeof PatchSchema>
const PointValue = PreferencesSchema.shape.values.unwrap().valueType

// Only the wallet page holds raw input. A partial edit like "0." is allowed
// during typing but can never make its way into a saved profile.
export type SettingsDraft = Omit<Patch, 'values'> & { values?: Record<string, string> }

export function settingsChanges(profile: Profile, programs: Card[], draft: SettingsDraft) {
  const { prefs } = profile
  const patch: Patch = {}
  const mode = draft.mode ?? prefs.mode
  if (mode !== prefs.mode) patch.mode = mode
  if (
    mode === 'preferred' &&
    draft.preferred &&
    draft.preferred !== prefs.preferred &&
    (draft.preferred === 'Cash' || programs.some((c) => c.program === draft.preferred))
  ) {
    patch.preferred = draft.preferred
  }
  if (draft.overlays !== undefined && draft.overlays !== profile.overlays)
    patch.overlays = draft.overlays

  const invalid: string[] = []
  for (const { program, cpp, issuer } of programs) {
    const input = draft.values?.[program]
    if (input === undefined || issuer === 'Custom') continue
    const value = Number(input)
    if (!PointValue.safeParse(value).success) invalid.push(program)
    else if (value !== (prefs.values?.[program] ?? cpp)) (patch.values ??= {})[program] = value
  }
  const unmute = profile.muted.filter((k) => draft.unmute?.includes(k))
  const forget = Object.keys(profile.overrides).filter((k) => draft.forget?.includes(k))
  if (unmute.length) patch.unmute = unmute
  if (forget.length) patch.forget = forget
  return { patch, invalid, dirty: invalid.length > 0 || Object.keys(patch).length > 0 }
}

// The worker applies just the edited fields to its latest profile. A wallet
// left open in another tab must not replace newer cards or site choices.
export function applySettings(profile: Profile, raw: unknown): Profile {
  const { overlays, unmute, forget, values, ...changes } = PatchSchema.parse(raw)
  const prefs: Preferences = { ...profile.prefs, ...changes }
  if (values) prefs.values = { ...prefs.values, ...values }
  const overrides = { ...profile.overrides }
  for (const key of forget ?? []) delete overrides[key]
  return {
    ...profile,
    prefs,
    overlays: overlays ?? profile.overlays,
    muted: profile.muted.filter((key) => !unmute?.includes(key)),
    overrides,
  }
}
