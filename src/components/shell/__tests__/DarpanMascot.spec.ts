import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { SANTA_HAT_TRANSFORM } from '../../../lib/mascotSantaHat'
import DarpanMascot from '../DarpanMascot.vue'

/** Every number in a path's `d`, read back as the point list it draws. */
function pointsOf(d: string): Array<[number, number]> {
  const nums = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number)
  const points: Array<[number, number]> = []
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = nums[i]
    const y = nums[i + 1]
    if (x === undefined || y === undefined) break
    points.push([x, y])
  }
  return points
}

/** A canonical form that is equal for two shapes mirrored about the face's centre line. */
function mirrorKey(d: string): string {
  return pointsOf(d)
    .map(([x, y]) => `${(64 - x).toFixed(2)},${y.toFixed(2)}`)
    .sort()
    .join(' ')
}

function selfKey(d: string): string {
  return pointsOf(d)
    .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
    .sort()
    .join(' ')
}

type PathCommand = { op: string; args: number[] }

/** Path commands with their arguments — needed because arc radii and flags are not coordinates. */
function commands(d: string): PathCommand[] {
  return [...d.matchAll(/([MLAZ])([^MLAZ]*)/g)].map((match) => ({
    op: match[1] ?? '',
    args: (match[2]?.match(/-?\d*\.?\d+/g) ?? []).map(Number),
  }))
}

/** M, L and A all end in x,y. */
function endpoint(command: PathCommand): [number, number] {
  return [command.args.at(-2) ?? NaN, command.args.at(-1) ?? NaN]
}

function lashes(detail: 1 | 2 | 3) {
  return mount(DarpanMascot, { props: { detail } }).findAll('.mascot-lash')
}

describe('DarpanMascot lashes', () => {
  it('fans three lashes out of each eye at full detail', () => {
    expect(lashes(3)).toHaveLength(6)
  })

  it('drops the lashes at the smallest detail, where they would only smudge', () => {
    expect(lashes(1)).toHaveLength(0)
    // They survive the middle step, alongside the nose and the ear insets.
    expect(lashes(2)).toHaveLength(6)
  })

  it('mirrors the two sets about the centre line, so the face cannot go crooked', () => {
    const ds = lashes(3).map((lash) => lash.attributes('d') ?? '')
    const left = ds.filter((d) => pointsOf(d).every(([x]) => x < 32))
    const right = ds.filter((d) => pointsOf(d).every(([x]) => x > 32))

    expect(left).toHaveLength(3)
    expect(right).toHaveLength(3)
    expect(left.map(mirrorKey).sort()).toEqual(right.map(selfKey).sort())
  })

  it('roots each lash in the eye patch and pushes its tip past the rim', () => {
    // Ground-coloured lashes only read where they cross onto the dark head, so a lash
    // that stopped inside the patch would be invisible. Measured against the eye
    // ellipse itself rather than a bounding box: the upright lash clears the rim
    // vertically and never leaves the eye's own x-range.
    const inEyeUnits = ([x, y]: [number, number]) =>
      Math.hypot((x - 23.5) / 3.3, (y - 36) / 3.7)

    const left = lashes(3)
      .map((lash) => pointsOf(lash.attributes('d') ?? ''))
      .filter((points) => points.every(([x]) => x < 32))

    expect(left).toHaveLength(3)
    for (const points of left) {
      const radii = points.map(inEyeUnits)
      expect(Math.max(...radii)).toBeGreaterThan(1.4)
      expect(Math.min(...radii)).toBeLessThan(1)
    }
  })
})

