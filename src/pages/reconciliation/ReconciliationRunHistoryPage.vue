<template>
  <StaticPageFrame>
    <template #hero>
      <div class="run-history-hero">
        <StaticEditableTitle
          v-model="editableRunName"
          :editable="canEditTenantSettings && Boolean(savedRunId) && !savingRunName"
          aria-label="Run name"
          test-id="run-history-title"
          fallback="Selected Run"
          @commit="saveRunName"
        />
      </div>
    </template>

    <StaticPageSection v-if="runningRuns.length > 0" title="In Progress">
      <div class="static-page-tile-grid run-history-grid" data-testid="run-history-running-results">
        <component
          :is="runningRun.runResultId ? RouterLink : 'article'"
          v-for="runningRun in runningRuns"
          :key="runningRun.runningRunId"
          class="static-page-tile run-history-tile run-history-running-tile"
          data-testid="run-history-running-tile"
          :to="runningRun.runResultId ? buildLiveRunRoute(runningRun.runResultId) : undefined"
        >
          <div class="run-history-tile__head run-history-tile__head--status">
            <span class="static-page-tile-title">{{ formatDateTime(runningRun.submittedAt) }}</span>
            <StatusBadge :label="runningRun.statusLabel" tone="warning" />
          </div>
          <p class="section-note" data-testid="run-history-running-progress">{{ runningProgressLine(runningRun) }}</p>
        </component>
      </div>
    </StaticPageSection>

    <StaticPageSection v-if="attentionFailedRuns.length > 0" title="Needs Attention">
      <div class="static-page-tile-grid run-history-grid" data-testid="run-history-failed-results">
        <component
          :is="failedRun.runResultId ? RouterLink : 'article'"
          v-for="failedRun in attentionFailedRuns"
          :key="failedRun.failedRunId"
          class="static-page-tile run-history-tile run-history-failed-tile"
          data-testid="run-history-failed-tile"
          :to="failedRun.runResultId ? buildLiveRunRoute(failedRun.runResultId) : undefined"
        >
          <div class="run-history-tile__head run-history-tile__head--status">
            <span class="static-page-tile-title">{{ formatDateTime(failedRun.failedAt) }}</span>
            <StatusBadge label="Failed" tone="danger" />
          </div>
          <p class="section-note" data-testid="run-history-failed-error">{{ failedRun.errorLine }}</p>
        </component>
      </div>
    </StaticPageSection>

    <StaticPageSection v-if="featuredOutput" title="Most Recent">
      <RouterLink
        class="static-page-tile run-history-tile run-history-featured-tile"
        data-testid="run-history-featured-tile"
        :to="buildResultRoute(featuredOutput)"
      >
        <div :class="['run-history-tile__head', { 'run-history-tile__head--status': uncleanOutcome(featuredOutput) }]">
          <span class="static-page-tile-title">{{ formatSavedResultDateTime(featuredOutput.createdDate) }}</span>
          <StatusBadge v-if="uncleanOutcome(featuredOutput)" v-bind="uncleanOutcome(featuredOutput)!" />
        </div>
        <dl class="run-history-metrics run-history-metrics--featured">
          <div>
            <dt v-if="isSingleSidedOutput(featuredOutput)">Findings</dt>
            <dt v-else>Total differences</dt>
            <dd>{{ featuredOutput.totalDifferences ?? 0 }}</dd>
          </div>
          <!-- A single-sided run has no second system: its findings sit in totalDifferences and BOTH
               onlyIn* counts are null, so the two "Missing from" entries rendered 0 and 0 beside a
               non-zero total. One population, one figure. -->
          <template v-if="!isSingleSidedOutput(featuredOutput)">
            <div>
              <dt>Missing from {{ sourceSystemNames(featuredOutput).file1 }}</dt>
              <dd>{{ featuredOutput.onlyInFile2Count ?? 0 }}</dd>
            </div>
            <div>
              <dt>Missing from {{ sourceSystemNames(featuredOutput).file2 }}</dt>
              <dd>{{ featuredOutput.onlyInFile1Count ?? 0 }}</dd>
            </div>
          </template>
        </dl>
      </RouterLink>
    </StaticPageSection>

    <StaticPageSection v-if="showHistorySection" title="Previous Results">
      <InlineValidation v-if="runSettingsError" tone="error" :message="runSettingsError" />
      <p v-if="showLoadingState" class="section-note" data-testid="run-history-loading">Loading saved results…</p>
      <InlineValidation v-else-if="loadError" tone="error" :message="loadError" />
      <!-- Rendered when there is anything to show OR anything left to fetch. The More
           tile is the only control that reaches an older page, and keeping it inside a
           branch gated on the list being non-empty took it off the screen exactly when a
           burst of failures had starved that list — leaving no way to older history at
           all. See DAR-UI-031. -->
      <div v-else-if="visibleOtherGeneratedOutputs.length > 0 || hasMoreOtherOutputs" class="static-page-tile-grid run-history-grid" data-testid="run-history-results">
        <RouterLink
          v-for="output in visibleOtherGeneratedOutputs"
          :key="output.fileName"
          class="static-page-tile run-history-tile"
          data-testid="run-history-result-tile"
          :to="buildResultRoute(output)"
        >
          <div :class="['run-history-tile__head', { 'run-history-tile__head--status': uncleanOutcome(output) }]">
            <span class="static-page-tile-title">{{ formatSavedResultDateTime(output.createdDate) }}</span>
            <StatusBadge v-if="uncleanOutcome(output)" v-bind="uncleanOutcome(output)!" />
          </div>
          <dl class="run-history-metrics">
            <div>
              <dt v-if="isSingleSidedOutput(output)">Findings</dt>
              <dt v-else>Total differences</dt>
              <dd>{{ output.totalDifferences ?? 0 }}</dd>
            </div>
            <template v-if="!isSingleSidedOutput(output)">
              <div>
                <dt>Missing from {{ sourceSystemNames(output).file1 }}</dt>
                <dd>{{ output.onlyInFile2Count ?? 0 }}</dd>
              </div>
              <div>
                <dt>Missing from {{ sourceSystemNames(output).file2 }}</dt>
                <dd>{{ output.onlyInFile1Count ?? 0 }}</dd>
              </div>
            </template>
          </dl>
        </RouterLink>
        <button
          v-if="hasMoreOtherOutputs"
          type="button"
          class="static-page-control-tile run-history-more-tile"
          data-testid="run-history-more"
          :disabled="loadingMore"
          @click="void loadMoreOutputs()"
        >
          {{ loadingMore ? 'Loading…' : 'More...' }}
        </button>
      </div>
      <div v-else class="static-page-drop-hint" data-testid="run-history-empty">No saved results yet for this run.</div>
    </StaticPageSection>

    <template #actions>
      <div class="action-row">
        <AppActionLink
          :to="workflowRoute"
          :disabled="!canRunActiveTenantReconciliation"
          needs="run"
          class="app-icon-action app-icon-action--large"
          data-testid="run-history-open-workflow"
          aria-label="Open run"
          title="Open run"
          @click="draftStore.setWorkflowOrigin('Run History', route.fullPath)"
        >
          <AppIcon name="play" />
        </AppActionLink>
        <button
          v-if="savedRunId"
          type="button"
          class="app-icon-action app-icon-action--large"
          data-testid="run-history-open-settings"
          data-needs="edit"
          aria-label="Run settings"
          title="Run settings"
          :disabled="!canOpenRunSettings || openingRunSettings"
          @click="void openRunSettings()"
        >
          <AppIcon name="settings" />
        </button>
      </div>
    </template>
  </StaticPageFrame>
