/**
 * DAR-UI-178. Tara's Santa hat: a wool hat worn in place of her ears, 1-26 December.
 *
 * Every number here is in the mascot's own 0-64 drawing grid (the svg's viewBox is -6 -9 76 76).
 * The hat is drawn in its own frame and then placed with one transform, so the shape and the
 * placement can change apart. The placement is Aditi's, read off the design canvas's hat editor
 * on 2026-12-07: tilt 8deg, size 146%, 1.5 down, 2 right, ears hidden.
 *
 * Flat fills only, like the rest of the mark. The wool is three stacked circles per puff: an
 * edge, a grey underside nudged down, and a smaller white top nudged up. Stacked, they read as
 * round and fluffy without a gradient or a stroke, and the grey is what keeps the white trim
 * visible on the light theme's white page.
 */

export interface Puff { cx: number, cy: number, r: number }

/** The last day she wears it. December is month 11 in Date. */
const SEASON_MONTH = 11
const LAST_DAY = 26

/** True from 1 December through the end of 26 December, in the viewer's own time zone. */
export function isSantaHatSeason(now: Date = new Date()): boolean {
  return now.getMonth() === SEASON_MONTH && now.getDate() <= LAST_DAY
}

const TILT = 8
const SCALE = 1.46
const SHIFT_X = 2
const SHIFT_Y = 1.5
/** Tilt and scale both pivot on the crown, so a bigger hat grows in place instead of drifting. */
const CROWN_X = 32
const CROWN_Y = 17

export const SANTA_HAT_TRANSFORM =
  `translate(${SHIFT_X} ${SHIFT_Y}) rotate(${TILT} ${CROWN_X} ${CROWN_Y}) ` +
  `translate(${CROWN_X} ${CROWN_Y}) scale(${SCALE}) translate(${-CROWN_X} ${-CROWN_Y})`

/** The cone was drawn narrower than the brim; this widens it to sit on the full crown. */
export const SANTA_HAT_CONE_TRANSFORM = 'translate(0 2) translate(32 0) scale(1.2 1) translate(-32 0)'

const EDGE: ReadonlyArray<Puff> = [
  { cx: 17, cy: 19.75, r: 3.6 },
  { cx: 20, cy: 18.13, r: 3.9 },
  { cx: 23, cy: 16.87, r: 3.7 },
  { cx: 26, cy: 15.97, r: 3.87 },
  { cx: 29, cy: 15.43, r: 3.66 },
  { cx: 32, cy: 15.25, r: 3.96 },
  { cx: 35, cy: 15.43, r: 3.52 },
  { cx: 38, cy: 15.97, r: 4 },
  { cx: 41, cy: 16.87, r: 3.51 },
  { cx: 44, cy: 18.13, r: 3.98 },
  { cx: 47, cy: 19.75, r: 3.52 },
  { cx: 54.1, cy: 8.45, r: 2.95 },
  { cx: 52.3, cy: 7.65, r: 2.35 },
  { cx: 55.9, cy: 7.45, r: 2.35 },
  { cx: 52.9, cy: 9.85, r: 2.35 },
  { cx: 55.5, cy: 9.95, r: 2.35 },
  { cx: 54.2, cy: 6.35, r: 2.25 },
  { cx: 54.1, cy: 10.65, r: 2.15 },
]
const UNDER: ReadonlyArray<Puff> = [
  { cx: 17, cy: 20.05, r: 2.75 },
  { cx: 20, cy: 18.43, r: 3.05 },
  { cx: 23, cy: 17.17, r: 2.85 },
  { cx: 26, cy: 16.27, r: 3.02 },
  { cx: 29, cy: 15.73, r: 2.81 },
  { cx: 32, cy: 15.55, r: 3.11 },
  { cx: 35, cy: 15.73, r: 2.67 },
  { cx: 38, cy: 16.27, r: 3.15 },
  { cx: 41, cy: 17.17, r: 2.66 },
  { cx: 44, cy: 18.43, r: 3.13 },
  { cx: 47, cy: 20.05, r: 2.67 },
  { cx: 54.1, cy: 8.75, r: 2.1 },
  { cx: 52.3, cy: 7.95, r: 1.5 },
  { cx: 55.9, cy: 7.75, r: 1.5 },
  { cx: 52.9, cy: 10.15, r: 1.5 },
  { cx: 55.5, cy: 10.25, r: 1.5 },
  { cx: 54.2, cy: 6.65, r: 1.4 },
  { cx: 54.1, cy: 10.95, r: 1.3 },
]
const TOP: ReadonlyArray<Puff> = [
  { cx: 16.85, cy: 19.15, r: 2.4 },
  { cx: 19.85, cy: 17.53, r: 2.7 },
  { cx: 22.85, cy: 16.27, r: 2.5 },
  { cx: 25.85, cy: 15.37, r: 2.67 },
  { cx: 28.85, cy: 14.83, r: 2.46 },
  { cx: 31.85, cy: 14.65, r: 2.76 },
  { cx: 34.85, cy: 14.83, r: 2.32 },
  { cx: 37.85, cy: 15.37, r: 2.8 },
  { cx: 40.85, cy: 16.27, r: 2.31 },
  { cx: 43.85, cy: 17.53, r: 2.78 },
  { cx: 46.85, cy: 19.15, r: 2.32 },
  { cx: 53.95, cy: 7.85, r: 1.75 },
  { cx: 52.15, cy: 7.05, r: 1.15 },
  { cx: 55.75, cy: 6.85, r: 1.15 },
  { cx: 52.75, cy: 9.25, r: 1.15 },
  { cx: 55.35, cy: 9.35, r: 1.15 },
  { cx: 54.05, cy: 5.75, r: 1.05 },
  { cx: 53.95, cy: 10.05, r: 0.95 },
]
export const SANTA_HAT_CONE = [
  { part: 'base', d: 'M20.5 16 C21.5 6 27 -3 35 -6.5 C39 -8 43 -6.5 45.5 -3 C48 0 49.5 2.5 50.5 5 L47.5 6 C46.5 3.5 44.5 1 42 0 C42.5 5 43.2 10 43.5 16 Z' },
  { part: 'light', d: 'M23.2 14 C24 7 27 1 32.5 -3.2 C28.6 2 26.6 8 26.2 14 Z' },
  { part: 'fold', d: 'M42 0 C42.5 5 43.2 10 43.5 16 L39.6 16 C39.9 10 40.5 4.5 42 0 Z' },
] as const
export const SANTA_HAT_RIBS = [
  'M28 16 C28.3 9 33.9 2 34.5 -4.2 L35.05 -4 C34.5 2.4 29 9 28.75 16 Z',
  'M33.5 16 C33.8 9 38 2 38.6 -5.4 L39.15 -5.2 C38.6 2.4 34.5 9 34.25 16 Z',
  'M37.6 16 C37.9 9 40.8 2 41.4 -3.2 L41.949999999999996 -3 C41.4 2.4 38.6 9 38.35 16 Z',
] as const

/** Brim puffs along the crown, then the pom at the tip. */
export const SANTA_HAT_WOOL = { edge: EDGE, under: UNDER, top: TOP } as const
