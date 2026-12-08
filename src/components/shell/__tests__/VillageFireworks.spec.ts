import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import VillageFireworks from '../VillageFireworks.vue'
import { FIREWORK_BURSTS, FIREWORK_SKY } from '../../../lib/villageFireworks'
import { PAGE_COLUMN_WIDTH } from '../../../lib/winterVillage'
import { declarationsFor } from '../../../test/cssRules'

describe('VillageFireworks (DAR-UI-182)', () => {
  it('draws five bursts in the sky, two left and three right, each with a rocket', () => {
    const wrapper = mount(VillageFireworks, { props: { sky: true } })
    expect(wrapper.findAll('[data-firework-burst]')).toHaveLength(5)
    expect(wrapper.findAll('[data-firework-rocket]')).toHaveLength(5)
    expect(wrapper.get('[data-firework-sky="left"]').findAll('[data-firework-burst]')).toHaveLength(2)
    expect(wrapper.get('[data-firework-sky="right"]').findAll('[data-firework-burst]')).toHaveLength(3)
  })

  it('puts one anaar on the left ground and one chakri on the right', () => {
    const wrapper = mount(VillageFireworks, { props: { sky: true } })
    expect(wrapper.get('[data-firework-ground="left"]').findAll('[data-firework-anaar]')).toHaveLength(1)
    expect(wrapper.get('[data-firework-ground="right"]').findAll('[data-firework-chakri]')).toHaveLength(1)
    expect(wrapper.findAll('[data-firework-anaar]')).toHaveLength(1)
    expect(wrapper.findAll('[data-firework-chakri]')).toHaveLength(1)
  })

  it('gives every burst its own beat, so they never pop together', () => {
    const beats = FIREWORK_BURSTS.map((b) => b.beat)
    expect(new Set(beats).size).toBe(beats.length)
  })

  it('mixes four kinds of burst and never mirrors the two sides', () => {
    expect(new Set(FIREWORK_BURSTS.map((b) => b.kind))).toEqual(new Set(['peony', 'willow', 'crackle', 'ring']))
    const left = FIREWORK_BURSTS.filter((b) => b.side === 'left').map((b) => `${b.x},${b.y},${b.r}`)
    const right = FIREWORK_BURSTS.filter((b) => b.side === 'right').map((b) => `${200 - b.x},${b.y},${b.r}`)
    expect(left.filter((p) => right.includes(p))).toEqual([])
  })

  it('draws the same bursts on every load (no randomness at run time)', () => {
    const a = mount(VillageFireworks, { props: { sky: true } }).html()
    const b = mount(VillageFireworks, { props: { sky: true } }).html()
    expect(a).toBe(b)
  })

  // DAR-UI-182 review: each sky is as wide as the real gutter beside the page column (at most its drawn 200px) and keeps
  // its shape, so no burst goes behind the page on a 1460-1650px screen
  it('sizes each sky to the gutter beside the page column, keeping its shape', () => {
    const sky = declarationsFor('src/components/shell/VillageFireworks.vue', '.firework-sky')
    expect(sky.width).toBe(`min(${FIREWORK_SKY.width}px, calc((100vw - ${PAGE_COLUMN_WIDTH}px) / 2 - 6px))`)
    expect(sky['aspect-ratio']).toBe(`${FIREWORK_SKY.width} / ${FIREWORK_SKY.height}`)
    expect(sky.height).toBeUndefined()
  })

  it('draws every burst inside its sky, so a sky as wide as the gutter holds it all', () => {
    for (const burst of FIREWORK_BURSTS) {
      expect(burst.x - burst.r).toBeGreaterThanOrEqual(0)
      expect(burst.x + burst.r).toBeLessThanOrEqual(FIREWORK_SKY.width)
    }
  })

  it('leaves the sky out when there is no room beside the page, and keeps the ground pieces', () => {
    const wrapper = mount(VillageFireworks, { props: { sky: false } })
    expect(wrapper.findAll('[data-firework-burst]')).toHaveLength(0)
    expect(wrapper.findAll('[data-firework-anaar]')).toHaveLength(1)
  })
})
