<template>
  <!-- DAR-UI-172 (Aditi: the run page is "the child version of an audit"). The audit's shape one level down: the name with
       its icon actions, a facts strip, then columns — the run's result (Run health, then its conclusions or buckets), the
       records or steps of the one picked, and the picked record as the audit draws a finding. -->
  <StaticPageFrame class="run-page">
    <template #hero>
      <div class="run-hero-title">
        <StaticEditableTitle
          v-model="editableRunName"
          :editable="canEditTenantSettings && Boolean(savedOutput && savedRunId) && !savingRunName"
          aria-label="Run name"
          test-id="run-result-title"
          fallback="Selected Run"
          @commit="saveRunName"
        />
        <div v-if="(savedOutput || liveRunResultId) && !awaitingRunStatus && !runUnreadable" class="action-row run-hero-actions">
          <!-- A Lifecycle place's records: back to the lifecycle run they came from. The check behind the place is the
               lifecycle's own, so its play, history and settings are the lifecycle's, on that page. -->
          <RouterLink
            v-if="lifecycleBackRoute"
            class="app-icon-action app-icon-action--large"
            data-testid="run-result-back-to-lifecycle"
            aria-label="Back to run"
            title="Back to run"
            :to="lifecycleBackRoute"
          >
            <AppIcon name="back" />
          </RouterLink>
          <template v-else>
            <button
              v-if="showNotifyMe"
              type="button"
              class="app-icon-action app-icon-action--large"
              :class="{ 'run-hero-action--on': notifySubscribed }"
              data-testid="run-result-notify-me"
              :aria-label="notifyButtonLabel"
              :title="notifyButtonLabel"
              :aria-pressed="notifySubscribed ? 'true' : 'false'"
              :disabled="notifyBusy"
              @click="toggleNotifyMe"
            >
              <AppIcon name="bell" />
            </button>
            <button
              v-if="showCancelRun"
              type="button"
              class="app-icon-action app-icon-action--large"
              data-testid="run-result-cancel"
              data-needs="run"
              :aria-label="cancelRequested ? 'Stopping run…' : 'Cancel run'"
              :title="cancelRequested ? 'Stopping run…' : 'Cancel run'"
              :disabled="cancelRequested || !canRunActiveTenantReconciliation"
              @click="cancelConfirming = true"
            >
              <AppIcon name="cancel" />
            </button>
            <AppActionLink
              class="app-icon-action app-icon-action--large"
              data-testid="run-result-open-workflow"
              aria-label="Open run"
              title="Open run"
              :to="workflowRoute"
              :disabled="!canRunActiveTenantReconciliation"
              needs="run"
              @click="draftStore.setWorkflowOrigin('Run Result', route.fullPath)"
            >
              <AppIcon name="play" />
            </AppActionLink>
            <button
              v-if="downloadableOutputFile"
              type="button"
              class="app-icon-action app-icon-action--large"
              data-testid="run-result-download"
              aria-label="Download saved result"
              title="Download saved result"
              :disabled="downloadingSavedResult"
              @click="void downloadSavedResult()"
            >
              <AppIcon name="download" />
            </button>
            <RouterLink
              class="app-icon-action app-icon-action--large"
              data-testid="run-result-view-history"
              aria-label="View previous runs"
              title="View previous runs"
              :to="runHistoryRoute"
            >
              <AppIcon name="list" />
            </RouterLink>
            <button
              v-if="canOpenRunSettings"
              type="button"
              class="app-icon-action app-icon-action--large"
              data-testid="run-result-open-settings"
              aria-label="Run settings"
              title="Run settings"
              :disabled="openingRunSettings"
              @click="void openRunSettings()"
            >
              <AppIcon name="settings" />
            </button>
          </template>
        </div>
      </div>
      <StaticFactStrip v-if="runFacts.length" class="run-hero-facts" :facts="runFacts" test-id="run-result-facts" />
    </template>

    <InlineValidation v-if="runSettingsError" tone="error" :message="runSettingsError" />
    <InlineValidation v-if="notifyError" tone="error" :message="notifyError" />
    <InlineValidation v-if="resultDownloadError" tone="error" :message="resultDownloadError" />
    <LoadingState v-if="loading || awaitingRunStatus" noun="run" data-testid="run-result-loading" />
    <InlineValidation v-else-if="loadError" tone="error" :message="loadError" />
    <InlineValidation v-else-if="runUnreadable" tone="error" message="Run not found in this tenant." data-testid="run-result-unreadable" />

    <template v-else-if="savedOutput || liveRunResultId">
      <!-- A run that failed after writing its result: its records show, but they may be short. The testid keeps its
           shipped name: the mascot's hint is keyed to it (mascotHints.ts). -->
      <InlineValidation
        v-if="runFailed && savedOutput"
        tone="error"
        class="run-failure"
        data-testid="run-result-live-failed"
        :message="runFailureText"
      />

      <div v-if="showRecordSearch" class="run-toolbar">
        <!-- DAR-BE-450. The audit's state pills: open leaves the records a person acknowledged on this saved run out. -->
        <div v-if="recordStateCounts" class="run-states" role="group" aria-label="Show">
          <button
            v-for="state in RUN_RECORD_STATES"
            :key="state"
            type="button"
            class="run-state app-pill-tab"
            :class="{ 'run-state--on': state === selectedRecordState }"
            :aria-pressed="state === selectedRecordState ? 'true' : 'false'"
            :data-testid="`run-state-${state}`"
            @click="selectedRecordState = state"
          >
            <span class="run-state-count">{{ recordStateCounts[state].toLocaleString('en-US') }}</span> <span>{{ state }}</span>
          </button>
        </div>
        <div class="run-search-field">
          <input
            v-model="diffDetailsSearch"
            data-testid="diff-details-search"
            class="run-search"
            type="search"
            aria-label="Record search"
            spellcheck="false"
            autocomplete="off"
            placeholder="Order or record id"
          />
          <button
            v-if="diffDetailsSearch.trim().length > 0"
            type="button"
            data-testid="diff-details-search-clear"
            class="app-icon-action run-search-clear"
            aria-label="Clear record search"
            @click="clearDiffDetailsSearch"
          >
            <AppIcon name="close" />
          </button>
        </div>
      </div>

      <div class="run-columns" :class="{ 'run-columns--rail': rail, 'run-columns--agent': agentBeside }" data-testid="run-columns">
        <!-- Column 1: Run health, then what the run concluded. A rail while a record is open, as the audit's. -->
        <section class="run-col run-col--1" aria-label="Result">
          <!-- The mockup's head: "Result", and a Rule toggle that lists the run by its rules instead (kept on the rail). -->
          <div class="run-col-head run-by" data-testid="run-result-by">
            <h2 v-if="!rail" v-explain="conclusionsEnabled ? 'runConclusions' : 'differenceCount'" class="micro-label run-by-title">Result</h2>
            <button
              v-if="showRuleSelector"
              type="button"
              class="micro-label run-by-choice"
              :class="{ 'run-by-choice--on': resultBy === 'rule' }"
              :aria-pressed="resultBy === 'rule' ? 'true' : 'false'"
              data-testid="run-result-by-rule"
              @click="chooseResultBy(resultBy === 'rule' ? 'result' : 'rule')"
            >
              Rule
            </button>
          </div>
          <template v-for="group in resultGroups" :key="group.key">
            <p v-if="group.key === EXPECTED_GROUP && noFindings && !rail" class="run-row run-row--quiet" data-testid="run-result-no-findings">No findings</p>
            <button
              type="button"
              class="run-row"
              :class="{ 'run-row--picked': group.key === activeGroup, 'run-row--health': group.key === HEALTH_GROUP }"
              :aria-label="`${group.label}, ${group.sub}`"
              :aria-current="group.key === activeGroup ? 'true' : undefined"
              :data-testid="group.testId"
              @click="pickGroup(group.key)"
            >
              <template v-if="rail">
                <span class="run-rail-label">{{ group.short }}</span>
                <span class="run-rail-count" :class="{ 'run-rail-count--hot': group.attention }">{{ group.mark }}</span>
              </template>
              <template v-else>
                <span class="run-row-main">
                  <span>{{ group.label }}</span>
                  <span class="run-row-sub">{{ group.sub }}</span>
                </span>
                <span class="run-row-chevron" aria-hidden="true">›</span>
              </template>
            </button>
          </template>
          <p v-if="noFindings && !rail && expectedCount === 0" class="run-row run-row--quiet" data-testid="run-result-no-findings">No findings</p>
        </section>

        <!-- Column 2: the run's steps on Run health (DAR-UI-172: "run steps should be in run health"), else the records. -->
        <section v-if="activeGroup === HEALTH_GROUP" class="run-col run-col--2" aria-label="Steps" data-testid="run-result-step-timeline">
          <h2 v-explain="'runSteps'" class="micro-label run-col-head"><span>Steps</span><span>{{ displayedRunSteps.length || '' }}</span></h2>
          <div v-if="displayedRunSteps.length === 0" class="run-empty" data-testid="run-result-step-timeline-empty">No step detail (legacy run).</div>
          <!-- As the mockup's Run health: each step a row, its time at the end; the picked one draws in the detail. -->
          <button
            v-for="(step, index) in displayedRunSteps"
            :key="`${step.stageSequence ?? 0}-${step.stageCode ?? ''}`"
            type="button"
            class="run-row run-row--step"
            :class="{ 'run-row--picked': index === activeStepIndex, 'run-row--dim': step.statusEnumId === 'AUT_STAT_PENDING' }"
            :aria-current="index === activeStepIndex ? 'true' : undefined"
            data-testid="run-result-step"
            @click="pickedStepIndex = index"
          >
            <span class="run-row-main">
              <span>{{ stepStageLabel(step) }}</span>
              <span class="run-row-sub" :class="{ 'run-hot': step.statusEnumId === 'AUT_STAT_FAILED' }">{{ stepStatusLabel(step) }}</span>
            </span>
            <span class="run-row-sub run-row-end">{{ stepDurationLabel(step) }}</span>
          </button>
        </section>

        <section v-else class="run-col run-col--2" aria-label="Records">
          <h2 class="micro-label run-col-head">
            <span>Records</span>
            <span data-testid="run-records-count">{{ diffFilteredCount.toLocaleString('en-US') }}</span>
          </h2>
          <button
            v-for="record in recordRows"
            :key="record.row.rowKey"
            type="button"
            class="run-row run-row--record"
            :class="{ 'run-row--picked': record.row.rowKey === activeRecord?.row.rowKey }"
            :aria-current="record.row.rowKey === activeRecord?.row.rowKey ? 'true' : undefined"
            data-testid="diff-details-row"
            @click="pickRecord(record.row.rowKey)"
          >
            <span class="run-row-split">
              <span class="run-record-subject">{{ record.card.subject }}</span>
              <span v-if="record.orderName" class="run-record-order" data-testid="diff-details-order-name">{{ record.orderName }}</span>
            </span>
            <span v-if="record.copyLine" class="run-row-sub" data-testid="diff-details-copy">{{ record.copyLine }}</span>
            <span v-if="conclusionsEnabled && record.row.conclusion" class="run-row-sub" data-testid="diff-details-conclusion">{{ record.row.conclusion.label }}</span>
            <span v-else-if="record.row.contradictionBrief" class="run-row-sub" data-testid="diff-details-brief">{{ record.row.contradictionBrief }}</span>
            <span v-if="pulseFlagFor(record.row.recordId)" class="run-row-sub" data-testid="diff-details-pulse-mark">{{ pulseMark(record.row.recordId) }}</span>
            <!-- DAR-BE-450. As an acknowledged audit row: who acknowledged it (DAR-UI-175). -->
            <span v-if="record.row.acknowledgement" class="run-row-sub" data-testid="diff-details-ack-mark">{{ ackRowLine(record.row.acknowledgement) }}</span>
          </button>
          <div v-if="recordRows.length === 0" data-testid="diff-details-empty" class="run-empty">{{ diffDetailsEmptyMessage }}</div>
          <div v-if="diffPageCount > 1" class="run-pager" data-testid="diff-details-pagination">
            <button
              type="button"
              class="app-icon-action"
              data-testid="diff-page-previous"
              aria-label="Previous records"
              title="Previous records"
              :disabled="diffPageIndex === 0 || differencesLoading"
              @click="goToDiffDetailsPage(diffPageIndex - 1)"
            >
              <AppIcon name="chevronLeft" />
            </button>
            <span class="run-row-sub">{{ diffPageIndex + 1 }} of {{ diffPageCount }}</span>
            <button
              type="button"
              class="app-icon-action run-pager-next"
              data-testid="diff-page-next"
              aria-label="Next records"
              title="Next records"
              :disabled="diffPageIndex >= diffPageCount - 1 || differencesLoading"
              @click="goToDiffDetailsPage(diffPageIndex + 1)"
            >
              <AppIcon name="chevronLeft" />
            </button>
          </div>
        </section>

        <!-- Column 3: the run's health, or the picked record as the audit draws a finding. -->
        <section class="run-col run-col--detail" aria-label="Detail">
          <!-- DAR-UI-176. The agent, as on the audit board: on a narrow window a tab in place of this column's own content,
               the open record pinned above the thread; on a wide one a switch for a column of its own beside this one. -->
          <div v-if="agentOn && !wide" class="run-detail-tabs" role="tablist" aria-label="Show" data-testid="run-detail-tabs">
            <button type="button" role="tab" class="app-pill-tab" :aria-selected="agentShown ? 'false' : 'true'" data-testid="run-tab-detail" @click="setAgentTab(false)">{{ detailTabLabel }}</button>
            <button type="button" role="tab" class="app-pill-tab" :aria-selected="agentShown ? 'true' : 'false'" data-testid="run-tab-agent" @click="setAgentTab(true)">Agent</button>
          </div>
          <div v-if="agentOn && wide" class="run-detail-tabs">
            <button type="button" class="app-pill-tab" :aria-pressed="agentOpen ? 'true' : 'false'" data-testid="run-agent-toggle" @click="setAgentTab(!agentOpen)">Agent</button>
          </div>
          <div v-if="agentOn && !wide" v-show="agentShown" class="run-agent-slot">
            <AuditAgentPanel :key="agentKey" :tenant-id="tenantId" :run="agentRun" :can-approve="true" :card="agentCard" />
          </div>
          <template v-if="!agentShown">
            <!-- Run health: the picked step, as the mockup draws it — its name and status, time and records, the file its
               read wrote, its full error, and the run's note or retry on the step the run stopped at. -->
            <template v-if="activeGroup === HEALTH_GROUP">
              <template v-if="activeStep">
                <div class="run-step-head">
                  <p class="run-step-title" data-testid="run-step-title">{{ stepStageLabel(activeStep) }}</p>
                  <StatusBadge
                    :label="stepStatusLabel(activeStep)"
                    tone="neutral"
                    :class="{ 'status-badge--empty': activeStep.statusEnumId !== 'AUT_STAT_SUCCESS' }"
                    data-testid="run-step-status"
                  />
                </div>
                <dl class="run-step-facts">
                  <div><dt v-explain="'stepTook'">Took</dt><dd>{{ stepDurationLabel(activeStep) || '—' }}</dd></div>
                  <div><dt v-explain="'stepRecords'">Records</dt><dd>{{ activeStep.recordCount != null ? activeStep.recordCount.toLocaleString('en-US') : '—' }}</dd></div>
                </dl>
                <pre v-if="activeStep.errorMessage && !(showRunNotes && runFailed && !savedOutput)" class="run-step-error" data-testid="run-step-error">{{ activeStep.errorMessage }}</pre>
              </template>
              <div v-for="file in activeStepFiles" :key="file.key" class="run-step-file">
                <span v-if="!activeStep" class="run-row-sub">{{ file.label }}</span>
                <span class="run-step-file-name">{{ file.fileName }}</span>
                <button
                  v-if="file.canDownload"
                  type="button"
                  class="app-icon-action"
                  data-testid="run-result-source-download"
                  :aria-label="`Download ${file.fileName}`"
                  :title="`Download ${file.fileName}`"
                  :disabled="downloadingSourceFilePath === file.filePath"
                  @click="downloadRunSourceFile(file)"
                >
                  <AppIcon name="download" />
                </button>
              </div>
              <template v-if="showRunNotes">
                <pre v-if="runFailed && !savedOutput" class="run-step-error" data-testid="run-result-live-failed">{{ runFailureText }}</pre>
                <div v-if="showRetryRun" class="run-step-retry" data-testid="run-result-retry">
                  <button
                    type="button"
                    class="app-icon-action app-icon-action--large"
                    data-testid="run-result-retry-button"
                    :aria-label="retrying ? 'Retrying…' : retryLabel"
                    :title="retrying ? 'Retrying…' : retryLabel"
                    :disabled="retrying"
                    @click="void retry(reconciliationRunRouteContext, liveRunResultId)"
                  >
                    <AppIcon name="recheck" />
                  </button>
                  <span class="run-row-sub">{{ retrying ? 'Retrying…' : retryLabel }}</span>
                </div>
                <p v-else-if="runNote" class="run-step-note" data-testid="run-result-live-note">{{ runNote }}</p>
              </template>
              <InlineValidation v-if="cancelError" tone="error" :message="cancelError" />
              <InlineValidation v-if="sourceDownloadError" tone="error" :message="sourceDownloadError" />
            </template>

            <RunRecordCard
              v-else-if="activeRecord"
              :card="activeRecord.card"
              :raw-value="activeRecord.row.detailValue"
              :conclusion="activeRecord.row.conclusion"
              :pulse-flag="pulseFlagFor(activeRecord.row.recordId)"
              :pulse-route="{ name: 'pulse', params: { syncPairId: pulseSyncPairId } }"
              :can-acknowledge="recordStateCounts !== null && Boolean(savedRunId)"
              :acknowledgement="activeRecord.row.acknowledgement ?? null"
              :remind-days="remindDays"
              :ack-error="ackError"
              @acknowledge="(note: string, remind: boolean) => void acknowledgeRecord(activeRecord!.row.recordId, note, remind)"
              @reopen="void reopenRecord(activeRecord!.row.recordId)"
            />

            <!-- Aditi 2026-12-03 ("there is no rule detail page first before see individual finding"): a group opens on its
               own detail, as an audit statement opens on its check (AuditColumns), and a record only once one is picked. -->
            <article v-else class="run-group" data-testid="run-group-detail">
              <p class="run-group-title" data-testid="run-group-title">{{ activeGroupLabel }}</p>
              <p v-if="activeGroupMeaning" class="section-note" data-testid="run-group-meaning">{{ activeGroupMeaning }}</p>
              <div class="run-group-check">
                <h3 class="micro-label">Check</h3>
                <p class="run-group-check-name">{{ runName }}</p>
                <div v-if="groupBars.length" class="run-group-bars">
                  <div v-for="bar in groupBars" :key="bar.side" class="run-group-bar" data-testid="run-group-bar">
                    <span class="run-row-sub">{{ bar.system }}</span>
                    <span class="run-group-bar-track"><span class="run-group-bar-fill" :style="{ width: bar.share }" /></span>
                    <span>{{ bar.count }}</span>
                    <button
                      v-if="bar.file"
                      type="button"
                      class="app-icon-action"
                      :data-testid="`run-group-download-${bar.side}`"
                      :aria-label="`Download ${bar.file.fileName}`"
                      :title="`Download ${bar.file.fileName}`"
                      :disabled="downloadingSourceFilePath === bar.file.filePath"
                      @click="downloadRunSourceFile(bar.file)"
                    >
                      <AppIcon name="download" />
                    </button>
                  </div>
                </div>
                <dl v-if="runSourceDateRangeLabel" class="run-step-facts">
                  <div><dt v-explain="'apiDateRange'">Read</dt><dd>{{ runSourceDateRangeLabel }}</dd></div>
                </dl>
              </div>
              <p class="run-row-sub" data-testid="run-group-count">{{ activeGroupSub }}</p>
              <InlineValidation v-if="sourceDownloadError" tone="error" :message="sourceDownloadError" />
            </article>
          </template>
        </section>

        <!-- DAR-UI-176. Wide: the agent beside the detail. Hidden, not removed, when switched off, so the thread stays. -->
        <section v-if="agentOn && wide" v-show="agentOpen" class="run-col run-col--detail run-col--agent" aria-label="Agent" data-testid="run-agent-column">
          <AuditAgentPanel :key="agentKey" :tenant-id="tenantId" :run="agentRun" :can-approve="true" :card="null" />
        </section>
      </div>
    </template>

    <AppDialog v-if="cancelConfirming" labelledby="run-cancel-workflow-title" @close="cancelConfirming = false">
      <section class="popup-workflow-modal workflow-panel" data-testid="run-result-cancel-confirm">
        <header class="workflow-panel-header">
          <h2 id="run-cancel-workflow-title">Cancel run</h2>
        </header>
        <div class="workflow-step-wrapper">
          <WorkflowStepForm
            class="workflow-form--popup-compact"
            question="Stop this run? Any work completed so far is discarded."
            primary-label="Stop run"
            primary-test-id="run-result-cancel-confirm-yes"
            :show-enter-hint="false"
            show-cancel-action
            cancel-label="Keep running"
            cancel-test-id="run-result-cancel-confirm-no"
            @submit="void cancelRun()"
            @cancel="cancelConfirming = false"
          />
        </div>
      </section>
    </AppDialog>

    <AppDialog v-if="notifyPickerOpen" labelledby="notify-space-workflow-title" @close="closeNotifyPicker">
      <section class="popup-workflow-modal workflow-panel">
        <header class="workflow-panel-header">
          <h2 id="notify-space-workflow-title">Notify me</h2>
        </header>

        <div class="workflow-step-wrapper">
          <WorkflowStepForm
            class="workflow-form--popup-compact"
            question="Which chat space should get notifications for this run?"
            :show-primary-action="false"
            show-cancel-action
            cancel-label="Cancel"
            cancel-test-id="run-result-notify-picker-cancel"
            @cancel="closeNotifyPicker"
          >
            <InlineValidation v-if="notifyError" tone="error" :message="notifyError" />
            <p v-if="notifyPickerLoading" class="section-note">Loading chat spaces...</p>
            <p
              v-else-if="notifyPickerSpaces.length === 0"
              class="section-note"
              data-testid="run-result-notify-picker-empty"
            >
              No chat spaces yet — add one in Tenant Settings.
            </p>
            <WorkflowShortcutChoiceCards
              v-else
              :options="notifyPickerOptions"
              test-id-prefix="notify-space-choice"
              @choose="pickDefaultAndSubscribe"
            />
          </WorkflowStepForm>
        </div>
      </section>
    </AppDialog>
  </StaticPageFrame>