</template>

<script setup lang="ts">
import { useSavedRunEditor } from '../../composables/useSavedRunEditor'
import AppIcon from '../../components/ui/AppIcon.vue'
import AppActionLink from '../../components/ui/AppActionLink.vue'
import { computed, onBeforeUnmount, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import StaticEditableTitle from '../../components/ui/StaticEditableTitle.vue'
import StaticPageFrame from '../../components/ui/StaticPageFrame.vue'
import StaticPageSection from '../../components/ui/StaticPageSection.vue'
import InlineValidation from '../../components/ui/InlineValidation.vue'
import StatusBadge from '../../components/ui/StatusBadge.vue'
import { ApiCallError } from '../../lib/api/client'
import { reconciliationFacade } from '../../lib/api/facade'
import { cachedRead } from '../../lib/api/readCache'
import { RUN_HISTORY_PAGE_SIZE, runHistoryPage } from '../../lib/api/queries'
import type { PaginationMeta, GeneratedOutput, SavedRunSummary } from '../../lib/api/types'
import { resolveSavedRunEditorTarget, savedRunSystemLabel } from '../../lib/savedRunEditorRoute'
import { usePermissionsStore } from '../../stores/permissions'
import { useReconciliationDraftStore } from '../../stores/reconciliationDraft'
import { isActiveRunStatus, useRunResultsStore } from '../../stores/runResults'
import {
  listPendingReconciliationRuns,
  pruneAbandonedPendingReconciliationRuns,
  resolveCompletedPendingReconciliationRuns,
  subscribeToPendingReconciliationRunsChange,
  type PendingReconciliationRun,
} from '../../lib/reconciliationPendingRuns'
import {
  isSingleSidedOutput,
  normalizeDisplayText,
  reconciliationStageLabel,
  uncleanRunOutcome,
} from '../../lib/reconciliationDisplay'
import {
  buildReconciliationDiffRoute,
  buildReconciliationRunLiveRoute,
  buildReconciliationOutputRoute,
  type ReconciliationRunRouteContext,
} from '../../lib/reconciliationRoutes'
import { formatDateTime, formatSavedResultDateTime } from '../../lib/utils/date'
import { darpanSystemNamePair } from '../../lib/utils/darpanSystems'

const GENERATED_OUTPUT_FETCH_PAGE_SIZE = RUN_HISTORY_PAGE_SIZE
const OTHER_RESULTS_BATCH_SIZE = 5

const FAILED_RUN_STATUS_ID = 'AUT_STAT_FAILED'

/** DRP-158: the server sends dates as epoch numbers (Moqui WRITE_DATES_AS_TIMESTAMPS); a local marker keeps ISO text. */
type RunDate = string | number | null

interface FailedRunView {
  failedRunId: string
  // Backend run id when the server row exists; empty when the failure never got one, which leaves
  // the tile a plain article — same rule as RunningRunView.
  runResultId: string
  /** The run's own time as the server sent it (epoch ms or ISO text); null when it carries none. */
  failedAt: RunDate
  errorLine: string
}

interface RunningRunView {
  runningRunId: string
  // Backend run id when the server row exists; empty for local pending markers,
  // which have nothing to open yet so their tile stays a plain article.
  runResultId: string
  submittedAt: RunDate
  statusLabel: string
  currentStage: string
  progressPercent: number | null
}

const route = useRoute()
const permissionsStore = usePermissionsStore()
const draftStore = useReconciliationDraftStore()
const runResultsStore = useRunResultsStore()
const loading = ref(false)
const loadingMore = ref(false)
const loadError = ref<string | null>(null)
// S99-110: resolve the saved run, set its draft, open its editor (shared with Run Result and the Diff page).
const { opening: openingRunSettings, error: runSettingsError, openById: openSavedRunEditor } = useSavedRunEditor('Run History')
const editableRunName = ref('')
const persistedRunName = ref('')
const savingRunName = ref(false)
const generatedOutputs = ref<GeneratedOutput[]>([])
const pendingRuns = ref<PendingReconciliationRun[]>([])
const lastLoadedPageIndex = ref(-1)
// True after we prime from the run-results cache without making a server
// fetch. Cached data covers the last 2 days; the user still needs a way to
// reach older results, so we treat this as "more might exist server-side"
// until the first server fetch tells us otherwise.
const cachePrimedWithoutFetch = ref(false)
const visibleOtherOutputCount = ref(OTHER_RESULTS_BATCH_SIZE)
const pagination = ref<PaginationMeta>({
  pageIndex: 0,
  pageSize: GENERATED_OUTPUT_FETCH_PAGE_SIZE,
  totalCount: 0,
  pageCount: 1,
})
const canEditTenantSettings = computed(() => permissionsStore.canEditTenantSettings)
const canRunActiveTenantReconciliation = computed(() => permissionsStore.canRunActiveTenantReconciliation)

const savedRunId = computed(() =>
  typeof route.params.savedRunId === 'string' ? route.params.savedRunId.trim() : '',
)
const routeQuery = (key: string) => (typeof route.query[key] === 'string' ? route.query[key].trim() : '')
// DRP-178: Back from a result or a pasted link carries no name or systems; the saved run (Home's list, usually warm)
// names them, as on the result page.
const savedRunRow = ref<SavedRunSummary | null>(null)
watch(savedRunId, async (id) => {
  savedRunRow.value = null
  if (!id || (routeQuery('runName') && routeQuery('file1SystemLabel'))) return
  const row = await resolveSavedRunEditorTarget(id).catch(() => null)
  if (savedRunId.value === id) savedRunRow.value = row
}, { immediate: true })
const PLACEHOLDER_RUN_NAME = 'Selected Run'
const routeRunName = computed(() =>
  routeQuery('runName') || normalizeDisplayText(savedRunRow.value?.runName) || PLACEHOLDER_RUN_NAME)
const runName = computed(() => editableRunName.value || routeRunName.value)
const file1SystemLabel = computed(() => routeQuery('file1SystemLabel') ||
  (savedRunRow.value ? savedRunSystemLabel(savedRunRow.value, savedRunRow.value.defaultFile1SystemEnumId) : '') || 'System 1')
const file2SystemLabel = computed(() => routeQuery('file2SystemLabel') ||
  (savedRunRow.value ? savedRunSystemLabel(savedRunRow.value, savedRunRow.value.defaultFile2SystemEnumId) : '') || 'System 2')
// The placeholder is never handed on as the run's name: the next page then asks the saved run itself.
const reconciliationRunRouteContext = computed<ReconciliationRunRouteContext>(() => ({
  savedRunId: savedRunId.value,
  runName: runName.value === PLACEHOLDER_RUN_NAME ? '' : runName.value,
  file1SystemLabel: file1SystemLabel.value,
  file2SystemLabel: file2SystemLabel.value,
}))
const workflowRoute = computed(() =>
  buildReconciliationDiffRoute(reconciliationRunRouteContext.value),
)
const canOpenRunSettings = computed(() => canEditTenantSettings.value && Boolean(savedRunId.value))
const runningGeneratedOutputs = computed(() => generatedOutputs.value.filter(isRunningGeneratedOutput))
const completedGeneratedOutputs = computed(() => generatedOutputs.value.filter(isCompletedGeneratedOutput))
const failedGeneratedOutputs = computed(() => generatedOutputs.value.filter(isFailedGeneratedOutput))
// Spotlight only failures newer than the newest successful result: once a newer successful run
// exists, an old failure is history, not an alert. A failure that wrote its result (D2) is shown
// once, with a Failed badge, among the results; it is not a successful run, so it retires nothing.
const attentionFailedRuns = computed<FailedRunView[]>(() => {
  const newestSuccessfulMs = outputTimestampMs(completedGeneratedOutputs.value.find((output) => !uncleanOutcome(output)))
  return failedGeneratedOutputs.value
    .filter((output) => !isCompletedGeneratedOutput(output))
    .filter((output) => newestSuccessfulMs == null || (outputTimestampMs(output) ?? 0) > newestSuccessfulMs)
    .map(buildFailedRunView)
})
const runningRuns = computed<RunningRunView[]>(() => {
  const backendRunningRuns = runningGeneratedOutputs.value.map(buildBackendRunningRunView)
  if (backendRunningRuns.length > 0) return backendRunningRuns
  return pendingRuns.value.map(buildLocalRunningRunView)
})
const featuredOutput = computed(() => completedGeneratedOutputs.value[0] ?? null)
const otherGeneratedOutputs = computed(() => completedGeneratedOutputs.value.slice(1))
const visibleOtherGeneratedOutputs = computed(() => otherGeneratedOutputs.value.slice(0, visibleOtherOutputCount.value))
const showLoadingState = computed(() => loading.value && generatedOutputs.value.length === 0)
const hasMoreLoadedOtherOutputs = computed(() => otherGeneratedOutputs.value.length > visibleOtherOutputCount.value)
const hasMoreHistoryPages = computed(() => (
  cachePrimedWithoutFetch.value
  || lastLoadedPageIndex.value + 1 < pagination.value.pageCount
))
const hasMoreOtherOutputs = computed(() => hasMoreLoadedOtherOutputs.value || hasMoreHistoryPages.value)

const showHistorySection = computed(() =>
  showLoadingState.value ||
  Boolean(loadError.value) ||
  Boolean(runSettingsError.value) ||
  !featuredOutput.value ||
  otherGeneratedOutputs.value.length > 0 ||
  // Nothing loaded under Most Recent does not mean nothing exists: the fetch page holds
  // running, failed and completed rows together, so failures can consume it and leave the
  // completed list empty. Hiding the section then hides the way to page past them.
  hasMoreOtherOutputs.value
)

// These tiles count records per SYSTEM, so they name the system rather than the endpoint the run
// extracted: a run's stamped labels are endpoint descriptions ("Shopify Order Return References"),
// which read as noise above a difference count. Same-system runs keep the endpoint labels — see
// darpanSystemNamePair.
function uncleanOutcome(output: GeneratedOutput) {
  return uncleanRunOutcome(output.statusEnumId)
}

function sourceSystemNames(output: GeneratedOutput): { file1: string, file2: string } {
  return darpanSystemNamePair(
    output.file1Label || file1SystemLabel.value,
    output.file2Label || file2SystemLabel.value,
  )
}

// DAR-UI-157: the run's short address when the result names its run.
function buildResultRoute(output: GeneratedOutput) {
  return buildReconciliationOutputRoute(reconciliationRunRouteContext.value, output)
}

async function openRunSettings(): Promise<void> {
  if (!canOpenRunSettings.value) return
  await openSavedRunEditor(savedRunId.value)
}

function firstText(...values: unknown[]): string {
  return values.map(normalizeDisplayText).find(Boolean) ?? ''
}

/** The first date present, number or text, as sent. Never "now": a run with no date shows none (DRP-158). */
function firstDate(...values: unknown[]): RunDate {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) return value
    const text = normalizeDisplayText(value)
    if (text) return text
  }
  return null
}

