import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installLocalStorageStub } from '../../test/localStorage'
import { READ_LIMIT_MS, seenKey, shouldWelcome, welcomeYear } from '../newYearWelcome'

beforeEach(() => installLocalStorageStub())

const day = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min)

describe('newYearWelcome (DAR-UI-182)', () => {
  it('welcomes on 1 Jan when unseen', async () => {
    const read = vi.fn().mockResolvedValue(null)
    expect(await shouldWelcome(day(2027, 1, 1), read)).toBe(true)
    expect(read).toHaveBeenCalledOnce()
  })

  it('welcomes through 15 Jan 23:59 and not from 16 Jan', async () => {
    expect(await shouldWelcome(day(2027, 1, 15, 23, 59), async () => null)).toBe(true)
    expect(await shouldWelcome(day(2027, 1, 16, 0, 0), async () => null)).toBe(false)
  })

  it('not when the read returns a value', async () => {
    expect(await shouldWelcome(day(2027, 1, 2), async () => '2027-01-01T09:00:00.000Z')).toBe(false)
  })

  it('not when the read rejects', async () => {
    expect(await shouldWelcome(day(2027, 1, 2), () => Promise.reject(new Error('read failed')))).toBe(false)
  })

  it('not on 16 Jan, and no read is made outside the window', async () => {
    const read = vi.fn().mockResolvedValue(null)
    expect(await shouldWelcome(day(2027, 1, 16), read)).toBe(false)
    expect(read).not.toHaveBeenCalled()
  })

  it('not on 31 Dec even if the tab stays open past midnight', async () => {
    // the decision is taken once, at mount, with the mount-time date
    const read = vi.fn().mockResolvedValue(null)
    expect(await shouldWelcome(day(2026, 12, 31, 23, 59), read)).toBe(false)
    expect(read).not.toHaveBeenCalled()
  })

  it('remembers one key per year', () => {
    expect(seenKey(2027)).toBe('darpan.seen.newYear2027')
    expect(seenKey(2027)).toMatch(/^darpan\.seen\.[A-Za-z0-9]{1,60}$/)
  })

  it('greets the coming year when previewed in December', () => {
    expect(welcomeYear(day(2027, 1, 3))).toBe(2027)
    expect(welcomeYear(day(2026, 12, 8))).toBe(2027)
  })

  // DAR-UI-182 review: a slow backend must not start confetti half a minute into someone's work
  it('gives up after 5 s: a read that never answers plays nothing, and is aborted', async () => {
    vi.useFakeTimers()
    let seen: AbortSignal | undefined
    const pending = shouldWelcome(day(2027, 1, 2), (signal) => {
      seen = signal
      return new Promise(() => {})
    })
    await vi.advanceTimersByTimeAsync(READ_LIMIT_MS)
    expect(await pending).toBe(false)
    expect(seen?.aborted).toBe(true)
    vi.useRealTimers()
  })

  it('a read that answers "unseen" after the limit still plays nothing', async () => {
    vi.useFakeTimers()
    const pending = shouldWelcome(day(2027, 1, 2), () => new Promise((resolve) => setTimeout(() => resolve(null), READ_LIMIT_MS + 1000)))
    await vi.advanceTimersByTimeAsync(READ_LIMIT_MS + 1000)
    expect(await pending).toBe(false)
    vi.useRealTimers()
  })

  it('a read inside the limit decides as usual', async () => {
    vi.useFakeTimers()
    const pending = shouldWelcome(day(2027, 1, 2), () => new Promise((resolve) => setTimeout(() => resolve(null), READ_LIMIT_MS - 100)))
    await vi.advanceTimersByTimeAsync(READ_LIMIT_MS - 100)
    expect(await pending).toBe(true)
    vi.useRealTimers()
  })
})