</template>

<script setup lang="ts">
import { useSavedRunEditor } from '../../composables/useSavedRunEditor'
import AppIcon from '../../components/ui/AppIcon.vue'
import AppActionLink from '../../components/ui/AppActionLink.vue'
import AppDialog from '../../components/ui/AppDialog.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import StaticEditableTitle from '../../components/ui/StaticEditableTitle.vue'
import StaticPageFrame from '../../components/ui/StaticPageFrame.vue'
import StaticFactStrip, { type StaticFact } from '../../components/ui/StaticFactStrip.vue'
import InlineValidation from '../../components/ui/InlineValidation.vue'
import StatusBadge from '../../components/ui/StatusBadge.vue'
import LoadingState from '../../components/ui/LoadingState.vue'
import RunRecordCard from '../../components/reconciliation/RunRecordCard.vue'
import AuditAgentPanel, { type AgentFindingCard, type AgentRunScope } from '../../components/audit/AuditAgentPanel.vue'
import WorkflowShortcutChoiceCards from '../../components/workflow/WorkflowShortcutChoiceCards.vue'
import WorkflowStepForm from '../../components/workflow/WorkflowStepForm.vue'
import { ApiCallError, isOtherTenantRecordError } from '../../lib/api/client'
// Imported rather than relied on from main.ts's global registration: this page's own
// tests mount it standalone, where a globally registered directive does not exist.
import { vExplain } from '../../directives/vExplain'
import { agentFacade, pulseFacade, reconciliationFacade } from '../../lib/api/facade'
import type { GetAgentStatusResponse } from '../../lib/api/agentTypes'
import { useAuthStore } from '../../stores/auth'
import { cachedRead } from '../../lib/api/readCache'
import { runResultFirstPage } from '../../lib/api/queries'
import type {
  GeneratedOutput,
  GeneratedOutputDifferencesMetadata,
  GeneratedOutputDifferencesSummary,
  RunCounts,
  RunRecordAcknowledgement,
  SavedRunSummary,
} from '../../lib/api/types'
import { usePermissionsStore } from '../../stores/permissions'
import { isActiveRunStatus, useRunResultsStore } from '../../stores/runResults'
import { formatRunStepDuration, normalizeDisplayText } from '../../lib/reconciliationDisplay'
import {
  ALL_RULE_FILTER_KEY,
  DIFF_BUCKET_ORDER,
  type DiffBucketKey,
  type DiffDetailsSummary,
} from '../../lib/runResultDiffDetails'
import { duplicateRowLine, runDuplicateCard, runRecordCard, type RunRecordCard as RunRecordCardModel } from '../../lib/runRecordCard'
import {
  buildReconciliationDiffRoute,
  buildReconciliationRunHistoryRoute,
  buildReconciliationRunLiveRoute,
  shortRunQuery,
  type ReconciliationRunRouteContext,
} from '../../lib/reconciliationRoutes'
import { resolveSavedRunEditorTarget, savedRunSystemLabel } from '../../lib/savedRunEditorRoute'
import { describeTimeZone, formatClockTime, formatSavedResultDateTime } from '../../lib/utils/date'
import { darpanSystemNamePair } from '../../lib/utils/darpanSystems'
import { useReconciliationDraftStore } from '../../stores/reconciliationDraft'
import { RUN_RECORD_STATES, useRunResultDifferences } from '../../composables/useRunResultDifferences'
import { useRunResultDownloads } from '../../composables/useRunResultDownloads'
import { useRunResultName } from '../../composables/useRunResultName'
import { useRunResultSourceDetails } from '../../composables/useRunResultSourceDetails'
import { useRunCancel } from '../../composables/useRunCancel'
import { useRunNotifyMe } from '../../composables/useRunNotifyMe'
import { useRunRetry } from '../../composables/useRunRetry'
import { useRunStepTimeline } from '../../composables/useRunStepTimeline'