function generatedOutputKey(output: GeneratedOutput): string {
  return firstText(output.fileName, output.reconciliationRunResultId) ||
    [normalizeDisplayText(output.savedRunId), normalizeDisplayText(output.statusEnumId), String(firstDate(output.createdDate) ?? '')]
      .filter(Boolean).join(':')
}

function isRunningGeneratedOutput(output: GeneratedOutput): boolean {
  return isActiveRunStatus(normalizeDisplayText(output.statusEnumId))
}

function isCompletedGeneratedOutput(output: GeneratedOutput): boolean {
  return !isRunningGeneratedOutput(output) && output.resultAvailable !== false && Boolean(normalizeDisplayText(output.fileName))
}

function isFailedGeneratedOutput(output: GeneratedOutput): boolean {
  return normalizeDisplayText(output.statusEnumId) === FAILED_RUN_STATUS_ID
}

function isResolvableGeneratedOutput(output: GeneratedOutput): boolean {
  // Local pending markers clear against every finished backend row: completed, failed, cancelled or
  // no-data. Resolving against only some outcomes left the others ghosting as Running.
  return !isRunningGeneratedOutput(output)
}

function outputTimestampMs(output: GeneratedOutput | undefined): number | null {
  const raw = output?.completedDate ?? output?.createdDate ?? output?.lastUpdatedDate
  if (raw == null || raw === '') return null
  const parsed = typeof raw === 'number' ? raw : new Date(raw).getTime()
  return Number.isFinite(parsed) ? parsed : null
}

