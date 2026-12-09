import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, nextTick } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'

vi.mock('../../lib/api/facade', () => ({
  reconciliationFacade: {
    getGeneratedOutputDifferences: vi.fn(),
  },
}))

import { useRunResultDifferences, type UseRunResultDifferences } from '../useRunResultDifferences'
import { ApiCallError } from '../../lib/api/client'
import { reconciliationFacade } from '../../lib/api/facade'
import type { GetGeneratedOutputDifferencesResponse } from '../../lib/api/types'

const getGeneratedOutputDifferences = vi.mocked(reconciliationFacade.getGeneratedOutputDifferences)

// Matches the composable's DIFF_SEARCH_DEBOUNCE_MS; tests wait slightly longer before asserting.
const SEARCH_DEBOUNCE_WAIT = 360

function serverRow(recordId: string, bucket: string, ruleFilterKey = 'base-diff') {
  return {
    rowKey: `${bucket}-${recordId}`,
    recordId,
    bucket,
    ruleFilterKey,
    ruleId: ruleFilterKey,
    ruleLabel: ruleFilterKey === 'base-diff' ? 'Base comparison' : ruleFilterKey,
    record: { id: recordId, data: `{"order_id":"${recordId}"}` },
  }
}

function serverResponse(overrides: Record<string, unknown> = {}): GetGeneratedOutputDifferencesResponse {
  return {
    ok: true,
    messages: [],
    errors: [],
    differences: [serverRow('1001', 'file-1')],
    pageIndex: 0,
    pageCount: 1,
    totalFiltered: 1,
    totalDifferences: 1,
    bucketCounts: { 'file-1': 1, 'file-2': 0, rule: 0 },
    ruleOptions: [
      { key: 'base-diff', label: 'Rule 0', detail: 'Base comparison', count: 1, bucketKeys: ['file-1'] },
    ],
    ...overrides,
  } as GetGeneratedOutputDifferencesResponse
}

interface MountedDifferences {
  differences: UseRunResultDifferences
  loadErrors: string[]
  wrapper: VueWrapper
}

function mountDifferences(fileName = 'CSV-Order-Compare-diff.json'): MountedDifferences {
  const loadErrors: string[] = []
  let differences!: UseRunResultDifferences
  const wrapper = mount(defineComponent({
    setup() {
      differences = useRunResultDifferences({
        outputFileName: computed(() => fileName),
        onLoadError: (message) => {
          loadErrors.push(message)
        },
      })
      return () => null
    },
  }))
  return { differences, loadErrors, wrapper }
}

