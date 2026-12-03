<template>
  <StaticPageFrame>
    <template #hero>
      <h1>{{ heroTitle }}</h1>
    </template>

    <LoadingState v-if="loading" noun="automation" />
    <InlineValidation v-else-if="error" tone="error" :message="error" />

    <template v-else-if="automation">
      <InlineValidation v-if="actionError" tone="error" :message="actionError" />
      <p
        v-if="runNowInFlight"
        class="section-note"
        data-testid="automation-run-now-status"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        Starting run...
      </p>

      <StaticPageSection>
        <template #header>
          <div class="static-page-section-header-row">
            <h2 class="static-page-section-heading">Setup</h2>
            <AppActionLink
              :to="editRoute"
              :disabled="!canEditAutomation"
              needs="edit"
              class="app-icon-action static-page-section-edit-action"
              data-testid="automation-edit-action"
              aria-label="Edit automation"
              @click="setAutomationOrigin"
            >
              <AppIcon name="edit" />
            </AppActionLink>
          </div>
        </template>

        <div class="automation-dashboard-setup" data-testid="automation-setup-summary">
          <div class="automation-dashboard-setup-head">
            <div class="automation-dashboard-heading-block">
              <span class="micro-label">Based On</span>
              <RouterLink
                v-if="savedRunRoute"
                :to="savedRunRoute"
                class="automation-dashboard-run-link"
                data-testid="automation-saved-run-link"
                @click="setAutomationOrigin"
              >
                {{ savedRunLabel }}
              </RouterLink>
              <span v-else class="automation-dashboard-run-link">{{ savedRunLabel }}</span>
            </div>
            <AppToggleSwitch
              :model-value="isAutomationActive"
              :label="activeToggleLabel"
              :disabled="!canToggleActive || actionInFlight"
              :busy="activeToggleInFlight"
              test-id="automation-active-toggle"
              @update:model-value="setAutomationActive"
            />
          </div>

          <dl class="automation-dashboard-detail-grid" :class="{ 'automation-dashboard-detail-grid--run-email': automation.runEmail }">
            <div class="automation-dashboard-detail-item">
              <dt class="micro-label">Automation ID</dt>
              <dd>{{ automation.automationId }}</dd>
            </div>
            <div class="automation-dashboard-detail-item">
              <!-- Schedule and Window get confused for each other constantly: one is
                   when the run happens, the other is which records it reaches. -->
              <dt class="micro-label" v-explain="'automationSchedule'">Schedule</dt>
              <dd>
                {{ scheduleLabel }}
                <!-- DAR-BE-199: an audit's check runs when the audit runs; its schedule is set there. -->
                <RouterLink
                  v-if="automation.audit"
                  :to="`/audits/${automation.audit.code}/settings`"
                  class="automation-dashboard-audit-link"
                  data-testid="automation-audit-schedule"
                >
                  Set by audit {{ automation.audit.name }}
                </RouterLink>
              </dd>
            </div>
            <div class="automation-dashboard-detail-item">
              <dt class="micro-label" v-explain="'automationWindow'">Window</dt>
              <dd>{{ windowLabel }}</dd>
            </div>
            <!-- The zone code used to be printed after every timestamp. It is asked for
                 instead: rest on the time and the mascot names the zone it is in. -->
            <div class="automation-dashboard-detail-item automation-dashboard-detail-item--date">
              <dt class="micro-label">Previous Run</dt>
              <dd
                data-testid="automation-previous-run"
                v-explain="{ term: 'timestamp', detail: describeTimeZone(previousRunTime) }"
              >
                {{ formatTenantDateTime(previousRunTime) }}
              </dd>
            </div>
            <div class="automation-dashboard-detail-item automation-dashboard-detail-item--date">
              <dt class="micro-label">Next Run</dt>
              <dd
                data-testid="automation-next-run"
                v-explain="{ term: 'timestamp', detail: describeTimeZone(nextRunTime) }"
              >
                {{ formatTenantDateTime(nextRunTime) }}
                <span v-if="nextRunMovedFor" class="automation-dashboard-detail-sub" data-testid="automation-next-run-sub">moved for {{ nextRunMovedFor }}</span>
              </dd>
            </div>
            <!-- DAR-BE-451. Who each finished run is emailed to. The cell is the button (a fact that opens its own popup);
                 only a tenant admin may change it, anyone else sees it disabled (DAR-UI-173). An audit's automation is
                 emailed by its audit, once per audit run (Aditi 2026-12-03), so it links there, as its schedule does. -->
            <div v-if="automation.runEmail" class="automation-dashboard-detail-item">
              <dt class="micro-label" v-explain="'automationRunEmail'">Run email</dt>
              <dd>
                <RouterLink
                  v-if="automation.audit"
                  :to="`/audits/${automation.audit.code}/settings`"
                  class="automation-dashboard-audit-link"
                  data-testid="automation-audit-run-email"
                >
                  Set by audit {{ automation.audit.name }}
                </RouterLink>
                <button
                  v-else
                  type="button"
                  class="automation-dashboard-run-email"
                  data-testid="automation-run-email"
                  data-needs="tenant-admin"
                  :aria-label="`Run email: ${runEmailLabel}`"
                  :disabled="!canEditRunEmail || actionInFlight"
                  @click="openRunEmail"
                >
                  {{ runEmailFirst }}<span v-if="runEmailMore" class="automation-dashboard-run-email-more">{{ runEmailMore }}</span>
                </button>
              </dd>
            </div>
          </dl>
        </div>
      </StaticPageSection>

      <StaticPageSection title="Previous Runs">
        <EmptyState v-if="sortedExecutions.length === 0" title="No previous runs" />

        <template v-else>
          <AppListPager
            v-model:page-index="executionPageIndex"
            :page-count="executionPageCount"
            aria-label="Previous runs pages"
            previous-test-id="automation-executions-page-previous"
            next-test-id="automation-executions-page-next"
          />

          <AppTableFrame
            :columns="columns"
            :rows="tableRows"
            row-key="automationExecutionId"
            row-test-id="automation-execution-row"
            :row-action-label="executionRowActionLabel"
            @row-action="openExecutionResult"
          >
            <template #cell-status="{ row }">
              <StatusBadge :label="executionRow(row).statusLabel || executionRow(row).statusEnumId || 'Unknown'" :tone="runStatusTone(executionRow(row).statusEnumId)" />
            </template>

            <template #cell-scheduled="{ row }">
              <span class="automation-dashboard-date-text">{{ formatTenantDateTime(executionRow(row).scheduledDate) }}</span>
            </template>

            <template #cell-completed="{ row }">
              <span class="automation-dashboard-date-text">{{ formatTenantDateTime(executionRow(row).completedDate || executionRow(row).startedDate) }}</span>
            </template>

            <template #cell-counts="{ row }">
              <span>{{ executionRow(row).differenceCount ?? '-' }}</span>
            </template>
          </AppTableFrame>
        </template>
      </StaticPageSection>
    </template>

    <StaticPageSection v-else>
      <EmptyState title="Automation unavailable" />
    </StaticPageSection>

    <template v-if="automation" #actions>
      <div class="action-row settings-dashboard-footer-row">
        <RouterLink
          to="/reconciliation/automations"
          class="app-icon-action app-icon-action--large settings-dashboard-footer-action"
          data-testid="back-automations"
          aria-label="Back to Automations"
        >
          <AppIcon name="back" />
        </RouterLink>

        <button
          type="button"
          class="app-icon-action app-icon-action--large settings-dashboard-footer-action"
          data-testid="automation-run-now-action"
          data-needs="run"
          aria-label="Run automation now"
          :disabled="!canRunAutomation || actionInFlight"
          @click="runNow"
        >
          <AppIcon name="play" />
        </button>

        <!-- DAR-BE-061. The trash can is back, and it ARCHIVES. Nothing is deleted: the
             automation leaves the list and stops firing, which is what pressing a bin should
             feel like, but its execution history survives and Show archived brings it back.

             Not the same switch as the toggle above. That one is PAUSE — it keeps the automation
             on the list, visibly stopped, because pausing is something you undo on Monday. -->
        <button
          type="button"
          class="app-icon-action app-icon-action--large app-icon-action--danger settings-dashboard-footer-action"
          data-testid="automation-delete-action"
          data-needs="edit"
          aria-label="Delete automation"
          :disabled="!canArchiveAutomation || actionInFlight"
          @click="archiveAutomation"
        >
          <AppIcon name="trash" />
        </button>
      </div>
    </template>
  </StaticPageFrame>

  <!-- DAR-BE-451. The run email's recipients, on AppDialog (DAR-UI-166) like the audit's run email popup. -->
  <AppDialog v-if="runEmailOpen && automation?.runEmail" labelledby="automation-run-email-title" @close="closeRunEmail">
    <section class="popup-workflow-modal workflow-panel">
      <header class="workflow-panel-header">
        <h2 id="automation-run-email-title">Run email</h2>
      </header>
      <div class="workflow-step-wrapper">
        <WorkflowStepForm
          class="workflow-form--popup-compact workflow-form--edit-single-page workflow-form--dense-popup"
          primary-action-variant="save"
          :show-enter-hint="false"
          show-cancel-action
          :cancel-disabled="runEmailSaving"
          question="Who gets each run?"
          primary-label="Save"
          primary-test-id="automation-run-email-save"
          :submit-disabled="runEmailSaving"
          cancel-test-id="automation-run-email-cancel"
          @cancel="closeRunEmail"
          @submit="saveRunEmail"
        >
          <InlineValidation v-if="runEmailError" tone="error" :message="runEmailError" data-testid="automation-run-email-error" />
          <label class="wizard-input-shell">
            <span v-explain="'automationRunEmailTo'" class="workflow-context-label">Send to</span>
            <WorkflowChipTextInput
              ref="runEmailInput"
              v-model="runEmailDraft"
              placeholder="name@company.com"
              :accept="isEmailAddress"
              :disabled="runEmailSaving"
              @reject="runEmailAddressError = `${$event} is not an email address.`"
              @update:pending="runEmailAddressError = null"
            />
          </label>
          <InlineValidation
            v-if="runEmailAddressError"
            tone="error"
            :message="runEmailAddressError"
            data-testid="automation-run-email-address-error"
          />
        </WorkflowStepForm>
      </div>
    </section>
  </AppDialog>