function buildFailedRunView(output: GeneratedOutput): FailedRunView {
  const runResultId = normalizeDisplayText(output.reconciliationRunResultId)
  // The per-run status poll carries errorMessage; the list descriptor does not.
  const liveStatus = runResultId ? runResultsStore.getRunStatus(runResultId) : null
  const errorMessage = normalizeDisplayText(liveStatus?.errorMessage)
  const failingStage = normalizeDisplayText(liveStatus?.currentStage) || normalizeDisplayText(output.currentStage)
  const stageLabel = failingStage ? reconciliationStageLabel(failingStage, file1SystemLabel.value, file2SystemLabel.value) : ''
  return {
    failedRunId: runResultId || generatedOutputKey(output),
    runResultId,
    failedAt: firstDate(output.completedDate, output.createdDate, output.lastUpdatedDate),
    errorLine: errorMessage || (stageLabel ? `Failed during ${stageLabel}` : 'Run failed before any results were produced.'),
  }
}

function buildBackendRunningRunView(output: GeneratedOutput): RunningRunView {
  const submittedAt = firstDate(output.startedDate, output.createdDate, output.lastUpdatedDate)
  const statusLabel = normalizeDisplayText(output.statusLabel) || 'Running'
  // The per-run status poll is fresher than the list descriptor snapshot, so it wins.
  const runResultId = normalizeDisplayText(output.reconciliationRunResultId)
  const liveStatus = runResultId ? runResultsStore.getRunStatus(runResultId) : null
  const currentStage = normalizeDisplayText(liveStatus?.currentStage) || normalizeDisplayText(output.currentStage)
  const progressPercent = liveStatus?.progressPercent ?? output.progressPercent ?? null
  return {
    runningRunId: generatedOutputKey(output) || `${savedRunId.value}:${submittedAt ?? ''}`,
    runResultId,
    submittedAt,
    statusLabel,
    currentStage,
    progressPercent,
  }
}