interface DiffDetailBucketCard {
  key: string
  label: string
  count: number
  testId: string
  bucketKey?: DiffBucketKey
}

const route = useRoute()
const router = useRouter()
const draftStore = useReconciliationDraftStore()
const permissionsStore = usePermissionsStore()
const loading = ref(false)
const loadError = ref<string | null>(null)
// S99-110: resolve the saved run, set its draft, open its editor (shared with Run History and the Diff page).
const { opening: openingRunSettings, error: runSettingsError, openById: openSavedRunEditor } = useSavedRunEditor('Run Result')
// S99-111: what this page reads of a saved result; the summary read gives no more, so nothing else is made up.
type SavedResultView = Pick<GeneratedOutput,
  'savedRunId' | 'savedRunName' | 'ruleSetId' | 'reconciliationMappingId' | 'file1Label' | 'file2Label' | 'totalDifferences' | 'createdDate'>
const savedOutput = ref<SavedResultView | null>(null)
// Captured from the RAW response metadata, before buildGeneratedOutputFromSummary launders it. That
// builder falls back file2Label -> route query -> 'File 2', so a single-sided run's null second side
// is already gone by the time it reaches savedOutput, and the fallback happens to resolve to the
// route's "System 2" placeholder — which is how 4 findings came to be captioned "Missing from
// System 2". null = not loaded yet, and is deliberately NOT the same as false.
const documentHasSecondSide = ref<boolean | null>(null)
const diffDetailsSummary = ref<DiffDetailsSummary>({})
// DAR-BE-404 OC-3: the run's stored counts, the tiles' numbers. null = a backend older than the record (or not loaded).
const runCounts = ref<RunCounts | null>(null)

const savedRunId = computed(() =>
  typeof route.params.savedRunId === 'string' ? route.params.savedRunId.trim() : '',
)
const runResultsStore = useRunResultsStore()
// DAR-UI-157 (Aditi: make the run-result URL short). A run has one address, /runs/<savedRunId>/<runId>, live and
// finished; the long /reconciliation/run-result/<savedRunId>/<file> one still opens (chat cards, emails, search send it).
const routeRunResultId = computed(() =>
  typeof route.params.runResultId === 'string' ? route.params.runResultId.trim() : '',
)
// What the opening page handed over in history state (never the address): the name, the systems, the result file.
const handedOver = computed<Record<string, unknown>>(() => {
  void route.fullPath
  const state: unknown = typeof window === 'undefined' ? null : window.history.state
  return state && typeof state === 'object' ? state as Record<string, unknown> : {}
})
function handed(key: string): string {
  const value = handedOver.value[key]
  return typeof value === 'string' ? value.trim() : ''
}
function routeQuery(key: string): string {
  const value = route.query[key]
  return typeof value === 'string' ? value.trim() : ''
}
// A finished run's status names its result file, so the short address shows the result in place. Read by the route's
// run id, not the timeline's, which itself follows the file.
const statusResultFileName = computed(() => {
  const status = routeRunResultId.value ? runResultsStore.getRunStatus(routeRunResultId.value) : null
  return status?.ok === true && status.statusEnumId === 'AUT_STAT_SUCCESS' ? normalizeDisplayText(status.resultFileName) : ''
})
const outputFileName = computed(() =>
  (typeof route.params.outputFileName === 'string' ? route.params.outputFileName.trim() : '') ||
  (routeRunResultId.value ? handed('resultFileName') : '') ||
  statusResultFileName.value,
)
// Live mode: the run has no result file yet, so the page renders off the run-status poll.
const liveRunResultId = computed(() => (outputFileName.value ? '' : routeRunResultId.value))
// DRP-156: the backend found no such run in the active tenant (gone, or another tenant's); its poll has stopped.
const runUnreadable = computed(() => Boolean(liveRunResultId.value) && runResultsStore.isRunUnreadable(liveRunResultId.value))
// A shared short link: until the run's status answers, a finished run cannot be told from one still going.
const awaitingRunStatus = computed(() =>
  Boolean(liveRunResultId.value) && !runUnreadable.value && !runResultsStore.getRunStatus(liveRunResultId.value))
