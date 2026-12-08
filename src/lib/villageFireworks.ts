/**
 * DAR-UI-182. The New Year fireworks in the winter village's gutters, 28 December to 3 January (occasions.ts). Aditi on the
 * design canvas (2026-12-08): in the gutters, where the page leaves the village visible; "too symmetrical" redrawn
 * irregular; colour, not ink; ground fireworks too, then "too many": one anaar, one chakri.
 *
 * Every shape is computed once from fixed seeds, so the bursts are the same on every load. Sky numbers are in a 200 x 220
 * box per gutter: the left box is pinned to the screen's left edge, the right box to its right edge (x runs left to right
 * in both). Ground numbers are in the village strip's own units (ground at y 184).
 */

export type BurstKind = 'peony' | 'willow' | 'crackle' | 'ring'
export type FireworkColour = 'gold' | 'rose' | 'teal' | 'blue'

export interface FireworkBurst {
  side: 'left' | 'right'
  x: number
  y: number
  r: number
  kind: BurstKind
  colours: FireworkColour[]
  /** seconds per loop; each burst has its own, so they never pop together */
  beat: number
  /** seconds; negative starts it part-way, so the sky is never empty at load */
  delay: number
  seed: number
}

export const FIREWORK_SKY = { width: 200, height: 220 } as const

export const FIREWORK_BURSTS: readonly FireworkBurst[] = [
  { side: 'left', x: 84, y: 52, r: 50, kind: 'peony', colours: ['gold', 'rose'], beat: 4.7, delay: 0, seed: 3 },
  { side: 'left', x: 150, y: 128, r: 26, kind: 'crackle', colours: ['rose', 'gold'], beat: 3.9, delay: -2.1, seed: 8 },
  { side: 'right', x: 124, y: 92, r: 44, kind: 'willow', colours: ['gold'], beat: 5.3, delay: -1.2, seed: 5 },
  { side: 'right', x: 48, y: 44, r: 30, kind: 'ring', colours: ['teal', 'blue'], beat: 4.3, delay: -3.4, seed: 11 },
  { side: 'right', x: 158, y: 170, r: 18, kind: 'peony', colours: ['blue'], beat: 3.4, delay: -0.6, seed: 21 },
]

export type BurstMark =
  | { shape: 'line', d: string, colour: FireworkColour, width: number }
  | { shape: 'dot', cx: number, cy: number, r: number, colour: FireworkColour }
  | { shape: 'arc', d: string, colour: FireworkColour, width: number }

function seeded(seed: number) {
  let s = seed * 7919 + 17
  return () => (s = (s * 9301 + 49297) % 233280) / 233280
}

const r1 = (n: number) => Math.round(n * 10) / 10
const between = (rnd: () => number, lo: number, hi: number) => lo + (hi - lo) * rnd()
const TAU = Math.PI * 2