</template>

<script setup lang="ts">
import { delay } from '../../lib/runRegistration'
import AppIcon from '../../components/ui/AppIcon.vue'
import AppActionLink from '../../components/ui/AppActionLink.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import AppListPager from '../../components/ui/AppListPager.vue'
import AppTableFrame from '../../components/ui/AppTableFrame.vue'
// Imported rather than relying on the global registration in main.ts, so this page's
// own tests mount without a "failed to resolve directive" warning.
import { vExplain } from '../../directives/vExplain'
import EmptyState from '../../components/ui/EmptyState.vue'
import InlineValidation from '../../components/ui/InlineValidation.vue'
import LoadingState from '../../components/ui/LoadingState.vue'
import StaticPageFrame from '../../components/ui/StaticPageFrame.vue'
import StaticPageSection from '../../components/ui/StaticPageSection.vue'
import AppToggleSwitch from '../../components/ui/AppToggleSwitch.vue'
import AppDialog from '../../components/ui/AppDialog.vue'
import WorkflowChipTextInput from '../../components/workflow/WorkflowChipTextInput.vue'
import WorkflowStepForm from '../../components/workflow/WorkflowStepForm.vue'
import { isEmailAddress } from '../../lib/utils/strings'
import StatusBadge from '../../components/ui/StatusBadge.vue'
import { ApiCallError } from '../../lib/api/client'
import { reconciliationFacade } from '../../lib/api/facade'
import { cachedRead } from '../../lib/api/readCache'
import { automationDashboard } from '../../lib/api/queries'
import type { AutomationExecutionSummary, AutomationRecord } from '../../lib/api/types'
import { useAuthStore } from '../../stores/auth'
import { usePermissionsStore } from '../../stores/permissions'
import {
  AUTOMATION_WINDOW_CUSTOM,
  AUTOMATION_WINDOW_LAST_DAYS,
  AUTOMATION_WINDOW_LAST_MONTHS,
  AUTOMATION_WINDOW_LAST_WEEKS,
  AUTOMATION_WINDOW_PREVIOUS_DAY,
  AUTOMATION_WINDOW_PREVIOUS_MONTH,
  AUTOMATION_WINDOW_PREVIOUS_WEEK,
} from '../../lib/reconciliationAutomationDraft'
import {
  buildReconciliationRunLiveRoute,
  buildReconciliationOutputRoute,
  buildReconciliationRunStartingRoute,
  type ReconciliationRunRouteContext,
} from '../../lib/reconciliationRoutes'
import { useListPagination } from '../../lib/listPagination'
import { fileNameFromPath, humanizeToken, normalizeDisplayText, runStatusTone } from '../../lib/reconciliationDisplay'
import { buildRuleSetDraft, buildSavedRunEditorRoute } from '../../lib/savedRunEditorRoute'
import { requestWorkflowHint } from '../../lib/uiEvents'
// describeTimeZone: the zone sentence for one timestamp, handed to the mascot rather than printed.
import { describeTimeZone, formatDateTime, getDefaultDisplayTimeZone } from '../../lib/utils/date'
import { peakHoursUntilNotice } from '../../lib/peakPeriodWords'
import { useReconciliationDraftStore } from '../../stores/reconciliationDraft'
import { isActiveRunStatus } from '../../stores/runResults'
import { newPendingRunId, useRunSubmissionsStore } from '../../stores/runSubmissions'