const canEditTenantSettings = computed(() => permissionsStore.canEditTenantSettings)
const canRunActiveTenantReconciliation = computed(() => permissionsStore.canRunActiveTenantReconciliation)
// The short address carries no name or systems: the old address's query, what the opener handed over, else the
// saved run (Home's list, usually warm).
const savedRunRow = ref<SavedRunSummary | null>(null)
watch(savedRunId, async (id) => {
  savedRunRow.value = null
  if (!id || (routeQuery('runName') && routeQuery('file1SystemLabel')) || (handed('runName') && handed('file1SystemLabel'))) return
  const row = await resolveSavedRunEditorTarget(id).catch(() => null)
  if (savedRunId.value === id) savedRunRow.value = row
}, { immediate: true })
const PLACEHOLDER_RUN_NAME = 'Selected Run'
const routeRunName = computed(() =>
  routeQuery('runName') || handed('runName') || normalizeDisplayText(savedRunRow.value?.runName) || PLACEHOLDER_RUN_NAME)

const {
  editableRunName,
  persistedRunName,
  savingRunName,
  saveRunName,
  resetRunNameState,
} = useRunResultName({
  savedRunId,
  fallbackRunName: routeRunName,
  canEditTenantSettings,
  setLoadError: (message) => {
    loadError.value = message
  },
})

const runName = computed(() => editableRunName.value || routeRunName.value)
const file1SystemLabel = computed(() => routeQuery('file1SystemLabel') || handed('file1SystemLabel') ||
  (savedRunRow.value ? savedRunSystemLabel(savedRunRow.value, savedRunRow.value.defaultFile1SystemEnumId) : '') || 'System 1')
const file2SystemLabel = computed(() => routeQuery('file2SystemLabel') || handed('file2SystemLabel') ||
  (savedRunRow.value ? savedRunSystemLabel(savedRunRow.value, savedRunRow.value.defaultFile2SystemEnumId) : '') || 'System 2')
const diffDetailsFile1Label = computed(
  () => savedOutput.value?.file1Label || file1SystemLabel.value || 'File 1',
)
const diffDetailsFile2Label = computed(
  () => savedOutput.value?.file2Label || file2SystemLabel.value || 'File 2',
)
// Difference counts are per SYSTEM, so the bucket cards name the system rather than the endpoint
// the run extracted ("Shopify Order Return References"). The stage timeline and the compared-files
// section keep the full labels above: there the endpoint IS the subject.
const diffDetailsSystemNames = computed(() => darpanSystemNamePair(diffDetailsFile1Label.value, diffDetailsFile2Label.value))
const reconciliationRunRouteContext = computed<ReconciliationRunRouteContext>(() => ({
  savedRunId: savedRunId.value,
  runName: runName.value,
  file1SystemLabel: diffDetailsFile1Label.value,
  file2SystemLabel: diffDetailsFile2Label.value,
}))
const workflowRoute = computed<RouteLocationRaw>(() =>
  buildReconciliationDiffRoute(reconciliationRunRouteContext.value),
)
// Opened from a Lifecycle run (RunFlowchartPage marks the link): back leads to that run.
const lifecycleBackRoute = computed<RouteLocationRaw | null>(() => {
  const id = typeof route.query.fromLifecycle === 'string' ? route.query.fromLifecycle.trim() : ''
  if (!id) return null
  const run = typeof route.query.fromLifecycleRun === 'string' ? route.query.fromLifecycleRun.trim() : ''
  return { name: 'reconciliation-run-flowchart', params: { reconciliationId: id, ...(run ? { reconciliationExecutionId: run } : {}) } }
})

const runHistoryRoute = computed<RouteLocationRaw>(() =>
  buildReconciliationRunHistoryRoute(reconciliationRunRouteContext.value),
)
const runSettingsId = computed(() =>
  savedOutput.value?.reconciliationMappingId?.trim() ||
  savedOutput.value?.ruleSetId?.trim() ||
  savedOutput.value?.savedRunId?.trim() ||
  savedRunId.value,
)
const canOpenRunSettings = computed(() => canEditTenantSettings.value && Boolean(runSettingsId.value))

// Step timeline (recon observability Phase 4). In live mode the run id comes straight from the route; on the saved-result
// route from the run the result names (DAR-BE-384), else the recent-results cache when it already holds this file (a
// backend before DAR-BE-384). The store poll self-terminates once the run status is terminal.
const resultRunId = ref('')
const polledTimelineRunIds = new Set<string>()
const timelineRunResultId = computed(() =>
  routeRunResultId.value || resultRunId.value ||
  normalizeDisplayText(runResultsStore.getByFileName(outputFileName.value)?.reconciliationRunResultId),
)
// Sync pulse (DAR-BE-328): the orders the pulse had already flagged when this run started, read once per run.
// A failure or a run with no pair shows nothing.
const pulseFlags = ref<Record<string, string>>({})
const pulseSyncPairId = ref('')
watch(timelineRunResultId, async (runId) => {
  pulseFlags.value = {}
  pulseSyncPairId.value = ''
  if (!runId) return
  try {
    const response = await pulseFacade.getRunPulseFlags({ reconciliationRunResultId: runId })
    if (timelineRunResultId.value !== runId || response?.ok === false || !response?.syncPairId) return
    pulseFlags.value = response.flags ?? {}
    pulseSyncPairId.value = response.syncPairId
  } catch {
    // no flags: the rows read as before
  }
}, { immediate: true })
function pulseFlagFor(recordId: unknown): string {
  const stamp = typeof recordId === 'string' ? pulseFlags.value[recordId] : undefined
  return stamp ? formatClockTime(stamp) : ''
}
// The row's mark, written whole in script: a record row is named by its record, so no fixed words sit in its template.
function pulseMark(recordId: unknown): string {
  const at = pulseFlagFor(recordId)
  return at ? `flagged by sync pulse ${at}` : ''
}
const runStatus = computed(() =>
  timelineRunResultId.value ? runResultsStore.getRunStatus(timelineRunResultId.value) : null,
)
const runStatusEnumId = computed(() => normalizeDisplayText(runStatus.value?.statusEnumId))
// Read in both modes. A run whose rules did not fully evaluate ends FAILED after it wrote its result
// (runSavedRunDiff), so the page can open on the file of a failed run: its counts must not read as clean.
const runFailed = computed(() => runStatusEnumId.value === 'AUT_STAT_FAILED')
// Active until the first poll response proves otherwise — synthesized pending steps only make
// sense while the run can still reach them.
const liveRunActive = computed(() =>
  Boolean(liveRunResultId.value) && (runStatus.value == null || isActiveRunStatus(runStatusEnumId.value)))

const {
  displayedRunSteps,
  failedStepStageLabel,
  stepStatusLabel,
  stepStageLabel,
  stepDurationLabel,
} = useRunStepTimeline({
  runStatus,
  liveRunActive,
  file1Label: diffDetailsFile1Label,
  file2Label: diffDetailsFile2Label,
})

const { showCancelRun, cancelRequested, cancelConfirming, cancelError, cancelRun } = useRunCancel({
  liveRunResultId,
  runStatus,
  liveRunActive,
  canRun: canRunActiveTenantReconciliation,
})

// A terminal status that is not a clean finish is said in both modes; the rest is live progress.
const TERMINAL_RUN_NOTES: Record<string, string> = {
  AUT_STAT_CANCELLED: 'Run cancelled.',
  AUT_STAT_NO_DATA: 'Run finished with no data to compare.',
  // DAR-BE-415: the steps say which records and why
  AUT_STAT_PARTIAL: 'Run finished, but some records were left unchecked.',
  AUT_STAT_SKIP_DUP: 'Run skipped — this window was already processed.',
}
const runNote = computed(() => {
  const terminalNote = TERMINAL_RUN_NOTES[runStatusEnumId.value]
  if (terminalNote) return terminalNote
  if (!liveRunResultId.value || runFailed.value) return ''
  if (!liveRunActive.value) return 'Run finished. Open run history to view the saved result.'
  if (cancelRequested.value) return 'Stopping this run — it ends at the next step boundary.'
  return 'Results will appear here when this reconciliation finishes.'
})

// DAR-BE-163: a failed run retries from the step it failed at; the steps that finished (a 17-minute
// HotWax read) are reused, not run again.
const { retrying, retry } = useRunRetry()
const showRetryRun = computed(() =>
  runFailed.value && Boolean(liveRunResultId.value) && canRunActiveTenantReconciliation.value && Boolean(savedRunId.value))
const retryLabel = computed(() => (failedStepStageLabel.value ? `Retry from ${failedStepStageLabel.value}` : 'Retry'))

// `errorMessage` is capped at 255 chars server-side to fit a text-medium column, which cuts real
// Spark/service errors off mid-sentence — routinely losing the half that names the fix (the
// "Did you mean [...]" suggestion sat just past the cut). The run row already stores the full text
// in `errorDetail`, so prefer it and keep the truncated copy only as a fallback for older rows.
const runFailureText = computed(() => (
  normalizeDisplayText(runStatus.value?.errorDetail)
  || normalizeDisplayText(runStatus.value?.errorMessage)
  || (liveRunResultId.value ? 'Run failed before any results were produced.' : 'Run failed. These results may be incomplete.')
))

// Files populate as extract stages land them on the run row; the poll carries the same
// sourceDetails shape the saved-result payload uses, so the existing section renders both.
watch(runStatus, (status) => {
  if (!liveRunResultId.value) return
  runSourceDetails.value = status?.sourceDetails ?? null
})


const {
  showNotifyMe,
  notifySubscribed,
  notifyButtonLabel,
  notifyBusy,
  notifyError,
  notifyPickerOpen,
  notifyPickerLoading,
  notifyPickerSpaces,
  notifyPickerOptions,
  toggleNotifyMe,
  closeNotifyPicker,
  pickDefaultAndSubscribe,
} = useRunNotifyMe({
  runId: timelineRunResultId,
  runStatus,
  refreshRunStatus: (runId) => runResultsStore.refreshRunStatus(runId),
})

watch(timelineRunResultId, (runResultId) => {
  if (!runResultId || polledTimelineRunIds.has(runResultId)) return
  polledTimelineRunIds.add(runResultId)
  void runResultsStore.startRunStatusPoll(runResultId)
}, { immediate: true })


const {
  runSourceDetails,
  runSourceFiles,
  isApiRunSource,
  runSourceModeLabel,
  runSourceDateRangeLabel,
  runSourceDateRangeDetail,
  resetRunSourceDetails,
} = useRunResultSourceDetails({
  file1Label: diffDetailsFile1Label,
  file2Label: diffDetailsFile2Label,
})

const {
  downloadableOutputFile,
  sourceDownloadError,
  downloadingSourceFilePath,
  resultDownloadError,
  downloadingSavedResult,
  downloadRunSourceFile,
  downloadSavedResult,
  resetDownloadState,
} = useRunResultDownloads({ outputFileName })

