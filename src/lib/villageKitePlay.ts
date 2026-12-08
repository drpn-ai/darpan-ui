/**
 * DAR-UI-182. The Makar Sankranti kite play (13-15 January, occasions.ts): two kids fly a kite at the left edge and cut a
 * rival's, cheer, the spool kid points; the little one runs across under the page, catches the cut kite as it drifts down
 * the right gutter and runs off with it. One 32 s loop that starts and ends on the same frame.
 *
 * The timeline (villageKitePlayData.ts) is drawn in the canvas's 1312 x 380 frame, where the page column ran from x 200 to
 * x 1112. On screen the scene is 1:1 in pixels and pinned to the bottom; stretchX fits each edge into the real gutter beside
 * the page column (squeezed on a narrow screen) and stretches the part under the page between them.
 */
import { KITE_PLAY_DATA } from './villageKitePlayData'
import { gutterBeside } from './winterVillage'

export const KITE_PLAY_SECONDS = 32
export const KITE_FRAME = { width: 1312, height: 380, gutter: 200, ground: 362.5 } as const
/** Where the rival's flyer stands, out of sight under the page; the rival string runs to here. */
export const RIVAL_FLYER = { x: 430, y: 236 } as const

export type KiteColour = 'saffron' | 'blue' | 'rose' | 'gold' | 'teal'
export const KITE_COLOURS: Record<KiteColour, string> = { saffron: '#f08a24', blue: '#4d7fe0', rose: '#e0457b', gold: '#f2c230', teal: '#23a597' }

export interface JointTrack {
  values: readonly number[]
  keyTimes: readonly number[]
  keySplines: readonly string[]
  /** the reduced-motion frame */
  still: number
}

export type Joint = 'lean' | 'head' | 'legF' | 'legB' | 'armF' | 'armB' | 'tail'

export interface KiteKid {
  dir: number
  scale: number
  /** hat and mittens */
  hat: KiteColour
  scarf: KiteColour
  spool: boolean
  x: readonly number[]
  jy: readonly number[]
  mouth: { open: readonly number[], keyTimes: readonly number[] }
  joints: Record<Joint, JointTrack>
}

export const KIDS: readonly KiteKid[] = KITE_PLAY_DATA.kids as unknown as readonly KiteKid[]

/** How much of each canvas edge belongs to its gutter: the two kids at the left edge stand inside it (x 150 and 222). */
const EDGE = 260
/** Clear space kept between the scene's edge pieces and the page column. */
const EDGE_MARGIN = 6

/**
 * Canvas x to screen x. Each edge zone (EDGE canvas units) fits into the real gutter beside the page column, drawn 1:1
 * when the gutter has room and squeezed when it does not (1460px leaves 120px); the middle, under the page, stretches
 * between them. Off-canvas x (a kid running in or out) keeps its pace.
 */
export function stretchX(x: number, width: number): number {
  const edge = Math.min(EDGE, gutterBeside(width) - EDGE_MARGIN)
  const squeeze = edge / EDGE
  const right = KITE_FRAME.width - EDGE
  if (x <= 0) return x
  if (x <= EDGE) return x * squeeze
  if (x >= KITE_FRAME.width) return width + (x - KITE_FRAME.width)
  if (x >= right) return width - (KITE_FRAME.width - x) * squeeze
  return edge + ((x - EDGE) * (width - 2 * edge)) / (right - EDGE)
}

const r1 = (n: number) => Math.round(n * 10) / 10

/** A string hanging between two points, sagging by `amount` (the canvas's sag()). */
export function sagPath(ax: number, ay: number, bx: number, by: number, amount: number): string {
  const mx = (ax + bx) / 2
  const my = (ay + by) / 2
  return `M${r1(ax)} ${r1(ay)} Q${r1(mx + amount * 0.3)} ${r1(my + amount)} ${r1(bx)} ${r1(by)}`
}

/** keyTimes for the evenly sampled tracks. */
export const SAMPLE_TIMES = Array.from({ length: KITE_PLAY_DATA.samples }, (_, i) => Math.round((i * KITE_PLAY_DATA.step * 100000) / KITE_PLAY_SECONDS) / 100000)
export const STILL_INDEX = KITE_PLAY_DATA.stillIndex

export interface SampledScene {
  /** per kid: translate "x y" per sample */
  kidMoves: string[][]
  flyerKite: string[]
  rivalKite: string[]
  rivalTurn: number[]
  flyerString: string[]
  manja: string[]
  rivalString: string[]
}

/** Every sampled track, laid out for a screen `width` pixels wide. */
export function sampleScene(width: number): SampledScene {
  const sx = (x: number) => r1(stretchX(x, width))
  const { kids, hands, flyerKite, rivalKite } = KITE_PLAY_DATA
  const flyer = kids[0]
  const spool = kids[1]
  const kidMoves = kids.map((kid) => kid.x.map((x, i) => `${sx(x)} ${kid.jy[i]}`))
  // a hand is its kid's stretched x plus its own offset, so stretching never parts a hand from its arm
  const handAt = (kidX: readonly number[], hand: { dx: readonly number[], y: readonly number[] }, i: number) =>
    [stretchX(kidX[i]!, width) + hand.dx[i]!, hand.y[i]!] as const
  const flyerString: string[] = []
  const manja: string[] = []
  const rivalString: string[] = []
  for (let i = 0; i < KITE_PLAY_DATA.samples; i++) {
    const [hx, hy] = handAt(flyer.x, hands.flyerString, i)
    flyerString.push(sagPath(hx, hy, sx(flyerKite.x[i]!), flyerKite.y[i]! + 3.75, 24))
    const [ax, ay] = handAt(flyer.x, hands.flyerManja, i)
    const [bx, by] = handAt(spool.x, hands.spoolManja, i)
    manja.push(sagPath(ax, ay, bx, by, 9))
    rivalString.push(sagPath(sx(rivalKite.x[i]!), rivalKite.y[i]! + 3.25, sx(RIVAL_FLYER.x), RIVAL_FLYER.y, 30))
  }
  return {
    kidMoves,
    flyerKite: flyerKite.x.map((x, i) => `${sx(x)} ${flyerKite.y[i]}`),
    rivalKite: rivalKite.x.map((x, i) => `${sx(x)} ${rivalKite.y[i]}`),
    rivalTurn: [...rivalKite.r],
    flyerString,
    manja,
    rivalString,
  }
}

/** The rival string shows until the cut (8.6 s); the cut string dangles from the kite from then until it is put back. */
export const RIVAL_STRING_SHOWS = { values: '1;0;0;1', keyTimes: `0;${8.6 / KITE_PLAY_SECONDS};${31.95 / KITE_PLAY_SECONDS};1` }
export const CUT_STRING_SHOWS = { values: '0;1;0', keyTimes: `0;${8.6 / KITE_PLAY_SECONDS};${31.95 / KITE_PLAY_SECONDS}` }