const columns = [
  { key: 'status', label: 'Status', colStyle: { width: '16%' }, explain: 'runStatus' },
  { key: 'scheduled', label: 'Scheduled', colStyle: { width: '34%' }, explain: 'scheduledDate' },
  { key: 'completed', label: 'Completed', colStyle: { width: '34%' }, explain: 'completedDate' },
  // "Differences" is the number operators most often read as a count of bad records. It is
  // not: reconcile#RuleSetCompareScope sums records missing on either side, one row per rule a
  // matched pair failed, and duplicate ids — so one record failing two rules counts twice.
  { key: 'counts', label: 'Differences', colStyle: { width: '16%' }, explain: 'differenceCount' },
]

type AutomationExecutionTableRow = Record<string, unknown> & {
  execution: AutomationExecutionSummary
}

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const runSubmissions = useRunSubmissionsStore()
const permissionsStore = usePermissionsStore()
const draftStore = useReconciliationDraftStore()
const automation = ref<AutomationRecord | null>(null)
const executions = ref<AutomationExecutionSummary[]>([])
const loading = ref(false)
const actionInFlight = ref(false)
// Separate from actionInFlight, which also covers the active toggle: the "Starting run..."
// status line must not appear while a delete is in flight.
const runNowInFlight = ref(false)
// Separate from actionInFlight so the switch can report aria-busy for its own change only,
// while still being disabled by any other action in flight.
const activeToggleInFlight = ref(false)
const canArchiveAutomation = computed(() => canEditTenantSettings.value && automation.value?.permissions?.canDelete === true)
const error = ref<string | null>(null)
const actionError = ref<string | null>(null)
const weekdayLabels: Record<string, string> = {
  MON: 'Monday',
  TUE: 'Tuesday',
  WED: 'Wednesday',
  THU: 'Thursday',
  FRI: 'Friday',
  SAT: 'Saturday',
  SUN: 'Sunday',
}

