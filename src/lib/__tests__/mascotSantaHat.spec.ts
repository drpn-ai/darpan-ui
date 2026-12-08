import { describe, expect, it } from 'vitest'
import { SANTA_HAT_WOOL } from '../mascotSantaHat'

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
