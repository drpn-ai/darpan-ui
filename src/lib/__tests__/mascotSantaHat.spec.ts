import { describe, expect, it } from 'vitest'
import { isSantaHatSeason, SANTA_HAT_WOOL } from '../mascotSantaHat'

/** Local time on purpose: the season follows the viewer's calendar, not UTC's. */
const at = (month: number, day: number, hour = 12, minute = 0) => new Date(2026, month, day, hour, minute)

describe('isSantaHatSeason (DAR-UI-178)', () => {
  it('starts at the first moment of 1 December, and not a minute before', () => {
    expect(isSantaHatSeason(at(10, 30, 23, 59))).toBe(false)
    expect(isSantaHatSeason(at(11, 1, 0, 0))).toBe(true)
  })

  it('lasts through the end of 26 December, then comes off by itself', () => {
    expect(isSantaHatSeason(at(11, 26, 23, 59))).toBe(true)
    expect(isSantaHatSeason(at(11, 27, 0, 0))).toBe(false)
    expect(isSantaHatSeason(at(11, 31))).toBe(false)
  })

  it('comes back each December rather than only this one', () => {
    expect(isSantaHatSeason(new Date(2027, 11, 10))).toBe(true)
    expect(isSantaHatSeason(new Date(2027, 0, 5))).toBe(false)
  })
})

describe('the wool layers', () => {
  it('stack one edge, one underside and one top for every puff, so no puff loses its shading', () => {
    expect(SANTA_HAT_WOOL.under).toHaveLength(SANTA_HAT_WOOL.edge.length)
    expect(SANTA_HAT_WOOL.top).toHaveLength(SANTA_HAT_WOOL.edge.length)
  })

  it('keeps each white top inside its edge, so the grey always shows round it', () => {
    SANTA_HAT_WOOL.edge.forEach((edge, i) => {
      const top = SANTA_HAT_WOOL.top[i]!
      const gap = edge.r - (Math.hypot(top.cx - edge.cx, top.cy - edge.cy) + top.r)
      expect(gap).toBeGreaterThan(0)
    })
  })
})
