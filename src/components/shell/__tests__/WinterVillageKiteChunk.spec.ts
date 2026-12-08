import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { resetVillageShowsForTests } from '../../../lib/villageShow'

// DAR-UI-182 review. The kite play loads as its own chunk; a tab left open across a deploy can fail to fetch it. That
// costs the person nothing but a decoration, so the village draws no kites and raises no app error.
vi.mock('../VillageKitePlay.vue', () => {
  throw new Error('Failed to fetch dynamically imported module')
})

import WinterVillage from '../WinterVillage.vue'

afterEach(resetVillageShowsForTests)

describe('WinterVillage when the kite play chunk fails to load', () => {
  it('draws the village without the kite play and reports no error', async () => {
    const original = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { value: 1600, configurable: true, writable: true })
    const errorHandler = vi.fn()
    try {
      const wrapper = mount(WinterVillage, { props: { scene: 'kite-play' }, global: { config: { errorHandler } } })
      await vi.dynamicImportSettled()
      await flushPromises()
      expect(wrapper.find('[data-winter-village]').exists()).toBe(true)
      expect(wrapper.find('[data-village-kite-play]').exists()).toBe(false)
      expect(errorHandler).not.toHaveBeenCalled()
      wrapper.unmount()
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: original, configurable: true, writable: true })
    }
  })
})
