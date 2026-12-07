import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import WinterVillage from '../WinterVillage.vue'
import { SNOWFLAKES, WINTER_VILLAGE } from '../../../lib/winterVillage'

// DAR-UI-179.
describe('WinterVillage', () => {
  it('is decoration only: hidden from assistive tech and never focusable', () => {
    const wrapper = mount(WinterVillage)
    const root = wrapper.get('[data-winter-village]')

    expect(root.attributes('aria-hidden')).toBe('true')
    expect(wrapper.findAll('a, button, input, [tabindex]')).toHaveLength(0)
    expect(wrapper.findAll('svg').every((svg) => svg.attributes('focusable') === 'false')).toBe(true)
  })

  it('draws one svg per group and one path per shape, in paint order', () => {
    const wrapper = mount(WinterVillage)
    const svgs = wrapper.findAll('svg')

    expect(svgs.map((svg) => svg.classes().find((c) => c.startsWith('winter-village-group--')))).toEqual(
      WINTER_VILLAGE.map((group) => `winter-village-group--${group.key}`),
    )
    WINTER_VILLAGE.forEach((group, index) => {
      expect(svgs[index]?.findAll('path')).toHaveLength(group.shapes.length)
    })
  })

  it('pins the edge and middle groups by their own aspect ratio and stretches the ground', () => {
    const wrapper = mount(WinterVillage)

    expect(wrapper.get('.winter-village-group--left').attributes('style')).toContain('aspect-ratio: 760 / 200')
    expect(wrapper.get('.winter-village-group--front').attributes('style')).toBeUndefined()
  })

  it('lets every flake fall on its own loop, already under way', () => {
    const wrapper = mount(WinterVillage)
    const flakes = wrapper.findAll('.winter-flake')

    expect(flakes).toHaveLength(SNOWFLAKES.length)
    const first = SNOWFLAKES[0]
    expect(flakes[0]?.attributes('style')).toContain(`animation-duration: ${first?.fall}s`)
    expect(flakes[0]?.attributes('style')).toContain(`animation-delay: ${first?.delay}s`)
  })
})