const {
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
  goToDiffDetailsPage,
  clearDiffDetailsSearch,
  selectRuleFilter,
  selectedRecordState,
  recordStateCounts,
  remindDays,
  setRecordAcknowledgement,
  expectedFilter,
  expectedCount,
} = useRunResultDifferences({
  outputFileName,
  onLoadError: (message) => {
    loadError.value = message
  },
})

// A single-sided run (scopeMode EVALUATE) has no second system, so "Missing from <system>" names
// nothing. Read from the run DOCUMENT rather than the resolved label: diffDetailsFile2Label falls
// back through the route query, which carries file2SystemLabel=System+2, so it is never empty and
// cannot be the signal. The document writes file2Label null and both onlyIn* counts null.
// The DOCUMENT being rendered is the authority. Until it has loaded the answer is "unknown", which
// renders as two-sided — the shape every existing run has. The run's counts record says it outright when it is there.
const isSingleSidedResult = computed(() =>
  runCounts.value ? !runCounts.value.twoSided : documentHasSecondSide.value === false,
)

// DAR-UI-044. A run whose scope had conclusion rules wrote summary.conclusions; every other run
// (all of them before this, and scopes with no rules) keeps the page exactly as it was.
const conclusionsEnabled = computed(() => diffDetailsSummary.value.conclusions?.enabled === true)
// DAR-BE-404 OC-3. The tiles read the run's stored counts record as-is: the page computes no total or bucket of
// its own, so the result page, history, the notification and the dashboard all show one number for a run.
// "Missing from <file 1 system>" = missingInFile1 (rows only the second side has), "Missing from <file 2 system>" =
// missingInFile2, "Rule differences" = rule, "Duplicated" = duplicate (repeated keys, both sides), Findings = total.
// The facets stay row counts for filtering the table: a tile click still filters to its bucket's rows.
// Fallback, to delete once every deployed backend sends counts: an older backend's descriptor has none, so the tiles
// keep its whole-document bucket facets and summary total.
const tileCounts = computed(() => {
  const counts = runCounts.value
  if (counts) {
    return {
      file1: counts.missingInFile1 ?? 0,
      file2: counts.missingInFile2 ?? 0,
      rule: counts.rule,
      duplicate: counts.duplicate,
      total: counts.total,
    }
  }
  const facets = diffDetailBucketCounts.value
  return {
    file1: facets['file-1'],
    file2: facets['file-2'],
    rule: facets.rule,
    duplicate: facets.duplicate,
    total: diffDetailsSummary.value.totalDifferences ?? diffTotalCount.value,
  }
})
const overviewDiffDetailBuckets = computed<DiffDetailBucketCard[]>(() => {
  const { rule: ruleDifferenceCount, duplicate: duplicateCount } = tileCounts.value

  // One population, one tile. No "screened out" count beside it: the rows that did not survive the
  // extractor's own gate are not findings, and putting them back on screen re-opens the question the
  // gate exists to settle.
  if (isSingleSidedResult.value) {
    return [{
      key: 'findings',
      label: 'Findings',
      count: tileCounts.value.total,
      testId: 'diff-bucket-findings',
    }]
  }

  return [
    {
      key: 'file-1',
      bucketKey: 'file-1',
      label: `Missing from ${diffDetailsSystemNames.value.file1}`,
      count: tileCounts.value.file1,
      testId: 'diff-bucket-file-1',
    },
    {
      key: 'file-2',
      bucketKey: 'file-2',
      label: `Missing from ${diffDetailsSystemNames.value.file2}`,
      count: tileCounts.value.file2,
      testId: 'diff-bucket-file-2',
    },
    ...(ruleDifferenceCount > 0
      ? [{
          key: 'rule',
          bucketKey: 'rule' as const,
          label: 'Rule differences',
          count: ruleDifferenceCount,
          testId: 'diff-bucket-rule',
        }]
      : []),
    ...(duplicateCount > 0
      ? [{
          key: 'duplicate',
          bucketKey: 'duplicate' as const,
          label: 'Duplicated',
          count: duplicateCount,
          testId: 'diff-bucket-duplicate',
        }]
      : []),
  ]
})
// DAR-UI-172. The columns, as the audit's: column 1 is the run's result — Run health first, then the run's conclusions
// (Unexplained last; hidden causes are not on the page, the backend drops them from the file and the counts), else its
// buckets, or with "By Rule" its rules. Column 2 lists the picked one's records (or the steps, on Run health); column 3
// draws the picked record. A run with nothing to list opens on Run health.
const HEALTH_GROUP = 'health'
// DAR-BE-427 (Aditi 2026-12-09): expected rows are not findings and count in nothing; they stay listed apart, under Expected.
const EXPECTED_GROUP = 'expected'
type ResultBy = 'result' | 'rule'
const resultBy = ref<ResultBy>('result')

interface ResultGroup {
  key: string
  label: string
  /** The rail's word for it, while a record is open. */
  short: string
  sub: string
  /** The rail's count, or Run health's mark. */
  mark: string
  attention: boolean
  count: number
  testId: string
}

const RUN_STATUS_WORDS: Record<string, string> = {
  AUT_STAT_PENDING: 'Waiting',
  AUT_STAT_RUNNING: 'Running',
  AUT_STAT_SUCCESS: 'Done',
  AUT_STAT_FAILED: 'Failed',
  AUT_STAT_NO_DATA: 'No data',
  AUT_STAT_CANCELLED: 'Cancelled',
  AUT_STAT_SKIP_DUP: 'Skipped',
  AUT_STAT_PARTIAL: 'Partial',
}
const runDuration = computed(() => formatRunStepDuration(runStatus.value?.startedDate, runStatus.value?.completedDate))
// The mockup's line under Run health: "done · 8 steps · 1m 16s", "running · Extracting NetSuite", "failed at Comparing records".
const healthSub = computed(() => {
  if (runFailed.value) return failedStepStageLabel.value ? `failed at ${failedStepStageLabel.value}` : 'failed'
  if (liveRunActive.value) {
    const running = displayedRunSteps.value.find((step) => step.statusEnumId === 'AUT_STAT_RUNNING')
    return running ? `running · ${stepStageLabel(running)}` : 'running'
  }
  const status = (RUN_STATUS_WORDS[runStatusEnumId.value] ?? (savedOutput.value ? 'Done' : '')).toLowerCase()
  const steps = displayedRunSteps.value.filter((step) => step.statusEnumId !== 'AUT_STAT_PENDING').length
  return [status, steps ? `${steps} ${steps === 1 ? 'step' : 'steps'}` : '', runDuration.value].filter(Boolean).join(' · ')
})
const healthMark = computed(() => {
  if (runFailed.value) return '!'
  if (liveRunActive.value) return '…'
  return TERMINAL_RUN_NOTES[runStatusEnumId.value] ? '—' : '✓'
})
const healthGroup = computed<ResultGroup>(() => ({
  key: HEALTH_GROUP,
  label: 'Run health',
  short: 'Health',
  sub: healthSub.value,
  mark: healthMark.value,
  attention: runFailed.value,
  count: 0,
  testId: 'run-result-health',
}))

function countGroup(key: string, label: string, short: string, count: number, testId: string): ResultGroup {
  return { key, label, short, sub: `${count.toLocaleString('en-US')} ${count === 1 ? 'record' : 'records'}`, mark: count.toLocaleString('en-US'), attention: false, count, testId }
}
const expectedGroups = computed<ResultGroup[]>(() => expectedCount.value > 0
  ? [countGroup(EXPECTED_GROUP, 'Expected', 'Expected', expectedCount.value, 'run-result-expected')]
  : [])
const resultGroups = computed<ResultGroup[]>(() => {
  if (!savedOutput.value) return [healthGroup.value]
  return [...findingGroups.value, ...expectedGroups.value]
})
const findingGroups = computed<ResultGroup[]>(() => {
  if (resultBy.value === 'rule' && showRuleSelector.value) {
    return [
      healthGroup.value,
      { ...countGroup(`rule:${ALL_RULE_FILTER_KEY}`, 'All', 'All', diffTotalCount.value, 'run-result-rule-all'), ...(ruleSelectorAllDetail.value ? { sub: ruleSelectorAllDetail.value } : {}) },
      ...ruleSelectorOptions.value.map((option) => {
        const group = countGroup(`rule:${option.key}`, option.label, option.label.split(' ')[0] ?? option.label, option.count, `run-result-rule-${option.key}`)
        // DAR-BE-299: a named rule is its name alone; an unnamed one says its formula under it.
        return option.detail ? { ...group, sub: option.detail } : group
      }),
    ]
  }
  // Aditi 2026-12-03: the column names what is wrong (Missing from NetSuite), a concluded run too; a record's conclusion
  // is said on its row and its card. A group of no records is left out: a run that found nothing says so once.
  return [healthGroup.value, ...overviewDiffDetailBuckets.value.filter((bucket) => bucket.count > 0).map((bucket) => countGroup(
    bucket.bucketKey ? `bucket:${bucket.bucketKey}` : bucket.key,
    bucket.label,
    bucket.bucketKey === 'file-1' ? `No ${diffDetailsSystemNames.value.file1}`
      : bucket.bucketKey === 'file-2' ? `No ${diffDetailsSystemNames.value.file2}`
        : bucket.bucketKey === 'rule' ? 'Rules' : bucket.label,
    bucket.count,
    bucket.testId,
  ))]
})
// What opens first: Run health when the run ended short of a clean finish (cancelled, no data, skipped), else the first
// group with records, else Run health. Expected never opens first: a run with only expected rows is a clean run.
const defaultGroup = computed(() => {
  if (TERMINAL_RUN_NOTES[runStatusEnumId.value]) return HEALTH_GROUP
  const listed = resultGroups.value.filter((group) => group.key !== HEALTH_GROUP && group.key !== EXPECTED_GROUP && group.count > 0)
  return listed[0]?.key ?? HEALTH_GROUP
})
// DAR-UI-176: the picked group and record live in the address too, so a reload (and the agent beside it) keeps them.
const pickedGroup = ref<string | null>(queryString('group'))
const activeGroup = computed(() =>
  pickedGroup.value && resultGroups.value.some((group) => group.key === pickedGroup.value) ? pickedGroup.value : defaultGroup.value)
