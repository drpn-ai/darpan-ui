/**
 * DAR-UI-179. The winter village drawn along the bottom of the app, 15 December to 20 February: black-and-white line art that looks drawn by hand (Aditi 2026-12-07: "black and
 * white", "line art", "it should look like real drawn art"), with falling snow. Pure data: the scene is a list of outlines per group, built once
 * at import, and WinterVillage.vue only renders them. The colours come from `--village-*`
 * tokens in style.css, so both themes come from the tokens, not from here.
 *
 * Coordinates: each group is its own 200-unit-tall viewBox with the ground at GROUND. The left
 * and right groups pin to the screen edges (the gutters beside the content always show them),
 * the centre group pins to the middle (what the bottom-of-page reveal shows), and the ground is
 * a full-width band (no far hills: Aditi removed them). Every pen line is a thin filled shape (see ink()): it
 * tapers at both ends, swells a little, wavers and overshoots its corners, which is what makes
 * it read as drawn rather than generated.
 */

export interface VillageShape {
  /**
   * Every shape is a fill. ink: a pen line, drawn as a thin tapered shape so it has pressure;
   * soft: the same in the faint grey (hatching, smoke, blush); mask: a silhouette in the page
   * colour under a piece, so whatever stands in front hides the lines behind it.
   */
  kind: 'ink' | 'soft' | 'mask'
  /** the outline of the filled shape */
  d: string
}

export interface VillageGroup {
  key: 'left' | 'right' | 'center' | 'front'
  width: number
  /** SVG preserveAspectRatio: edges pin with xMin/xMax, bands slice. */
  align: string
  shapes: readonly VillageShape[]
  /** a snowman that can move, drawn in front of the group's shapes (see WindySnowman) */
  actor?: WindySnowman
}

/**
 * The left-edge snowman, in parts the gust animation moves separately (Aditi 2026-12-08: "the wind
 * should blow the other way, the hat should fall to the ground and the snowman get surprised and
 * run to pick it up and then come back ... the position should be exactly the same").
 * The animation itself is CSS in WinterVillage.vue; this is only what it moves.
 */
export interface WindySnowman {
  /** where the feet stand, in the group's units: the turn-around pivots here */
  footX: number
  footY: number
  /** the two snowballs: they stay round while the rest turns, so the turn reads as his head turning */
  balls: readonly VillageShape[]
  /** the middle of the hat's brim: it tumbles about this point and lands on it */
  hatX: number
  hatY: number
  body: readonly VillageShape[]
  calm: readonly VillageShape[]
  surprised: readonly VillageShape[]
  hat: readonly VillageShape[]
  /** the gust's lines, drawn off the screen's left edge; they sweep right across him */
  wind: readonly VillageShape[]
}

export interface Snowflake {
  /** % of the screen width */
  left: number
  /** px */
  size: number
  /** s, one fall from top to bottom */
  fall: number
  /** s, negative so the screen starts already snowing */
  delay: number
  /** px of sideways drift over one fall */
  drift: number
  /** s, one side-to-side sway */
  sway: number
  opacity: number
}

// In the viewer's local date: 15 December through 20 February, every year (Aditi 2026-12-08, on
// the occasions sheet; it was the solstice to the equinox, 21 Dec to 20 Mar).
export function isWinterVillageSeason(now: Date = new Date()): boolean {
  const month = now.getMonth()
  const day = now.getDate()
  if (month === 11) return day >= 15
  if (month === 0) return true
  if (month === 1) return day <= 20
  return false
}

/**
 * Preview outside the season, in this browser only: `localStorage.setItem('darpan.preview.winterVillage', '1')`
 * then reload (removeItem to stop). Lets the village be looked at on UAT before 15 December.
 */
/** The page column's width (.app-shell max-width in style.css): what is left either side of it is the gutter. */
export const PAGE_COLUMN_WIDTH = 1220

/** The gutter beside the page column at a screen width. */
export function gutterBeside(width: number): number {
  return (width - PAGE_COLUMN_WIDTH) / 2
}

export const WINTER_VILLAGE_PREVIEW_KEY = 'darpan.preview.winterVillage'

export function isWinterVillagePreviewOn(): boolean {
  try {
    return window.localStorage.getItem(WINTER_VILLAGE_PREVIEW_KEY) === '1'
  } catch {
    return false
  }
}

const GROUND = 184
const HEIGHT = 200
type Pt = [number, number]

const r = (n: number) => Math.round(n * 10) / 10

// A deterministic wobble (fixed seeds), so the drawing and the snow are the same on every load.
function seeded(seed: number) {
  let s = seed
  return () => (s = (s * 9301 + 49297) % 233280) / 233280
}

