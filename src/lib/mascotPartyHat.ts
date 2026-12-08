/**
 * DAR-UI-182. Tara's New Year party hat and blower, 28 December to 3 January (dates in occasions.ts). Aditi's pick on the
 * design canvas (2026-12-08): "simpler like the Santa hat", gold, the blower gold too.
 *
 * The hat is a plain cone in the Santa hat's own frame, placed with the same SANTA_HAT_TRANSFORM (ears hidden), with the
 * same three-layer wool: the brim puffs where the Santa hat has them, and its pompom moved from the Santa hat's drooping
 * tip to the cone's point. The blower comes from the right of her mouth. Numbers are in the mascot's 0-64 grid.
 */
import { SANTA_HAT_WOOL, type Puff } from './mascotSantaHat'

export const PARTY_HAT_CONE = [
  { part: 'base', d: 'M16.5 20 Q32 10.6 47.5 20 L32 -7 Z' },
  { part: 'light', d: 'M20.6 17.6 C23 9 27 1.5 31.2 -4.6 C28.6 1.6 26.6 9 26.1 16 Z' },
  { part: 'fold', d: 'M32 -7 C35.5 1 39.6 9 43.4 17.9 L39.8 16.6 C37.8 9 35 1.5 32 -7 Z' },
] as const

/** The Santa hat's brim puffs come first (11), then its pompom (7); the pompom moves to the cone's point. */
const BRIM = 11
const TO_POINT = { dx: 32 - 54.1, dy: -7.2 - 8.45 }
const atPoint = (layer: ReadonlyArray<Puff>): Puff[] =>
  layer.map((p, i) => (i < BRIM ? p : { cx: +(p.cx + TO_POINT.dx).toFixed(2), cy: +(p.cy + TO_POINT.dy).toFixed(2), r: p.r }))

export const PARTY_HAT_WOOL = {
  edge: atPoint(SANTA_HAT_WOOL.edge),
  under: atPoint(SANTA_HAT_WOOL.under),
  top: atPoint(SANTA_HAT_WOOL.top),
} as const

export const PARTY_BLOWER = {
  body: 'M34.6 49.4 L52.5 45.8 L53 48.6 L35 51.4 Z',
  shine: 'M35.2 49.8 L52.4 46.4 L52.5 47 L35.3 50.4 Z',
  curl: 'M52.6 45.9 C56.5 44.6 59.6 46.5 58.4 49.6 C57.4 52 54.2 51.2 54.8 49 C55.2 47.8 56.6 48 56.6 48.8',
} as const
