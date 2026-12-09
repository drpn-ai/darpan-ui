import { beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { invalidateReadCache } from '../lib/api/readCache'
import { dialogPlacement, resetDialogLayerForTests } from '../lib/dialogLayer'
import { setDarpanSystemLabels } from '../lib/utils/darpanSystems'
import { TEST_SYSTEM_ROWS } from './systemRows'

// DAR-UI-166: AppDialog renders in place in specs, so a page's wrapper finds its popup (see dialogPlacement).
dialogPlacement.inPlace = true

beforeEach(() => {
  setActivePinia(createPinia())
  // DAR-UI-051: the read cache is module state; one spec's data must never be drawn in the next.
  invalidateReadCache()
  // DAR-UI-166: the dialog layer is module state too; a popup a spec never unmounted must not leave the next one modal.
  resetDialogLayerForTests()
  // DAR-BE-314: system names are server data; specs draw as a signed-in page does once the rows have landed.
  setDarpanSystemLabels(TEST_SYSTEM_ROWS)
})
