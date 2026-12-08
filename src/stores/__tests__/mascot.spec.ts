import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useMascotStore, type MascotWarning } from '../mascot'
import { applyAppContent, resetMascotContentForTests } from '../../lib/mascotContent'

function warning(id: string, overrides: Partial<MascotWarning> = {}): MascotWarning {
  return { id, title: `Title ${id}`, prompt: `Prompt ${id}`, body: `Body ${id}`, actions: [], ...overrides }
}

describe('mascot store — warnings', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('starts with no warnings and a closed popup', () => {
    const mascot = useMascotStore()

    expect(mascot.warnings).toEqual([])
    expect(mascot.hasWarnings).toBe(false)
    expect(mascot.popupOpen).toBe(false)
  })

  it('holds several warnings at once, because one page can raise two', () => {
    const mascot = useMascotStore()

    mascot.raise(warning('automation-drift'))
    mascot.raise(warning('automation-chat-space-inactive'))

    expect(mascot.warnings.map((w) => w.id)).toEqual([
      'automation-drift',
      'automation-chat-space-inactive',
    ])
    expect(mascot.hasWarnings).toBe(true)
  })

  // A page re-raises on every load. Without replace-by-id a reload would stack duplicates.
  it('replaces by id rather than stacking a duplicate', () => {
    const mascot = useMascotStore()

    mascot.raise(warning('automation-drift', { body: 'first' }))
    mascot.raise(warning('automation-drift', { body: 'second' }))

    expect(mascot.warnings).toHaveLength(1)
    expect(mascot.warnings[0]?.body).toBe('second')
  })

  it('drops one warning by id and leaves the rest standing', () => {
    const mascot = useMascotStore()
    mascot.raise(warning('a'))
    mascot.raise(warning('b'))

    mascot.drop('a')

    expect(mascot.warnings.map((w) => w.id)).toEqual(['b'])
  })

  it('dismiss clears every warning and closes the popup', () => {
    const mascot = useMascotStore()
    mascot.raise(warning('a'))
    mascot.raise(warning('b'))
    mascot.openWarnings()

    mascot.dismiss()

    expect(mascot.warnings).toEqual([])
    expect(mascot.popupOpen).toBe(false)
    expect(mascot.hasWarnings).toBe(false)
  })

  it('pages through warnings one at a time', () => {
    // The popup shows one warning at a time (M4), so the store owns which one.
    const mascot = useMascotStore()
    mascot.raise(warning('a'))
    mascot.raise(warning('b'))
    mascot.openWarnings()

    expect(mascot.warningIndex).toBe(0)
    expect(mascot.currentWarning?.id).toBe('a')

    mascot.nextWarning()
    expect(mascot.currentWarning?.id).toBe('b')

    // Wraps rather than dead-ends: two warnings and a Next button that stops working reads broken.
    mascot.nextWarning()
    expect(mascot.currentWarning?.id).toBe('a')
  })

  it('dismisses only the warning being looked at, and shows the next one', () => {
    // The whole reason paging is worth having: acknowledging the chat-space notice must not
    // silence a drift warning nobody addressed.
    const mascot = useMascotStore()
    mascot.raise(warning('a'))
    mascot.raise(warning('b'))
    mascot.openWarnings()

    mascot.dismissCurrent()

    expect(mascot.warnings.map((w) => w.id)).toEqual(['b'])
    expect(mascot.currentWarning?.id).toBe('b')
    expect(mascot.popupOpen).toBe(true)
  })

  it('closes once the last warning is dismissed', () => {
    const mascot = useMascotStore()
    mascot.raise(warning('a'))
    mascot.openWarnings()

    mascot.dismissCurrent()

    expect(mascot.hasWarnings).toBe(false)
    expect(mascot.popupOpen).toBe(false)
  })

  it('keeps the index inside the list when the last one is dismissed', () => {
    // Standing on the final warning and dismissing it must not leave the index past the end.
    const mascot = useMascotStore()
    mascot.raise(warning('a'))
    mascot.raise(warning('b'))
    mascot.openWarnings()
    mascot.nextWarning()

    mascot.dismissCurrent()

    expect(mascot.warnings.map((w) => w.id)).toEqual(['a'])
    expect(mascot.currentWarning?.id).toBe('a')
  })

  it('reopens on the first warning rather than where it was left', () => {
    const mascot = useMascotStore()
    mascot.raise(warning('a'))
    mascot.raise(warning('b'))
    mascot.openWarnings()
    mascot.nextWarning()
    mascot.closeWarnings()

    mascot.openWarnings()

    expect(mascot.currentWarning?.id).toBe('a')
  })

  // clear() runs on Escape and on pointer-leave of the bubble. Neither is an acknowledgement,
  // so neither may silently discard a warning the operator has not seen.
  it('clear() releases the bubble but never discards a warning', () => {
    const mascot = useMascotStore()
    mascot.raise(warning('automation-drift'))
    mascot.explain('differenceCount')

    mascot.clear()

    expect(mascot.mode).toBe('idle')
    expect(mascot.warnings.map((w) => w.id)).toEqual(['automation-drift'])
  })

  it('carries actions through untouched so a page can hand over its own handler', async () => {
    const mascot = useMascotStore()
    const run = vi.fn()

    mascot.raise(warning('automation-drift', {
      actions: [{ label: 'Sync', testId: 'mascot-warning-action-sync', run }],
    }))
    await mascot.warnings[0]?.actions[0]?.run()

    expect(run).toHaveBeenCalledTimes(1)
  })
})

