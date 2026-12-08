/**
 * DAR-UI-182. The occasion calendar: what each day shows, in one place. An occasion can give the winter village a scene,
 * give Tara a look, or offer a one-time moment (the New Year welcome). Read once at app start, like the village itself:
 * a tab left open across midnight keeps yesterday's answer until its next load.
 *
 * Windows are in the viewer's local date, inclusive, and may wrap the year end (28 December to 3 January). Months here are
 * the calendar's 1-12, not Date's 0-11. The winter village's own window stays in winterVillage.ts: it is the stage, and
 * scenes play only while it is up. Aditi's dates, on the occasions sheet (2026-12-08).
 */

export type VillageScene = 'fireworks' | 'kite-play'
export type TaraLook = 'santa-hat' | 'party-hat' | 'cheek-stripes'
export type OccasionMoment = 'new-year-confetti'

export interface Occasion {
  key: string
  /** [month 1-12, day], first day shown */
  from: [number, number]
  /** [month 1-12, day], last day shown */
  to: [number, number]
  scene?: VillageScene
  look?: TaraLook
  moment?: OccasionMoment
}

export const OCCASIONS: readonly Occasion[] = [
  { key: 'santa-hat', from: [12, 1], to: [12, 26], look: 'santa-hat' },
  { key: 'new-year', from: [12, 28], to: [1, 3], scene: 'fireworks', look: 'party-hat' },
  { key: 'new-year-confetti', from: [1, 1], to: [1, 15], moment: 'new-year-confetti' },
  { key: 'sankranti', from: [1, 13], to: [1, 15], scene: 'kite-play' },
  { key: 'republic-day', from: [1, 26], to: [1, 26], look: 'cheek-stripes' },
]

/**
 * Preview one occasion on any day, in this browser only: `localStorage.setItem('darpan.preview.occasion', 'sankranti')`
 * then reload (removeItem to stop). Only that occasion shows while it is set.
 */
export const OCCASION_PREVIEW_KEY = 'darpan.preview.occasion'

export function previewOccasionKey(): string | null {
  let key: string | null = null
  try {
    key = window.localStorage.getItem(OCCASION_PREVIEW_KEY)
  } catch {
    return null
  }
  return OCCASIONS.some((o) => o.key === key) ? key : null
}

const dayOfYear = (month: number, day: number) => month * 100 + day

function covers(occasion: Occasion, now: Date): boolean {
  const today = dayOfYear(now.getMonth() + 1, now.getDate())
  const from = dayOfYear(...occasion.from)
  const to = dayOfYear(...occasion.to)
  return from <= to ? today >= from && today <= to : today >= from || today <= to
}

export function occasionsOn(now: Date = new Date()): Occasion[] {
  const preview = previewOccasionKey()
  if (preview) return OCCASIONS.filter((o) => o.key === preview)
  return OCCASIONS.filter((o) => covers(o, now))
}

/** If two active occasions both have one, the later-starting window wins (none overlap today). */
function latest<K extends 'scene' | 'look' | 'moment'>(now: Date, field: K): NonNullable<Occasion[K]> | null {
  const withIt = occasionsOn(now).filter((o) => o[field] !== undefined)
  if (withIt.length === 0) return null
  const startsAt = (o: Occasion) => {
    const start = dayOfYear(...o.from)
    // A window that began last year (28 Dec seen in January) started before every window that began this year.
    return start > dayOfYear(now.getMonth() + 1, now.getDate()) ? start - 1300 : start
  }
  const winner = withIt.reduce((a, b) => (startsAt(b) >= startsAt(a) ? b : a))
  return winner[field] as NonNullable<Occasion[K]>
}

export function todaysScene(now: Date = new Date()): VillageScene | null {
  return latest(now, 'scene')
}

export function todaysLook(now: Date = new Date()): TaraLook | null {
  return latest(now, 'look')
}

export function todaysMoment(now: Date = new Date()): OccasionMoment | null {
  return latest(now, 'moment')
}