// Each pen stroke gets its own seed, in drawing order, so a stroke's wobble never changes unless
// the strokes before it change.
let strokeSeed = 1
function waver() {
  const rnd = seeded(strokeSeed++ * 7919)
  const TAU = Math.PI * 2
  const [p0, p1, p2] = [rnd() * TAU, rnd() * TAU, rnd() * TAU]
  const [f0, f1, f2] = [0.8 + rnd(), 2.5 + rnd() * 2, 6 + rnd() * 3]
  return (t: number) => 0.6 * Math.sin(f0 * t * TAU + p0) + 0.28 * Math.sin(f1 * t * TAU + p1) + 0.12 * Math.sin(f2 * t * TAU + p2)
}

function at<T>(xs: readonly T[], i: number): T {
  const v = xs[i]
  if (v === undefined) throw new RangeError(`winterVillage: no point ${i} of ${xs.length}`)
  return v
}

function resample(pts: readonly Pt[], step: number): Pt[] {
  const out: Pt[] = [at(pts, 0)]
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = at(pts, i - 1)
    const [x1, y1] = at(pts, i)
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step))
    for (let k = 1; k <= n; k++) out.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n])
  }
  return out
}

interface InkOptions {
  /** widest point of the line, in viewBox units (about px at the usual size) */
  w?: number
  /** how far the hand wanders sideways */
  wobble?: number
  /** how far the line runs past its ends, as a sketch overshoots a corner */
  over?: number
  soft?: boolean
}

// One pen stroke along a polyline: overshoot, a wobble along the normal, and a width that swells
// in the middle and tapers to a point at both ends; returned as the outline of that filled shape.
function ink(input: readonly Pt[], o: InkOptions = {}): VillageShape {
  const w = o.w ?? 2.2
  const wobble = o.wobble ?? 0.7
  let pts: readonly Pt[] = input
  const over = o.over ?? 0
  if (over > 0 && input.length >= 2) {
    const ext = (a: Pt, b: Pt): Pt => {
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1
      return [a[0] + ((a[0] - b[0]) / d) * over, a[1] + ((a[1] - b[1]) / d) * over]
    }
    const n = input.length
    const first = ext(at(input, 0), at(input, 1))
    const last = ext(at(input, n - 1), at(input, n - 2))
    pts = n === 2 ? [first, last] : [first, ...input.slice(1, -1), last]
  }
  const s = resample(pts, 2.2)
  const len: number[] = [0]
  for (let i = 1; i < s.length; i++) {
    const [ax, ay] = at(s, i - 1)
    const [bx, by] = at(s, i)
    len.push(at(len, i - 1) + Math.hypot(bx - ax, by - ay))
  }
  const total = at(len, len.length - 1) || 1
  const wave = waver()
  const press = waver()
  const left: string[] = []
  const right: string[] = []
  for (let i = 0; i < s.length; i++) {
    const a = at(s, Math.max(0, i - 1))
    const b = at(s, Math.min(s.length - 1, i + 1))
    const [px, py] = at(s, i)
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = -(b[1] - a[1]) / d
    const ny = (b[0] - a[0]) / d
    const t = at(len, i) / total
    const off = wave(t) * wobble * Math.min(1, total / 30)
    const end = Math.min(1, t / 0.2, (1 - t) / 0.2)
    const half = (w / 2) * (0.22 + 0.78 * Math.sqrt(Math.max(0, end))) * (0.88 + 0.12 * press(t))
    const cx = px + nx * off
    const cy = py + ny * off
    left.push(`${r(cx + nx * half)} ${r(cy + ny * half)}`)
    right.push(`${r(cx - nx * half)} ${r(cy - ny * half)}`)
  }
  return { kind: o.soft ? 'soft' : 'ink', d: `M${left.join('L')}L${right.reverse().join('L')}Z` }
}

const mask = (pts: readonly Pt[]): VillageShape => ({ kind: 'mask', d: 'M' + pts.map((p) => `${r(p[0])} ${r(p[1])}`).join('L') + 'Z' })

function arc(cx: number, cy: number, rad: number, a0: number, a1: number, step = 0.18): Pt[] {
  const out: Pt[] = []
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / step))
  for (let k = 0; k <= n; k++) {
    const a = a0 + ((a1 - a0) * k) / n
    out.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad])
  }
  return out
}

function quad(p0: Pt, c: Pt, p1: Pt, n = 12): Pt[] {
  const out: Pt[] = []
  for (let k = 0; k <= n; k++) {
    const t = k / n
    out.push([(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]])
  }
  return out
}

// A hand-drawn circle: it starts at a slant and ends a little past where it began.
function circle(cx: number, cy: number, rad: number, w = 2.1): VillageShape[] {
  const a0 = -2.2 + (strokeSeed % 7) * 0.3
  return [mask(arc(cx, cy, rad, 0, Math.PI * 2, 0.3)), ink(arc(cx, cy, rad * 1.01, a0, a0 + Math.PI * 2 + 0.35), { w, wobble: 0.35 })]
}


