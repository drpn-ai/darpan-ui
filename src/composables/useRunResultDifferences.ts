import { computed, onBeforeUnmount, ref, watch, type ComputedRef, type Ref } from 'vue'
import { ApiCallError } from '../lib/api/client'
import { reconciliationFacade } from '../lib/api/facade'
import type { GetGeneratedOutputDifferencesResponse, RunRecordAcknowledgement, RunRecordStateCounts } from '../lib/api/types'
import {
  ALL_RULE_FILTER_KEY,
  BASE_RULE_FILTER_KEY,
  DIFF_BUCKET_ORDER,
  DIFF_DETAILS_PAGE_SIZE,
  buildPageRow,
  createEmptyDiffBucketCounts,
  normalizeDiffBucketSelection,
  normalizeServerBucketCounts,
  normalizeServerRuleOption,
  type DiffBucketKey,
  type NormalizedDiffDetailRow,
  type RuleSelectorOption,
} from '../lib/runResultDiffDetails'

const DIFF_SEARCH_DEBOUNCE_MS = 300

/** DAR-BE-450. The state pills, as the audit's: open leaves acknowledged records out, acknowledged lists only them. */
export type RunRecordState = 'open' | 'acknowledged' | 'all'
export const RUN_RECORD_STATES: RunRecordState[] = ['open', 'acknowledged', 'all']

/** DAR-BE-427. Expected rows count in nothing: the lists leave them out ('exclude'); the Expected group lists them alone. */
export type ExpectedFilter = 'exclude' | 'only'

export interface UseRunResultDifferencesDeps {
  outputFileName: ComputedRef<string>
  onLoadError: (message: string) => void
}

export interface UseRunResultDifferences {
  diffDetailRows: Ref<NormalizedDiffDetailRow[]>
  selectedDiffBuckets: Ref<DiffBucketKey[]>
  selectedRuleFilterKey: Ref<string>
  diffDetailsSearch: Ref<string>
  diffTotalCount: Ref<number>
  diffFilteredCount: Ref<number>
  diffPageIndex: Ref<number>
  diffPageCount: Ref<number>
  diffControlsReady: Ref<boolean>
  differencesLoading: Ref<boolean>
  activeDiffBuckets: ComputedRef<DiffBucketKey[]>
  diffDetailBucketCounts: ComputedRef<Record<DiffBucketKey, number>>
  ruleSelectorOptions: ComputedRef<RuleSelectorOption[]>
  ruleSelectorAllDetail: ComputedRef<string>
  showRuleSelector: ComputedRef<boolean>
  showDiffDetailsToolbar: ComputedRef<boolean>
  diffDetailsEmptyMessage: ComputedRef<string>
  applyDifferencesResponse: (response: GetGeneratedOutputDifferencesResponse, includeFacets: boolean) => void
  resetDifferencesState: () => void
  loadDifferencesPage: (pageIndex: number, includeFacets: boolean) => Promise<void>
  goToDiffDetailsPage: (pageIndex: number) => Promise<void>
  clearDiffDetailsSearch: () => void
  selectRuleFilter: (nextRuleFilterKey: string) => void
  /** DAR-BE-450. The state pill picked, the run's records by state (null from an older backend: no pills), and the
   *  remind days the acknowledge popover offers. */
  selectedRecordState: Ref<RunRecordState>
  recordStateCounts: Ref<RunRecordStateCounts | null>
  remindDays: Ref<number>
  /** A save or un-acknowledge, shown at once: the row and the counts move; the list keeps the row until the next read. */
  setRecordAcknowledgement: (recordId: string, acknowledgement: RunRecordAcknowledgement | null) => void
  /** DAR-BE-427. Which rows the list asks for, and the run's expected rows (0 from an older backend: no Expected group). */
  expectedFilter: Ref<ExpectedFilter>
  expectedCount: Ref<number>
}