describe('mascot store — hidden terms', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => resetMascotContentForTests())

  it('a hidden glossary term is silent, not stumped', () => {
    applyAppContent([{ kind: 'MASCOT_GLOSSARY', key: 'differenceCount', source: 'SEED', hidden: true }])
    const mascot = useMascotStore()
    mascot.explain('differenceCount')
    expect(mascot.mode).toBe('idle')
    expect(mascot.isStumped).toBe(false)
  })

  it('a hidden control is silent too, and an unknown term is still stumped', () => {
    applyAppContent([{ kind: 'MASCOT_ACTION', key: 'stop-run', source: 'SEED', hidden: true }])
    const mascot = useMascotStore()
    mascot.explain('stop run')
    expect(mascot.mode).toBe('idle')
    mascot.explain('nobodyTaughtMeThis')
    expect(mascot.isStumped).toBe(true)
  })

  // DAR-UI-182 review: a greeting holds the bubble like a nudge, but marks itself as one
  it('greet holds the bubble for its time and marks it a greeting; a nudge after it is not one', () => {
    vi.useFakeTimers()
    const mascot = useMascotStore()
    mascot.greet('Happy 2027!', 4000)
    expect(mascot.nudgeText).toBe('Happy 2027!')
    expect(mascot.nudgeIsGreeting).toBe(true)
    mascot.nudge('Name the query first')
    expect(mascot.nudgeIsGreeting).toBe(false)
    mascot.greet('Happy 2027!', 4000)
    vi.advanceTimersByTime(4000)
    expect(mascot.nudgeText).toBeNull()
    expect(mascot.nudgeIsGreeting).toBe(false)
    vi.useRealTimers()
  })

  // DAR-UI-182 review: a {token} slot used twice in an edit is filled twice, as the server allows
  it('fills every {detail} in an edited timestamp term', () => {
    applyAppContent([{ kind: 'MASCOT_GLOSSARY', key: 'runStartedAt', source: 'SEED', body: 'shown in {detail}; yes, {detail}.' }])
    const mascot = useMascotStore()
    mascot.explain('runStartedAt', 'Asia/Kolkata')
    expect(mascot.entry?.body).toBe('shown in Asia/Kolkata; yes, Asia/Kolkata.')
  })
})