// Snow lying on a roof slope: a lumpy line just above the edge, with a drip over the eave.
function snowOn(a: Pt, b: Pt, lift = 3.2): VillageShape[] {
  const rnd = seeded(strokeSeed * 31)
  const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9))
  const pts: Pt[] = []
  for (let k = 0; k <= n; k++) {
    const t = k / n
    const bump = lift + Math.sin(t * Math.PI) * 0.8 + (rnd() - 0.5) * 1.2
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const d = Math.hypot(dx, dy)
    pts.push([a[0] + dx * t + (dy / d) * bump, a[1] + dy * t - (dx / d) * bump])
  }
  return [ink(pts, { w: 1.6, wobble: 0.4 })]
}

function hatch(x0: number, y0: number, x1: number, y1: number, n: number, len: number): VillageShape[] {
  const out: VillageShape[] = []
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 0.5 : k / (n - 1)
    const x = x0 + (x1 - x0) * t
    const y = y0 + (y1 - y0) * t
    out.push(ink([[x, y], [x - len * 0.6, y + len]], { w: 1.1, wobble: 0.2, soft: true }))
  }
  return out
}

function smoke(x: number, y: number): VillageShape {
  return ink([...quad([x, y], [x - 6, y - 6], [x - 1, y - 12]), ...quad([x - 1, y - 12], [x + 5, y - 17], [x - 2, y - 24]).slice(1), ...quad([x - 2, y - 24], [x - 7, y - 28], [x - 3, y - 33]).slice(1)], { w: 1.5, wobble: 0.5, soft: true })
}

function windowBox(x: number, y: number, s = 9): VillageShape[] {
  return [
    ink([[x, y + s], [x, y], [x + s, y], [x + s, y + s], [x - 0.6, y + s + 0.4]], { w: 1.5, wobble: 0.25, over: 0.8 }),
    ink([[x + s / 2, y + 1], [x + s / 2, y + s - 1]], { w: 1, wobble: 0.1 }),
    ink([[x + 1, y + s / 2], [x + s - 1, y + s / 2]], { w: 1, wobble: 0.1 }),
  ]
}

interface HouseOptions {
  chimney?: number
  cols?: number
  door?: number
  attic?: boolean
}

function house(x: number, w: number, h: number, roofH: number, o: HouseOptions = {}): VillageShape[] {
  const top = GROUND - h
  const ov = 5
  const apex: Pt = [x + w / 2, top - roofH]
  const eL: Pt = [x - ov, top + 2]
  const eR: Pt = [x + w + ov, top + 2]
  const out: VillageShape[] = [mask([[x, GROUND], [x, top], eL, [apex[0], apex[1] - 5], eR, [x + w, top], [x + w, GROUND]])]
  if (o.chimney != null) {
    const cx = x + w * o.chimney
    const slope = (2 * roofH) / w
    const yAt = (px: number) => apex[1] + Math.abs(px - apex[0]) * slope
    out.push(mask([[cx, yAt(cx)], [cx, apex[1] + 3], [cx + 8, apex[1] + 3], [cx + 8, yAt(cx + 8)]]))
    out.push(ink([[cx, yAt(cx)], [cx, apex[1] + 3], [cx + 8, apex[1] + 3], [cx + 8, yAt(cx + 8)]], { w: 1.8, over: 1 }))
    out.push(smoke(cx + 4, apex[1] - 1))
  }
  out.push(
    ink([[x, GROUND + 1], [x, top + 1]], { over: 1.5 }),
    ink([[x + w, top + 1], [x + w, GROUND + 1]], { over: 1.5 }),
    ink([eL, apex], { w: 2.4, over: 2 }),
    ink([apex, eR], { w: 2.4, over: 2 }),
    ...snowOn(eL, apex),
    ...snowOn(apex, eR),
  )
  out.push(...hatch(x + w * 0.62, top + 4, x + w - 2, top + 4, 4, 5))
  if (o.attic !== false) out.push(...circle(apex[0], top - roofH * 0.42, 3.6, 1.4))
  const dx = x + w * (o.door ?? 0.5) - 5.5
  out.push(ink([[dx, GROUND], [dx, GROUND - 17], [dx + 11, GROUND - 17], [dx + 11, GROUND]], { w: 1.8, over: 0.8 }), coal(dx + 8.4, GROUND - 8.5, 1))
  const n = o.cols ?? 2
  const gap = (w - n * 9) / (n + 1)
  for (let i = 0; i < n; i++) {
    const wx = x + gap + i * (9 + gap)
    if (wx + 9 < dx - 1.5 || wx > dx + 12.5 || top + 17 < GROUND - 18) out.push(...windowBox(wx, top + 7))
  }
  return out
}

