import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installLocalStorageStub } from '../../test/localStorage'
import {
  OCCASION_PREVIEW_KEY,
  occasionsOn,
  previewOccasionKey,
  todaysLook,
  todaysMoment,
  todaysScene,
} from '../occasions'

/** Local time on purpose: occasions follow the viewer's calendar, not UTC's. Months here are Date's 0-11. */
const at = (year: number, month: number, day: number, hour = 12, minute = 0) => new Date(year, month, day, hour, minute)

beforeEach(() => installLocalStorageStub())
afterEach(() => window.localStorage.removeItem(OCCASION_PREVIEW_KEY))

describe('the Santa hat (DAR-UI-178, now in the calendar)', () => {
  it('is worn from the first minute of 1 December through 26 December', () => {
    expect(todaysLook(at(2026, 10, 30, 23, 59))).toBeNull()
    expect(todaysLook(at(2026, 11, 1, 0, 0))).toBe('santa-hat')
    expect(todaysLook(at(2026, 11, 26, 23, 59))).toBe('santa-hat')
  })

  it('leaves 27 December with no look at all, the day before the party hat', () => {
    expect(todaysLook(at(2026, 11, 27, 0, 0))).toBeNull()
    expect(todaysLook(at(2026, 11, 27, 23, 59))).toBeNull()
  })

  it('comes back every December', () => {
    expect(todaysLook(at(2027, 11, 10))).toBe('santa-hat')
  })
})

describe('New Year (DAR-UI-182)', () => {
  it('puts on the party hat and lights fireworks from 28 December through 3 January, across the year end', () => {
    expect(todaysLook(at(2026, 11, 28, 0, 0))).toBe('party-hat')
    expect(todaysScene(at(2026, 11, 28, 0, 0))).toBe('fireworks')
    expect(todaysLook(at(2026, 11, 31, 23, 59))).toBe('party-hat')
    expect(todaysLook(at(2027, 0, 3, 23, 59))).toBe('party-hat')
    expect(todaysScene(at(2027, 0, 3, 23, 59))).toBe('fireworks')
  })

  it('takes both off at the first minute of 4 January', () => {
    expect(todaysLook(at(2027, 0, 4, 0, 0))).toBeNull()
    expect(todaysScene(at(2027, 0, 4, 0, 0))).toBeNull()
  })

  it('offers the confetti welcome from 1 January through the end of 15 January, never on 31 December', () => {
    expect(todaysMoment(at(2026, 11, 31, 23, 59))).toBeNull()
    expect(todaysMoment(at(2027, 0, 1, 0, 0))).toBe('new-year-confetti')
    expect(todaysMoment(at(2027, 0, 15, 23, 59))).toBe('new-year-confetti')
    expect(todaysMoment(at(2027, 0, 16, 0, 0))).toBeNull()
  })
})

describe('Makar Sankranti and Republic Day', () => {
  it('plays the kite play from 13 through 15 January', () => {
    expect(todaysScene(at(2027, 0, 12, 23, 59))).toBeNull()
    expect(todaysScene(at(2027, 0, 13, 0, 0))).toBe('kite-play')
    expect(todaysScene(at(2027, 0, 15, 23, 59))).toBe('kite-play')
    expect(todaysScene(at(2027, 0, 16, 0, 0))).toBeNull()
  })

  it('has a scene and the confetti moment on the same day (14 January)', () => {
    expect(todaysScene(at(2027, 0, 14))).toBe('kite-play')
    expect(todaysMoment(at(2027, 0, 14))).toBe('new-year-confetti')
  })

  it('gives Tara cheek stripes on 26 January only, with no scene', () => {
    expect(todaysLook(at(2027, 0, 25, 23, 59))).toBeNull()
    expect(todaysLook(at(2027, 0, 26, 0, 0))).toBe('cheek-stripes')
    expect(todaysScene(at(2027, 0, 26))).toBeNull()
    expect(todaysLook(at(2027, 0, 27, 0, 0))).toBeNull()
  })

  it('lists every occasion active on a day', () => {
    expect(occasionsOn(at(2027, 0, 2)).map((o) => o.key).sort()).toEqual(['new-year', 'new-year-confetti'])
    expect(occasionsOn(at(2026, 6, 1))).toEqual([])
  })
})

describe('preview', () => {
  it('forces one occasion on, on any day, in this browser', () => {
    window.localStorage.setItem(OCCASION_PREVIEW_KEY, 'sankranti')
    expect(previewOccasionKey()).toBe('sankranti')
    expect(todaysScene(at(2026, 6, 1))).toBe('kite-play')
    expect(todaysLook(at(2026, 6, 1))).toBeNull()
  })

  it('shows only the previewed occasion, even on a day that has others', () => {
    window.localStorage.setItem(OCCASION_PREVIEW_KEY, 'republic-day')
    expect(todaysScene(at(2027, 0, 14))).toBeNull()
    expect(todaysMoment(at(2027, 0, 14))).toBeNull()
    expect(todaysLook(at(2027, 0, 14))).toBe('cheek-stripes')
  })

  it('ignores a key that names no occasion', () => {
    window.localStorage.setItem(OCCASION_PREVIEW_KEY, 'diwali')
    expect(previewOccasionKey()).toBeNull()
    expect(todaysScene(at(2026, 6, 1))).toBeNull()
    expect(todaysScene(at(2027, 0, 14))).toBe('kite-play')
  })
})
