/**
 * The version of the build that is running.
 *
 * The number comes from `package.json`, substituted at build time by Vite's
 * `define` (see `vite.config.ts`). Keeping it out of the source means the panel
 * cannot show a version that no release ever had: there is one editable place,
 * and the string is baked in by the same build that ships the code.
 *
 * `resolveVersion` is the seam worth testing: with no bundle around it (a raw
 * `node` import, a script) the panel says `dev` instead of printing `undefined`.
 */
declare const __APP_VERSION__: string

export function resolveVersion(raw: unknown): string {
  if (typeof raw !== 'string') return 'dev'
  const trimmed = raw.trim()
  return trimmed === '' ? 'dev' : trimmed
}

export const APP_VERSION = resolveVersion(
  typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : ''
)