function longHouse(x: number, w: number, h: number, roofH: number, o: HouseOptions = {}): VillageShape[] {
  const top = GROUND - h
  const ov = 6
  const inset = roofH * 1.05
  const e0: Pt = [x - ov, top + 2]
  const r0: Pt = [x + inset, top - roofH]
  const r1: Pt = [x + w - inset, top - roofH]
  const e1: Pt = [x + w + ov, top + 2]
  const out: VillageShape[] = [mask([[x, GROUND], [x, top], e0, [r0[0], r0[1] - 5], [r1[0], r1[1] - 5], e1, [x + w, top], [x + w, GROUND]])]
  if (o.chimney != null) {
    const cx = x + w * o.chimney
    out.push(mask([[cx, top - roofH], [cx, top - roofH - 12], [cx + 9, top - roofH - 12], [cx + 9, top - roofH]]))
    out.push(ink([[cx, top - roofH], [cx, top - roofH - 12], [cx + 9, top - roofH - 12], [cx + 9, top - roofH]], { w: 1.8, over: 1 }), smoke(cx + 4.5, top - roofH - 14))
  }
  out.push(
    ink([[x, GROUND + 1], [x, top + 1]], { over: 1.5 }),
    ink([[x + w, top + 1], [x + w, GROUND + 1]], { over: 1.5 }),
    ink([e0, r0], { w: 2.4, over: 2 }),
    ink([r0, r1], { w: 2.4, over: 2 }),
    ink([r1, e1], { w: 2.4, over: 2 }),
    ...snowOn(e0, r0),
    ...snowOn(r0, r1, 3.6),
    ...snowOn(r1, e1),
    ...hatch(x + 4, top + 4, x + w - 4, top + 4, Math.round(w / 9), 4),
  )
  const dx = x + w * (o.door ?? 0.5) - 5.5
  out.push(ink([[dx, GROUND], [dx, GROUND - 17], [dx + 11, GROUND - 17], [dx + 11, GROUND]], { w: 1.8, over: 0.8 }), coal(dx + 8.4, GROUND - 8.5, 1))
  const n = o.cols ?? 4
  const gap = (w - n * 9) / (n + 1)
  for (let i = 0; i < n; i++) {
    const wx = x + gap + i * (9 + gap)
    if (wx + 9 < dx - 1.5 || wx > dx + 12.5) out.push(...windowBox(wx, top + 9))
  }
  return out
}

function church(x: number): VillageShape[] {
  const w = 46
  const h = 56
  const top = GROUND - h
  const tx = x + w - 4
  const tw = 22
  const th = 94
  const apex: Pt = [x + w / 2, top - 28]
  const spire: Pt = [tx + tw / 2, GROUND - th - 40]
  const out: VillageShape[] = [
    mask([[x, GROUND], [x, top], [x - 5, top + 2], [apex[0], apex[1] - 5], [tx, top - 8], [tx, GROUND]]),
    ink([[x, GROUND + 1], [x, top + 1]], { over: 1.5 }),
    ink([[x - 5, top + 2], apex], { w: 2.4, over: 2 }),
    ink([apex, [tx + 1, top - 7]], { w: 2.4, over: 1 }),
    ...snowOn([x - 5, top + 2], apex),
    ...circle(apex[0], top - 9, 4.2, 1.5),
    ink([[x + 8, top + 32], [x + 8, top + 18], ...arc(x + 12.5, top + 18, 4.5, Math.PI, Math.PI * 2, 0.4), [x + 17, top + 32]], { w: 1.5, wobble: 0.3 }),
    ink([[x + 25, top + 32], [x + 25, top + 18], ...arc(x + 29.5, top + 18, 4.5, Math.PI, Math.PI * 2, 0.4), [x + 34, top + 32]], { w: 1.5, wobble: 0.3 }),
    mask([[tx, GROUND], [tx, GROUND - th], [tx - 3, GROUND - th + 2], [spire[0], spire[1] - 4], [tx + tw + 3, GROUND - th + 2], [tx + tw, GROUND - th], [tx + tw, GROUND]]),
    ink([[tx, GROUND + 1], [tx, GROUND - th]], { over: 1.5 }),
    ink([[tx + tw, GROUND - th], [tx + tw, GROUND + 1]], { over: 1.5 }),
    ink([[tx - 3, GROUND - th + 2], spire], { w: 2.4, over: 2 }),
    ink([spire, [tx + tw + 3, GROUND - th + 2]], { w: 2.4, over: 2 }),
    ink([[tx - 2, GROUND - th], [tx + tw + 2, GROUND - th]], { w: 1.8, over: 1 }),
    ...snowOn([tx - 3, GROUND - th + 2], spire, 2.6),
    ink([[spire[0], spire[1]], [spire[0], spire[1] - 13]], { w: 1.6 }),
    ink([[spire[0] - 4.5, spire[1] - 9], [spire[0] + 4.5, spire[1] - 9]], { w: 1.6 }),
    ink([[tx + 7, GROUND - th + 26], [tx + 7, GROUND - th + 16], ...arc(tx + 11, GROUND - th + 16, 4, Math.PI, Math.PI * 2, 0.4), [tx + 15, GROUND - th + 26]], { w: 1.5, wobble: 0.3 }),
    ...hatch(tx + tw - 3, GROUND - th + 34, tx + tw - 3, GROUND - 20, 6, 4),
    ink([[x + w / 2 - 7, GROUND], [x + w / 2 - 7, GROUND - 15], ...arc(x + w / 2, GROUND - 15, 7, Math.PI, Math.PI * 2, 0.3), [x + w / 2 + 7, GROUND]], { w: 1.8, wobble: 0.3 }),
  ]
  return out
}

