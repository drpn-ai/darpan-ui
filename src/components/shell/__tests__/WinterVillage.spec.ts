import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import WinterVillage from '../WinterVillage.vue'
import { SNOWFLAKES, WINTER_VILLAGE } from '../../../lib/winterVillage'
import { resetVillageShowsForTests } from '../../../lib/villageShow'

// a test that fails before unmounting must not leave its show playing for the next
afterEach(() => resetVillageShowsForTests())

// The village reads the screen's width once, at setup.
function withWidth(width: number, run: () => void) {
  const original = window.innerWidth
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true, writable: true })
  try {
    run()
  } finally {
    Object.defineProperty(window, 'innerWidth', { value: original, configurable: true, writable: true })
  }
}

async function withWidthAsync(width: number, run: () => Promise<void>) {
  const original = window.innerWidth
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true, writable: true })
  try {
    await run()
  } finally {
    Object.defineProperty(window, 'innerWidth', { value: original, configurable: true, writable: true })
  }
}

// Each @keyframes winter-actor-* in the component, as stop -> declarations (comments stripped).
// Easing is left out: it shapes the way between stops, not the picture at one.
function actorKeyframes(): Map<string, Map<number, Record<string, string>>> {
  const source = readFileSync(resolve(__dirname, '../WinterVillage.vue'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const out = new Map<string, Map<number, Record<string, string>>>()
  for (const [, name, body] of source.matchAll(/@keyframes (winter-actor-[\w-]+) \{([\s\S]*?)\n\}/g)) {
    const stops = new Map<number, Record<string, string>>()
    for (const [, selectors, decls] of body!.matchAll(/([\d.%,\s]+)\{([^}]*)\}/g)) {
      const parsed = Object.fromEntries(
        decls!.split(';').map((d) => d.split(':').map((part) => part.trim())).filter(([prop]) => prop && prop !== 'animation-timing-function'),
      )
      for (const stop of selectors!.split(',').map((sel) => parseFloat(sel))) stops.set(stop, { ...stops.get(stop), ...parsed })
    }
    out.set(name!, stops)
  }
  return out
}

const px = (transform: string | undefined, fn: string, index = 0) => parseFloat(transform?.match(new RegExp(`${fn}\\(([^)]*)\\)`))?.[1]?.split(',')[index] ?? '0')
// a `translate: <x> <y>` value
const axis = (translate: string | undefined, index: 0 | 1) => parseFloat(translate?.split(/\s+/)[index] ?? 'NaN')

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
      const actor = group.actor
      const actorPaths = actor ? actor.balls.length + actor.body.length + actor.calm.length + actor.surprised.length + actor.hat.length + actor.wind.length : 0
      expect(svgs[index]?.findAll('path')).toHaveLength(group.shapes.length + actorPaths)
    })
  })

  it('draws the windy snowman in every part the gust moves, calm and hatted when still', () => {
    const wrapper = mount(WinterVillage)
    const left = wrapper.get('.winter-village-group--left')
    const actor = WINTER_VILLAGE.find((group) => group.key === 'left')?.actor

    expect(actor).toBeDefined()
    expect(left.findAll('[data-winter-actor]')).toHaveLength(1)
    expect(left.findAll('.winter-actor-calm path')).toHaveLength(actor!.calm.length)
    expect(left.findAll('.winter-actor-surprised path')).toHaveLength(actor!.surprised.length)
    expect(left.findAll('.winter-actor-hat path')).toHaveLength(actor!.hat.length)
    expect(left.findAll('.winter-actor-wind path')).toHaveLength(actor!.wind.length)
    expect([actor!.balls, actor!.body, actor!.calm, actor!.surprised, actor!.hat, actor!.wind].every((part) => part.length > 0)).toBe(true)
    // only his face, scarf and arms turn: the snowballs and the hat (over the top of his head) stay put
    expect(left.get('.winter-actor-turn').attributes('style')).toContain(`transform-origin: ${actor!.footX}px ${actor!.footY}px`)
    expect(left.findAll('.winter-actor-turn path').length).toBe(actor!.body.length + actor!.calm.length + actor!.surprised.length)
    expect(left.get('.winter-actor-hat').attributes('style')).toContain(`transform-origin: ${actor!.hatX}px ${actor!.hatY}px`)
    // the hop carries only him: the hat must lie still in the snow while he hops over to it
    expect(left.findAll('.winter-actor-hop .winter-actor-hat')).toHaveLength(0)
    expect(left.findAll('.winter-actor-hop .winter-actor-calm, .winter-actor-hop .winter-actor-surprised')).toHaveLength(2)
  })

  it('starts the windy snowman loop where it ends, so no frame jumps (Aditi 2026-12-08)', () => {
    const frames = actorKeyframes()

    expect([...frames.keys()].sort()).toEqual(
      [
        'winter-actor-calm',
        'winter-actor-hat-spin',
        'winter-actor-hat-x',
        'winter-actor-hat-y',
        'winter-actor-hop',
        'winter-actor-run',
        'winter-actor-surprised',
        'winter-actor-turn',
        'winter-actor-wind',
      ],
    )
    for (const [name, stops] of frames) {
      expect(stops.get(100), name).toEqual(stops.get(0))
    }
  })

  it('keeps the dropped hat still on screen while he hops over to it, and on his head on the way home', () => {
    const frames = actorKeyframes()
    const run = frames.get('winter-actor-run')!
    const hatAcross = frames.get('winter-actor-hat-x')!
    const hatUpDown = frames.get('winter-actor-hat-y')!
    const hop = frames.get('winter-actor-hop')!
    const runX = (stop: number) => px(run.get(stop)?.transform, 'translateX')
    const hatX = (stop: number) => axis(hatAcross.get(stop)?.translate, 0)
    const hatY = (stop: number) => axis(hatUpDown.get(stop)?.translate, 1)

    // He runs 85% -> 89.5% with no stop between, so the hat (inside him) must cancel it on the same stops.
    expect([...run.keys()].filter((stop) => stop > 85 && stop < 89.5)).toEqual([])
    expect([...hatAcross.keys()].filter((stop) => stop > 85 && stop < 89.5)).toEqual([])
    expect(runX(85) + hatX(85)).toBe(hatX(84.5))
    expect(runX(89.5) + hatX(89.5)).toBe(hatX(84.5))
    expect(hatX(84.5)).toBeGreaterThan(0)
    // he stops beside it, not on it, so it never rises through him
    expect(hatX(89.5)).toBeGreaterThanOrEqual(20)
    // settled in the snow from after its bounce until he reaches it
    expect([...hatUpDown.keys()].filter((stop) => stop > 85.3 && stop < 90)).toEqual([])
    expect(hatY(85.3)).toBe(hatY(90))
    expect(hatY(85.3)).toBeGreaterThan(0)
    // and it hops with him from the turn to the turn back
    const homeHops = [...hop].filter(([stop]) => stop >= 91.2 && stop <= 97.6)
    expect(homeHops.length).toBeGreaterThan(0)
    for (const [stop, decls] of homeHops) {
      expect(hatY(stop), `${stop}%`).toBe(px(decls.transform, 'translateY'))
    }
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

  // DAR-UI-182. Occasion scenes play in the village; while one plays, the snowman stands still with his hat on.
  it('plays the fireworks scene and holds the snowman still while it does', () => {
    const wrapper = mount(WinterVillage, { props: { scene: 'fireworks' } })
    expect(wrapper.findComponent({ name: 'VillageFireworks' }).exists()).toBe(true)
    expect(wrapper.get('[data-winter-village]').attributes('data-show-playing')).toBeDefined()
    wrapper.unmount()
  })

  it('with no scene, draws no scene and leaves the snowman his windy loop', () => {
    const wrapper = mount(WinterVillage)
    expect(wrapper.findComponent({ name: 'VillageFireworks' }).exists()).toBe(false)
    expect(wrapper.get('[data-winter-village]').attributes('data-show-playing')).toBeUndefined()
  })

  it('stops every part of the snowman\'s loop while a show plays', () => {
    const source = readFileSync(resolve(__dirname, '../WinterVillage.vue'), 'utf8')
    const rule = source.match(/\[data-show-playing\][^{]*\{[^}]*\}/g)?.join('\n') ?? ''
    for (const part of ['winter-actor', 'winter-actor-turn', 'winter-actor-hop', 'winter-actor-calm', 'winter-actor-surprised', 'winter-actor-hat-x', 'winter-actor-hat', 'winter-actor-wind']) {
      expect(rule).toContain(`.${part}`)
    }
    expect(rule).toMatch(/animation-name:\s*none/)
  })

  it('leaves the sky out on a window too narrow for a gutter beside the page', () => {
    withWidth(1000, () => {
      const wrapper = mount(WinterVillage, { props: { scene: 'fireworks' } })
      expect(wrapper.findAll('[data-firework-burst]')).toHaveLength(0)
      expect(wrapper.findAll('[data-firework-anaar]')).toHaveLength(1)
      wrapper.unmount()
    })
  })

  it('paints the scene in front of the village and under the snow, so no house hides a kid or a firework', () => {
    const wrapper = mount(WinterVillage, { props: { scene: 'fireworks' } })
    const layers = [...wrapper.get('[data-winter-village]').element.children]
    const strip = layers.findIndex((el) => el.classList.contains('winter-village-strip'))
    const scene = layers.findIndex((el) => el.hasAttribute('data-village-fireworks'))
    const snow = layers.findIndex((el) => el.hasAttribute('data-winter-snow'))
    expect(strip).toBeLessThan(scene)
    expect(scene).toBeLessThan(snow)
    wrapper.unmount()
  })

  it('shows no scene on a phone, and leaves the snowman his loop', () => {
    withWidth(600, () => {
      const wrapper = mount(WinterVillage, { props: { scene: 'fireworks' } })
      expect(wrapper.find('[data-village-fireworks]').exists()).toBe(false)
      expect(wrapper.get('[data-winter-village]').attributes('data-show-playing')).toBeUndefined()
      wrapper.unmount()
    })
  })

  it('plays the kite play on a screen wide enough for kites beside the page', async () => {
    await withWidthAsync(1600, async () => {
      const wrapper = mount(WinterVillage, { props: { scene: 'kite-play' } })
      await vi.dynamicImportSettled()
      await flushPromises()
      expect(wrapper.find('[data-village-kite-play]').exists()).toBe(true)
      expect(wrapper.get('[data-winter-village]').attributes('data-show-playing')).toBeDefined()
      wrapper.unmount()
    })
  })

  it('draws no kite play where the gutters are too narrow for kites', () => {
    withWidth(1300, () => {
      const wrapper = mount(WinterVillage, { props: { scene: 'kite-play' } })
      expect(wrapper.find('[data-village-kite-play]').exists()).toBe(false)
      expect(wrapper.get('[data-winter-village]').attributes('data-show-playing')).toBeUndefined()
      wrapper.unmount()
    })
  })
})
