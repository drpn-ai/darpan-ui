import { cachedRead } from './api/readCache'
import { systemSourceOptions } from './api/queries'
import { setDarpanSystemLabels } from './utils/darpanSystems'

let loaded: Promise<void> | null = null

/**
 * DAR-BE-314. Fills the system-name registry (darpanSystems.ts) from the server's rows, once a page load: the last copy
 * (kept across reloads) at once, then the fresh answer. Until either lands a system reads as its own id (OMS), which
 * redraws on its own. A failed read is asked again on the next navigation.
 */
export function loadDarpanSystemLabels(): Promise<void> {
  loaded ??= cachedRead(systemSourceOptions.key, () => systemSourceOptions.fetch(), (response) => {
    setDarpanSystemLabels(response.systems ?? [])
  }, { persist: true }).then(() => undefined, () => { loaded = null })
  return loaded
}

export function resetDarpanSystemLabelLoadForTests(): void {
  loaded = null
}