// A pine as one zig-zag outline, its trunk, and a few dabs of snow on the tiers.
function pine(x: number, h: number, star = false): VillageShape[] {
  const w = h * 0.6
  const base = GROUND - h * 0.12
  const tip = GROUND - h
  const tiers = [0, 0.3, 0.56]
  const pts: Pt[] = [[x - w / 2, base]]
  tiers.forEach((t, i) => {
    if (i === 0) return
    const y = base - h * t
    const tw = w * (1 - t * 0.85)
    pts.push([x - tw * 0.32, y + 2], [x - tw * 0.5, y + 1])
  })
  pts.push([x, tip])
  const rightSide = pts.slice(1, -1).map(([px, py]) => [2 * x - px, py] as Pt).reverse()
  const outline: Pt[] = [...pts, ...rightSide, [x + w / 2, base], [x - w / 2 + 1, base + 0.5]]
  const out: VillageShape[] = [mask(outline), ink(outline, { w: 2, wobble: 0.45, over: 0.6 }), ink([[x, base + 1], [x, GROUND + 1]], { w: 2.2 })]
  for (const t of tiers.slice(1)) {
    const y = base - h * t
    const tw = w * (1 - t * 0.85)
    out.push(ink(quad([x - tw * 0.36, y - 1.5], [x - tw * 0.2, y - 4.5], [x - tw * 0.05, y - 2.5], 6), { w: 1.3, wobble: 0.2 }))
  }
  if (star) {
    out.push(ink([[x, tip - 9], [x, tip - 1.5]], { w: 1.5 }), ink([[x - 3.6, tip - 5.2], [x + 3.6, tip - 5.2]], { w: 1.5 }))
  }
  return out
}

function lamp(x: number): VillageShape[] {
  return [
    ink([[x, GROUND + 1], [x, GROUND - 44]], { w: 2, wobble: 0.3 }),
    ink([[x - 4, GROUND - 43], [x + 4, GROUND - 43], [x + 3.2, GROUND - 51], [x - 3.2, GROUND - 51], [x - 4, GROUND - 43]], { w: 1.6, over: 0.6 }),
    ink([[x - 5.5, GROUND - 51], [x, GROUND - 55.5], [x + 5.5, GROUND - 51]], { w: 1.8, over: 0.8 }),
    ...hatch(x - 1.6, GROUND - 49, x + 1.8, GROUND - 49, 3, 4),
  ]
}

const solid = (pts: readonly Pt[]): VillageShape => ({ kind: 'ink', d: 'M' + pts.map((p) => `${r(p[0])} ${r(p[1])}`).join('L') + 'Z' })
const tint = (pts: readonly Pt[]): VillageShape => ({ kind: 'soft', d: 'M' + pts.map((p) => `${r(p[0])} ${r(p[1])}`).join('L') + 'Z' })
const coal = (cx: number, cy: number, rad: number): VillageShape => solid(arc(cx, cy, rad, 0, Math.PI * 2, 0.5))

function oval(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, step = 0.12): Pt[] {
  const out: Pt[] = []
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / step))
  for (let k = 0; k <= n; k++) {
    const a = a0 + ((a1 - a0) * k) / n
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry])
  }
  return out
}

const turn = (p: Pt, o: Pt, a: number): Pt => [o[0] + (p[0] - o[0]) * Math.cos(a) - (p[1] - o[1]) * Math.sin(a), o[1] + (p[0] - o[0]) * Math.sin(a) + (p[1] - o[1]) * Math.cos(a)]

interface SnowmanLook {
  hat?: 'beanie' | 'top'
  scarf?: boolean
  wave?: boolean
}

