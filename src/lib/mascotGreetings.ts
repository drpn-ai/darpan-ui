/**
 * DAR-UI-182. Tara's greetings for an occasion: words as data like her glossary and hints (DAR-BE-313). The bundle
 * answers; an admin may edit the words of one in prod (a SEED row's body), never add one (a greeting comes from a
 * release, as its occasion does). `{year}` is the only slot. mascotContent vets an edit before it lands here.
 */
import { editFor } from './mascotContentState'

export const MASCOT_GREETINGS: Readonly<Record<string, string>> = {
  'new-year': 'Happy {year}!',
}

/** The greeting for `key` with `{year}` filled in; null for an unknown key or a hidden one. */
export function greetingText(key: string, year: number): string | null {
  const bundled = MASCOT_GREETINGS[key]
  if (bundled === undefined) return null
  const edit = editFor('MASCOT_GREETING', key)
  if (edit?.hidden) return null
  return (edit?.body ?? bundled).replaceAll('{year}', String(year))
}
