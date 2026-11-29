import { ref } from 'vue'
import { settingsFacade } from '../../lib/api/facade'

/**
 * DAR-BE-420: what a connection delete does, in the page voice: it moves to the bin, for the tenant's window (the tenant's
 * own period, else the instance's darpan.retention.connectionBin.days; never hard-coded here). No window known (the read
 * failed) still says where it goes; a tenant that keeps its bin forever is told Restore is the way back.
 */
export function binNotice(windowDays: number | null | undefined): string {
  if (windowDays === undefined) return 'Moves to the bin.'
  if (windowDays === null) return 'Moves to the bin until restored.'
  return `Moves to the bin for ${windowDays} ${windowDays === 1 ? 'day' : 'days'}.`
}

/** The tenant's bin window, read once for a page that deletes connections. */
export function useBinWindow() {
  const windowDays = ref<number | null | undefined>(undefined)

  async function load(signal?: AbortSignal): Promise<void> {
    try {
      const response = await settingsFacade.listBinnedConnections({}, signal)
      windowDays.value = typeof response.windowDays === 'number' ? response.windowDays : null
    } catch {
      // The confirmation still says it moves to the bin; it only names no window.
    }
  }

  return { windowDays, load }
}
