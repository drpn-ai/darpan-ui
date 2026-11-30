import { ref, type Ref } from 'vue'
import { ApiCallError, isAbortError, refusedResult } from '../lib/api/client'
import { reconciliationFacade } from '../lib/api/facade'
import { cachedRead } from '../lib/api/readCache'
import type { GeneratedOutput, RunSavedRunDiffResponse, SavedRunSummary } from '../lib/api/types'
import type { RunSavedRunDiffPayload } from '../lib/api/facadeTypes'
import { useRunResultsStore } from '../stores/runResults'

// DAR-UI-170: the Diff page draws its last copy at once, then the fresh answer.
const DIFF_SAVED_RUNS_REQUEST = { pageIndex: 0, pageSize: 50, query: '' }
const diffSavedRunsQuery = {
  key: `reconciliationDiff.listSavedRuns:${DIFF_SAVED_RUNS_REQUEST.pageIndex}:${DIFF_SAVED_RUNS_REQUEST.pageSize}:${DIFF_SAVED_RUNS_REQUEST.query}`,
  fetch: (signal?: AbortSignal) => reconciliationFacade.listSavedRuns(DIFF_SAVED_RUNS_REQUEST, signal),
}

function diffLatestOutputQuery(savedRunId: string) {
  const request = { savedRunId, pageIndex: 0, pageSize: 1, query: '' }
  return {
    key: `reconciliationDiff.listGeneratedOutputs:${savedRunId}:${request.pageIndex}:${request.pageSize}:${request.query}`,
    fetch: (signal?: AbortSignal) => reconciliationFacade.listGeneratedOutputs(request, signal),
  }
}

function sameRuns(a: SavedRunSummary[], b: SavedRunSummary[]): boolean {
  return a.length === b.length && JSON.stringify(a) === JSON.stringify(b)
}

function cacheRunResult(output: GeneratedOutput | null | undefined): void {
  if (!output) return
  try {
    useRunResultsStore().upsertOutput(output)
  } catch {
    // Pinia not active (e.g. some test setups); skip cache update.
  }
}

function readLatestCachedOutputForSavedRun(savedRunId: string): GeneratedOutput | null {
  try {
    const cached = useRunResultsStore().getOutputsForSavedRun(savedRunId)
    return cached[0] ?? null
  } catch {
    return null
  }
}

interface FailedRunFeedback {
  validationErrors: string[]
  processingWarnings: string[]
}

function linkExternalSignal(internal: AbortController, external: AbortSignal | undefined): () => void {
  if (!external) return () => {}
  if (external.aborted) {
    internal.abort()
    return () => {}
  }
  const onAbort = (): void => internal.abort()
  external.addEventListener('abort', onAbort, { once: true })
  return () => external.removeEventListener('abort', onAbort)
}

export interface UseReconciliationDiff {
  savedRuns: Ref<SavedRunSummary[]>
  loadingSavedRuns: Ref<boolean>
  loadError: Ref<string | null>
  latestSavedOutput: Ref<GeneratedOutput | null>
  latestSavedOutputLoading: Ref<boolean>
  latestSavedOutputError: Ref<string | null>
  runError: Ref<string | null>
  running: Ref<boolean>
  validationErrors: Ref<string[]>
  processingWarnings: Ref<string[]>
  loadSavedRuns: (signal?: AbortSignal) => Promise<void>
  loadLatestSavedOutput: (savedRunId: string, signal?: AbortSignal) => Promise<void>
  clearLatestSavedOutputState: () => void
  clearRunState: () => void
  submitDiff: (payload: RunSavedRunDiffPayload, signal?: AbortSignal) => Promise<RunSavedRunDiffResponse | null>
  readFailedRunFeedback: (error: ApiCallError) => FailedRunFeedback
}