const activeGroupLabel = computed(() => resultGroups.value.find((group) => group.key === activeGroup.value)?.label ?? '')
const activeGroupSub = computed(() => resultGroups.value.find((group) => group.key === activeGroup.value)?.sub ?? '')
// The group's detail: what its records are, in a line (a rule group's own words are its sub).
const activeGroupMeaning = computed(() => {
  const { file1, file2 } = diffDetailsSystemNames.value
  switch (activeGroup.value) {
    case 'bucket:file-1': return `In ${file2}, not in ${file1}.`
    case 'bucket:file-2': return `In ${file1}, not in ${file2}.`
    case 'bucket:rule': return 'In both, with a field that differs.'
    case 'bucket:duplicate': return 'More than one record in one system shares its key.'
    case EXPECTED_GROUP: return 'Expected, so not counted.'
    default: return ''
  }
})
/** A finished run's result with nothing in any group. */
const noFindings = computed(() => Boolean(savedOutput.value) && resultBy.value === 'result' && findingGroups.value.length === 1)

function pickGroup(key: string): void {
  pickedGroup.value = key
  pickedRecordKey.value = null
  writeQuery({ group: key, record: undefined })
}
function pickRecord(key: string): void {
  pickedRecordKey.value = key
  writeQuery({ group: activeGroup.value, record: key })
}
function chooseResultBy(by: ResultBy): void {
  if (by === resultBy.value) return
  resultBy.value = by
  pickedGroup.value = null
  if (by === 'result') selectRuleFilter(ALL_RULE_FILTER_KEY)
}
// The records the picked group names, asked of the server through the list's own filters; a filter already set is left.
watch(activeGroup, (key) => {
  const [kind, value = ''] = key.split(/:(.*)/s)
  expectedFilter.value = key === EXPECTED_GROUP ? 'only' : 'exclude'
  if (key === EXPECTED_GROUP) {
    // every expected row, whatever bucket or rule a pick left
    if (resultBy.value === 'rule') selectRuleFilter(ALL_RULE_FILTER_KEY)
    else if (selectedDiffBuckets.value.length !== DIFF_BUCKET_ORDER.length) selectedDiffBuckets.value = [...DIFF_BUCKET_ORDER]
  } else if (kind === 'bucket') {
    const bucket = value as DiffBucketKey
    if (selectedDiffBuckets.value.length !== 1 || selectedDiffBuckets.value[0] !== bucket) selectedDiffBuckets.value = [bucket]
  } else if (kind === 'rule') {
    // A rule names its own buckets (All: every bucket), so the bucket a Result pick left is replaced too.
    selectRuleFilter(value)
  } else if (key === 'findings' && selectedDiffBuckets.value.length !== DIFF_BUCKET_ORDER.length) {
    selectedDiffBuckets.value = [...DIFF_BUCKET_ORDER]
  }
}, { immediate: true })

const showRecordSearch = computed(() => Boolean(savedOutput.value) && (showDiffDetailsToolbar.value || diffTotalCount.value + expectedCount.value > 0))
const recordSystems = computed(() => ({
  file1: diffDetailsSystemNames.value.file1,
  file2: diffDetailsSystemNames.value.file2,
  singleSided: isSingleSidedResult.value,
}))
interface RecordListRow {
  row: (typeof diffDetailRows.value)[number]
  card: RunRecordCardModel
  orderName: string
  /** A duplicated key's record: its system and own id ("NetSuite SO1545178"), so the key's rows read apart. */
  copyLine: string
}
// Aditi 2026-12-03: a duplicated key's records are one finding, so each of its rows draws the key's card ("Order in
// NetSuite 2 times"); each is still its own row, named by its system and id, so a group's count is the rows it lists.
const recordRows = computed<RecordListRow[]>(() => {
  const byKey = new Map<string, Array<(typeof diffDetailRows.value)[number]>>()
  diffDetailRows.value.forEach((row) => {
    if (row.duplicateSide) byKey.set(row.recordId, [...(byKey.get(row.recordId) ?? []), row])
  })
  return diffDetailRows.value.map((row) => {
    const label = conclusionsEnabled.value ? row.conclusion?.label ?? '' : activeGroupLabel.value
    const card = row.duplicateSide
      ? runDuplicateCard(byKey.get(row.recordId) ?? [row], recordSystems.value, label)
      : runRecordCard(row, recordSystems.value, label)
    return {
      row,
      card,
      orderName: row.orderName && !card.subject.endsWith(row.orderName) ? row.orderName : '',
      copyLine: row.duplicateSide ? duplicateRowLine(row, recordSystems.value) : '',
    }
  })
})
// A record draws only once it is picked, and a pick holds while it is still listed; until then the detail is the group's.
// A pick folds column 1 to its rail, as opening a finding does on the audit; picking the group again unfolds it.
const pickedRecordKey = ref<string | null>(queryString('record'))
const pickedRecord = computed(() => recordRows.value.find((record) => record.row.rowKey === pickedRecordKey.value) ?? null)
const activeRecord = computed<RecordListRow | null>(() =>
  activeGroup.value === HEALTH_GROUP ? null : pickedRecord.value)
// DAR-BE-450. Acknowledge a record on the saved run, or reopen it. The row and the pills move when the save lands; the
// list keeps the row until the next read, so the record on screen does not vanish from under the person.
const ackError = ref('')
// DAR-UI-175 (Aditi 2026-12-04: "just keep the name"): as the audit's row, who acknowledged it; the card has the rest.
function ackRowLine(ack: RunRecordAcknowledgement): string {
  return ack.by.label || ack.by.id
}
watch(() => activeRecord.value?.row.rowKey, () => { ackError.value = '' })
async function acknowledgeRecord(recordId: string, note: string, remind: boolean): Promise<void> {
  ackError.value = ''
  try {
    const response = await reconciliationFacade.acknowledgeRunRecord(savedRunId.value, recordId, note, remind)
    if (response.acknowledgement) setRecordAcknowledgement(recordId, response.acknowledgement)
  } catch (error) {
    ackError.value = error instanceof ApiCallError ? error.message : 'That acknowledgement did not save. Try again.'
  }
}
async function reopenRecord(recordId: string): Promise<void> {
  ackError.value = ''
  try {
    await reconciliationFacade.deleteRunRecordAcknowledgement(savedRunId.value, recordId)
    setRecordAcknowledgement(recordId, null)
  } catch (error) {
    ackError.value = error instanceof ApiCallError ? error.message : 'That record did not reopen. Try again.'
  }
}

// As the mockup: column 1 folds to a rail whenever a record is drawn beside it, or (DAR-UI-176) the agent is.
const rail = computed(() => activeRecord.value !== null || agentBeside.value)

// ---------------------------------------------------------------- DAR-UI-176: the agent
// Aditi 2026-12-04: "lets add agent to the run results page too", on every run, audit or not. Shown as the audit page shows
// it: only when the agent is on for the person, their grant is live and they may approve (DAR-BE-292, get#AgentStatus).
const authStore = useAuthStore()
const tenantId = computed(() => authStore.sessionInfo?.activeTenantUserGroupId ?? '')
const agentStatus = ref<GetAgentStatusResponse | null>(null)
const agentOn = computed(() => agentStatus.value?.state === 'ON' && agentStatus.value.grantState === 'LIVE' &&
  agentStatus.value.canApprove === true)
// ?tab=agent opens it; kept here as well, so the switch does not wait on the router.
const agentWanted = ref(queryString('tab') === 'agent')
const agentOpen = computed(() => agentOn.value && agentWanted.value)
// The audit board's breakpoint (AuditColumns, DAR-UI-145): wide enough, the agent gets a column of its own.
const WIDE_QUERY = '(min-width: 1200px)'
const wideMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_QUERY) : null
const wide = ref(wideMedia?.matches ?? false)
const onWideChange = (event: MediaQueryListEvent) => { wide.value = event.matches }
/** The agent in its own column beside the detail. */
const agentBeside = computed(() => agentOpen.value && wide.value)
/** The agent in the detail column's tab, in place of its own content. */
const agentShown = computed(() => agentOpen.value && !wide.value)
const detailTabLabel = computed(() => activeGroup.value === HEALTH_GROUP ? 'Health' : activeRecord.value ? 'Record' : 'Result')
const agentKey = computed(() => `${tenantId.value}:${savedRunId.value}`)
const agentRun = computed<AgentRunScope>(() => ({
  savedRunId: savedRunId.value,
  runResultId: timelineRunResultId.value,
  recordKey: activeRecord.value ? String(activeRecord.value.row.recordId ?? '') : '',
  runName: runName.value,
}))
// The open record, pinned above the thread when the agent takes the record's place.
const agentCard = computed<AgentFindingCard | null>(() => {
  const record = activeRecord.value
  if (!record) return null
  const state = recordStateCounts.value === null ? record.card.kind : record.row.acknowledgement ? 'Acknowledged' : 'Open'
  return { findingId: record.card.subject, badge: { label: state, tone: 'neutral' }, lead: record.card.lead, facts: record.card.basics }
})
function setAgentTab(open: boolean): void {
  agentWanted.value = open
  writeQuery({ tab: open ? 'agent' : undefined })
}
onMounted(() => {
  wideMedia?.addEventListener('change', onWideChange)
  void agentFacade.getAgentStatus({}, pageAbortController.signal)
    .then((status) => { agentStatus.value = status })
    .catch(() => { agentStatus.value = null })
})
onBeforeUnmount(() => wideMedia?.removeEventListener('change', onWideChange))

function queryString(key: string): string | null {
  const value = route.query[key]
  return typeof value === 'string' && value ? value : null
}
/** The address keeps the rest of its query; an undefined value drops that key. */
function writeQuery(changes: Record<string, string | undefined>): void {
  const query: Record<string, unknown> = { ...route.query }
  for (const [key, value] of Object.entries(changes)) {
    if (value) query[key] = value
    else delete query[key]
  }
  void router.replace({ query } as RouteLocationRaw)
}
// DRP-232. A query change keeps this page mounted (the route's queryKeepsPage), so a link to another group or record of
// the open run, from the mascot, Cmd+K or a chat card, is followed here. A pick's own write carries the value the page
// already holds, so it changes nothing.
watch(() => queryString('group'), (group) => { pickedGroup.value = group })
watch(() => queryString('record'), (record) => { pickedRecordKey.value = record })
watch(() => queryString('tab'), (tab) => { agentWanted.value = tab === 'agent' })