describe('DarpanMascot blinking', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  // Asserted on the shut curves themselves rather than a state class: what matters is that
  // the face changed, not that a flag flipped.
  const isBlinking = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll('.mascot-eye-shut').length > 0

  it('holds the face still for at least three seconds', async () => {
    // Swept rather than sampled at the far end: a single check at 2999ms cannot see a blink
    // that already opened again, so it stays green even against a zero-length gap. Proven by
    // mutation — setting the minimum gap to 0 fails this.
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const wrapper = mount(DarpanMascot)

    for (let elapsed = 50; elapsed <= 2950; elapsed += 50) {
      vi.advanceTimersByTime(50)
      await nextTick()
      expect(isBlinking(wrapper), `blinked ${elapsed}ms in`).toBe(false)
    }
    vi.advanceTimersByTime(49)
    await nextTick()
    expect(isBlinking(wrapper), 'blinked 2999ms in').toBe(false)
  })

  it('shuts and reopens the eyes, rather than leaving them shut', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const wrapper = mount(DarpanMascot)

    vi.advanceTimersByTime(3000)
    await nextTick()
    expect(isBlinking(wrapper)).toBe(true)

    // The hold is pinned to the millisecond rather than checked loosely, because how long the
    // eyes stay shut is the whole character of the blink — too short and it reads as a glitch.
    vi.advanceTimersByTime(179)
    await nextTick()
    expect(isBlinking(wrapper), 'reopened before the hold was up').toBe(true)

    vi.advanceTimersByTime(1)
    await nextTick()
    expect(isBlinking(wrapper)).toBe(false)
  })

  it('never leaves a gap longer than six seconds, on the longest draw', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(1)
    const wrapper = mount(DarpanMascot)

    vi.advanceTimersByTime(5999)
    await nextTick()
    expect(isBlinking(wrapper)).toBe(false)

    vi.advanceTimersByTime(1)
    await nextTick()
    expect(isBlinking(wrapper)).toBe(true)
  })

  it('keeps blinking, so the second one is not left to a single timer', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const wrapper = mount(DarpanMascot)

    vi.advanceTimersByTime(3200)
    await nextTick()
    vi.advanceTimersByTime(3000)
    await nextTick()

    expect(isBlinking(wrapper)).toBe(true)
  })

  it('does not blink at all for a viewer who asked for less motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      addEventListener() {},
      removeEventListener() {},
    }))
    const wrapper = mount(DarpanMascot)

    vi.advanceTimersByTime(60_000)
    await nextTick()

    expect(isBlinking(wrapper)).toBe(false)
  })

  it('swaps the open eyes for closed curves, and touches nothing else on the face', async () => {
    // The complaint this encodes: a blink squashed the nose too, because the first version
    // scaled a group the nose had been swept into. A blink is now a swap of two shapes, so
    // there is no transform that could reach anything else.
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const wrapper = mount(DarpanMascot, { props: { detail: 3 } })

    const restOfFace = () => ({
      nose: wrapper.findAll('.mascot-nose').length,
      mouth: wrapper.findAll('.mascot-mouth').length,
      stripes: wrapper.findAll('.mascot-stripe').length,
      lashes: wrapper.findAll('.mascot-lash').length,
      ears: wrapper.findAll('.mascot-ear-out').length,
      head: wrapper.findAll('.mascot-head').length,
    })
    const before = restOfFace()

    vi.advanceTimersByTime(3000)
    await nextTick()

    expect(wrapper.findAll('.mascot-eye-shut')).toHaveLength(2)
    expect(wrapper.findAll('.mascot-eye')).toHaveLength(0)
    expect(wrapper.findAll('.mascot-glint')).toHaveLength(0)
    expect(restOfFace()).toEqual(before)
  })

  it("draws the shut eye as a U riding the eye's own rim", async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const wrapper = mount(DarpanMascot, { props: { detail: 3 } })
    vi.advanceTimersByTime(3000)
    await nextTick()

    const ds = wrapper.findAll('.mascot-eye-shut').map((path) => path.attributes('d') ?? '')
    expect(ds).toHaveLength(2)

    const [move, outer, , inner] = commands(ds[0] ?? '')
    // Starts at the eye's left rim and ends at its right rim, on the same radii as the eye —
    // that is what makes it read as the same eye closed rather than a separate mark.
    expect(endpoint(move!)).toEqual([23.5 - 3.3, 36])
    expect(outer!.args.slice(0, 2)).toEqual([3.3, 3.7])
    expect(endpoint(outer!)).toEqual([23.5 + 3.3, 36])
    // Sweep flags are the whole difference between a U and an arch: outer sweeps one way
    // through the bottom, the inner edge comes back the other. Flip either and it is a frown
    // turned upside down.
    expect(outer!.args[4]).toBe(0)
    expect(inner!.args[4]).toBe(1)

    // The right eye is the left one translated by the gap between the centres, so the pair
    // cannot drift; a mirror would have needed both sweep flags inverted.
    const shifted = commands(ds[0] ?? '').map((c) => ({
      op: c.op,
      args: c.args.map((n, i) => (i === c.args.length - 2 ? +(n + 17).toFixed(2) : n)),
    }))
    expect(commands(ds[1] ?? '')).toEqual(shifted)
  })

  it('brings the lashes down with the lid instead of leaving them floating', async () => {
    // They were sampled off the OPEN eye's upper rim (105-167 degrees), and the U occupies
    // only the lower half — so at rest they hung in the air above a shut eye with a visible
    // gap. A shut eye gets its own fan, rooted in the U band.
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const wrapper = mount(DarpanMascot, { props: { detail: 3 } })
    vi.advanceTimersByTime(3000)
    await nextTick()

    // Inside the U's band: within the outer rim it is drawn on, outside the inner one, and
    // on the lower half where the closed lid actually is.
    const inBand = ([x, y]: [number, number]) => {
      const cx = x < 32 ? 23.5 : 40.5
      const outer = Math.hypot((x - cx) / 3.3, (y - 36) / 3.7)
      const inner = Math.hypot((x - cx) / 2.2, (y - 36) / 2.55)
      return outer < 1 && inner > 1 && y >= 36
    }

    const shutLashes = wrapper.findAll('.mascot-lash')
    expect(shutLashes).toHaveLength(6)
    for (const lash of shutLashes) {
      const points = pointsOf(lash.attributes('d') ?? '')
      expect(points.some(inBand), `lash ${lash.attributes('d')} is not touching the lid`).toBe(
        true,
      )
    }
  })

  it('leaves no timer running once the dock is gone', () => {
    const wrapper = mount(DarpanMascot)
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    wrapper.unmount()

    expect(vi.getTimerCount()).toBe(0)
  })
})