export function useReconciliationDiff(): UseReconciliationDiff {
  const savedRuns = ref<SavedRunSummary[]>([])
  const loadingSavedRuns = ref(false)
  const loadError = ref<string | null>(null)
  const latestSavedOutput = ref<GeneratedOutput | null>(null)
  const latestSavedOutputLoading = ref(false)
  const latestSavedOutputError = ref<string | null>(null)
  const runError = ref<string | null>(null)
  const running = ref(false)
  const validationErrors = ref<string[]>([])
  const processingWarnings = ref<string[]>([])

  let latestOutputController: AbortController | null = null

  function clearRunState(): void {
    runError.value = null
    validationErrors.value = []
    processingWarnings.value = []
  }

  function clearLatestSavedOutputState(): void {
    latestSavedOutput.value = null
    latestSavedOutputLoading.value = false
    latestSavedOutputError.value = null
  }

  async function loadSavedRuns(signal?: AbortSignal): Promise<void> {
    loadingSavedRuns.value = true
    loadError.value = null

    try {
      await cachedRead(diffSavedRunsQuery.key, () => diffSavedRunsQuery.fetch(signal), (response) => {
        const next = response.savedRuns ?? []
        // An unchanged fresh answer keeps the drawn rows: a new copy of the selected run would restart its workflow.
        if (!sameRuns(savedRuns.value, next)) savedRuns.value = next
        loadingSavedRuns.value = false
      })
    } catch (error) {
      if (isAbortError(error)) return
      loadError.value = error instanceof ApiCallError ? error.message : 'The saved runs went out for snacks and never came back.'
    } finally {
      if (!signal?.aborted) {
        loadingSavedRuns.value = false
      }
    }
  }

  async function loadLatestSavedOutput(savedRunId: string, signal?: AbortSignal): Promise<void> {
    const normalizedSavedRunId = savedRunId.trim()
    if (!normalizedSavedRunId) {
      clearLatestSavedOutputState()
      return
    }

    latestOutputController?.abort()
    const controller = new AbortController()
    latestOutputController = controller
    const unlink = linkExternalSignal(controller, signal)

    latestSavedOutputError.value = null
    latestSavedOutput.value = null

    // Recent results (<= 2 days) live in the run-results cache. If we have
    // any cached output for this saved run, it IS the latest — no DB call
    // needed. Fall through to the server only on a cache miss (older or
    // never-run saved runs).
    const cachedLatest = readLatestCachedOutputForSavedRun(normalizedSavedRunId)
    if (cachedLatest) {
      latestSavedOutput.value = cachedLatest
      latestSavedOutputLoading.value = false
      unlink()
      if (latestOutputController === controller) latestOutputController = null
      return
    }

    latestSavedOutputLoading.value = true

    try {
      const query = diffLatestOutputQuery(normalizedSavedRunId)
      await cachedRead(query.key, () => query.fetch(controller.signal), (response) => {
        if (controller.signal.aborted) return
        const nextLatest = response.generatedOutputs?.[0] ?? null
        latestSavedOutput.value = nextLatest
        latestSavedOutputLoading.value = false
        cacheRunResult(nextLatest)
      })
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) return
      latestSavedOutput.value = null
      latestSavedOutputError.value = error instanceof ApiCallError ? error.message : 'The saved results are playing hide and seek. They are winning.'
    } finally {
      unlink()
      if (!controller.signal.aborted) {
        latestSavedOutputLoading.value = false
      }
      if (latestOutputController === controller) {
        latestOutputController = null
      }
    }
  }

  // run#SavedRunDiff declares both lists only inside runResult, which a refusal carries when the run got that far.
  function readFailedRunFeedback(error: ApiCallError): FailedRunFeedback {
    const runResult = refusedResult<RunSavedRunDiffResponse>(error)?.runResult
    return {
      validationErrors: (runResult?.validationErrors ?? []).map(String),
      processingWarnings: (runResult?.processingWarnings ?? []).map(String),
    }
  }

  async function submitDiff(payload: RunSavedRunDiffPayload, signal?: AbortSignal): Promise<RunSavedRunDiffResponse | null> {
    clearRunState()
    running.value = true

    try {
      const response = await reconciliationFacade.runSavedRunDiff(payload, signal)
      validationErrors.value = response.runResult?.validationErrors ?? []
      processingWarnings.value = response.runResult?.processingWarnings ?? []
      cacheRunResult(response.runResult?.generatedOutput)
      return response
    } catch (error) {
      if (isAbortError(error)) {
        throw error
      }
      if (error instanceof ApiCallError) {
        const failedFeedback = readFailedRunFeedback(error)
        validationErrors.value = failedFeedback.validationErrors
        processingWarnings.value = failedFeedback.processingWarnings
        runError.value = error.message
      } else {
        runError.value = 'The diff could not tell the difference. Not run.'
      }
      throw error
    } finally {
      if (!signal?.aborted) {
        running.value = false
      }
    }
  }

  return {
    savedRuns,
    loadingSavedRuns,
    loadError,
    latestSavedOutput,
    latestSavedOutputLoading,
    latestSavedOutputError,
    runError,
    running,
    validationErrors,
    processingWarnings,
    loadSavedRuns,
    loadLatestSavedOutput,
    clearLatestSavedOutputState,
    clearRunState,
    submitDiff,
    readFailedRunFeedback,
  }
}
