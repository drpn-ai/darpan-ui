import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  SNOWFLAKES,
  WINTER_VILLAGE,
  WINTER_VILLAGE_PREVIEW_KEY,
  isWinterVillagePreviewOn,
  isWinterVillageSeason,
  PAGE_COLUMN_WIDTH,
} from '../winterVillage'
import { installLocalStorageStub } from '../../test/localStorage'

// DAR-UI-179. The viewer's local date: 15 December through 20 February (Aditi 2026-12-08).
describe('isWinterVillageSeason', () => {
  it('starts on 15 December, not a minute before', () => {
    expect(isWinterVillageSeason(new Date(2026, 11, 14, 23, 59, 59))).toBe(false)
    expect(isWinterVillageSeason(new Date(2026, 11, 15, 0, 0, 0))).toBe(true)
  })

  it('runs across the new year and all of January', () => {
    expect(isWinterVillageSeason(new Date(2026, 11, 31, 23, 59))).toBe(true)
    expect(isWinterVillageSeason(new Date(2027, 0, 1, 0, 0))).toBe(true)
    expect(isWinterVillageSeason(new Date(2027, 0, 31, 23, 59))).toBe(true)
  })

  it('ends after 20 February, not a minute later, leap years included', () => {
    expect(isWinterVillageSeason(new Date(2027, 1, 20, 23, 59, 59))).toBe(true)
    expect(isWinterVillageSeason(new Date(2027, 1, 21, 0, 0, 0))).toBe(false)
    expect(isWinterVillageSeason(new Date(2028, 1, 29, 12, 0))).toBe(false)
  })

  it('stays away the rest of the year and comes back the next winter', () => {
    for (const month of [2, 3, 4, 5, 6, 7, 8, 9, 10]) expect(isWinterVillageSeason(new Date(2027, month, 15)), String(month)).toBe(false)
    expect(isWinterVillageSeason(new Date(2027, 11, 14))).toBe(false)
    expect(isWinterVillageSeason(new Date(2027, 11, 15))).toBe(true)
  })
})

describe('isWinterVillagePreviewOn', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('is on only for the exact value 1', () => {
    installLocalStorageStub()
    expect(isWinterVillagePreviewOn()).toBe(false)
    localStorage.setItem(WINTER_VILLAGE_PREVIEW_KEY, 'true')
    expect(isWinterVillagePreviewOn()).toBe(false)
    localStorage.setItem(WINTER_VILLAGE_PREVIEW_KEY, '1')
    expect(isWinterVillagePreviewOn()).toBe(true)
  })

  it('is off, not an error, when storage refuses to be read', () => {
    installLocalStorageStub()
    vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    expect(isWinterVillagePreviewOn()).toBe(false)
  })
})

describe('WINTER_VILLAGE', () => {
  it('paints the edges, then the middle, then the ground', () => {
    expect(WINTER_VILLAGE.map((group) => group.key)).toEqual(['left', 'right', 'center', 'front'])
    expect(WINTER_VILLAGE.find((group) => group.key === 'left')?.align).toBe('xMinYMax meet')
    expect(WINTER_VILLAGE.find((group) => group.key === 'right')?.align).toBe('xMaxYMax meet')
  })

  it('draws every shape as a closed outline with finite numbers', () => {
    for (const group of WINTER_VILLAGE) {
      expect(group.shapes.length, group.key).toBeGreaterThan(0)
      for (const shape of group.shapes) {
        expect(['ink', 'soft', 'mask']).toContain(shape.kind)
        expect(shape.d).toMatch(/^M-?\d/)
        expect(shape.d.endsWith('Z')).toBe(true)
        expect(shape.d).not.toMatch(/NaN|Infinity|undefined/)
      }
    }
  })

  it('stands each piece on a page-colour silhouette so overlaps hide what is behind them', () => {
    for (const key of ['left', 'right', 'center']) {
      const shapes = WINTER_VILLAGE.find((group) => group.key === key)?.shapes ?? []
      expect(shapes.filter((shape) => shape.kind === 'mask').length, key).toBeGreaterThan(3)
    }
  })
})

describe('SNOWFLAKES', () => {
  it('is a fixed set of 45 flakes, each already falling when the page opens', () => {
    expect(SNOWFLAKES).toHaveLength(45)
    for (const flake of SNOWFLAKES) {
      expect(flake.left).toBeGreaterThanOrEqual(0)
      expect(flake.left).toBeLessThanOrEqual(100)
      expect(flake.fall).toBeGreaterThanOrEqual(9)
      expect(flake.fall).toBeLessThanOrEqual(22)
      expect(flake.delay).toBeLessThanOrEqual(0)
      expect(Math.abs(flake.drift)).toBeLessThanOrEqual(30)
      expect(flake.opacity).toBeGreaterThan(0)
      expect(flake.opacity).toBeLessThanOrEqual(1)
    }
  })

  // DAR-UI-182 review: the scenes fit the gutters beside the page column, so they must know its real width
  it('knows the page column width the shell sets', () => {
    const css = readFileSync(resolve(__dirname, '../../style.css'), 'utf8')
    expect(css).toMatch(new RegExp(`\\.app-shell \\{[^}]*max-width: ${PAGE_COLUMN_WIDTH}px`))
  })
})

