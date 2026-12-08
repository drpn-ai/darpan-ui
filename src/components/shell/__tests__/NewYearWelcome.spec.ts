import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('../../../lib/api/facade', () => ({
  preferenceFacade: { getMyPreference: vi.fn(), storeMyPreference: vi.fn() },
}))

import NewYearWelcome from '../NewYearWelcome.vue'
import { preferenceFacade } from '../../../lib/api/facade'
import { useMascotStore } from '../../../stores/mascot'
import { resetVillageShowsForTests, showPlaying } from '../../../lib/villageShow'
import { installLocalStorageStub } from '../../../test/localStorage'

const read = vi.mocked(preferenceFacade.getMyPreference)
const write = vi.mocked(preferenceFacade.storeMyPreference)
const originalMatchMedia = window.matchMedia

let pinia = createPinia()
function mountWelcome() {
  return mount(NewYearWelcome, { global: { plugins: [pinia] } })
}

beforeEach(() => {
  installLocalStorageStub()
  pinia = createPinia()
  setActivePinia(pinia)
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(new Date(2027, 0, 1, 9, 0))
  read.mockReset().mockResolvedValue(null)
  write.mockReset().mockResolvedValue(undefined)
})

afterEach(() => {
  vi.useRealTimers()
  window.matchMedia = originalMatchMedia
  resetVillageShowsForTests()
})

describe('NewYearWelcome (DAR-UI-182)', () => {
  it('writes seen with the ISO time when the confetti starts, then removes itself after 4 s', async () => {
    const wrapper = mountWelcome()
    await flushPromises()
    expect(read).toHaveBeenCalledWith('darpan.seen.newYear2027')
    expect(write).toHaveBeenCalledWith('darpan.seen.newYear2027', new Date(2027, 0, 1, 9, 0).toISOString())
    expect(wrapper.findAll('[data-confetti-piece]').length).toBeGreaterThanOrEqual(50)
    vi.advanceTimersByTime(3999)
    await flushPromises()
    expect(wrapper.find('[data-new-year-confetti]').exists()).toBe(true)
    vi.advanceTimersByTime(1)
    await flushPromises()
    expect(wrapper.find('[data-new-year-confetti]').exists()).toBe(false)
  })

  it("calls mascot.nudge with 'Happy 2027!' for 4000 ms", async () => {
    const mascot = useMascotStore()
    const nudge = vi.spyOn(mascot, 'nudge')
    mountWelcome()
    await flushPromises()
    expect(nudge).toHaveBeenCalledWith('Happy 2027!', 4000)
  })

  it('does nothing when the person has already been welcomed this year', async () => {
    read.mockResolvedValue('2027-01-01T08:00:00.000Z')
    const wrapper = mountWelcome()
    await flushPromises()
    expect(write).not.toHaveBeenCalled()
    expect(wrapper.find('[data-new-year-confetti]').exists()).toBe(false)
  })

  it('does nothing, and says nothing, when the read fails', async () => {
    read.mockRejectedValue(new Error('offline'))
    const mascot = useMascotStore()
    const nudge = vi.spyOn(mascot, 'nudge')
    const wrapper = mountWelcome()
    await flushPromises()
    expect(write).not.toHaveBeenCalled()
    expect(nudge).not.toHaveBeenCalled()
    expect(wrapper.find('[data-new-year-confetti]').exists()).toBe(false)
  })

  it('still plays when the write fails: the read said unseen', async () => {
    write.mockRejectedValue(new Error('write failed'))
    const wrapper = mountWelcome()
    await flushPromises()
    expect(wrapper.find('[data-new-year-confetti]').exists()).toBe(true)
  })

  it('waits while hasWarnings is true and starts once it clears', async () => {
    const mascot = useMascotStore()
    mascot.raise({ id: 'w1', title: 'Something needs you.' } as Parameters<typeof mascot.raise>[0])
    const wrapper = mountWelcome()
    await flushPromises()
    expect(write).not.toHaveBeenCalled()
    expect(wrapper.find('[data-new-year-confetti]').exists()).toBe(false)
    mascot.dismiss()
    await flushPromises()
    expect(write).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-new-year-confetti]').exists()).toBe(true)
  })

  it('waits for a nudge already in the bubble', async () => {
    const mascot = useMascotStore()
    mascot.nudge('Name the query first', 2500)
    const wrapper = mountWelcome()
    await flushPromises()
    expect(wrapper.find('[data-new-year-confetti]').exists()).toBe(false)
    vi.advanceTimersByTime(2500)
    await flushPromises()
    expect(wrapper.find('[data-new-year-confetti]').exists()).toBe(true)
  })

  it('under reduced motion: no confetti, greeting shown, seen written', async () => {
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    const mascot = useMascotStore()
    const nudge = vi.spyOn(mascot, 'nudge')
    const wrapper = mountWelcome()
    await flushPromises()
    expect(wrapper.findAll('[data-confetti-piece]')).toHaveLength(0)
    expect(nudge).toHaveBeenCalledWith('Happy 2027!', 4000)
    expect(write).toHaveBeenCalledOnce()
  })

  it('begins a village show while playing and ends it after', async () => {
    mountWelcome()
    await flushPromises()
    expect(showPlaying.value).toBe(true)
    vi.advanceTimersByTime(4000)
    await flushPromises()
    expect(showPlaying.value).toBe(false)
  })

  it('a preview (darpan.preview.occasion=new-year-confetti) plays without reading or writing the preference', async () => {
    vi.setSystemTime(new Date(2026, 11, 8, 9, 0))
    window.localStorage.setItem('darpan.preview.occasion', 'new-year-confetti')
    const mascot = useMascotStore()
    const nudge = vi.spyOn(mascot, 'nudge')
    const wrapper = mountWelcome()
    await flushPromises()
    expect(read).not.toHaveBeenCalled()
    expect(write).not.toHaveBeenCalled()
    expect(nudge).toHaveBeenCalledWith('Happy 2027!', 4000)
    expect(wrapper.find('[data-new-year-confetti]').exists()).toBe(true)
  })

  it('lets clicks through while it falls', () => {
    const source = readFileSync(resolve(__dirname, '../NewYearWelcome.vue'), 'utf8')
    expect(source).toMatch(/\.new-year-confetti \{[^}]*pointer-events: none/)
  })
})