export function useRunResultDifferences(deps: UseRunResultDifferencesDeps): UseRunResultDifferences {
  // diffDetailRows holds ONLY the current server-returned page; whole-document totals + facets come
  // from the paginated service so the browser never loads/parses the entire diff file (audit #21).
  const diffDetailRows = ref<NormalizedDiffDetailRow[]>([])
  const selectedDiffBuckets = ref<DiffBucketKey[]>([...DIFF_BUCKET_ORDER])
  const selectedRuleFilterKey = ref(ALL_RULE_FILTER_KEY)
  const diffDetailsSearch = ref('')
  const diffTotalCount = ref(0)
  const diffFilteredCount = ref(0)
  const serverBucketCounts = ref<Record<DiffBucketKey, number>>(createEmptyDiffBucketCounts())
  const serverRuleOptions = ref<RuleSelectorOption[]>([])
  const diffPageIndex = ref(0)
  const diffPageCount = ref(1)
  const diffControlsReady = ref(false)
  const differencesLoading = ref(false)
  const selectedRecordState = ref<RunRecordState>('open')
  const recordStateCounts = ref<RunRecordStateCounts | null>(null)
  // The setting's default (settings-catalog.json) until the first read with facets says otherwise.
  const remindDays = ref(5)
  const expectedFilter = ref<ExpectedFilter>('exclude')
  const expectedCount = ref(0)

  let differencesController: AbortController | null = null
  let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null

  const activeDiffBuckets = computed<DiffBucketKey[]>(() =>
    DIFF_BUCKET_ORDER.filter((bucket) => selectedDiffBuckets.value.includes(bucket)),
  )
  const diffDetailBucketCounts = computed<Record<DiffBucketKey, number>>(() => serverBucketCounts.value)
  const ruleSelectorOptions = computed<RuleSelectorOption[]>(() => serverRuleOptions.value)
  const showRuleSelector = computed(() =>
    ruleSelectorOptions.value.length > 1 || ruleSelectorOptions.value.some((option) => option.key !== BASE_RULE_FILTER_KEY),
  )
  const ruleSelectorAllDetail = computed(() =>
    `${diffTotalCount.value} ${diffTotalCount.value === 1 ? 'difference' : 'differences'}`,
  )
  // Active-bucket total comes from whole-document facets (the server's bucketCounts), not the loaded page.
  const activeBucketDiffCount = computed(() =>
    activeDiffBuckets.value.reduce((total, bucket) => total + (serverBucketCounts.value[bucket] ?? 0), 0),
  )
  const showDiffDetailsToolbar = computed(
    () => diffFilteredCount.value > 0 || diffDetailsSearch.value.trim().length > 0,
  )
  const diffDetailsEmptyMessage = computed(() => {
    if (diffDetailsSearch.value.trim().length > 0) {
      return 'No records match the current diff detail filters.'
    }
    if (activeDiffBuckets.value.length === 0 && diffTotalCount.value > 0) {
      return 'Select a diff bucket to view matching records.'
    }
    if (activeBucketDiffCount.value === 0 && diffTotalCount.value > 0) {
      return 'No records are available in the selected diff bucket.'
    }
    if (diffFilteredCount.value === 0 && selectedRuleFilterKey.value !== ALL_RULE_FILTER_KEY) {
      return 'No records are available for the selected rule.'
    }
    return 'No diff detail records are available.'
  })

  function applyDifferencesResponse(response: GetGeneratedOutputDifferencesResponse, includeFacets: boolean): void {
    const labels = { file1Label: response.metadata?.file1Label, file2Label: response.metadata?.file2Label }
    diffDetailRows.value = (response.differences ?? []).map((row) => buildPageRow(row, labels))
    diffPageIndex.value = response.pageIndex ?? 0
    diffPageCount.value = response.pageCount ?? 1
    diffFilteredCount.value = response.totalFiltered ?? 0
    diffTotalCount.value = response.totalDifferences ?? 0
    if (includeFacets) {
      serverBucketCounts.value = normalizeServerBucketCounts(response.bucketCounts)
      serverRuleOptions.value = (response.ruleOptions ?? []).map(normalizeServerRuleOption)
      recordStateCounts.value = response.stateCounts ? { ...response.stateCounts } : null
      if (typeof response.remindDays === 'number') remindDays.value = response.remindDays
      expectedCount.value = response.expectedCount ?? 0
    }
  }

  function setRecordAcknowledgement(recordId: string, acknowledgement: RunRecordAcknowledgement | null): void {
    let moved = 0
    diffDetailRows.value = diffDetailRows.value.map((row) => {
      if (row.recordId !== recordId) return row
      const was = Boolean(row.acknowledgement)
      if (was !== Boolean(acknowledgement)) moved = acknowledgement ? 1 : -1
      const next = { ...row }
      if (acknowledgement) next.acknowledgement = acknowledgement
      else delete next.acknowledgement
      return next
    })
    const counts = recordStateCounts.value
    if (counts && moved) {
      recordStateCounts.value = { ...counts, open: counts.open - moved, acknowledged: counts.acknowledged + moved }
    }
  }

  function resetDifferencesState(): void {
    diffDetailRows.value = []
    selectedDiffBuckets.value = [...DIFF_BUCKET_ORDER]
    selectedRuleFilterKey.value = ALL_RULE_FILTER_KEY
    diffDetailsSearch.value = ''
    diffTotalCount.value = 0
    diffFilteredCount.value = 0
    serverBucketCounts.value = createEmptyDiffBucketCounts()
    serverRuleOptions.value = []
    diffPageIndex.value = 0
    diffPageCount.value = 1
    diffControlsReady.value = false
    differencesLoading.value = false
    selectedRecordState.value = 'open'
    recordStateCounts.value = null
    expectedFilter.value = 'exclude'
    expectedCount.value = 0
  }

  function currentDifferencesQuery(pageIndex: number, includeFacets: boolean) {
    return {
      fileName: deps.outputFileName.value,
      pageIndex,
      pageSize: DIFF_DETAILS_PAGE_SIZE,
      buckets: activeDiffBuckets.value.join(','),
      ruleFilterKey: selectedRuleFilterKey.value,
      search: diffDetailsSearch.value.trim(),
      includeFacets,
      state: selectedRecordState.value,
      expected: expectedFilter.value,
    }
  }

  // Fetch a single diff page for the active filters. Facets (whole-document bucket counts + rule
  // options) are constant for a file, so they are requested only on the initial load.
  async function loadDifferencesPage(pageIndex: number, includeFacets: boolean): Promise<void> {
    const requestedFileName = deps.outputFileName.value
    if (!requestedFileName) return

    differencesController?.abort()

    // No active bucket selected: show an empty page (matches the "select a diff bucket" prompt) rather
    // than fetching — an empty buckets filter would otherwise be treated as "all" by the server.
    if (activeDiffBuckets.value.length === 0) {
      diffDetailRows.value = []
      diffFilteredCount.value = 0
      diffPageIndex.value = 0
      diffPageCount.value = 1
      differencesLoading.value = false
      return
    }

    differencesController = new AbortController()
    const signal = differencesController.signal

    differencesLoading.value = true
    try {
      const response = await reconciliationFacade.getGeneratedOutputDifferences(
        currentDifferencesQuery(pageIndex, includeFacets),
        signal,
      )
      if (deps.outputFileName.value !== requestedFileName) return
      applyDifferencesResponse(response, includeFacets)
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') return
      if (deps.outputFileName.value !== requestedFileName) return
      deps.onLoadError(error instanceof ApiCallError ? error.message : 'The differences are feeling shy. Give them a nudge.')
    } finally {
      if (deps.outputFileName.value === requestedFileName) differencesLoading.value = false
    }
  }

  async function goToDiffDetailsPage(pageIndex: number): Promise<void> {
    const target = Math.min(Math.max(pageIndex, 0), Math.max(diffPageCount.value - 1, 0))
    if (target === diffPageIndex.value || differencesLoading.value) return
    await loadDifferencesPage(target, false)
  }

  function clearDiffDetailsSearch(): void {
    diffDetailsSearch.value = ''
  }

  function selectRuleFilter(nextRuleFilterKey: string): void {
    selectedRuleFilterKey.value = nextRuleFilterKey

    if (nextRuleFilterKey === ALL_RULE_FILTER_KEY) {
      selectedDiffBuckets.value = [...DIFF_BUCKET_ORDER]
    } else {
      const selectedOption = ruleSelectorOptions.value.find((option) => option.key === nextRuleFilterKey)
      if (selectedOption) {
        selectedDiffBuckets.value = normalizeDiffBucketSelection(selectedOption.bucketKeys)
      }
    }
  }

  // Bucket / rule selection re-fetches page 0 from the server (facets are already loaded and constant).
  watch([selectedDiffBuckets, selectedRuleFilterKey, selectedRecordState, expectedFilter], () => {
    if (!diffControlsReady.value) return
    void loadDifferencesPage(0, false)
  }, { deep: true })

  // Record-id search re-fetches page 0, debounced so typing does not issue a request per keystroke.
  watch(diffDetailsSearch, () => {
    if (!diffControlsReady.value) return
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
    searchDebounceTimer = setTimeout(() => {
      searchDebounceTimer = null
      void loadDifferencesPage(0, false)
    }, DIFF_SEARCH_DEBOUNCE_MS)
  })

  watch(ruleSelectorOptions, (options) => {
    if (selectedRuleFilterKey.value === ALL_RULE_FILTER_KEY) return
    if (options.some((option) => option.key === selectedRuleFilterKey.value)) return

    selectedRuleFilterKey.value = ALL_RULE_FILTER_KEY
  })

  onBeforeUnmount(() => {
    differencesController?.abort()
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  })

  return {
    selectedRecordState,
    recordStateCounts,
    remindDays,
    setRecordAcknowledgement,
    expectedFilter,
    expectedCount,
    diffDetailRows,
    selectedDiffBuckets,
    selectedRuleFilterKey,
    diffDetailsSearch,
    diffTotalCount,
    diffFilteredCount,
    diffPageIndex,
    diffPageCount,
    diffControlsReady,
    differencesLoading,
    activeDiffBuckets,
    diffDetailBucketCounts,
    ruleSelectorOptions,
    ruleSelectorAllDetail,
    showRuleSelector,
    showDiffDetailsToolbar,
    diffDetailsEmptyMessage,
    applyDifferencesResponse,
    resetDifferencesState,
    loadDifferencesPage,
    goToDiffDetailsPage,
    clearDiffDetailsSearch,
    selectRuleFilter,
  }
}