// DAR-UI-172. Run health's detail draws one step: the one picked, else the one the run stopped at (failed, running,
// cancelled, no data), else the first read, as the mockup opens on it.
const pickedStepIndex = ref<number | null>(null)
const focusStepIndex = computed(() => {
  const steps = displayedRunSteps.value
  for (const status of ['AUT_STAT_FAILED', 'AUT_STAT_RUNNING', 'AUT_STAT_CANCELLED', 'AUT_STAT_PARTIAL', 'AUT_STAT_NO_DATA']) {
    const index = steps.findIndex((step) => step.statusEnumId === status)
    if (index >= 0) return index
  }
  const firstRead = steps.findIndex((step) => step.stageCode === 'EXTRACT_FILE1')
  return firstRead >= 0 ? firstRead : steps.length ? 0 : -1
})
const activeStepIndex = computed(() => {
  const picked = pickedStepIndex.value
  return picked != null && picked < displayedRunSteps.value.length ? picked : focusStepIndex.value
})
const activeStep = computed(() => displayedRunSteps.value[activeStepIndex.value] ?? null)
// The run's own note, failure and retry belong to the step it stopped at (or stand alone when it recorded none).
const showRunNotes = computed(() => !activeStep.value || activeStepIndex.value === focusStepIndex.value)
const STEP_FILE_SIDES: Record<string, string> = { EXTRACT_FILE1: 'file1', EXTRACT_FILE2: 'file2' }
// A read step offers the file it wrote; a run that recorded no steps (legacy) offers every file it compared.
const activeStepFiles = computed(() => {
  if (!activeStep.value) return runSourceFiles.value
  const side = STEP_FILE_SIDES[activeStep.value.stageCode ?? '']
  return side ? runSourceFiles.value.filter((file) => file.side === side) : []
})

// The facts strip under the name: when it ran, what it read, and each system's records as its read step counted them.
function readCount(stageCode: string): string {
  const step = displayedRunSteps.value.find((candidate) => candidate.stageCode === stageCode)
  if (!step) return '—'
  if (step.statusEnumId === 'AUT_STAT_RUNNING') return 'Reading…'
  return step.recordCount != null ? `${step.recordCount.toLocaleString('en-US')} ${step.recordCount === 1 ? 'record' : 'records'}` : '—'
}
// The group detail's bars, as the audit's check draws them: each system's read, longest full, with its file to download.
const groupBars = computed(() => {
  const sides = (isSingleSidedResult.value ? ['file1'] : ['file1', 'file2']) as Array<'file1' | 'file2'>
  const counts = sides.map((side) => ({
    side,
    count: displayedRunSteps.value.find((step) => step.stageCode === (side === 'file1' ? 'EXTRACT_FILE1' : 'EXTRACT_FILE2'))?.recordCount ?? null,
  }))
  if (counts.every((entry) => entry.count == null)) return []
  const max = Math.max(1, ...counts.map((entry) => entry.count ?? 0))
  return counts.map((entry) => ({
    side: entry.side,
    system: diffDetailsSystemNames.value[entry.side],
    count: entry.count != null ? entry.count.toLocaleString('en-US') : '—',
    share: `${Math.round(((entry.count ?? 0) / max) * 100)}%`,
    file: runSourceFiles.value.find((file) => file.side === entry.side && file.canDownload) ?? null,
  }))
})
const runFacts = computed<StaticFact[]>(() => {
  const ranAt = savedOutput.value?.createdDate ?? runStatus.value?.startedDate
  if (!ranAt && !runStatus.value) return []
  const facts: StaticFact[] = [
    { key: 'ran', label: 'Ran', value: ranAt ? formatSavedResultDateTime(ranAt) : '—', testId: 'run-result-ran',
      explain: 'runStartedAt', explainDetail: describeTimeZone(ranAt) },
    // The value is only a calendar day in the viewer's zone; the label's answer carries the exact instants the run read.
    { key: 'read', label: 'Read', value: runSourceDateRangeLabel.value || runSourceModeLabel.value || '—', testId: 'run-result-date-range',
      explain: isApiRunSource.value ? 'apiDateRange' : 'sourceFiles', explainDetail: runSourceDateRangeDetail.value || undefined },
    { key: 'file1', label: diffDetailsSystemNames.value.file1, value: readCount('EXTRACT_FILE1') },
  ]
  if (!isSingleSidedResult.value) facts.push({ key: 'file2', label: diffDetailsSystemNames.value.file2, value: readCount('EXTRACT_FILE2') })
  return facts
})

async function openRunSettings(): Promise<void> {
  if (!canOpenRunSettings.value) return
  await openSavedRunEditor(runSettingsId.value)
}

function resetDiffDetailsState(): void {
  savedOutput.value = null
  resultRunId.value = ''
  resetRunSourceDetails()
  resetDownloadState()
  resetRunNameState()
  documentHasSecondSide.value = null
  diffDetailsSummary.value = {}
  runCounts.value = null
  resetDifferencesState()
}

function buildSavedResultView(
  metadata: GeneratedOutputDifferencesMetadata,
  summary: GeneratedOutputDifferencesSummary,
): SavedResultView {
  const file1LabelValue = normalizeDisplayText(metadata.file1Label) || normalizeDisplayText(file1SystemLabel.value) || 'File 1'
  const file2LabelValue = normalizeDisplayText(metadata.file2Label) || normalizeDisplayText(file2SystemLabel.value) || 'File 2'

  return {
    savedRunId: metadata.savedRunId || metadata.reconciliationMappingId || metadata.ruleSetId || savedRunId.value,
    savedRunName: metadata.savedRunName || metadata.reconciliationMappingName || runName.value,
    reconciliationMappingId: metadata.reconciliationMappingId,
    ruleSetId: metadata.ruleSetId,
    file1Label: file1LabelValue,
    file2Label: file2LabelValue,
    totalDifferences: summary.totalDifferences ?? 0,
    // The instant first: metadata.timestamp is a zone-less wall clock, and parsing it against the
    // browser's zone put a 09:10 UTC run at "Aug 25, 4:40 PM" for an IST viewer on an
    // America/Los_Angeles tenant — wrong by browser-offset + host-offset, so wrong by a different
    // amount for every viewer. The string stays as the fallback for results written before the
    // backend shipped createdDate.
    createdDate: metadata.createdDate ?? metadata.timestamp,
  }
}

const pageAbortController = new AbortController()
let loadSavedResultController: AbortController | null = null

onBeforeUnmount(() => {
  pageAbortController.abort()
  loadSavedResultController?.abort()
  for (const runResultId of polledTimelineRunIds) runResultsStore.stopRunStatusPoll(runResultId)
  polledTimelineRunIds.clear()
})

async function loadSavedResult(): Promise<void> {
  const requestedSavedRunId = savedRunId.value
  const requestedOutputFileName = outputFileName.value

  if (!requestedSavedRunId || !requestedOutputFileName) {
    resetDiffDetailsState()
    loadError.value = 'Saved result details are unavailable without a selected run result.'
    return
  }

  loadSavedResultController?.abort()
  loadSavedResultController = new AbortController()
  const signal = loadSavedResultController.signal

  loading.value = true
  loadError.value = null
  resetDiffDetailsState()

  const firstPage = runResultFirstPage(requestedOutputFileName)
  // DAR-UI-051: a cached draw makes the table usable before the server answers. If the user has moved its
  // filters or page by then, the fresh first page must not replace what they asked for.
  const tableQuery = () => JSON.stringify([
    activeDiffBuckets.value, selectedRuleFilterKey.value, diffDetailsSearch.value, diffPageIndex.value,
    selectedRecordState.value,
  ])
  let drawnTableQuery = ''

  try {
    await cachedRead(firstPage.key, () => firstPage.fetch(signal), (response) => {
      if (savedRunId.value !== requestedSavedRunId || outputFileName.value !== requestedOutputFileName) return

      const metadata = response.metadata ?? {}
      resultRunId.value = normalizeDisplayText(metadata.reconciliationRunResultId)
      const summary = response.summary ?? {}
      const descriptor = buildSavedResultView(metadata, summary)

      savedOutput.value = descriptor
      downloadableOutputFile.value = response.outputFile ? { ...response.outputFile } : null
      runSourceDetails.value = response.outputFile?.sourceDetails ?? null
      // A cached draw makes the name editable early: a rename already under way survives the fresh answer.
      const nextRunName = descriptor.savedRunName || routeRunName.value
      if (editableRunName.value === persistedRunName.value) editableRunName.value = nextRunName
      persistedRunName.value = nextRunName
      documentHasSecondSide.value = Boolean(normalizeDisplayText(metadata.file2Label))
      runCounts.value = response.counts ?? null
      diffDetailsSummary.value = {
        totalDifferences: descriptor.totalDifferences,
        conclusions: summary.conclusions,
      }
      if (!diffControlsReady.value || tableQuery() === drawnTableQuery) applyDifferencesResponse(response, true)
      diffControlsReady.value = true
      drawnTableQuery = tableQuery()
      loading.value = false
    })
    void shortenAddress(requestedSavedRunId, requestedOutputFileName, resultRunId.value)
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') return
    if (savedRunId.value !== requestedSavedRunId || outputFileName.value !== requestedOutputFileName) return

    // DAR-UI-061: the run is another tenant's (a tenant switch remounts this page under the new one).
    if (isOtherTenantRecordError(error)) {
      void router.replace({ name: 'hub' })
      return
    }

    resetDiffDetailsState()
    loadError.value = error instanceof ApiCallError ? error.message : 'This saved result got saved somewhere we cannot reach.'
  } finally {
    if (savedRunId.value === requestedSavedRunId && outputFileName.value === requestedOutputFileName) {
      loading.value = false
    }
  }
}

// DAR-UI-157. The long address (links already sent in chat cards and emails) becomes the run's short one, but only once
// the run's own status names this same file: a short address that could not find its result would be worse. The run is
// the one the result names (DAR-BE-384); a result no run names keeps its long address.
async function shortenAddress(requestedSavedRunId: string, file: string, runId: string): Promise<void> {
  if (route.name !== 'reconciliation-run-result' || !runId) return
  await runResultsStore.refreshRunStatus(runId).catch(() => undefined)
  const status = runResultsStore.getRunStatus(runId)
  const stillHere = route.name === 'reconciliation-run-result' && savedRunId.value === requestedSavedRunId && outputFileName.value === file
  if (!stillHere || status?.statusEnumId !== 'AUT_STAT_SUCCESS' || normalizeDisplayText(status.resultFileName) !== file) return
  // A name not known yet is not handed over: the short page then asks the saved run, never keeping the placeholder.
  const context = reconciliationRunRouteContext.value
  const known = { ...context, runName: context.runName === PLACEHOLDER_RUN_NAME ? '' : context.runName }
  const next = buildReconciliationRunLiveRoute(known, runId, file) as Exclude<RouteLocationRaw, string>
  void router.replace({ ...next, query: shortRunQuery(route.query) })
}

