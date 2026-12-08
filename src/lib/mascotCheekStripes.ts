/**
 * DAR-UI-182. Republic Day (26 January): three painted stripes on each cheek, saffron, white and green, like a crowd at the
 * parade. Aditi's pick on the design canvas (2026-12-08). Her ears stay on. Worn on the face only, which the flag code
 * allows; the tricolour is never clothing. Numbers are in the mascot's 0-64 grid; each cheek is tilted towards its ear.
 */
export interface CheekStripe { colour: 'saffron' | 'white' | 'green', x: number, y: number }

const STRIPE = { width: 8, height: 1.6, radius: 0.5 } as const
const bands = (x: number): CheekStripe[] => [
  { colour: 'saffron', x, y: 39.4 },
  { colour: 'white', x, y: 41 },
  { colour: 'green', x, y: 42.6 },
]

export const CHEEK_STRIPES = {
  stripe: STRIPE,
  cheeks: [
    { side: 'l', transform: 'rotate(12 12.5 41.5)', stripes: bands(8.5) },
    { side: 'r', transform: 'rotate(-12 51.5 41.5)', stripes: bands(47.5) },
  ],
} as const