const automationId = computed(() => (typeof route.params.automationId === 'string' ? route.params.automationId.trim() : ''))
const heroTitle = computed(() => automation.value?.automationName || 'Automation')
const canEditTenantSettings = computed(() => permissionsStore.canEditTenantSettings)
const canRunActiveTenantReconciliation = computed(() => permissionsStore.canRunActiveTenantReconciliation)
const canEditAutomation = computed(() => canEditTenantSettings.value && automation.value?.permissions?.canEdit !== false)
const canRunAutomation = computed(() => canRunActiveTenantReconciliation.value && automation.value?.permissions?.canRunNow !== false)
const isAutomationActive = computed(() => automation.value?.active !== false)
// The switch carries no visible text, so its accessible name is the only place the state is
// spelled out -- it has to name the state, not just the control.
const activeToggleLabel = computed(() => (isAutomationActive.value ? 'Automation is running' : 'Automation is paused'))
// The backend decides per row which direction is permitted; the tenant-level gate is the floor.
const canToggleActive = computed(() => {
  const row = automation.value
  if (!row || !canEditTenantSettings.value) return false
  return isAutomationActive.value ? row.permissions?.canPause !== false : row.permissions?.canResume !== false
})
// DAR-BE-451. The run email: who gets each finished run, set by a tenant admin only (the backend says, as canEdit).
const canEditRunEmail = computed(() => automation.value?.runEmail?.canEdit === true)
const runEmailFirst = computed(() => automation.value?.runEmail?.to[0] ?? 'Off')
// Kept whole when the cell wraps: "+ 2 more" never breaks across lines.
const runEmailMore = computed(() => {
  const count = automation.value?.runEmail?.to.length ?? 0
  return count > 1 ? ` + ${count - 1} more` : ''
})
const runEmailLabel = computed(() => `${runEmailFirst.value}${runEmailMore.value}`)
const runEmailOpen = ref(false)
const runEmailDraft = ref<string[]>([])
const runEmailSaving = ref(false)
const runEmailError = ref<string | null>(null)
const runEmailAddressError = ref<string | null>(null)
const runEmailInput = ref<InstanceType<typeof WorkflowChipTextInput> | null>(null)
const savedRunLabel = computed(() => automation.value?.savedRunName || automation.value?.savedRunId || 'Selected run')
const scheduleLabel = computed(() => scheduleDisplayLabel(automation.value))
const windowLabel = computed(() => {
  const row = automation.value
  if (!row) return '-'
  if (row.customWindowStartDate || row.customWindowEndDate) {
    return `${formatTenantDateTime(row.customWindowStartDate, 'Start')} - ${formatTenantDateTime(row.customWindowEndDate, 'End')}`
  }
  return windowDisplayLabel(row)
})
const previousRunTime = computed(() => (
  automation.value?.lastExecution?.scheduledDate ||
  automation.value?.lastExecution?.completedDate ||
  automation.value?.lastExecution?.startedDate ||
  automation.value?.lastScheduledFireTime
))
// A paused automation has no next run — the scheduler skips it. nextScheduledFireTime is derived
// from the schedule expression alone, so the backend keeps reporting the next matching instant
// while paused; printing it verbatim promises a run that will not happen, directly under a chip
// that says Paused. Falls back to the same "-" Previous Run shows when there is nothing to state.
// DAR-BE-328: the start the scheduler will really use (a peak-period move or hold), the stored fire when none applies.
const nextRunTime = computed(() => (
  automation.value?.active === false ? undefined : automation.value?.effectiveNextStart ?? automation.value?.nextScheduledFireTime
))
const nextRunMovedFor = computed(() => {
  const row = automation.value
  if (!row || row.active === false || !row.peakPeriodName || row.effectiveNextStart == null || row.nextScheduledFireTime == null) return ''
  return new Date(row.effectiveNextStart).getTime() === new Date(row.nextScheduledFireTime).getTime() ? '' : row.peakPeriodName
})
const savedRunRoute = computed<RouteLocationRaw | null>(() => {
  if (automation.value?.savedRun) return buildSavedRunEditorRoute(automation.value.savedRun)

  const savedRunId = automation.value?.reconciliationMappingId || automation.value?.ruleSetId || automation.value?.savedRunId
  if (!savedRunId) return null
  return {
    name: 'settings-runs-edit',
    params: { reconciliationMappingId: savedRunId },
  }
})
const reconciliationRunRouteContext = computed<ReconciliationRunRouteContext | null>(() => {
  const row = automation.value
  const savedRunId = normalizeDisplayText(row?.savedRun?.savedRunId || row?.savedRunId || row?.reconciliationMappingId || row?.ruleSetId)
  if (!row || !savedRunId) return null

  return {
    savedRunId,
    runName: normalizeDisplayText(row.savedRun?.runName || row.savedRunName || row.automationName) || 'Selected Run',
    file1SystemLabel: automationSystemLabel('FILE_1', 'System 1'),
    file2SystemLabel: automationSystemLabel('FILE_2', 'System 2'),
  }
})
const editRoute = computed<RouteLocationRaw>(() => ({
  name: 'reconciliation-automation-edit',
  params: { automationId: automationId.value },
}))
const sortedExecutions = computed(() => [...executions.value].sort((left, right) => executionTime(right) - executionTime(left)))
const hasActiveExecution = computed(() => executions.value.some((execution) => isActiveRunStatus(execution.statusEnumId)))
const {
  pageIndex: executionPageIndex,
  pageCount: executionPageCount,
  pagedItems: pagedExecutions,
  resetPage: resetExecutionsPage,
} = useListPagination(sortedExecutions)
const tableRows = computed<AutomationExecutionTableRow[]>(() =>
  pagedExecutions.value.map((execution) => ({
    ...execution,
    execution,
  })),
)

function setAutomationOrigin(): void {
  draftStore.setWorkflowOrigin(heroTitle.value, route.fullPath || `/reconciliation/automations/${automationId.value}`)
  const savedRun = automation.value?.savedRun
  if (savedRun && savedRun.runType === 'ruleset') {
    const draft = buildRuleSetDraft(savedRun)
    if (draft) draftStore.setRuleSetDraft(draft, 'ruleset-manager')
  }
}

function executionRow(row: Record<string, unknown>): AutomationExecutionSummary {
  return (row as AutomationExecutionTableRow).execution
}

function formatTenantDateTime(value: unknown, fallback = '-'): string {
  return formatDateTime(value, { fallback })
}

function automationSystemLabel(fileSide: string, fallback: string): string {
  const savedRunOption = automation.value?.savedRun?.systemOptions?.find((option) => option.fileSide === fileSide)
  if (savedRunOption) return savedRunOption.label || savedRunOption.description || savedRunOption.enumCode || savedRunOption.enumId || fallback

  const source = automation.value?.sources?.find((option) => option.fileSide === fileSide)
  return source?.systemLabel || source?.systemEnumId || fallback
}

// What time is `utcMs` in `zone`, expressed as if it were UTC? Differencing that against the real
// instant yields the zone's offset at that moment, which is the only DST-correct way to do this
// with Intl alone.
function zoneOffsetMs(utcMs: number, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(utcMs))
  const at = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? '0')
  // hour comes back as 24 rather than 0 for midnight under hour12:false in some engines.
  const asUtc = Date.UTC(at('year'), at('month') - 1, at('day'), at('hour') % 24, at('minute'), at('second'))
  return asUtc - utcMs
}

// The cron fires at a wall-clock time in the AUTOMATION's zone, but PREVIOUS/NEXT RUN and every
// execution row on this page render in the VIEWER's zone. Left unconverted the card read
// "Daily at 6:00 AM" directly above a table where each run said 1:00 PM, with nothing reconciling
// the two. Convert so the schedule agrees with Next Run. A concrete reference date is required
// because the offset between two zones is not constant — it moves with each zone's DST.
function cronTimeInViewerZone(hour: number, minute: number, sourceZone: string): { hour: number, minute: number } {
  const viewerZone = getDefaultDisplayTimeZone()
  if (!viewerZone || !sourceZone || viewerZone === sourceZone) return { hour, minute }
  try {
    const today = new Date()
    const naive = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), hour, minute)
    // Resolve the offset at the naive guess, then again at the corrected instant — a second pass
    // settles the case where the guess landed on the far side of a DST transition.
    let instant = naive - zoneOffsetMs(naive, sourceZone)
    instant = naive - zoneOffsetMs(instant, sourceZone)
    const shifted = instant + zoneOffsetMs(instant, viewerZone)
    const asDate = new Date(shifted)
    return { hour: asDate.getUTCHours(), minute: asDate.getUTCMinutes() }
  } catch {
    return { hour, minute }
  }
}