watch([savedRunId, outputFileName], () => {
  // Live mode has no output file yet: the run-status poll drives the page until the run names its result, which then
  // shows here. There is no saved output to carry the run name either, so the title comes from the route, the opener
  // or the saved run, else the hero shows its generic placeholder for the whole run.
  if (liveRunResultId.value && !outputFileName.value) {
    resetRunNameState()
    return
  }
  void loadSavedResult()
}, { immediate: true })
// A shared short link learns the run's name from the saved run, which can answer after the title was first set: it
// replaces the placeholder, live or finished, never a name being typed.
watch(savedRunRow, () => {
  if (liveRunResultId.value && !outputFileName.value) resetRunNameState()
  else if (persistedRunName.value === PLACEHOLDER_RUN_NAME && editableRunName.value === persistedRunName.value) {
    editableRunName.value = routeRunName.value
    persistedRunName.value = routeRunName.value
  }
})
</script>

<style scoped>
/* DAR-UI-172. The audit board's measures (AuditReportPage.vue, AuditColumns.vue), one level down: the hero is the board's
   head, the columns scroll on their own, a record open folds column 1 to a rail. */
.run-page {
  --static-frame-width: 100%;
}

.run-page :deep(.static-page-panel) {
  gap: 0;
}

/* The hero and the board are one card, as the audit's. */
.run-page :deep(.static-page-hero) {
  padding-bottom: 0;
  border-bottom: 0;
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
}

/* One even step between the facts, the search and the columns (Aditi: "still uneven"). */
.run-page :deep(.static-page-board) {
  gap: var(--space-3);
  padding-top: var(--space-3);
  border-top: 0;
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}

.run-hero-title {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
}

/* As the mockup: a long name wraps in its own space; the icons stay beside it. */
.run-hero-title > :first-child {
  flex: 1;
  min-width: 0;
}

.run-hero-actions {
  flex: none;
}

.run-hero-facts {
  margin-top: var(--space-3);
}

/* The bell while it notifies: the picked tint, not a second icon. */
.run-hero-action--on {
  background: color-mix(in oklab, var(--accent) 12%, var(--surface));
  color: var(--text);
}

.run-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.run-states {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}

/* The audit's pills (AuditReportPage .audit-filter): the search box's height, so the row reads as one line. */
.run-state {
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-1-5);
  min-height: 2.55rem;
  transition: background var(--motion-base) var(--ease-out), border-color var(--motion-base) var(--ease-out);
}

.run-state-count {
  font-size: var(--type-tile-size);
}

.run-search-field {
  position: relative;
  display: flex;
  align-items: center;
}

.run-search {
  width: 16rem;
  max-width: 100%;
  min-height: 2.55rem;
  padding: var(--space-1-5) var(--space-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text);
  font: inherit;
}

.run-search::-webkit-search-cancel-button {
  display: none;
}

.run-search-clear {
  position: absolute;
  right: var(--space-0);
}

.run-columns {
  --run-col-head-height: 3.6rem;
  display: grid;
  /* The mockup's widths: 16rem of result, 19rem of records, the rest for the record. */
  grid-template-columns: 16rem 19rem minmax(0, 1fr);
  height: max(28rem, calc(100dvh - 18rem));
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  overflow: hidden;
  transition: grid-template-columns var(--motion-base) var(--ease-in-out);
}

.run-columns--rail {
  grid-template-columns: 5.5rem 19rem minmax(0, 1fr);
}

/* DAR-UI-176. The agent beside the record, as on the audit board (DAR-UI-145): the result is its rail, the records list
   narrows, and the record and the agent share the rest. Only above the 1200px the page checks, so the minimums fit. */
.run-columns--agent {
  grid-template-columns: 5.5rem minmax(13rem, 0.9fr) minmax(18rem, 1.6fr) minmax(18rem, 1.3fr);
}

.run-detail-tabs {
  display: flex;
  flex: none;
  gap: var(--space-1-5);
}

.run-detail-tabs .app-pill-tab {
  min-height: 2.25rem;
}

.run-agent-slot {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.run-col {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  border-right: 1px solid var(--border-soft);
}

.run-col:last-child {
  border-right: 0;
}

.run-col--detail {
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4) var(--space-4);
}

.run-col-head {
  flex: none;
  box-sizing: border-box;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-1);
  height: var(--run-col-head-height);
  margin: 0;
  padding: 0 var(--space-3);
  border-bottom: 1px solid var(--border-soft);
}

.run-by {
  justify-content: flex-start;
  gap: var(--space-2);
}

.run-by-title {
  margin: 0;
}

.run-by-choice {
  align-self: stretch;
  padding: 0;
  border: 0;
  background: none;
  color: var(--text-dim);
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  cursor: pointer;
}

.run-by-choice:hover,
.run-by-choice--on {
  color: var(--text);
}

.run-row {
  flex: none;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  width: 100%;
  min-height: 2.75rem;
  padding: var(--space-2) var(--space-3);
  border: 0;
  border-bottom: 1px solid var(--border-soft);
  /* A list row is a ruled line, not a button: square, or the global button radius curves the picked fill and the rule. */
  border-radius: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: var(--type-label-size);
  text-align: left;
  cursor: pointer;
  transition: background var(--motion-base) var(--ease-out);
}

button.run-row:hover {
  background: color-mix(in oklab, var(--accent) 5%, var(--surface));
}

.run-row--picked,
button.run-row--picked:hover {
  background: color-mix(in oklab, var(--accent) 12%, var(--surface));
}

.run-row--health {
  border-bottom-color: var(--border);
}

.run-row--record {
  flex-direction: column;
  align-items: stretch;
  gap: var(--space-1);
}

/* A group's detail, as the audit's statement and check panel. */
.run-group {
  display: grid;
  gap: var(--space-3);
  align-content: start;
}

.run-group-title {
  margin: 0;
  font-size: var(--type-body-size);
}

.run-group-check {
  display: grid;
  gap: var(--space-2);
  padding-top: var(--space-3);
  border-top: 1px solid var(--border-soft);
}

.run-group-check h3,
.run-group-check-name {
  margin: 0;
}

.run-group-bars {
  display: grid;
  gap: var(--space-1);
}

.run-group-bar {
  display: grid;
  grid-template-columns: 6rem minmax(0, 1fr) 4rem auto;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--type-meta-size);
}

.run-group-bar > span:nth-child(3) {
  text-align: right;
}

.run-group-bar-track {
  height: 0.5rem;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
  overflow: hidden;
}

.run-group-bar-fill {
  display: block;
  height: 100%;
  background: var(--text-muted);
}

/* A run that found nothing says so once under Run health: a line, not a group to open. */
.run-row--quiet {
  margin: 0;
  color: var(--text-muted);
  cursor: default;
}

/* A step not yet reached reads quieter, as the mockup's pending rows. */
.run-row--dim {
  color: var(--text-muted);
}

.run-row-end {
  flex: none;
  margin-left: auto;
}

.run-row-main {
  display: grid;
  gap: var(--space-00);
  min-width: 0;
}

.run-row-split {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
  min-width: 0;
}

/* The order's name beside the record: full text, as the audit's records column names a finding by its order. */
.run-record-order {
  flex: none;
  color: var(--text);
}

.run-row-sub {
  color: var(--text-muted);
  font-size: var(--type-meta-size);
}

.run-row-chevron {
  color: var(--text-dim);
}

.run-record-subject {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.run-step-error {
  overflow-wrap: anywhere;
}

.run-hot,
.run-rail-count--hot {
  color: var(--text);
}

.run-rail-label {
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-soft);
  font-size: var(--type-eyebrow-size);
  letter-spacing: var(--type-eyebrow-tracking);
  text-transform: uppercase;
}

.run-columns--rail .run-col--1 .run-row {
  flex-direction: column;
  justify-content: center;
  gap: var(--space-00);
  padding: var(--space-2) var(--space-0);
}

.run-rail-count {
  color: var(--text-dim);
}

.run-empty {
  margin: var(--space-3);
  padding: var(--space-3);
  border: 1px dashed var(--border);
  border-radius: var(--radius-md);
  color: var(--text-muted);
  font-size: var(--type-note-size);
}

.run-pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  padding: var(--space-2);
}

.run-pager-next :deep(svg) {
  transform: rotate(180deg);
}

/* Run health's detail: the picked step (mockup S-Done). */
.run-step-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}

.run-step-title {
  margin: 0;
  font-size: var(--type-page-title-size, 1.5rem);
  line-height: 1.3;
}

.run-step-facts {
  display: grid;
  grid-template-columns: 8rem minmax(0, 1fr);
  gap: var(--space-1) var(--space-3);
  margin: 0;
  font-size: var(--type-label-size);
}

.run-step-facts > div {
  display: contents;
}

.run-step-facts dt {
  color: var(--text-muted);
}

.run-step-facts dd {
  margin: 0;
}

.run-step-file {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface);
  font-size: var(--type-meta-size);
}

.run-step-file-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.run-step-file .app-icon-action {
  margin-left: auto;
}

.run-step-error {
  margin: 0;
  padding: var(--space-3);
  border: 1px solid var(--text-soft);
  border-radius: var(--radius-md);
  background: var(--surface);
  font-size: var(--type-meta-size);
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.run-step-note {
  margin: 0;
  padding: var(--space-3);
  border: 1px dashed var(--border);
  border-radius: var(--radius-md);
  color: var(--text-muted);
  font-size: var(--type-label-size);
}

.run-step-retry {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

/* A phone: one column at a time, each at its own height. */
@media (max-width: 760px) {
  .run-columns,
  .run-columns--rail {
    grid-template-columns: 1fr;
    height: auto;
  }

  .run-col {
    border-right: 0;
    border-bottom: 1px solid var(--border-soft);
  }

  .run-columns--rail .run-col--1 {
    display: none;
  }
}
</style>
