import { beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { invalidateReadCache } from '../lib/api/readCache'
import { resetDialogLayerForTests } from '../lib/dialogLayer'

beforeEach(() => {
  setActivePinia(createPinia())
  // DAR-UI-051: the read cache is module state; one spec's data must never be drawn in the next.
  invalidateReadCache()
  // DAR-UI-166: the dialog layer is module state too; a popup a spec never unmounted must not leave the next one modal.
  resetDialogLayerForTests()
})