interface SnowmanParts {
  /** the two snowballs */
  balls: VillageShape[]
  /** buttons, eyes, carrot, scarf: the same whatever the mood */
  body: VillageShape[]
  /** smile, blush, arms at rest (one waving) */
  calm: VillageShape[]
  /** raised brows, an open "o" mouth, both arms up */
  surprised: VillageShape[]
  hat: VillageShape[]
  /** the middle of the hat's brim */
  hatBase: Pt
}

// Cute, in the way characters are made cute (Aditi: "we want cute snowmen"): a big head on a
// small round body, two balls rather than three; big oval eyes with a glint; blush on the
// cheeks; a small smile; a short chubby carrot; stubby twig arms. Each one dressed differently.
// k scales it about its feet. Our own snowman: no studio character's features.
function snowmanParts(x: number, k = 1, look: SnowmanLook = {}): SnowmanParts {
  const ball = (cy: number, rx: number, ry: number, w: number, gapAt: number): VillageShape[] => [
    mask(oval(x, cy, rx, ry, 0, Math.PI * 2, 0.3)),
    ink(oval(x, cy, rx, ry, gapAt + 0.3, gapAt + Math.PI * 2 - 0.3), { w, wobble: 0.2 * k }),
  ]
  const bodyY = GROUND - 13.5 * k
  const headY = GROUND - 35 * k
  const hr = 11 * k
  const balls: VillageShape[] = [...ball(bodyY, 15 * k, 13.5 * k, 2.1, -Math.PI / 2), ...ball(headY, hr, hr * 0.96, 2, -Math.PI / 2)]
  const body: VillageShape[] = []
  const calm: VillageShape[] = []
  const surprised: VillageShape[] = []
  const hat: VillageShape[] = []
  let hatBase: Pt = [x, headY - hr]
  const arm = (from: Pt, bend: Pt, to: Pt, fingers: readonly Pt[]) => [
    ink(quad(from, bend, to, 8), { w: 1.6, wobble: 0.12 }),
    ...fingers.map((f) => ink([to, f], { w: 1, wobble: 0 })),
  ]
  calm.push(...arm([x - 13 * k, bodyY - 4 * k], [x - 18 * k, bodyY - 6 * k], [x - 23 * k, bodyY - 11 * k], [[x - 26 * k, bodyY - 12 * k], [x - 24.5 * k, bodyY - 15 * k]]))
  calm.push(...(look.wave
    ? arm([x + 13 * k, bodyY - 4.5 * k], [x + 17 * k, bodyY - 10 * k], [x + 20 * k, bodyY - 18 * k], [[x + 18 * k, bodyY - 21.5 * k], [x + 22.5 * k, bodyY - 20.5 * k]])
    : arm([x + 13 * k, bodyY - 4 * k], [x + 18 * k, bodyY - 5 * k], [x + 23 * k, bodyY - 9 * k], [[x + 26 * k, bodyY - 9.5 * k], [x + 24.5 * k, bodyY - 13 * k]])))
  // both arms thrown up beside the head
  for (const side of [-1, 1]) {
    surprised.push(...arm([x + side * 13 * k, bodyY - 5 * k], [x + side * 20 * k, bodyY - 11 * k], [x + side * 21 * k, bodyY - 21 * k],
      [[x + side * 19 * k, bodyY - 24.5 * k], [x + side * 23.5 * k, bodyY - 24 * k]]))
  }
  body.push(coal(x, bodyY - 4 * k, 1.15 * k + 0.2), coal(x, bodyY + 1.5 * k, 1.15 * k + 0.2))
  for (const side of [-1, 1]) {
    const ex = x + side * 3.7 * k
    const ey = headY - 0.8 * k
    body.push(solid(oval(ex, ey, 1.65 * k + 0.2, 2.3 * k + 0.25, 0, Math.PI * 2, 0.5)))
    body.push(mask(oval(ex + 0.55 * k, ey - 0.9 * k, 0.55 * k + 0.15, 0.6 * k + 0.15, 0, Math.PI * 2, 0.8)))
    for (let i = 0; i < 3; i++) {
      const bx = x + side * (6.9 + i * 1.3) * k
      calm.push(ink([[bx + 0.7 * k, headY + 2.6 * k], [bx - 0.5 * k, headY + 4.4 * k]], { w: 0.9, wobble: 0, soft: true }))
    }
    // brows: the inner ends lift
    surprised.push(ink([[x + side * 6 * k, headY - 4.4 * k], [x + side * 2.2 * k, headY - 6.2 * k]], { w: 1.2, wobble: 0 }))
  }
  calm.push(ink(quad([x - 2.6 * k, headY + 4 * k], [x, headY + 6.8 * k], [x + 2.6 * k, headY + 4 * k], 8), { w: 1.4, wobble: 0 }))
  surprised.push(solid(oval(x - 0.4 * k, headY + 6.2 * k, 1.2 * k + 0.2, 1.6 * k + 0.2, 0, Math.PI * 2, 0.5)))
  // A short, chubby carrot with a round tip (Aditi 2026-12-08: "his nose is too pointy"), set
  // below the eyes and drawn unlike them, a grey fill in an ink outline with two ridges, so it
  // does not run into the solid eyes ("the nose is getting lost in the eyes").
  const noseY = headY + 2.6 * k
  const tip: Pt = [x + 5.9 * k, noseY]
  const tipR = 0.8 * k
  const nose: Pt[] = [
    ...quad([x - 0.3 * k, noseY - 1.25 * k], [x + 3 * k, noseY - 1.1 * k], [tip[0], tip[1] - tipR], 8),
    ...arc(tip[0], tip[1], tipR, -Math.PI / 2, Math.PI / 2, 0.3).slice(1),
    ...quad([tip[0], tip[1] + tipR], [x + 3 * k, noseY + 1.2 * k], [x - 0.3 * k, noseY + 1.25 * k], 8).slice(1),
  ]
  body.push(tint(nose), ink([...nose, at(nose, 0)], { w: 1.2, wobble: 0, over: 0.3 }))
  for (const rx of [2.2, 3.9]) body.push(ink([[x + rx * k, noseY - 1 * k], [x + (rx + 0.4) * k, noseY + 0.1 * k]], { w: 0.9, wobble: 0 }))
  if (look.scarf) {
    const neckY = headY + hr * 0.92
    const top = quad([x - 9 * k, neckY - 2.2 * k], [x, neckY + 1.6 * k], [x + 9 * k, neckY - 2.2 * k], 10)
    const bot = quad([x - 9.4 * k, neckY + 1 * k], [x, neckY + 4.8 * k], [x + 9.4 * k, neckY + 1 * k], 10)
    body.push(mask([...top, ...[...bot].reverse()]), ink(top, { w: 1.6, wobble: 0.1 }), ink(bot, { w: 1.6, wobble: 0.1 }))
    const tail: Pt[] = [[x - 5.2 * k, neckY + 3.2 * k], [x - 7.4 * k, neckY + 11.6 * k], [x - 3.8 * k, neckY + 12.4 * k], [x - 2.2 * k, neckY + 3.8 * k]]
    body.push(mask(tail), ink(tail, { w: 1.5, wobble: 0.1, over: 0.4 }))
    for (const f of [0.15, 0.5, 0.85]) {
      const fx = x - (7.4 - 3.6 * f) * k
      const fy = neckY + (11.6 + 0.8 * f) * k
      body.push(ink([[fx, fy], [fx - 0.2 * k, fy + 2.2 * k]], { w: 0.9, wobble: 0 }))
    }
  }
  if (look.hat === 'beanie') {
    const rimY = headY - hr * 0.55
    hatBase = [x, rimY]
    const dome = oval(x, rimY, hr * 0.95, hr * 0.85, Math.PI, Math.PI * 2, 0.15)
    hat.push(mask([...dome]), ink(dome, { w: 1.8, wobble: 0.12 }))
    const rim: Pt[] = [[x - hr * 1.02, rimY + 0.6 * k], [x - hr * 1.0, rimY - 3 * k], [x + hr * 1.0, rimY - 3 * k], [x + hr * 1.02, rimY + 0.6 * k]]
    hat.push(mask(rim), ink([...rim, [x - hr * 1.02, rimY + 0.6 * k]], { w: 1.7, wobble: 0.1 }))
    for (let i = -2; i <= 2; i++) hat.push(ink([[x + i * 3.4 * k, rimY - 3.6 * k], [x + i * 2.4 * k, rimY - hr * 0.6]], { w: 0.9, wobble: 0, soft: true }))
    hat.push(...circle(x, rimY - hr * 0.85 - 2.6 * k, 2.8 * k + 0.4, 1.6))
  } else if (look.hat === 'top') {
    const base: Pt = [x + 0.8 * k, headY - hr * 0.86]
    hatBase = base
    const tilt = -0.18
    const tip = (pts: readonly Pt[]) => pts.map((p) => turn(p, base, tilt))
    const crown = tip([[base[0] - 5.4 * k, base[1]], [base[0] - 4.8 * k, base[1] - 9 * k], [base[0] + 4.8 * k, base[1] - 9 * k], [base[0] + 5.4 * k, base[1]]])
    const brim = tip(quad([base[0] - 8.6 * k, base[1] - 0.4 * k], [base[0], base[1] + 2.2 * k], [base[0] + 8.6 * k, base[1] - 0.4 * k], 10))
    hat.push(mask([...crown, ...[...brim].reverse()]), ink(crown, { w: 1.8, wobble: 0.12, over: 0.4 }), ink(brim, { w: 2, wobble: 0.1, over: 0.6 }))
    hat.push(ink(tip([[base[0] - 5.2 * k, base[1] - 2.4 * k], [base[0] + 5.2 * k, base[1] - 2.4 * k]]), { w: 2.4, wobble: 0 }))
  }
  return { balls, body, calm, surprised, hat, hatBase }
}

