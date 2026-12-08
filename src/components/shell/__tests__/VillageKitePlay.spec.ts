import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import VillageKitePlay from '../VillageKitePlay.vue'
import { KIDS, KITE_FRAME, KITE_PLAY_SECONDS, stretchX } from '../../../lib/villageKitePlay'

const originalMatchMedia = window.matchMedia
afterEach(() => {
  window.matchMedia = originalMatchMedia
})

function reduceMotion() {
  window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
}

describe('VillageKitePlay (DAR-UI-182)', () => {
  it('renders three kids, two kites and their strings', () => {
    const wrapper = mount(VillageKitePlay, { props: { width: 1600 } })
    expect(wrapper.findAll('[data-kite-kid]')).toHaveLength(3)
    expect(wrapper.findAll('[data-kite]')).toHaveLength(2)
    expect(wrapper.findAll('[data-kite-string]')).toHaveLength(3)
  })

  it('every animated part uses the 32 s duration', () => {
    const wrapper = mount(VillageKitePlay, { props: { width: 1600 } })
    const animated = wrapper.findAll('animate, animateTransform')
    expect(animated.length).toBeGreaterThan(20)
    for (const node of animated) {
      expect(node.attributes('dur')).toBe(`${KITE_PLAY_SECONDS}s`)
      expect(node.attributes('repeatCount')).toBe('indefinite')
    }
  })

  it('reduced motion shows the flying frame (kite up, both kids standing) with no animation', () => {
    reduceMotion()
    const wrapper = mount(VillageKitePlay, { props: { width: 1600 } })
    expect(wrapper.findAll('animate, animateTransform')).toHaveLength(0)
    const kite = wrapper.get('[data-kite="flyer"]').attributes('transform') ?? ''
    const [, , y] = kite.match(/translate\(([-\d.]+)[ ,]+([-\d.]+)\)/) ?? []
    expect(Number(y)).toBeLessThan(KITE_FRAME.ground - 150)
    // the flyer and the spool kid beside him stand on the ground (no jump), in the gutter; the little one is still off screen
    const kids = wrapper.findAll('[data-kite-kid]').map((kid) => kid.attributes('transform'))
    const at = (x: number) => `translate(${Math.round(stretchX(x, 1600) * 10) / 10} 0)`
    expect(kids).toContain(at(150))
    expect(kids).toContain(at(222))
    expect(kids).toContain('translate(-60 0)')
  })

  it('starts every joint where it ends, so the loop never jumps', () => {
    for (const kid of KIDS) {
      for (const track of Object.values(kid.joints)) {
        expect(track.values[0]).toBe(track.values[track.values.length - 1])
        expect(track.keyTimes[0]).toBe(0)
        expect(track.keyTimes[track.keyTimes.length - 1]).toBe(1)
        expect(track.keySplines).toHaveLength(track.values.length - 1)
      }
    }
  })

  // DAR-UI-182 review: the page column is 1220px wide, so the real gutter is (width - 1220) / 2, not the canvas's 200px.
  // A kid is about 16 units either side of where it stands (times its scale).
  const gutterOf = (width: number) => (width - 1220) / 2
  const reach = (kid: number) => 16 * KIDS[kid]!.scale

  it.each([1460, 1470, 1512, 1536, 1600, 1700])('fits the two kids at the left edge into the real gutter at %ipx', (width) => {
    const [flyer, spool] = [0, 1].map((kid) => stretchX(KIDS[kid]!.x[0]!, width))
    expect(flyer! - reach(0)).toBeGreaterThanOrEqual(0)
    expect(spool! + reach(1)).toBeLessThanOrEqual(gutterOf(width))
    expect(flyer!).toBeLessThan(spool!)
  })

  it.each([1460, 1536, 1600])('keeps the right gutter (where the cut kite comes down) beside the column at %ipx', (width) => {
    expect(stretchX(KITE_FRAME.width - KITE_FRAME.gutter, width)).toBeGreaterThanOrEqual(width - gutterOf(width))
    expect(stretchX(KITE_FRAME.width, width)).toBe(width)
  })

  it('draws the edges 1:1 on a wide screen and stretches the middle', () => {
    expect(stretchX(100, 1920)).toBe(100)
    expect(stretchX(KITE_FRAME.width - 100, 1920)).toBe(1920 - 100)
    expect(stretchX(KITE_FRAME.width / 2, 1920)).toBeCloseTo(1920 / 2, 5)
  })

  it.each([1460, 1600, 1920])('is continuous and in order across the frame at %ipx', (width) => {
    let last = -Infinity
    for (let x = -60; x <= KITE_FRAME.width + 200; x += 1) {
      const next = stretchX(x, width)
      expect(next).toBeGreaterThan(last)
      if (last !== -Infinity) expect(next - last).toBeLessThan(3)
      last = next
    }
  })

  it('pins the scene to the bottom of the screen in screen pixels', () => {
    const wrapper = mount(VillageKitePlay, { props: { width: 1600 } })
    expect(wrapper.get('svg').attributes('viewBox')).toBe(`0 0 1600 ${KITE_FRAME.height}`)
  })
})