function buildLocalRunningRunView(pendingRun: PendingReconciliationRun): RunningRunView {
  return {
    runningRunId: pendingRun.pendingRunId,
    runResultId: '',
    submittedAt: pendingRun.submittedAt,
    statusLabel: 'Running',
    currentStage: '',
    progressPercent: null,
  }
}

function buildLiveRunRoute(reconciliationRunResultId: string) {
  return buildReconciliationRunLiveRoute(reconciliationRunRouteContext.value, reconciliationRunResultId)
}

function runningProgressLine(view: RunningRunView): string {
  if (!view.currentStage) return 'Results will appear here when this reconciliation finishes.'
  const label = reconciliationStageLabel(view.currentStage, file1SystemLabel.value, file2SystemLabel.value)
  return view.progressPercent != null ? `${label} · ${view.progressPercent}%` : label
}

function refreshPendingRuns(): void {
  pendingRuns.value = listPendingReconciliationRuns(savedRunId.value)
}

function resetHistoryState(): void {
  loadError.value = null
  runSettingsError.value = null
  editableRunName.value = routeRunName.value
  persistedRunName.value = routeRunName.value
  savingRunName.value = false
  generatedOutputs.value = []
  pendingRuns.value = []
  loadingMore.value = false
  lastLoadedPageIndex.value = -1
  cachePrimedWithoutFetch.value = false
  visibleOtherOutputCount.value = OTHER_RESULTS_BATCH_SIZE
  pagination.value = {
    pageIndex: 0,
    pageSize: GENERATED_OUTPUT_FETCH_PAGE_SIZE,
    totalCount: 0,
    pageCount: 1,
  }
}