describe('useRunResultDifferences', () => {
  beforeEach(() => {
    getGeneratedOutputDifferences.mockReset()
  })

  it('applyDifferencesResponse maps page rows and stores facets when requested', () => {
    const { differences } = mountDifferences()

    differences.applyDifferencesResponse(serverResponse(), true)

    expect(differences.diffDetailRows.value).toEqual([
      expect.objectContaining({
        rowKey: 'file-1-1001',
        recordId: '1001',
        bucket: 'file-1',
        detailValue: { order_id: '1001' },
      }),
    ])
    expect(differences.diffTotalCount.value).toBe(1)
    expect(differences.diffFilteredCount.value).toBe(1)
    expect(differences.diffDetailBucketCounts.value).toEqual({ 'file-1': 1, 'file-2': 0, rule: 0, duplicate: 0 })
    expect(differences.ruleSelectorOptions.value).toHaveLength(1)
    expect(differences.ruleSelectorAllDetail.value).toBe('1 difference')
  })

  it('applyDifferencesResponse leaves facets untouched on follow-up pages', () => {
    const { differences } = mountDifferences()
    differences.applyDifferencesResponse(serverResponse(), true)

    differences.applyDifferencesResponse(
      serverResponse({ differences: [serverRow('1002', 'file-2')], bucketCounts: undefined, ruleOptions: undefined }),
      false,
    )

    expect(differences.diffDetailRows.value[0]?.recordId).toBe('1002')
    expect(differences.diffDetailBucketCounts.value).toEqual({ 'file-1': 1, 'file-2': 0, rule: 0, duplicate: 0 })
    expect(differences.ruleSelectorOptions.value).toHaveLength(1)
  })

  // DAR-BE-450 (Aditi 2026-12-03: "bring back acknowledged, open and all filters").
  it('reads the state pills from the facets and asks for the state picked, open first', async () => {
    getGeneratedOutputDifferences.mockResolvedValue(serverResponse())
    const { differences } = mountDifferences()
    differences.applyDifferencesResponse(serverResponse({ stateCounts: { open: 3, acknowledged: 1, all: 4 }, remindDays: 9 }), true)
    differences.diffControlsReady.value = true

    expect(differences.selectedRecordState.value).toBe('open')
    expect(differences.recordStateCounts.value).toEqual({ open: 3, acknowledged: 1, all: 4 })
    expect(differences.remindDays.value).toBe(9)

    differences.selectedRecordState.value = 'acknowledged'
    await nextTick()
    await flushPromises()
    expect(getGeneratedOutputDifferences).toHaveBeenLastCalledWith(
      expect.objectContaining({ pageIndex: 0, state: 'acknowledged', includeFacets: false }),
      expect.any(AbortSignal),
    )
    // A page without facets keeps the counts it has.
    expect(differences.recordStateCounts.value).toEqual({ open: 3, acknowledged: 1, all: 4 })
  })

  // DAR-BE-427 (Aditi 2026-12-09): expected rows count in nothing, so the lists leave them out; the Expected group lists them alone.
  it('lists only the rows that count, and the expected rows alone when asked', async () => {
    getGeneratedOutputDifferences.mockResolvedValue(serverResponse())
    const { differences } = mountDifferences()
    differences.applyDifferencesResponse(serverResponse({ expectedCount: 4 }), true)
    differences.diffControlsReady.value = true
    expect(differences.expectedCount.value).toBe(4)
    expect(differences.expectedFilter.value).toBe('exclude')

    differences.expectedFilter.value = 'only'
    await nextTick()
    await flushPromises()
    expect(getGeneratedOutputDifferences).toHaveBeenLastCalledWith(
      expect.objectContaining({ pageIndex: 0, expected: 'only', includeFacets: false }),
      expect.any(AbortSignal),
    )
    expect(differences.expectedCount.value).toBe(4)
  })

  it('has no expected rows against a backend that does not tell them apart', () => {
    const { differences } = mountDifferences()
    differences.applyDifferencesResponse(serverResponse(), true)
    expect(differences.expectedCount.value).toBe(0)
  })

  it('shows no state pills against a backend that keeps no acknowledgements', () => {
    const { differences } = mountDifferences()
    differences.applyDifferencesResponse(serverResponse(), true)
    expect(differences.recordStateCounts.value).toBeNull()
    expect(differences.remindDays.value).toBe(5)
  })

  it('moves a saved acknowledgement onto its row and the pills at once, and back on reopen; the row stays listed', () => {
    const { differences } = mountDifferences()
    differences.applyDifferencesResponse(serverResponse({
      differences: [serverRow('1001', 'file-1'), serverRow('1002', 'file-1')],
      stateCounts: { open: 2, acknowledged: 0, all: 2 },
    }), true)
    const ack = { note: 'known', by: { id: 'U1', label: 'Minji Park' }, at: '2026-12-03T10:00:00-08:00', remindOn: '2026-12-08', reminded: false }

    differences.setRecordAcknowledgement('1001', ack)
    expect(differences.diffDetailRows.value.map((row) => row.acknowledgement ?? null)).toEqual([ack, null])
    expect(differences.recordStateCounts.value).toEqual({ open: 1, acknowledged: 1, all: 2 })

    // Changing the note does not count it twice.
    differences.setRecordAcknowledgement('1001', { ...ack, note: 'changed' })
    expect(differences.recordStateCounts.value).toEqual({ open: 1, acknowledged: 1, all: 2 })

    differences.setRecordAcknowledgement('1001', null)
    expect(differences.diffDetailRows.value).toHaveLength(2)
    expect(differences.diffDetailRows.value[0]?.acknowledgement).toBeUndefined()
    expect(differences.recordStateCounts.value).toEqual({ open: 2, acknowledged: 0, all: 2 })
  })

  it('carries an acknowledged row\'s acknowledgement from the server, and none on a row that is not', () => {
    const { differences } = mountDifferences()
    const ack = { note: null, by: { id: 'U1', label: null }, at: '2026-12-01T09:00:00Z', remindOn: null, reminded: false }
    differences.applyDifferencesResponse(serverResponse({
      differences: [{ ...serverRow('1001', 'file-1'), acknowledged: true, acknowledgement: ack }, { ...serverRow('1002', 'file-1'), acknowledged: false }],
    }), true)
    expect(differences.diffDetailRows.value.map((row) => row.acknowledgement ?? null)).toEqual([ack, null])
  })

  it('loadDifferencesPage fetches the requested page with the active filters', async () => {
    getGeneratedOutputDifferences.mockResolvedValue(serverResponse({ pageIndex: 1, pageCount: 2 }))
    const { differences } = mountDifferences()

    await differences.loadDifferencesPage(1, false)

    expect(getGeneratedOutputDifferences).toHaveBeenCalledWith(
      {
        fileName: 'CSV-Order-Compare-diff.json',
        pageIndex: 1,
        pageSize: expect.any(Number),
        buckets: 'file-1,file-2,rule,duplicate',
        ruleFilterKey: 'all',
        search: '',
        includeFacets: false,
        state: 'open',
        expected: 'exclude',
      },
      expect.any(AbortSignal),
    )
    expect(differences.diffPageIndex.value).toBe(1)
    expect(differences.differencesLoading.value).toBe(false)
  })

  it('shows an empty page without fetching when no bucket is active', async () => {
    const { differences } = mountDifferences()
    differences.applyDifferencesResponse(serverResponse(), true)
    differences.selectedDiffBuckets.value = []

    await differences.loadDifferencesPage(0, false)

    expect(getGeneratedOutputDifferences).not.toHaveBeenCalled()
    expect(differences.diffDetailRows.value).toEqual([])
    expect(differences.diffFilteredCount.value).toBe(0)
    expect(differences.diffPageCount.value).toBe(1)
  })

  it('reports load failures through onLoadError', async () => {
    getGeneratedOutputDifferences.mockRejectedValue(new ApiCallError('Differences unavailable', 503))
    const { differences, loadErrors } = mountDifferences()

    await differences.loadDifferencesPage(0, false)

    expect(loadErrors).toEqual(['Differences unavailable'])
    expect(differences.differencesLoading.value).toBe(false)
  })

  it('goToDiffDetailsPage clamps the target page and skips no-op moves', async () => {
    getGeneratedOutputDifferences.mockResolvedValue(serverResponse({ pageIndex: 1, pageCount: 2 }))
    const { differences } = mountDifferences()
    differences.diffPageCount.value = 2

    await differences.goToDiffDetailsPage(0)
    expect(getGeneratedOutputDifferences).not.toHaveBeenCalled()

    await differences.goToDiffDetailsPage(9)
    expect(getGeneratedOutputDifferences).toHaveBeenCalledWith(
      expect.objectContaining({ pageIndex: 1 }),
      expect.any(AbortSignal),
    )
  })

  it('refetches page 0 when buckets or the rule filter change after controls are ready', async () => {
    getGeneratedOutputDifferences.mockResolvedValue(serverResponse())
    const { differences } = mountDifferences()
    differences.applyDifferencesResponse(serverResponse(), true)
    differences.diffControlsReady.value = true

    differences.selectedDiffBuckets.value = ['rule']
    await nextTick()
    await flushPromises()

    expect(differences.activeDiffBuckets.value).toEqual(['rule'])
    expect(getGeneratedOutputDifferences).toHaveBeenCalledWith(
      expect.objectContaining({ pageIndex: 0, buckets: 'rule' }),
      expect.any(AbortSignal),
    )
  })

  it('does not fetch on selection changes before the initial load marks controls ready', async () => {
    const { differences } = mountDifferences()

    differences.selectedDiffBuckets.value = ['rule']
    await nextTick()
    await flushPromises()

    expect(getGeneratedOutputDifferences).not.toHaveBeenCalled()
  })

  it('selectRuleFilter aligns the active buckets with the chosen rule', () => {
    const { differences } = mountDifferences()
    differences.applyDifferencesResponse(
      serverResponse({
        ruleOptions: [
          { key: 'order_id_match', label: 'Rule 1', detail: 'OMS order id', count: 2, bucketKeys: ['rule'] },
        ],
      }),
      true,
    )

    differences.selectRuleFilter('order_id_match')
    expect(differences.selectedRuleFilterKey.value).toBe('order_id_match')
    expect(differences.activeDiffBuckets.value).toEqual(['rule'])

    differences.selectRuleFilter('all')
    expect(differences.activeDiffBuckets.value).toEqual(['file-1', 'file-2', 'rule', 'duplicate'])
  })

  it('falls back to the all filter when the selected rule disappears from the facets', async () => {
    const { differences } = mountDifferences()
    differences.applyDifferencesResponse(
      serverResponse({
        ruleOptions: [
          { key: 'order_id_match', label: 'Rule 1', detail: 'OMS order id', count: 2, bucketKeys: ['rule'] },
        ],
      }),
      true,
    )
    differences.selectRuleFilter('order_id_match')

    differences.applyDifferencesResponse(serverResponse(), true)
    await nextTick()

    expect(differences.selectedRuleFilterKey.value).toBe('all')
  })

  it('debounces record-id search into a single page-0 refetch', async () => {
    getGeneratedOutputDifferences.mockResolvedValue(serverResponse())
    const { differences } = mountDifferences()
    differences.diffControlsReady.value = true

    differences.diffDetailsSearch.value = '20'
    await nextTick()
    differences.diffDetailsSearch.value = '2002'
    await nextTick()
    expect(getGeneratedOutputDifferences).not.toHaveBeenCalled()

    await new Promise((resolve) => setTimeout(resolve, SEARCH_DEBOUNCE_WAIT))
    await flushPromises()

    expect(getGeneratedOutputDifferences).toHaveBeenCalledTimes(1)
    expect(getGeneratedOutputDifferences).toHaveBeenCalledWith(
      expect.objectContaining({ pageIndex: 0, search: '2002' }),
      expect.any(AbortSignal),
    )

    differences.clearDiffDetailsSearch()
    expect(differences.diffDetailsSearch.value).toBe('')
  })

  it('describes each empty state distinctly', () => {
    const { differences } = mountDifferences()

    expect(differences.diffDetailsEmptyMessage.value).toBe('No diff detail records are available.')

    differences.diffTotalCount.value = 3
    differences.selectedDiffBuckets.value = []
    expect(differences.diffDetailsEmptyMessage.value).toBe('Select a diff bucket to view matching records.')

    differences.selectedDiffBuckets.value = ['rule']
    expect(differences.diffDetailsEmptyMessage.value).toBe('No records are available in the selected diff bucket.')

    differences.applyDifferencesResponse(
      serverResponse({ totalDifferences: 3, totalFiltered: 0, bucketCounts: { 'file-1': 1, 'file-2': 1, rule: 1 } }),
      true,
    )
    differences.selectedRuleFilterKey.value = 'order_id_match'
    expect(differences.diffDetailsEmptyMessage.value).toBe('No records are available for the selected rule.')

    differences.diffDetailsSearch.value = 'missing-id'
    expect(differences.diffDetailsEmptyMessage.value).toBe('No records match the current diff detail filters.')
  })

  it('resetDifferencesState restores the initial filters, facets, and paging', () => {
    const { differences } = mountDifferences()
    differences.applyDifferencesResponse(serverResponse({ pageIndex: 1, pageCount: 3 }), true)
    differences.selectedRuleFilterKey.value = 'order_id_match'
    differences.diffDetailsSearch.value = '2002'
    differences.diffControlsReady.value = true

    differences.resetDifferencesState()

    expect(differences.diffDetailRows.value).toEqual([])
    expect(differences.activeDiffBuckets.value).toEqual(['file-1', 'file-2', 'rule', 'duplicate'])
    expect(differences.selectedRuleFilterKey.value).toBe('all')
    expect(differences.diffDetailsSearch.value).toBe('')
    expect(differences.diffTotalCount.value).toBe(0)
    expect(differences.diffFilteredCount.value).toBe(0)
    expect(differences.diffDetailBucketCounts.value).toEqual({ 'file-1': 0, 'file-2': 0, rule: 0, duplicate: 0 })
    expect(differences.ruleSelectorOptions.value).toEqual([])
    expect(differences.diffPageIndex.value).toBe(0)
    expect(differences.diffPageCount.value).toBe(1)
    expect(differences.diffControlsReady.value).toBe(false)
    expect(differences.differencesLoading.value).toBe(false)
  })

  it('aborts an in-flight page request on unmount', async () => {
    let capturedSignal: AbortSignal | undefined
    getGeneratedOutputDifferences.mockImplementation((_payload, signal) => {
      capturedSignal = signal
      return new Promise(() => {})
    })
    const { differences, wrapper } = mountDifferences()
    void differences.loadDifferencesPage(0, false)

    wrapper.unmount()

    expect(capturedSignal?.aborted).toBe(true)
  })
})
