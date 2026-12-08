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
    // the flyer at 150 and the spool kid beside him stand on the ground (no jump); the little one is still off screen
    const kids = wrapper.findAll('[data-kite-kid]').map((kid) => kid.attributes('transform'))
    expect(kids).toContain('translate(150 0)')
    expect(kids.some((t) => /^translate\(2\d\d(\.\d)? 0\)$/.test(t ?? ''))).toBe(true)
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

  it('keeps the left gutter where it was drawn, moves the right gutter to the screen edge and stretches the middle', () => {
    expect(stretchX(100, 1600)).toBe(100)
    expect(stretchX(KITE_FRAME.width - 100, 1600)).toBe(1600 - 100)
    expect(stretchX(KITE_FRAME.width / 2, 1600)).toBeCloseTo(1600 / 2, 5)
  })

  it('pins the scene to the bottom of the screen in screen pixels', () => {
    const wrapper = mount(VillageKitePlay, { props: { width: 1600 } })
    expect(wrapper.get('svg').attributes('viewBox')).toBe(`0 0 1600 ${KITE_FRAME.height}`)
  })
})