async function saveRunName(nextRunName: string): Promise<void> {
  const normalizedRunName = nextRunName.trim()
  const previousRunName = persistedRunName.value || routeRunName.value
  if (!canEditTenantSettings.value) {
    editableRunName.value = previousRunName
    return
  }
  if (!savedRunId.value) return
  if (!normalizedRunName) {
    editableRunName.value = previousRunName
    return
  }
  if (normalizedRunName === previousRunName || savingRunName.value) return

  savingRunName.value = true
  loadError.value = null

  try {
    const response = await reconciliationFacade.saveSavedRunName({
      savedRunId: savedRunId.value,
      runName: normalizedRunName,
    })
    const savedRunName = response.savedRun?.runName || normalizedRunName
    editableRunName.value = savedRunName
    persistedRunName.value = savedRunName
  } catch (error) {
    editableRunName.value = previousRunName
    loadError.value = error instanceof ApiCallError ? error.message : 'The run name did not stick. Not saved.'
  } finally {
    savingRunName.value = false
  }
}

function appendGeneratedOutputs(nextOutputs: GeneratedOutput[]): void {
  const existingOutputKeys = new Set(generatedOutputs.value.map(generatedOutputKey))
  const dedupedOutputs = nextOutputs.filter((output) => {
    const outputKey = generatedOutputKey(output)
    if (!outputKey || existingOutputKeys.has(outputKey)) return false
    existingOutputKeys.add(outputKey)
    return true
  })
  generatedOutputs.value = [...generatedOutputs.value, ...dedupedOutputs]
}

const pageAbortController = new AbortController()
let historyController: AbortController | null = null

onBeforeUnmount(() => {
  pageAbortController.abort()
  historyController?.abort()
})