function scheduleDisplayLabel(row: AutomationRecord | null): string {
  if (!row) return '-'
  const zone = row.timezone?.trim() || 'UTC'
  const parsedExpression = scheduleLabelFromCron(row.scheduleExpr, zone)
  if (parsedExpression) return parsedExpression

  const summary = row.scheduleSummary?.trim()
  const summaryExpression = summary?.match(/^Cron:\s*(.+)$/i)?.[1]
  const parsedSummaryExpression = scheduleLabelFromCron(summaryExpression, zone)
  if (parsedSummaryExpression) return parsedSummaryExpression
  if (summary && !summary.match(/^Cron:/i)) return summary

  return row.scheduleExpr ? 'Custom schedule' : '-'
}

// Matches the AM/PM convention every other timestamp on the page uses (formatDateTime), and
// carries the zone code for the same reason formatDateTime now does: this hour has already been
// converted into the VIEWER's zone by cronTimeInViewerZone, so it is the viewer's zone that is
// named. Naming the automation's own zone here would label a converted time with the zone it is
// not in. Resolved against now, the same reference instant the conversion above uses, so the two
// cannot disagree about DST.
function formatHourMinuteAmPm(hour: number, minute: number): string {
  const period = hour < 12 ? 'AM' : 'PM'
  const hour12 = hour % 12 === 0 ? 12 : hour % 12
  // No zone code appended: the schedule is already converted to the viewer's zone above,
  // and the code is available on demand by resting on the Schedule label.
  return `${hour12}:${minute.toString().padStart(2, '0')} ${period}`
}

function scheduleLabelFromCron(expression: string | undefined, sourceZone = 'UTC'): string | null {
  const parts = expression?.trim().split(/\s+/) ?? []
  if (parts.length !== 6 || parts[0] !== '0') return null

  const minute = Number(parts[1])
  const hour = Number(parts[2])
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) return null

  if (parts[2] === '*' && parts[3] === '*' && parts[4] === '*' && parts[5] === '?') {
    // Hourly fires every hour in every zone, so only the minute matters and it needs no conversion
    // (no supported zone is offset by a fraction of a minute).
    return minute === 0 ? 'Hourly on the hour' : `Hourly at :${minute.toString().padStart(2, '0')}`
  }

  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null
  const viewerTime = cronTimeInViewerZone(hour, minute, sourceZone)
  const timeLabel = formatHourMinuteAmPm(viewerTime.hour, viewerTime.minute)
  if (parts[3] === '*' && parts[4] === '*' && parts[5] === '?') return `Daily at ${timeLabel}`

  const weekdayLabel = weekdayDisplayLabel(parts[5])
  if (parts[3] === '?' && parts[4] === '*' && weekdayLabel) return `Weekly on ${weekdayLabel} at ${timeLabel}`

  const monthDay = Number(parts[3])
  if (Number.isInteger(monthDay) && monthDay >= 1 && monthDay <= 31 && parts[4] === '*' && parts[5] === '?') {
    return `Monthly on day ${monthDay} at ${timeLabel}`
  }

  return null
}

function weekdayDisplayLabel(value: string | undefined): string | null {
  return value ? weekdayLabels[value] ?? null : null
}

function windowDisplayLabel(row: AutomationRecord): string {
  const count = row.relativeWindowCount
  const windowId = row.relativeWindowTypeEnumId || row.relativeWindowLabel
  switch (windowId) {
    case AUTOMATION_WINDOW_PREVIOUS_DAY:
      return 'Previous day'
    case AUTOMATION_WINDOW_PREVIOUS_WEEK:
      return 'Previous week'
    case AUTOMATION_WINDOW_PREVIOUS_MONTH:
      return 'Previous month'
    case AUTOMATION_WINDOW_LAST_DAYS:
    case 'LAST_N_DAYS':
      return countedWindowLabel('Last', count, 'day')
    case AUTOMATION_WINDOW_LAST_WEEKS:
    case 'LAST_N_WEEKS':
      return countedWindowLabel('Last', count, 'week')
    case AUTOMATION_WINDOW_LAST_MONTHS:
    case 'LAST_N_MONTHS':
      return countedWindowLabel('Last', count, 'month')
    case AUTOMATION_WINDOW_CUSTOM:
      return 'Custom range'
    default: {
      const label = humanizeToken(row.relativeWindowLabel || row.relativeWindowTypeEnumId)
      return count !== undefined && count !== null ? `${label}: ${count}` : label || '-'
    }
  }
}

function countedWindowLabel(prefix: string, count: number | undefined, unit: string): string {
  if (count === undefined || count === null) return `${prefix} ${unit}s`
  return `${prefix} ${count} ${unit}${count === 1 ? '' : 's'}`
}

function executionTime(execution: AutomationExecutionSummary): number {
  const value = execution.scheduledDate || execution.completedDate || execution.startedDate || execution.createdDate
  if (!value) return 0
  const timestamp = new Date(value).getTime()
  return Number.isNaN(timestamp) ? 0 : timestamp
}

// Any finished execution that wrote a result opens it. DAR-OPS-029 D2: a rule-failed run ends FAILED with its result
// file, and its result page says it failed; gating on SUCCESS left that row dead beside its Failed badge.
function executionResultPath(execution: AutomationExecutionSummary): string {
  return normalizeDisplayText(execution.resultDataManagerPath) || normalizeDisplayText(execution.resultFileName)
}

function executionResultLabel(execution: AutomationExecutionSummary): string {
  return normalizeDisplayText(execution.resultFileName) || fileNameFromPath(execution.resultDataManagerPath) || 'Open result'
}

function executionResultRoute(execution: AutomationExecutionSummary): RouteLocationRaw | null {
  const routeContext = reconciliationRunRouteContext.value
  if (!routeContext) return null

  // A still-running execution has no result file yet, but it does have a run id — open the
  // live progress view instead of leaving the row dead until the run finishes.
  const runResultId = normalizeDisplayText(execution.reconciliationRunResultId)
  if (isActiveRunStatus(execution.statusEnumId) && runResultId) {
    return buildReconciliationRunLiveRoute(routeContext, runResultId)
  }

  const outputFileName = executionResultPath(execution)
  if (!outputFileName) return null
  // DAR-UI-157: the run's short address when the execution names its run.
  return buildReconciliationOutputRoute(routeContext, { fileName: outputFileName, reconciliationRunResultId: runResultId })
}