/** The marks of one burst, centred on (x, y). Uneven rays, lengths and sizes; sparks sag a little, as they would. */
export function burstMarks(b: FireworkBurst): BurstMark[] {
  const rnd = seeded(b.seed)
  const colour = () => b.colours[Math.floor(rnd() * b.colours.length)]!
  const out: BurstMark[] = []
  if (b.kind === 'peony' || b.kind === 'ring') {
    const n = 9 + Math.floor(rnd() * 8)
    const base = rnd() * TAU
    for (let i = 0; i < n; i++) {
      const a = base + (i * TAU) / n + between(rnd, -0.22, 0.22)
      const len = b.r * between(rnd, 0.62, 1.12)
      const c = colour()
      if (b.kind === 'ring') {
        out.push({ shape: 'dot', cx: r1(b.x + len * 0.8 * Math.cos(a)), cy: r1(b.y + len * 0.8 * Math.sin(a) * 0.55), r: r1(between(rnd, 1.2, 2.4)), colour: c })
        continue
      }
      const inner = between(rnd, 0.2, 0.4)
      out.push({
        shape: 'line',
        d: `M${r1(b.x + len * inner * Math.cos(a))} ${r1(b.y + len * inner * Math.sin(a))} L${r1(b.x + len * Math.cos(a))} ${r1(b.y + len * Math.sin(a) + len * 0.06)}`,
        colour: c,
        width: r1(between(rnd, 1.4, 2.6)),
      })
      if (rnd() < 0.7) {
        out.push({ shape: 'dot', cx: r1(b.x + len * 1.13 * Math.cos(a + 0.06)), cy: r1(b.y + len * 1.13 * Math.sin(a + 0.06) + len * 0.1), r: r1(between(rnd, 1, 2.1)), colour: c })
      }
    }
    if (b.kind === 'ring') out.push({ shape: 'dot', cx: b.x, cy: b.y, r: r1(b.r * 0.14), colour: b.colours[0]! })
  } else if (b.kind === 'willow') {
    const n = 8 + Math.floor(rnd() * 5)
    const base = rnd() * TAU
    for (let i = 0; i < n; i++) {
      const a = base + (i * TAU) / n + between(rnd, -0.25, 0.25)
      const len = b.r * between(rnd, 0.55, 0.95)
      const ex = b.x + len * Math.cos(a)
      const ey = b.y + len * Math.sin(a) * 0.8
      const droop = b.r * between(rnd, 0.45, 0.8)
      out.push({
        shape: 'arc',
        d: `M${r1(b.x + 3 * Math.cos(a))} ${r1(b.y + 3 * Math.sin(a))} Q${r1(ex)} ${r1(ey - b.r * 0.12)} ${r1(ex + len * 0.12 * Math.cos(a))} ${r1(ey + droop)}`,
        colour: b.colours[i % b.colours.length]!,
        width: r1(between(rnd, 1.1, 1.8)),
      })
    }
  } else {
    const n = 16 + Math.floor(rnd() * 9)
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU
      const len = b.r * Math.pow(between(rnd, 0.2, 1.05), 0.7)
      const x = b.x + len * Math.cos(a)
      const y = b.y + len * Math.sin(a)
      const c = b.colours[i % b.colours.length]!
      if (rnd() < 0.5) out.push({ shape: 'dot', cx: r1(x), cy: r1(y), r: r1(between(rnd, 0.9, 1.9)), colour: c })
      else {
        const k = between(rnd, 2, 3.6)
        out.push({ shape: 'line', d: `M${r1(x - k)} ${r1(y)} L${r1(x + k)} ${r1(y)} M${r1(x)} ${r1(y - k)} L${r1(x)} ${r1(y + k)}`, colour: c, width: 1.2 })
      }
    }
  }
  return out
}

/** The rocket's climb from the ground to the burst, bending a little. */
export function rocketPath(b: FireworkBurst): string {
  const drift = b.side === 'left' ? 14 : -14
  const sx = b.x + drift
  const sy = FIREWORK_SKY.height + 40
  return `M${sx} ${sy} Q${r1((sx + b.x) / 2 + drift * 0.4)} ${r1((sy + b.y) / 2)} ${b.x} ${b.y}`
}

/** Ground fireworks, in the village strip's units (ground at y 184), measured from each screen edge. */
export const GROUND_Y = 184
export const GROUND_BOX = { width: 240, height: 200 } as const

export interface Spark { dx: number, top: number, r: number, duration: number, delay: number, colour: FireworkColour }

/** The anaar: a little clay cone on the left ground, spraying sparks up and over in uneven arcs. */
export const ANAAR = { x: 84, height: 72, colours: ['gold', 'rose'] as FireworkColour[] }
export function anaarSparks(): Spark[] {
  const rnd = seeded(4)
  return Array.from({ length: 40 }, (_, i) => {
    const duration = r1(between(rnd, 0.9, 1.5) * 100) / 100
    return {
      dx: r1(between(rnd, -1, 1) * ANAAR.height * 0.55),
      top: r1(ANAAR.height * between(rnd, 0.6, 1.05)),
      r: r1(between(rnd, 1.1, 2.2)),
      duration,
      delay: -r1(between(rnd, 0, duration) * 100) / 100,
      colour: ANAAR.colours[i % ANAAR.colours.length]!,
    }
  })
}

/** The chakri: a coil whirling on the right ground, trailing five spark arms. x is from the right edge. */
export const CHAKRI = { fromRight: 212, radius: 9, colours: ['gold', 'blue'] as FireworkColour[] }
export function chakriArms(): { d: string, colour: FireworkColour }[] {
  const rnd = seeded(2)
  const cx = GROUND_BOX.width - CHAKRI.fromRight
  const cy = GROUND_Y - CHAKRI.radius - 1
  const r = CHAKRI.radius
  return Array.from({ length: 5 }, (_, i) => {
    const a = ((i * 72 + between(rnd, -14, 14)) * Math.PI) / 180
    const len = r * between(rnd, 1.7, 2.5)
    const mx = cx + len * 0.6 * Math.cos(a + 0.7)
    const my = cy + len * 0.6 * Math.sin(a + 0.7)
    return {
      d: `M${r1(cx + r * Math.cos(a))} ${r1(cy + r * Math.sin(a))} Q${r1(mx)} ${r1(my)} ${r1(cx + len * Math.cos(a))} ${r1(cy + len * Math.sin(a))}`,
      colour: CHAKRI.colours[i % CHAKRI.colours.length]!,
    }
  })
}