async function loadGeneratedOutputs(targetPageIndex = 0, append = false): Promise<void> {
  const requestedSavedRunId = savedRunId.value

  if (!requestedSavedRunId) {
    resetHistoryState()
    loadError.value = 'Run history is unavailable without a selected reconciliation run.'
    return
  }

  if (!append) {
    historyController?.abort()
    historyController = new AbortController()
  }
  const signal = historyController?.signal

  if (append) loadingMore.value = true
  else {
    loading.value = true
    loadError.value = null
  }

  const page = runHistoryPage(requestedSavedRunId, targetPageIndex)
  const fetchOutputs = () => page.fetch(signal)
  const showOutputs = (response: Awaited<ReturnType<typeof fetchOutputs>>) => {
    if (savedRunId.value !== requestedSavedRunId) return
    const nextOutputs = response.generatedOutputs ?? []
    if (append) appendGeneratedOutputs(nextOutputs)
    else generatedOutputs.value = nextOutputs
    pagination.value = response.pagination ?? pagination.value
    lastLoadedPageIndex.value = targetPageIndex
    cachePrimedWithoutFetch.value = false
    if (!append) loading.value = false
  }

  try {
    // DAR-UI-051: only the first page is drawn from the last visit, for runs the 2-day store does not hold.
    // Pruning markers and seeding the store wait for the server's answer: a cached page is display only.
    const response = append
      ? await fetchOutputs().then((fresh) => { showOutputs(fresh); return fresh })
      : await cachedRead(
        page.key,
        fetchOutputs,
        showOutputs,
      )

    if (savedRunId.value !== requestedSavedRunId) return

    const nextOutputs = response.generatedOutputs ?? []
    // The server is the truth for running runs: no RUNNING row means an old-enough local
    // marker belongs to a run that died server-side — drop it instead of ghosting a tile.
    if (!generatedOutputs.value.some(isRunningGeneratedOutput)) {
      pruneAbandonedPendingReconciliationRuns(requestedSavedRunId)
    }
    pendingRuns.value = resolveCompletedPendingReconciliationRuns(
      requestedSavedRunId,
      generatedOutputs.value.filter(isResolvableGeneratedOutput),
    )

    // Seed the global run-results cache from this fetch so navigating away
    // and back doesn't need to re-fetch.
    if (nextOutputs.length > 0) runResultsStore.upsertOutputs(nextOutputs)
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') return
    if (savedRunId.value !== requestedSavedRunId) return

    if (!append) generatedOutputs.value = []
    loadError.value = error instanceof ApiCallError ? error.message : 'The saved results are playing hide and seek. They are winning.'
  } finally {
    if (savedRunId.value === requestedSavedRunId) {
      if (append) loadingMore.value = false
      else loading.value = false
    }
  }
}

async function loadMoreOutputs(): Promise<void> {
  if (hasMoreLoadedOtherOutputs.value) {
    visibleOtherOutputCount.value += OTHER_RESULTS_BATCH_SIZE
    return
  }

  if (!hasMoreHistoryPages.value || loadingMore.value) return

  await loadGeneratedOutputs(lastLoadedPageIndex.value + 1, true)
  visibleOtherOutputCount.value += OTHER_RESULTS_BATCH_SIZE
}

function primeFromCache(targetSavedRunId: string): boolean {
  if (!targetSavedRunId) return false
  const cached = runResultsStore.getOutputsForSavedRun(targetSavedRunId)
  if (cached.length === 0) return false

  generatedOutputs.value = cached
  pendingRuns.value = resolveCompletedPendingReconciliationRuns(
    targetSavedRunId,
    cached.filter(isResolvableGeneratedOutput),
  )
  cachePrimedWithoutFetch.value = true
  return true
}

// The saved run can answer after the title was first set: it replaces the placeholder, never a name being typed.
watch(savedRunRow, () => {
  if (persistedRunName.value === PLACEHOLDER_RUN_NAME && editableRunName.value === persistedRunName.value) {
    editableRunName.value = routeRunName.value
    persistedRunName.value = routeRunName.value
  }
})

watch(savedRunId, (nextSavedRunId) => {
  resetHistoryState()
  refreshPendingRuns()

  // Recent results (<= 2 days) are kept warm in the run-results cache —
  // hydrated at login, refreshed on tenant switch, and updated locally
  // when runs complete in this session. If the cache has anything for
  // this saved run, render it directly and do NOT make an on-demand DB
  // call. The user can still reach older results (> 2 days) via the
  // "More..." button, which falls through to loadGeneratedOutputs().
  const primed = primeFromCache(nextSavedRunId)
  if (!primed) void loadGeneratedOutputs()
}, { immediate: true })

