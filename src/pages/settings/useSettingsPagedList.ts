import { ref, type Ref } from 'vue'
import { ApiCallError, isAbortError } from '../../lib/api/client'
import { cachedRead } from '../../lib/api/readCache'
import type { PaginationMeta } from '../../lib/api/types'
import { filterRecordsForActiveTenant } from '../../lib/utils/tenantRecords'
import { useAuthStore } from '../../stores/auth'

interface TenantOwnedRecord {
  companyUserGroupId?: string | null
}

interface PageRequest extends Record<string, unknown> {
  pageIndex: number
  pageSize: number
  includeArchived?: boolean
}

export interface PaginatedSettingsResponse {
  pagination?: Partial<PaginationMeta> | null
}

export interface UseSettingsPagedListOptions<T extends object, R extends PaginatedSettingsResponse> {
  pageSize?: number
  loadPage: (request: PageRequest, signal?: AbortSignal) => Promise<R>
  selectRecords: (response: R) => T[] | undefined
  activeTenantUserGroupId?: () => string | null | undefined
  fallbackErrorMessage: string
  /** DAR-UI-051: opts the list into the read cache. The page index and size are appended, so name only the read. */
  cacheKey?: string
  /** DAR-BE-420: true asks for the binned records too (Show archived); the cache keeps the two lists apart. */
  includeArchived?: () => boolean
}

function normalizePageCount(pageCount: number | undefined): number {
  const value = Number(pageCount)
  if (!Number.isFinite(value)) return 1
  return Math.max(1, Math.floor(value))
}

function normalizeError(error: unknown, fallbackMessage: string): string {
  return error instanceof ApiCallError ? error.message : fallbackMessage
}

/** The active tenant's record that matches, or null: how every connection page finds the one record it shows. */
export function findTenantRecord<T extends TenantOwnedRecord>(
  records: readonly T[] | undefined,
  matches: (record: T) => boolean,
): T | null {
  return filterRecordsForActiveTenant([...(records ?? [])], useAuthStore().sessionInfo?.activeTenantUserGroupId ?? null)
    .find(matches) ?? null
}

export function useSettingsPagedList<T extends object, R extends PaginatedSettingsResponse>({
  pageSize = 12,
  loadPage,
  selectRecords,
  activeTenantUserGroupId,
  fallbackErrorMessage,
  cacheKey,
  includeArchived,
}: UseSettingsPagedListOptions<T, R>) {
  const rows = ref<T[]>([]) as Ref<T[]>
  const pageIndex = ref(0)
  const pageCount = ref(1)
  const loading = ref(false)
  const error = ref<string | null>(null)

  let activeController: AbortController | null = null

  async function load(): Promise<void> {
    activeController?.abort()
    const controller = new AbortController()
    activeController = controller

    loading.value = true
    error.value = null
    const archived = includeArchived?.() === true
    const request: PageRequest = archived ? { pageIndex: pageIndex.value, pageSize, includeArchived: true } : { pageIndex: pageIndex.value, pageSize }
    const applyPage = (response: R): void => {
      if (controller.signal.aborted) return
      const records = selectRecords(response) ?? []
      const tenantId = activeTenantUserGroupId?.()
      rows.value = tenantId === undefined
        ? records
        : filterRecordsForActiveTenant(records as TenantOwnedRecord[], tenantId) as T[]
      pageCount.value = normalizePageCount(response.pagination?.pageCount)
      // A cached page is drawn at once: "Loading" is only for a list with nothing to show.
      loading.value = false
    }
    try {
      if (cacheKey) {
        await cachedRead(`${cacheKey}${archived ? ':archived' : ''}:${request.pageIndex}:${request.pageSize}`,
          () => loadPage(request, controller.signal), applyPage)
      } else {
        applyPage(await loadPage(request, controller.signal))
      }
    } catch (loadError) {
      if (controller.signal.aborted || isAbortError(loadError)) return
      error.value = normalizeError(loadError, fallbackErrorMessage)
    } finally {
      if (!controller.signal.aborted) {
        loading.value = false
      }
      if (activeController === controller) {
        activeController = null
      }
    }
  }

  function goToPage(nextPageIndex: number): void {
    if (nextPageIndex === pageIndex.value) return
    pageIndex.value = nextPageIndex
    void load()
  }

  function dispose(): void {
    activeController?.abort()
    activeController = null
  }

  return {
    rows,
    pageIndex,
    pageSize,
    pageCount,
    loading,
    error,
    load,
    goToPage,
    dispose,
  }
}