/** The face's own scoped stylesheet — its rules are colocated with the drawing, not in
 *  style.css, which owns only the dock chrome around it. */
function faceCss(): string {
  const source = readFileSync('src/components/shell/DarpanMascot.vue', 'utf8')
  // Comments are stripped so these assertions read CSS rather than prose: the rules below
  // explain themselves by naming .mascot--listening, which a raw text match cannot tell
  // apart from an actual shared selector list.
  return source.slice(source.indexOf('<style scoped>')).replace(/\/\*[\s\S]*?\*\//g, '')
}

/** Every rule block whose selector mentions `needle`, bodies only. */
function blocksFor(css: string, needle: string): string[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((match) => (match[1] ?? '').includes(needle))
    .map((match) => match[2] ?? '')
}

describe('DarpanMascot brows', () => {
  function brows(detail: 1 | 2 | 3) {
    return mount(DarpanMascot, { props: { detail } }).findAll('.mascot-brow')
  }

  it('draws one over each eye, and none at the smallest detail', () => {
    expect(brows(3)).toHaveLength(2)
    expect(brows(2)).toHaveLength(2)
    // d1 is the mark at its smallest; a brow there is a smudge, like the lashes.
    expect(brows(1)).toHaveLength(0)
  })

  it('mirrors the two about the centre line, so the face cannot go crooked', () => {
    const [left, right] = brows(3).map((node) => node.attributes('d') ?? '')
    expect(mirrorKey(left as string)).toBe(selfKey(right as string))
  })

  it('tapers: thick at the outer end, meeting at the inner one', () => {
    // The whole reason this shape was chosen over a level bar — it carries an angle before
    // anything rotates it, which is what lets 15deg read at 58px.
    const left = brows(3)[0]?.attributes('d') ?? ''
    const points = pointsOf(left)
    const xs = points.map(([x]) => x)
    const outer = Math.min(...xs)
    const inner = Math.max(...xs)

    expect(xs.filter((x) => x === outer)).toHaveLength(2)
    expect(xs.filter((x) => x === inner)).toHaveLength(1)
  })

  it('clears the lash fan below it, so the corner does not turn to mud', () => {
    const wrapper = mount(DarpanMascot, { props: { detail: 3 } })
    const browBottom = Math.max(
      ...wrapper.findAll('.mascot-brow').flatMap((n) => pointsOf(n.attributes('d') ?? '').map(([, y]) => y)),
    )
    const lashTop = Math.min(
      ...wrapper.findAll('.mascot-lash').flatMap((n) => pointsOf(n.attributes('d') ?? '').map(([, y]) => y)),
    )

    expect(browBottom).toBeLessThan(lashTop)
  })

  it('leaves the resting face neutral — no brow transform without a warning', () => {
    // Adding brows changes the character permanently. The face must not look cross on an
    // ordinary page, so every brow rotation is scoped to .mascot--alerted.
    const source = faceCss()
    const browRules = [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((match) => (match[1] ?? '').includes('.mascot-brow'))
      .filter((match) => /transform:\s*rotate/.test(match[2] ?? ''))

    expect(browRules.length).toBeGreaterThan(0)
    for (const rule of browRules) {
      expect(rule[1]).toContain('.mascot--alerted')
    }
  })

  it('turns the inner ends UP, with the sign handed correctly per side', () => {
    // The one handed pair on the face. A wrong sign reads as a drawing error rather than an
    // expression, and it is invisible in a diff.
    const source = faceCss()
    const ruleFor = (side: string) =>
      [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .find((m) => (m[1] ?? '').includes(`.mascot--alerted .mascot-brow--${side}`))?.[2] ?? ''

    expect(ruleFor('l')).toMatch(/rotate\(-\d/)
    expect(ruleFor('r')).toMatch(/rotate\(\d/)
  })
})

describe('DarpanMascot warning posture', () => {
  it('is absent at rest, so nothing new animates on an ordinary page', () => {
    const wrapper = mount(DarpanMascot)

    expect(wrapper.get('.mascot').classes()).not.toContain('mascot--alerting')
    expect(wrapper.get('.mascot').classes()).not.toContain('mascot--alerted')
  })

  it('carries the burst and the held posture as separate classes', () => {
    const bursting = mount(DarpanMascot, { props: { alerting: true, alerted: true } })
    const held = mount(DarpanMascot, { props: { alerting: false, alerted: true } })

    expect(bursting.get('.mascot').classes()).toContain('mascot--alerting')
    expect(bursting.get('.mascot').classes()).toContain('mascot--alerted')
    // Reduced motion needs the posture WITHOUT the burst, so one prop could not express it.
    expect(held.get('.mascot').classes()).not.toContain('mascot--alerting')
    expect(held.get('.mascot').classes()).toContain('mascot--alerted')
  })

  /* jsdom computes nothing from style.css, so the stylesheet is asserted as source -- the same
     way App.spec.ts pins the floating-actions gap and the static-page tile contract. */
  it('bursts a bounded number of times and never loops', () => {
    const source = faceCss()
    const burst = blocksFor(source, '.mascot--alerting').join('\n')

    expect(source).toContain('@keyframes mascot-alert-hop')
    expect(burst).toContain('animation-iteration-count: 3;')
    // The rule the burst is allowed to bend once, and must never bend continuously:
    // DarpanMascot.vue -- "Anything continuous still does not belong here."
    expect(burst).not.toContain('infinite')
  })

  it('holds the posture without motion, so a missed burst still leaves something to see', () => {
    const source = faceCss()
    const held = blocksFor(source, '.mascot--alerted')

    expect(held.length).toBeGreaterThan(0)
    for (const body of held) expect(body).not.toContain('animation')
  })

  it('drops the burst under reduced motion but keeps the posture at full strength', () => {
    const source = faceCss()
    const reduced = source.slice(source.indexOf('@media (prefers-reduced-motion: reduce)'))

    expect(blocksFor(reduced, '.mascot--alerting').join('\n')).toContain('animation: none;')
    // The posture is static, so reduced motion costs it nothing and it is not disabled here.
    expect(blocksFor(reduced, '.mascot--alerted')).toHaveLength(0)
  })

  /* Listening already transforms the head and both ears. Two postures built from the same three
     transforms converge by accident unless something forbids it, and they mean opposite things:
     listening is "I am about to answer you", alerted is "I need you". */
  it('does not reuse the listening posture for a warning', () => {
    const source = faceCss()
    const shared = [...source.matchAll(/([^{}]+)\{[^{}]*\}/g)]
      .map((match) => match[1] ?? '')
      .filter((selector) => selector.includes('.mascot--alerted') && selector.includes('.mascot--listening'))

    expect(shared).toEqual([])
  })
})

/* DAR-UI-119. The mascot wears the active tenant as a hand-tied bowtie: the full name in the knot,
   the chin drawn over the bow's top edge so it reads as worn rather than stuck on. */
describe('DarpanMascot bowtie', () => {
  const CHIN_Y = 56.5

  function bow(tenantLabel?: string | null) {
    return mount(DarpanMascot, { props: { detail: 3, tenantLabel } })
  }

  function knotLines(wrapper: ReturnType<typeof bow>): string[] {
    return wrapper.findAll('.mascot-bow-text tspan').map((line) => line.text())
  }

  it('wears no bow without a tenant, or with a blank one', () => {
    expect(bow().find('.mascot-bow').exists()).toBe(false)
    expect(bow('   ').find('.mascot-bow').exists()).toBe(false)
  })

  it('draws the bow before the head, so the chin covers its top edge', () => {
    const wrapper = bow('Acme')
    const shapes = [...wrapper.get('svg.mascot').element.children].map((node) => node.getAttribute('class') ?? '')
    const bowAt = shapes.indexOf('mascot-bow')
    const headAt = shapes.indexOf('mascot-head')

    expect(bowAt).toBeGreaterThan(-1)
    expect(bowAt).toBeLessThan(headAt)
    const knotTop = Number(wrapper.get('.mascot-bow-knot').attributes('y'))
    expect(knotTop).toBeLessThan(CHIN_Y)
    // Covered, not swallowed: the name's line starts below the chin.
    expect(Number(wrapper.get('.mascot-bow-text tspan').attributes('y'))).toBeGreaterThan(CHIN_Y)
  })

  it('keeps a short name on one line', () => {
    expect(knotLines(bow('Acme'))).toEqual(['Acme'])
  })

  it('wraps a long name onto two balanced lines and never cuts it', () => {
    const wrapper = bow('Northwind Outfitters Europe')

    expect(knotLines(wrapper)).toEqual(['Northwind', 'Outfitters Europe'])
    expect(wrapper.text()).not.toContain('…')
  })

  it('grows a two-line knot downward, so the chin covers the same sliver', () => {
    const top = (label: string) => Number(bow(label).get('.mascot-bow-knot').attributes('y'))

    expect(top('Northwind Outfitters Europe')).toBeCloseTo(top('Acme'), 1)
  })

  it('keeps one unbreakable word whole on a single line', () => {
    expect(knotLines(bow('SupercalifragilisticRetail'))).toEqual(['SupercalifragilisticRetail'])
  })

  it('sizes the knot to the name, so a longer name gets a wider knot', () => {
    const width = (label: string) => Number(bow(label).get('.mascot-bow-knot').attributes('width'))

    expect(width('Acme Retail')).toBeGreaterThan(width('Acme'))
  })
})

describe('DarpanMascot Santa hat (DAR-UI-178)', () => {
  function hatted(hat: boolean, tenantLabel: string | null = 'Acme') {
    return mount(DarpanMascot, { props: { detail: 3, look: hat ? 'santa-hat' : null, tenantLabel } })
  }

  it('wears no hat unless asked, and keeps her ears', () => {
    const wrapper = hatted(false)
    expect(wrapper.find('[data-mascot-hat]').exists()).toBe(false)
    expect(wrapper.findAll('.mascot-ear')).toHaveLength(2)
    expect(wrapper.get('svg.mascot').classes()).not.toContain('mascot--festive')
  })

  it('wears the hat in place of her ears', () => {
    const wrapper = hatted(true)
    expect(wrapper.find('[data-mascot-hat]').exists()).toBe(true)
    expect(wrapper.findAll('.mascot-ear')).toHaveLength(0)
  })

  it('draws the hat last, so the brim sits over the top of her head', () => {
    const shapes = [...hatted(true).get('svg.mascot').element.children]
    expect(shapes.at(-1)?.hasAttribute('data-mascot-hat')).toBe(true)
  })

  it('turns the bow crimson for the season and lets the hat reach past the frame', () => {
    const classes = hatted(true).get('svg.mascot').classes()
    expect(classes).toContain('mascot--festive')
    expect(classes).toContain('mascot--wearing-hat')
  })

  it('shades every puff of wool, edge under grey under white', () => {
    const hat = hatted(true).get('[data-mascot-hat]')
    const edges = hat.findAll('.mascot-wool-edge').length
    expect(edges).toBeGreaterThan(0)
    expect(hat.findAll('.mascot-wool-under')).toHaveLength(edges)
    expect(hat.findAll('.mascot-wool-top')).toHaveLength(edges)
  })
})

describe('DarpanMascot occasion looks (DAR-UI-182)', () => {
  const dressed = (look: 'party-hat' | 'cheek-stripes' | null) => mount(DarpanMascot, { props: { detail: 3, look, tenantLabel: 'Acme' } })

  it('wears the gold party hat and a gold blower in place of her ears for New Year', () => {
    const wrapper = dressed('party-hat')
    expect(wrapper.findAll('.mascot-ear')).toHaveLength(0)
    const hat = wrapper.get('[data-mascot-party-hat]')
    expect(hat.attributes('transform')).toBe(SANTA_HAT_TRANSFORM)
    expect(wrapper.get('svg.mascot').classes()).toEqual(expect.arrayContaining(['mascot--look-party-hat', 'mascot--wearing-hat', 'mascot--festive']))
    expect(wrapper.find('[data-mascot-hat]').exists()).toBe(false)
    const blower = wrapper.get('[data-mascot-blower]')
    expect(blower.get('.mascot-blower-body').attributes('d')).toBe('M34.6 49.4 L52.5 45.8 L53 48.6 L35 51.4 Z')
  })

  it('shades every puff of the party hat\'s wool too, brim and pompom', () => {
    const hat = dressed('party-hat').get('[data-mascot-party-hat]')
    const edges = hat.findAll('.mascot-wool-edge').length
    expect(edges).toBe(18)
    expect(hat.findAll('.mascot-wool-under')).toHaveLength(edges)
    expect(hat.findAll('.mascot-wool-top')).toHaveLength(edges)
  })

  it('draws the party hat last, so the brim sits over her head', () => {
    const shapes = [...dressed('party-hat').get('svg.mascot').element.children]
    expect(shapes.at(-1)?.hasAttribute('data-mascot-party-hat')).toBe(true)
  })

  it('keeps her ears and paints three stripes on each cheek for Republic Day', () => {
    const wrapper = dressed('cheek-stripes')
    expect(wrapper.findAll('.mascot-ear')).toHaveLength(2)
    const stripes = wrapper.get('[data-mascot-cheek-stripes]')
    expect(stripes.findAll('.mascot-cheek-saffron')).toHaveLength(2)
    expect(stripes.findAll('.mascot-cheek-white')).toHaveLength(2)
    expect(stripes.findAll('.mascot-cheek-green')).toHaveLength(2)
    expect(wrapper.find('[data-mascot-party-hat]').exists()).toBe(false)
    expect(wrapper.get('svg.mascot').classes()).toContain('mascot--look-cheek-stripes')
    expect(wrapper.get('svg.mascot').classes()).not.toContain('mascot--wearing-hat')
  })

  it('wears nothing extra with no look', () => {
    const wrapper = dressed(null)
    expect(wrapper.find('[data-mascot-party-hat]').exists()).toBe(false)
    expect(wrapper.find('[data-mascot-cheek-stripes]').exists()).toBe(false)
    expect(wrapper.find('[data-mascot-blower]').exists()).toBe(false)
    expect(wrapper.findAll('.mascot-ear')).toHaveLength(2)
  })
})