// Self-review #11: the background auto-refresh updates the run-results cache; re-render this page's
// list from that cache when it changes so a newly-raised result surfaces without a manual reload —
// but only while the page is still showing cached data (don't clobber a user who loaded older
// results via "More...", which sets cachePrimedWithoutFetch=false). No fetch, so no loading flicker.
watch(() => runResultsStore.recentOutputs, () => {
  if (!savedRunId.value) return
  const cached = runResultsStore.getOutputsForSavedRun(savedRunId.value)

  if (!cachePrimedWithoutFetch.value) {
    // Direct-fetch mode (initial load with a cold cache, or the user paged into older results):
    // never clobber the loaded list, but DO surface outputs that appeared after load — a run
    // completing in the background upserts its finished row into the cache via the status-poll
    // refresh, and it must show here without a manual reload. A fresh row also replaces any
    // stale in-progress row for the same run.
    const knownKeys = new Set(generatedOutputs.value.map(generatedOutputKey))
    const freshOutputs = cached.filter((output) => {
      const outputKey = generatedOutputKey(output)
      return outputKey && !knownKeys.has(outputKey)
    })
    if (freshOutputs.length === 0) return
    const freshRunResultIds = new Set(
      freshOutputs.map((output) => normalizeDisplayText(output.reconciliationRunResultId)).filter(Boolean),
    )
    // Merge then SORT — never blind-prepend. "Unseen" is not "newer": the store's global hydration
    // can land after the scoped fetch carrying OLDER rows (beyond page 1), and prepending those
    // put a superseded run in the Most Recent tile (live bug, 2026-07-31).
    generatedOutputs.value = [
      ...freshOutputs,
      ...generatedOutputs.value.filter((output) => {
        const runResultId = normalizeDisplayText(output.reconciliationRunResultId)
        return !runResultId || !freshRunResultIds.has(runResultId)
      }),
    ].sort((left, right) => (outputTimestampMs(right) ?? 0) - (outputTimestampMs(left) ?? 0))
    // The merge above retires the backend RUNNING row, but runningRuns falls back to the LOCAL
    // pending markers whenever no backend running row is left — so without re-resolving them the
    // tile merely switches from backend-backed to marker-backed and never clears, and the run
    // appears stuck in "In Progress" until a manual refresh (live bug, 2026-07-31). Both fetch
    // paths already resolve here; this is the third path that changes the list and must too.
    // Kept inside the freshOutputs guard so an unchanged tick writes nothing to storage.
    pendingRuns.value = resolveCompletedPendingReconciliationRuns(
      savedRunId.value,
      generatedOutputs.value.filter(isResolvableGeneratedOutput),
    )
    return
  }

  // Self-review-2: the background poll rebuilds recentOutputs (new array ref) every tick. Re-prime
  // only when the cached slice for this saved run actually changed, so a no-op tick does not trigger
  // primeFromCache's pending-runs storage write + listener fan-out.
  const unchanged = cached.length === generatedOutputs.value.length &&
    cached.every((output, index) => output.fileName === generatedOutputs.value[index]?.fileName)
  if (unchanged) return
  primeFromCache(savedRunId.value)
})

// Live per-run status polls for the "In Progress" tiles. The store poll stops itself
// on terminal status; this page only stops the ones it started when it unmounts.
const polledRunResultIds = new Set<string>()

watch([runningGeneratedOutputs, failedGeneratedOutputs], ([runningOutputs, failedOutputs]) => {
  // Failed rows get the same poll: the store fetches once (errorMessage for the tile) and the
  // poll stops itself on the terminal status.
  for (const output of [...runningOutputs, ...failedOutputs]) {
    const runResultId = normalizeDisplayText(output.reconciliationRunResultId)
    if (!runResultId || polledRunResultIds.has(runResultId)) continue
    polledRunResultIds.add(runResultId)
    void runResultsStore.startRunStatusPoll(runResultId)
  }
}, { immediate: true })

let unsubscribePendingRunsListener: (() => void) | null = null

onMounted(() => {
  unsubscribePendingRunsListener = subscribeToPendingReconciliationRunsChange(refreshPendingRuns)
  // Audit 2026-06-11 #11: keep recent run results fresh while this page is open so a sync failure
  // raised in the background surfaces without a manual reload. Paused automatically when hidden.
  runResultsStore.startAutoRefresh()
})

onUnmounted(() => {
  unsubscribePendingRunsListener?.()
  unsubscribePendingRunsListener = null
  runResultsStore.stopAutoRefresh()
  for (const runResultId of polledRunResultIds) runResultsStore.stopRunStatusPoll(runResultId)
  polledRunResultIds.clear()
})
</script>

<style scoped>
.run-history-hero {
  display: grid;
  gap: var(--space-2);
}

.run-history-hero h1 {
  margin: 0;
}

</style>