function snowman(x: number, k = 1, look: SnowmanLook = {}): VillageShape[] {
  const parts = snowmanParts(x, k, look)
  return [...parts.balls, ...parts.body, ...parts.calm, ...parts.hat]
}

// A gust blowing to the right: a wavy soft line from x0 to x0 + len with a curl at its leading
// (right) end, the way wind is drawn.
function gust(x0: number, y: number, len: number): VillageShape {
  const pts: Pt[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    pts.push([x0 + len * t, y + Math.sin(t * Math.PI * 2.2) * 1.8])
  }
  const end = at(pts, pts.length - 1)
  pts.push(...arc(end[0], end[1] - 3.6, 3.6, Math.PI / 2, -Math.PI * 1.1, 0.25))
  return ink(pts, { w: 1.3, wobble: 0.15, soft: true })
}

function ground(width: number): VillageShape[] {
  const rnd = seeded(11)
  const pts: Pt[] = [[0, GROUND + 0.5]]
  for (let x = 0; x < width; ) {
    const nx = Math.min(width, x + 140 + rnd() * 180)
    pts.push(...quad([x, GROUND + 0.5], [(x + nx) / 2, GROUND - 2.5 - rnd() * 3], [nx, GROUND + 0.5], 30).slice(1))
    x = nx
  }
  return [ink(pts, { w: 2.2, wobble: 0.4 })]
}