function executionRowActionLabel(row: Record<string, unknown>): string | null {
  const execution = executionRow(row)
  if (!executionResultRoute(execution)) return null
  if (isActiveRunStatus(execution.statusEnumId)) return 'Open run progress'
  return `Open result ${executionResultLabel(execution)}`
}

function openExecutionResult(payload: { row: Record<string, unknown> }): void {
  const route = executionResultRoute(executionRow(payload.row))
  if (!route) return
  void router.push(route)
}

const pageAbortController = new AbortController()
let loadController: AbortController | null = null

// Live-refresh for Previous Runs: a run-now click (or a schedule-fired run already in
// flight when this page loads) leaves an execution PENDING/RUNNING for a stretch, and the
// backend's list#AutomationExecutions row can lag a beat behind run#AutomationNow's own
// response. Polls every 5s -- mirrors runResults.ts's RUN_STATUS_POLL_INTERVAL_MS / the
// document.hidden guard / self-stopping on terminal -- kept page-local since the page needs
// getAutomation (for Previous Run/Next Run, which read automation.lastExecution) alongside
// listAutomationExecutions, not the single run-status shape runResults.ts's store polls.
const EXECUTIONS_POLL_INTERVAL_MS = 5000
let executionsPollTimer: ReturnType<typeof setInterval> | null = null

// Mirrors ReconciliationDiffPage's run-registration poll. Task 2 detached the backend run from
// the request transaction, so the PENDING/RUNNING row commits within moments of submission while
// run#AutomationNow is still in flight -- long before the ~60s gateway timeout that used to kill
// the request and leave the user with no feedback at all.
const RUN_REGISTRATION_POLL_INTERVAL_MS = 900
const RUN_REGISTRATION_POLL_ATTEMPTS = 12
// One-sided on purpose: startedDate is the server's clock and submittedAtMs is the browser's, so a
// row minted a moment before submittedAtMs (clock skew, not an older run) must still match -- hence
// a small backward allowance. But there is no forward cap and no symmetry: a row that started
// clearly BEFORE this click is a DIFFERENT, already-in-flight run of this automation (e.g. a
// scheduled fire a few seconds ago) and must never win the redirect, no matter how long ago it
// started -- accepting it sends the user to watch someone else's run believing it is theirs.
const RUN_REGISTRATION_CLOCK_SKEW_MS = 5000

// DAR-UI-156: takes the automation and the click's time rather than reading the page, because it runs on after the
// page has gone (the Starting page waits on it).
async function pollForRegisteredExecutionRunResultId(runAutomationId: string, submittedAtMs: number, signal: AbortSignal): Promise<string> {
  for (let attempt = 0; attempt < RUN_REGISTRATION_POLL_ATTEMPTS; attempt += 1) {
    await delay(RUN_REGISTRATION_POLL_INTERVAL_MS, signal)
    if (signal.aborted) return ''

    try {
      const response = await reconciliationFacade.listAutomationExecutions(
        { automationId: runAutomationId, pageIndex: 0, pageSize: 5 },
        signal,
      )
      const registered = (response.executions ?? []).find((execution) => {
        if (!isActiveRunStatus(execution.statusEnumId) || !execution.reconciliationRunResultId) return false
        // Ignore an older run of this automation that was already in flight before this click --
        // see RUN_REGISTRATION_CLOCK_SKEW_MS above for why this is one-sided. A row whose start
        // time cannot be read is REJECTED, not accepted: the two risks are not symmetric.
        // Rejecting costs, at worst, the early redirect for THIS row -- the poll just keeps
        // looking, and if nothing else matches, falls back to the pre-existing await-then-refetch
        // path. Accepting could send the user to watch a completely unrelated active run of this
        // automation while their own submission's failure is silently swallowed behind it.
        const startedMs = new Date(execution.startedDate ?? execution.createdDate ?? '').getTime()
        return Number.isFinite(startedMs) && startedMs >= submittedAtMs - RUN_REGISTRATION_CLOCK_SKEW_MS
      })
      if (registered?.reconciliationRunResultId) return registered.reconciliationRunResultId
    } catch {
      // Transient list failure -- try again on the next tick.
    }
  }
  return ''
}

function stopExecutionsPoll(): void {
  if (executionsPollTimer) {
    clearInterval(executionsPollTimer)
    executionsPollTimer = null
  }
}

function ensureExecutionsPoll(): void {
  if (executionsPollTimer || typeof window === 'undefined') return
  executionsPollTimer = setInterval(() => {
    if (typeof document !== 'undefined' && document.hidden) return
    void pollExecutionsTick()
  }, EXECUTIONS_POLL_INTERVAL_MS)
}

async function pollExecutionsTick(): Promise<void> {
  try {
    const refreshedAutomation = await fetchAutomationAndExecutions(pageAbortController.signal)
    if (refreshedAutomation) automation.value = refreshedAutomation
  } catch (pollError) {
    if ((pollError as { name?: string })?.name === 'AbortError') return
    // Poll errors are non-fatal: keep the last known state and retry next tick, matching
    // runResults.ts's _fetchRunStatus convention.
  }
  // Stops itself once nothing is active -- covers both a genuine terminal transition and
  // the (bounded, at most one extra tick) case where run-now's own execution never actually
  // shows up as active.
  if (!hasActiveExecution.value) stopExecutionsPoll()
}

onBeforeUnmount(() => {
  pageAbortController.abort()
  loadController?.abort()
  stopExecutionsPoll()
})

async function loadExecutions(signal?: AbortSignal): Promise<void> {
  const response = await reconciliationFacade.listAutomationExecutions({
    automationId: automationId.value,
    pageIndex: 0,
    pageSize: 200,
  }, signal)
  executions.value = response.executions ?? []
  resetExecutionsPage()
}

async function fetchAutomationAndExecutions(signal?: AbortSignal): Promise<AutomationRecord | null> {
  const [automationResponse] = await Promise.all([
    reconciliationFacade.getAutomation({ automationId: automationId.value }, signal),
    loadExecutions(signal),
  ])
  return automationResponse.automation ?? null
}

