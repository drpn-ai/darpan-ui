import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const listGeneratedOutputs = vi.hoisted(() => vi.fn())
const getReconciliationRunStatus = vi.hoisted(() => vi.fn())

vi.mock('../../lib/api/facade', () => ({
  reconciliationFacade: { listGeneratedOutputs, getReconciliationRunStatus },
}))

import { ApiCallError } from '../../lib/api/client'
import { useRunResultsStore } from '../runResults'

interface OutputSeed {
  fileName: string
  savedRunId: string
  createdDate?: string | null
}

function output(seed: OutputSeed) {
  return seed as never
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
}

describe('runResults store (run-result cache)', () => {
  beforeEach(() => {
    listGeneratedOutputs.mockReset()
    getReconciliationRunStatus.mockReset()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('upserts outputs keyed by fileName and reads them back', () => {
    const store = useRunResultsStore()
    store.upsertOutput(output({ fileName: 'a.json', savedRunId: 'run-1', createdDate: isoDaysAgo(0) }))
    expect(store.getByFileName('a.json')?.savedRunId).toBe('run-1')
    expect(store.recentOutputs).toHaveLength(1)
  })

  it('ignores null outputs and running outputs with an empty fileName', () => {
    const store = useRunResultsStore()
    store.upsertOutput(null)
    store.upsertOutput(output({ fileName: '', savedRunId: 'run-1', createdDate: isoDaysAgo(0) }))
    expect(store.recentOutputs).toHaveLength(0)
  })

  it('replaces an existing entry on re-upsert of the same fileName', () => {
    const store = useRunResultsStore()
    store.upsertOutput(output({ fileName: 'a.json', savedRunId: 'run-1', createdDate: isoDaysAgo(1) }))
    store.upsertOutput(output({ fileName: 'a.json', savedRunId: 'run-1-renamed', createdDate: isoDaysAgo(1) }))
    expect(store.recentOutputs).toHaveLength(1)
    expect(store.getByFileName('a.json')?.savedRunId).toBe('run-1-renamed')
  })

  it('sorts recentOutputs by createdDate descending', () => {
    const store = useRunResultsStore()
    store.upsertOutputs([
      output({ fileName: 'old.json', savedRunId: 'run-1', createdDate: isoDaysAgo(2) }),
      output({ fileName: 'new.json', savedRunId: 'run-1', createdDate: isoDaysAgo(0) }),
      output({ fileName: 'mid.json', savedRunId: 'run-1', createdDate: isoDaysAgo(1) }),
    ])
    expect(store.recentOutputs.map((o) => o.fileName)).toEqual(['new.json', 'mid.json', 'old.json'])
  })

  it('scopes getOutputsForSavedRun to the requested saved run', () => {
    const store = useRunResultsStore()
    store.upsertOutputs([
      output({ fileName: 'a.json', savedRunId: 'run-1', createdDate: isoDaysAgo(0) }),
      output({ fileName: 'b.json', savedRunId: 'run-2', createdDate: isoDaysAgo(0) }),
    ])
    expect(store.getOutputsForSavedRun('run-1').map((o) => o.fileName)).toEqual(['a.json'])
    expect(store.getOutputsForSavedRun('')).toEqual([])
  })

  it('reset clears the cache (logout / tenant switch)', () => {
    const store = useRunResultsStore()
    store.upsertOutput(output({ fileName: 'a.json', savedRunId: 'run-1', createdDate: isoDaysAgo(0) }))
    store.reset()
    expect(store.recentOutputs).toHaveLength(0)
  })

  it('hydrate fetches recent outputs and drops anything older than the 2-day window', async () => {
    listGeneratedOutputs.mockResolvedValue({
      generatedOutputs: [
        output({ fileName: 'fresh.json', savedRunId: 'run-1', createdDate: isoDaysAgo(1) }),
        output({ fileName: 'stale.json', savedRunId: 'run-1', createdDate: isoDaysAgo(5) }),
      ],
    })
    const store = useRunResultsStore()
    await store.hydrate()
    expect(listGeneratedOutputs).toHaveBeenCalledTimes(1)
    expect(store.recentOutputs.map((o) => o.fileName)).toEqual(['fresh.json'])
  })

  it('hydrate is de-duplicated so concurrent callers share one fetch', async () => {
    listGeneratedOutputs.mockResolvedValue({ generatedOutputs: [] })
    const store = useRunResultsStore()
    await Promise.all([store.hydrate(), store.hydrate()])
    expect(listGeneratedOutputs).toHaveBeenCalledTimes(1)
  })

  it('a failed refresh keeps the results the cache already held', async () => {
    listGeneratedOutputs.mockResolvedValueOnce({
      generatedOutputs: [output({ fileName: 'fresh.json', savedRunId: 'run-1', createdDate: isoDaysAgo(0) })],
    })
    const store = useRunResultsStore()
    await store.hydrate()
    listGeneratedOutputs.mockRejectedValueOnce(new ApiCallError('Backend down', 503))
    await store.refresh()
    expect(store.recentOutputs.map((o) => o.fileName)).toEqual(['fresh.json'])
  })

  it('refresh re-fetches even after hydrate, so new run results surface (audit #11)', async () => {
    listGeneratedOutputs.mockResolvedValue({ generatedOutputs: [] })
    const store = useRunResultsStore()
    await store.hydrate()
    expect(listGeneratedOutputs).toHaveBeenCalledTimes(1)
    await store.refresh()
    expect(listGeneratedOutputs).toHaveBeenCalledTimes(2)
  })

  it('startAutoRefresh polls on the interval and stopAutoRefresh halts it (audit #11)', async () => {
    vi.useFakeTimers()
    try {
      listGeneratedOutputs.mockResolvedValue({ generatedOutputs: [] })
      const store = useRunResultsStore()
      store.startAutoRefresh(5000)
      await vi.advanceTimersByTimeAsync(5000)
      expect(listGeneratedOutputs).toHaveBeenCalledTimes(1)
      store.stopAutoRefresh()
      await vi.advanceTimersByTimeAsync(15000)
      expect(listGeneratedOutputs).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('retains rows whose createdDate arrives as epoch milliseconds (the wire format)', async () => {
    listGeneratedOutputs.mockResolvedValue({
      generatedOutputs: [
        { fileName: 'numeric-date.json', savedRunId: 'run-1', createdDate: Date.now() - 60_000 },
      ],
    })
    const store = useRunResultsStore()
    store.reset()
    await store.hydrate()
    expect(store.getByFileName('numeric-date.json')?.savedRunId).toBe('run-1')
  })

  it('startRunStatusPoll fetches immediately and exposes the live status', async () => {
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_RUNNING',
      currentStage: 'COMPARE',
      progressPercent: 40,
      steps: [],
    })
    const store = useRunResultsStore()
    try {
      await store.startRunStatusPoll('RR_LIVE', 5000)
      expect(getReconciliationRunStatus).toHaveBeenCalledTimes(1)
      expect(getReconciliationRunStatus).toHaveBeenCalledWith({ reconciliationRunResultId: 'RR_LIVE' })
      expect(store.getRunStatus('RR_LIVE')?.currentStage).toBe('COMPARE')
      expect(store.getRunStatus('RR_LIVE')?.progressPercent).toBe(40)
    } finally {
      store.stopRunStatusPoll('RR_LIVE')
    }
  })

  it('run status poll stops on terminal status and refreshes the cache once', async () => {
    vi.useFakeTimers()
    try {
      getReconciliationRunStatus
        .mockResolvedValueOnce({ ok: true, statusEnumId: 'AUT_STAT_RUNNING', currentStage: 'EXTRACT_FILE1', progressPercent: 10 })
        .mockResolvedValueOnce({ ok: true, statusEnumId: 'AUT_STAT_SUCCESS', currentStage: 'NOTIFY', progressPercent: 100 })
      listGeneratedOutputs.mockResolvedValue({ generatedOutputs: [] })
      const store = useRunResultsStore()
      await store.startRunStatusPoll('RR_FINISHING', 5000)
      expect(getReconciliationRunStatus).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(5000)
      expect(getReconciliationRunStatus).toHaveBeenCalledTimes(2)
      expect(store.getRunStatus('RR_FINISHING')?.statusEnumId).toBe('AUT_STAT_SUCCESS')
      // Live→terminal transition refreshes the cache so the finished run replaces
      // the running tile promptly instead of waiting for the next 30s tick.
      expect(listGeneratedOutputs).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(20000)
      expect(getReconciliationRunStatus).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  // DRP-156: a run that is gone, or in another tenant, answers "was not found" for ever; polling it only spun the
  // page and filled the error log (GORJANA, 28 times on 4 Dec).
  it('a run the backend cannot find stops its poll and is marked unreadable', async () => {
    vi.useFakeTimers()
    try {
      getReconciliationRunStatus.mockRejectedValue(new ApiCallError("Reconciliation run '104133' was not found.", 200))
      const store = useRunResultsStore()
      await store.startRunStatusPoll('104133', 5000)
      expect(store.isRunUnreadable('104133')).toBe(true)
      expect(store.getRunStatus('104133')).toBeNull()

      await vi.advanceTimersByTimeAsync(30000)
      expect(getReconciliationRunStatus).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a passing poll failure (network) keeps polling and does not mark the run unreadable', async () => {
    vi.useFakeTimers()
    try {
      getReconciliationRunStatus
        .mockRejectedValueOnce(new ApiCallError('Failed to fetch'))
        .mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_RUNNING' })
      const store = useRunResultsStore()
      await store.startRunStatusPoll('RR_FLAKY', 5000)
      expect(store.isRunUnreadable('RR_FLAKY')).toBe(false)

      await vi.advanceTimersByTimeAsync(5000)
      expect(getReconciliationRunStatus).toHaveBeenCalledTimes(2)
      expect(store.getRunStatus('RR_FLAKY')?.statusEnumId).toBe('AUT_STAT_RUNNING')
      store.reset()
    } finally {
      vi.useRealTimers()
    }
  })

  it('a run already terminal on first fetch never starts polling or refreshing', async () => {
    vi.useFakeTimers()
    try {
      getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_SUCCESS' })
      listGeneratedOutputs.mockResolvedValue({ generatedOutputs: [] })
      const store = useRunResultsStore()
      await store.startRunStatusPoll('RR_DONE', 5000)
      await vi.advanceTimersByTimeAsync(20000)
      expect(getReconciliationRunStatus).toHaveBeenCalledTimes(1)
      expect(listGeneratedOutputs).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('polls an active run every 5 seconds by default', async () => {
    vi.useFakeTimers()
    try {
      getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_RUNNING' })
      const store = useRunResultsStore()
      await store.startRunStatusPoll('RR_DEFAULT_INTERVAL')
      expect(getReconciliationRunStatus).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(5000)
      expect(getReconciliationRunStatus).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(5000)
      expect(getReconciliationRunStatus).toHaveBeenCalledTimes(3)
    } finally {
      useRunResultsStore().stopRunStatusPoll('RR_DEFAULT_INTERVAL')
      vi.useRealTimers()
    }
  })

  it('startRunStatusPoll is idempotent per run id', async () => {
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_RUNNING' })
    const store = useRunResultsStore()
    try {
      await store.startRunStatusPoll('RR_IDEMPOTENT', 5000)
      await store.startRunStatusPoll('RR_IDEMPOTENT', 5000)
      expect(getReconciliationRunStatus).toHaveBeenCalledTimes(1)
    } finally {
      store.stopRunStatusPoll('RR_IDEMPOTENT')
    }
  })

  it('refreshRunStatus re-fetches one run status on demand', async () => {
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_RUNNING', mySubscription: true, steps: [] })
    const store = useRunResultsStore()
    await store.refreshRunStatus('RUN1')
    expect(getReconciliationRunStatus).toHaveBeenCalledWith({ reconciliationRunResultId: 'RUN1' })
    expect(store.getRunStatus('RUN1')?.mySubscription).toBe(true)
  })

  it('refreshRunStatus is a no-op for a blank id (trim guard, like startRunStatusPoll)', async () => {
    const store = useRunResultsStore()
    await store.refreshRunStatus('   ')
    expect(getReconciliationRunStatus).not.toHaveBeenCalled()
  })

  it('reset stops run status polls and clears cached statuses', async () => {
    vi.useFakeTimers()
    try {
      getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_RUNNING' })
      const store = useRunResultsStore()
      await store.startRunStatusPoll('RR_RESET', 5000)
      expect(store.getRunStatus('RR_RESET')?.statusEnumId).toBe('AUT_STAT_RUNNING')
      store.reset()
      expect(store.getRunStatus('RR_RESET')).toBeNull()
      await vi.advanceTimersByTimeAsync(20000)
      expect(getReconciliationRunStatus).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