const BAND_W = 3600
const EDGE_W = 760
const CENTER_W = 360

// Drawn like pen and ink (Aditi: "not geometric shapes, it should look like real drawn art"):
// sparse ("it shouldn't be so dense"), snowmen near the edges ("add snowmen in the edges"),
// and the two sides unlike ("it's too symmetric").
const WINDY_X = 38
const WINDY_K = 1.15
const windy: WindySnowman = (() => {
  const { hatBase, ...parts } = snowmanParts(WINDY_X, WINDY_K, { hat: 'top', scarf: true, wave: true })
  return {
    footX: WINDY_X,
    footY: GROUND,
    hatX: r(hatBase[0]),
    hatY: r(hatBase[1]),
    ...parts,
    // all three end left of x = 0, so they wait off screen until the gust sweeps them in
    wind: [gust(-104, GROUND - 58, 84), gust(-86, GROUND - 44, 70), gust(-72, GROUND - 30, 58)],
  }
})()
const left: VillageShape[] = [
  pine(104, 76),
  pine(132, 52),
  church(232),
  house(420, 46, 44, 26, { chimney: 0.7, attic: false }),
  pine(562, 40),
].flat()
const right: VillageShape[] = [
  house(684, 54, 62, 34, { chimney: 0.25 }),
  snowman(626, 0.85, { scarf: true }),
  longHouse(400, 120, 36, 16, { chimney: 0.7, door: 0.22, cols: 4 }),
  lamp(360),
  pine(250, 64, true),
].flat()
const center: VillageShape[] = [lamp(118), snowman(196, 1, { hat: 'beanie' }), pine(262, 38)].flat()
const front = ground(BAND_W)

/** Back to front: the order is the paint order. */
export const WINTER_VILLAGE: readonly VillageGroup[] = [
  { key: 'left', width: EDGE_W, align: 'xMinYMax meet', shapes: left, actor: windy },
  { key: 'right', width: EDGE_W, align: 'xMaxYMax meet', shapes: right },
  { key: 'center', width: CENTER_W, align: 'xMidYMax meet', shapes: center },
  { key: 'front', width: BAND_W, align: 'xMidYMax slice', shapes: front },
]

export const WINTER_VILLAGE_HEIGHT = HEIGHT

/** The falling snow: a fixed set, spread over the full width, each flake on its own loop. */
export const SNOWFLAKES: readonly Snowflake[] = (() => {
  const rnd = seeded(11)
  return Array.from({ length: 45 }, () => ({
    left: Math.round(rnd() * 10000) / 100,
    size: Math.round((1.6 + rnd() * 3.4) * 10) / 10,
    fall: Math.round((9 + rnd() * 13) * 10) / 10,
    delay: -Math.round(rnd() * 220) / 10,
    drift: Math.round(-30 + rnd() * 60),
    sway: Math.round((2.5 + rnd() * 3) * 10) / 10,
    opacity: Math.round((0.35 + rnd() * 0.6) * 100) / 100,
  }))
})()