async function load(): Promise<void> {
  if (!automationId.value) {
    error.value = 'Automation ID is missing.'
    return
  }

  loadController?.abort()
  loadController = new AbortController()
  const signal = loadController.signal

  const id = automationId.value
  loading.value = true
  error.value = null
  automation.value = null
  executions.value = []
  try {
    // DAR-UI-051: only the first draw is cached; the poll and the run-now refetch always go to the network.
    const first = automationDashboard(id)
    await cachedRead(
      first.key,
      () => first.fetch(signal),
      ([automationResponse, executionsResponse]) => {
        if (signal.aborted) return
        executions.value = executionsResponse.executions ?? []
        resetExecutionsPage()
        loading.value = false
        automation.value = automationResponse.automation ?? null
        if (!automation.value) {
          error.value = `Automation "${id}" automated its own disappearance.`
          return
        }
        error.value = null
        if (hasActiveExecution.value) ensureExecutionsPoll()
      },
    )
  } catch (loadError) {
    if ((loadError as { name?: string })?.name === 'AbortError') return
    error.value = loadError instanceof ApiCallError ? loadError.message : 'This automation is not feeling very automatic.'
  } finally {
    loading.value = false
  }
}

async function runNow(): Promise<void> {
  if (!automation.value || !canRunAutomation.value || actionInFlight.value) return
  // DAR-BE-328: peak hours do not stop a person's play; the run starts, and the pill says until when they last, on the
  // tenant's clock (the one its peak hours are set in).
  const peakNotice = peakHoursUntilNotice(automation.value.peakHoursUntil, authStore.sessionInfo?.tenantTimeZone)
  if (peakNotice) {
    requestWorkflowHint({ message: peakNotice, durationMs: 5000 })
  }
  // DAR-UI-156 (Aditi: "the transition from submission to the run detail page is 1-3 seconds, when it should be
  // immediate"). The Starting page opens on the click. The store sends run#AutomationNow (it answers only when the
  // run ends) and looks for the execution it registered; the Starting page follows whichever answers first, and a
  // run that finished before it was found leads back here, read fresh.
  const routeContext = reconciliationRunRouteContext.value
  const runAutomationId = automation.value.automationId
  if (routeContext) {
    // A run of this automation still starting (Back from its Starting page, then Run now): open it, start no second one.
    const alreadyStarting = runSubmissions.startingFor(routeContext.savedRunId)
    if (alreadyStarting) {
      await router.push(buildReconciliationRunStartingRoute(routeContext, alreadyStarting))
      return
    }
    const pendingRunId = newPendingRunId(routeContext.savedRunId)
    const startingRoute = buildReconciliationRunStartingRoute(routeContext, pendingRunId)
    const submittedAtMs = Date.now()
    const dashboardPath = route.fullPath
    runSubmissions.start({
      pendingRunId,
      context: routeContext,
      backRoute: dashboardPath,
      backLabel: 'Back to the automation',
      register: (signal) => pollForRegisteredExecutionRunResultId(runAutomationId, submittedAtMs, signal),
      submit: async () => {
        try {
          await reconciliationFacade.runAutomationNow({ automationId: runAutomationId })
          return { route: dashboardPath }
        } catch (runError) {
          return { error: runError instanceof ApiCallError ? runError.message : 'The automation tripped at the starting line. Not run.' }
        }
      },
      reopen: () => void router.push(startingRoute),
    })
    await router.push(startingRoute)
    return
  }

  // No saved run to name a run page by: run in place and read the automation again.
  actionInFlight.value = true
  runNowInFlight.value = true
  actionError.value = null
  try {
    await reconciliationFacade.runAutomationNow({ automationId: runAutomationId })
    // Refetch (not just the runAutomationNow response) so Previous Run/Next Run and the
    // executions table all reflect the same, authoritative post-run state.
    const refreshedAutomation = await fetchAutomationAndExecutions()
    if (refreshedAutomation) automation.value = refreshedAutomation
    // Unconditional: even if the new PENDING row hasn't landed in list#AutomationExecutions
    // yet (backend lag), start polling now so the next tick catches it instead of requiring
    // the user to navigate away and back.
    ensureExecutionsPoll()
  } catch (runError) {
    actionError.value = runError instanceof ApiCallError ? runError.message : 'The automation tripped at the starting line. Not run.'
  } finally {
    actionInFlight.value = false
    runNowInFlight.value = false
  }
}

/**
 * The trash can. Archives rather than deletes, and then leaves the page — the operator pressed a
 * bin and should see the automation gone, not sitting there greyed out. It is recoverable from
 * Show archived, which is why the confirm does not promise that this is permanent.
 */
async function archiveAutomation(): Promise<void> {
  if (!automation.value || !canArchiveAutomation.value || actionInFlight.value) return
  if (!window.confirm(`Delete automation "${automation.value.automationName}"?`)) return
  actionInFlight.value = true
  actionError.value = null
  try {
    await reconciliationFacade.archiveAutomation({ automationId: automation.value.automationId })
    await router.push('/reconciliation/automations')
  } catch (archiveError) {
    actionError.value = archiveError instanceof ApiCallError ? archiveError.message : 'The automation refuses to leave. Still here.'
  } finally {
    actionInFlight.value = false
  }
}

function openRunEmail(): void {
  const runEmail = automation.value?.runEmail
  if (!runEmail || !canEditRunEmail.value) return
  runEmailDraft.value = [...runEmail.to]
  runEmailError.value = null
  runEmailAddressError.value = null
  runEmailOpen.value = true
}

function closeRunEmail(): void {
  if (runEmailSaving.value) return
  runEmailOpen.value = false
  runEmailError.value = null
  runEmailAddressError.value = null
}

async function saveRunEmail(): Promise<void> {
  const row = automation.value
  if (!row?.runEmail || runEmailSaving.value) return
  // An address still being typed joins the list, not dropped; one that is not an address stops the save.
  if (runEmailInput.value && !runEmailInput.value.commitPendingValue()) return
  const to = [...runEmailDraft.value]
  if (to.join('\n') === row.runEmail.to.join('\n')) {
    closeRunEmail()
    return
  }
  runEmailSaving.value = true
  runEmailError.value = null
  try {
    const response = await reconciliationFacade.setAutomationRunEmail({ automationId: row.automationId, to })
    // The backend stores the addresses as it reads them (lowercased, each once): show what it kept.
    if (automation.value && response.runEmail) automation.value = { ...automation.value, runEmail: response.runEmail }
    runEmailSaving.value = false
    closeRunEmail()
  } catch (saveError) {
    runEmailError.value = saveError instanceof ApiCallError ? saveError.message : 'The run email did not save. Try again.'
  } finally {
    runEmailSaving.value = false
  }
}

async function setAutomationActive(next: boolean): Promise<void> {
  const row = automation.value
  if (!row || !canToggleActive.value || actionInFlight.value) return

  const previous = row.active
  actionInFlight.value = true
  activeToggleInFlight.value = true
  actionError.value = null
  // Optimistic: pause/resume is a single-field write with no confirmation step, so the switch
  // must move under the pointer rather than waiting out a round trip and reading as a dead click.
  automation.value = { ...row, active: next }
  try {
    const response = next
      ? await reconciliationFacade.resumeAutomation({ automationId: row.automationId })
      : await reconciliationFacade.pauseAutomation({ automationId: row.automationId })
    // Both services rebuild and return the whole row (permissions and schedule fields included),
    // so adopting it keeps every derived cell -- Next Run especially -- consistent with the write.
    if (response.automation) automation.value = response.automation
  } catch (toggleError) {
    // The optimistic state claimed a scheduler change that did not happen; put it back.
    if (automation.value) automation.value = { ...automation.value, active: previous }
    actionError.value = toggleError instanceof ApiCallError
      ? toggleError.message
      : `The automation would not ${next ? 'resume' : 'pause'}. It has a mind of its own.`
  } finally {
    activeToggleInFlight.value = false
    actionInFlight.value = false
  }
}


watch(automationId, () => {
  void load()
})

onMounted(() => {
  void load()
})
</script>

<style scoped>
.automation-dashboard-setup {
  display: grid;
  /* Pinned density, not scale spacing: a test locks these three so the setup rows stay compact.
     They sit between scale steps on purpose. */
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value */
  gap: 0.5rem;
}

.automation-dashboard-setup-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value */
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border);
}

.automation-dashboard-heading-block {
  display: grid;
  gap: var(--space-0);
  min-width: 0;
}

/* The "Based On" label uses .micro-label directly, like the dt elements below it — there is no
   page-local label rule. Do not reintroduce one with a trailing comma: a comment between a dangling
   selector and the next rule does not terminate the selector list, so the label silently inherits
   the run-link's display type instead. */
.automation-dashboard-run-link {
  min-width: 0;
  max-width: 100%;
  color: var(--text);
  /* Display text. The nearest role (--type-tile-size) is 1.6px away, past the point where folding is invisible. */
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value */
  font-size: 1.08rem;
  font-weight: 400;
  line-height: 1.35;
  text-decoration: none;
  overflow-wrap: anywhere;
}

.automation-dashboard-date-text {
  white-space: nowrap;
}

/* DAR-BE-199: under the schedule, on its own line, at the note size. */
.automation-dashboard-audit-link {
  display: block;
  color: var(--text);
  font-size: var(--type-note-size);
}

.automation-dashboard-detail-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0;
  margin: 0;
}

.automation-dashboard-detail-item {
  grid-column: span 2;
  min-width: 0;
  display: grid;
  gap: var(--space-1);
  align-content: start;
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value */
  padding: 0.45rem 1rem 0.45rem 0;
  border-bottom: 1px solid color-mix(in oklab, var(--border) 78%, transparent);
}

.automation-dashboard-detail-item--date {
  grid-column: span 3;
}

.automation-dashboard-detail-item dt,
.automation-dashboard-detail-item dd {
  margin: 0;
}

.automation-dashboard-detail-item dd {
  min-width: 0;
  max-width: 100%;
  font-weight: 400;
  overflow-wrap: anywhere;
  overflow-wrap: break-word;
}

.automation-dashboard-detail-item--date dd {
  white-space: nowrap;
}

/* DAR-BE-328. The period behind a moved next run, under the time. */
.automation-dashboard-detail-sub {
  display: block;
  font-size: var(--type-note-size);
  color: var(--text-muted);
}

/* DAR-BE-451. Previous Run, Next Run and Run email share the second row in thirds. */
@media (min-width: 961px) {
  .automation-dashboard-detail-grid--run-email .automation-dashboard-detail-item--date {
    grid-column: span 2;
  }
}

/* The cell is the button, as a fact strip's button cell is (StaticFactStrip): it reads as the value, tints on hover. */
.automation-dashboard-run-email {
  all: unset;
  box-sizing: border-box;
  display: inline-block;
  max-width: 100%;
  overflow-wrap: anywhere;
  color: var(--text);
  cursor: pointer;
  /* Room for the hover tint around the words, without moving them off the column's edge. */
  padding: 0 var(--space-1);
  margin-inline: calc(-1 * var(--space-1));
  border-radius: var(--radius-sm);
  transition: background-color var(--motion-fast) var(--ease-out);
}

.automation-dashboard-run-email:hover:not(:disabled) {
  background: color-mix(in oklab, var(--static-tile-bg) 88%, var(--accent));
}

.automation-dashboard-run-email:focus-visible {
  outline: 2px solid color-mix(in oklab, var(--accent) 68%, transparent);
  outline-offset: 2px;
}

.automation-dashboard-run-email-more {
  white-space: nowrap;
}

/* DAR-UI-173: a role-disabled control keeps the pointer, so hover still reaches the mascot. */
.automation-dashboard-run-email:disabled {
  cursor: not-allowed;
}

@media (max-width: 960px) {
  .automation-dashboard-detail-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .automation-dashboard-detail-item,
  .automation-dashboard-detail-item--date {
    grid-column: span 1;
  }
}

@media (max-width: 640px) {
  .automation-dashboard-setup-head {
    display: grid;
  }

  .automation-dashboard-setup-head :deep(.app-toggle-switch) {
    justify-self: start;
  }

  .automation-dashboard-detail-grid {
    grid-template-columns: 1fr;
  }

  .automation-dashboard-detail-item--date {
    grid-column: auto;
  }

  .automation-dashboard-detail-item--date dd {
    white-space: normal;
  }
}
</style>
