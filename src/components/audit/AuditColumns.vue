<template>
  <div class="audit-columns" :class="{ 'audit-columns--rail': rail, 'audit-columns--health': isHealth, 'audit-columns--health-flat': healthFlat, 'audit-columns--agent': agentBeside }" :data-level="level" data-testid="audit-columns">
    <nav class="audit-path" aria-label="Path">
      <button type="button" class="audit-path-step" data-testid="audit-path-top" @click="emit('navigate', { category: undefined, statement: undefined, finding: undefined, source: undefined })">
        {{ report.report.audit.name }}
      </button>
      <span v-if="categoryLabel" class="audit-path-part audit-path-part--2">
        <span aria-hidden="true">›</span>
        <button type="button" class="audit-path-step" data-testid="audit-path-category" @click="emit('navigate', { category, statement: undefined, finding: undefined, source: undefined })">
          {{ categoryLabel }}
        </button>
      </span>
      <span v-if="secondLabel" class="audit-path-part audit-path-part--3">
        <span aria-hidden="true">›</span>
        <button type="button" class="audit-path-step" data-testid="audit-path-statement" @click="emit('navigate', isHealth ? { source } : { statement, finding: undefined })">
          {{ secondLabel }}
        </button>
      </span>
      <span v-if="finding" class="audit-path-part">
        <span aria-hidden="true">›</span>
        <span class="audit-path-step audit-path-step--current">{{ finding }}</span>
      </span>
    </nav>

    <div class="audit-columns-grid">
      <!-- Column 1: Run health, then the categories. A rail while a finding is open, so the evidence gets the room. -->
      <section class="audit-col audit-col--1" aria-label="Categories">
        <!-- DAR-UI-140 (Aditi: the toolbar's By pills were "off visually"). The switch heads the column it regroups; the
             rail (a finding open) keeps the head's height, empty, so the columns still start on one line. -->
        <div class="micro-label audit-col-head audit-by" role="group" aria-label="By" data-testid="audit-by">
          <template v-if="!rail">
            <button
              v-for="choice in BY_CHOICES"
              :key="choice.id"
              type="button"
              class="audit-by-choice"
              :class="{ 'audit-by-choice--on': choice.id === (by ?? 'type') }"
              :aria-pressed="choice.id === (by ?? 'type') ? 'true' : 'false'"
              :data-testid="`audit-by-${choice.id}`"
              @click="emit('by', choice.id)"
            >
              {{ choice.label }}
            </button>
          </template>
        </div>
        <button
          v-for="item in categories"
          :key="item.id"
          type="button"
          class="audit-row"
          :class="{ 'audit-row--picked': item.id === category, 'audit-row--rule': item.id === HEALTH }"
          :aria-label="rail ? `${item.label}, ${item.sub}` : undefined"
          :aria-current="item.id === category ? 'true' : undefined"
          :data-testid="`audit-category-${item.id}`"
          @click="emit('navigate', { category: item.id, statement: undefined, finding: undefined, source: undefined })"
        >
          <template v-if="rail">
            <span class="audit-rail-label">{{ item.short }}</span>
            <span class="audit-rail-count" :class="{ 'audit-rail-count--hot': item.attention }">{{ item.id === HEALTH ? (item.attention ? '!' : item.running ? '…' : '✓') : item.count }}</span>
          </template>
          <template v-else>
            <span class="audit-row-main">
              <span>{{ item.label }}</span>
              <span class="audit-row-sub">{{ item.sub }}</span>
            </span>
            <span class="audit-row-chevron" aria-hidden="true">›</span>
          </template>
        </button>
      </section>

      <template v-if="isHealth">
        <!-- DAR-UI-087. A list of one (only the checks, nothing read) is not a column: the detail takes its room. -->
        <section v-if="!healthFlat" class="audit-col audit-col--2" aria-label="Today's run">
          <h2 class="micro-label audit-col-head">Today's run</h2>
          <button
            v-for="item in sources"
            :key="item.key"
            type="button"
            class="audit-row"
            :class="{ 'audit-row--picked': item.key === source }"
            :data-testid="`audit-source-${item.label}`"
            @click="emit('navigate', { category: HEALTH, source: item.key })"
          >
            <span class="audit-row-main">
              <span>{{ item.label }}</span>
              <span class="audit-row-sub">{{ item.sub }}</span>
            </span>
            <span class="audit-tag" :class="{ 'audit-tag--hot': item.attention, 'audit-tag--empty': item.key === SOURCE_NOT_COVERED, 'audit-tag--running': item.key === SOURCE_RUNNING && !item.attention }">{{ item.tag }}</span>
          </button>
        </section>
      </template>

      <template v-else>
        <section class="audit-col audit-col--2" aria-label="Statements">
          <h2 class="micro-label audit-col-head"><span>Statements</span><span>{{ statements.length }}</span></h2>
          <button
            v-for="item in statements"
            :key="item.id"
            type="button"
            class="audit-row audit-row--statement"
            :class="{ 'audit-row--picked': item.id === statement, 'audit-row--quiet': item.tone === 'clean' }"
            :aria-current="item.id === statement ? 'true' : undefined"
            :aria-label="agentBeside ? `${item.id}, ${item.text}, ${item.badge}` : undefined"
            :title="agentBeside ? item.text : undefined"
            :data-testid="`audit-statement-row-${category}`"
            @click="emit('navigate', { category, statement: item.id, finding: undefined })"
          >
            <span class="audit-row-code">{{ item.id }}</span>
            <span class="audit-row-text">{{ item.text }}<span v-if="statementDraftTag(drafts?.changed[item.id])" class="audit-draft-tag audit-draft-tag--change" :data-testid="`audit-statement-draft-${item.id}`">{{ statementDraftTag(drafts?.changed[item.id]) }}</span></span>
            <span class="audit-count" :class="`audit-count--${item.tone}`">{{ item.badge }}</span>
          </button>
          <!-- DAR-UI-109. A statement a waiting draft adds: drawn, not yet a row to open. -->
          <div v-for="added in addedStatements" :key="`draft-${added.id}`" class="audit-row audit-row--statement audit-row--draft" data-testid="audit-statement-draft-new">
            <span class="audit-row-code">{{ added.id }}</span>
            <span class="audit-row-text">{{ added.text }}</span>
            <span class="audit-draft-tag">draft</span>
          </div>
          <div v-if="!statements.length && !addedStatements.length" class="audit-empty" data-testid="audit-statements-empty">Nothing here for this filter</div>
        </section>

        <section class="audit-col audit-col--3" aria-label="Findings">
          <h2 class="micro-label audit-col-head">
            <span>Findings</span>
            <span class="audit-col-head-end">
              <span data-testid="audit-findings-count">{{ findingsTotal.toLocaleString('en-US') }}</span>
              <!-- DAR-UI-147. Re-check every open finding of this statement now; what was fixed since the morning closes. -->
              <button v-if="statement" type="button" class="app-icon-action" aria-label="Re-check all findings" title="Re-check all findings" data-testid="audit-recheck-statement" data-needs="run" :disabled="!canResolve || rechecking" @click="emit('recheck', statement)">
                <AppIcon name="recheck" />
              </button>
              <button v-if="rows.length" type="button" class="app-icon-action" aria-label="Export findings" title="Export findings" data-testid="audit-export-findings" :disabled="exporting" @click="emit('export', 'statement')">
                <AppIcon name="download" />
              </button>
            </span>
          </h2>
          <template v-for="({ item, key }, index) in rows" :key="key">
            <!-- DAR-UI-089 (Aditi: "make the finding categories collapsable"). A cause's heading folds its findings.
                 DAR-UI-098: orders too, each under its lines' causes. -->
            <button
              v-if="groupLabel(index)"
              type="button"
              class="audit-col-note audit-group-toggle"
              :aria-expanded="!groupFolded(index)"
              data-testid="audit-findings-group"
              @click="toggleGroup(index)"
            >
              <span class="audit-row-chevron audit-group-chevron" aria-hidden="true">›</span>
              <span>{{ groupLabel(index) }}</span>
              <span class="audit-fold-count">{{ groupSize(index) }}</span>
            </button>
            <button
              v-if="!groupFolded(index) || item.id === finding"
              type="button"
              class="audit-row audit-row--finding"
              :class="{ 'audit-row--picked': item.id === finding, 'audit-row--closing': closing.has(item.id) }"
              :aria-current="item.id === finding ? 'true' : undefined"
              :title="item.id"
              data-testid="audit-finding-row"
              @click="emit('navigate', { category, statement, finding: item.id })"
            >
              <span class="audit-row-split">
                <span class="audit-finding-subject">{{ findingRowName(item.headline, recordRows(item.records)) }}</span>
                <span class="audit-row-sub" :class="{ 'audit-hot': item.state === 'open' && !rowAcknowledged(item) }">{{ rowAcknowledged(item) ? 'Acknowledged' : findingStateBadge(item.state).label }} · {{ ageShort(item.ageDays) }}<span v-if="closing.has(item.id)" class="audit-draft-tag" data-testid="audit-finding-closing"> · a draft closes it</span></span>
              </span>
              <!-- DAR-UI-075. An order: what holds it up, under its name. DAR-UI-098: its heading says the cause, so the row names
                   only the order's other causes. -->
              <span v-if="rowAlsoLabel(rows[index]!)" class="audit-row-sub" data-testid="audit-finding-also">{{ rowAlsoLabel(rows[index]!) }}</span>
              <!-- DAR-UI-144. An acknowledged row: who, when and the note's first line. -->
              <span v-if="item.state === 'open' && item.acknowledgement" class="audit-row-sub" data-testid="audit-finding-ack">{{ ackRowLine(item.acknowledgement) }}</span>
              <span class="sr-only">{{ item.id }}</span>
            </button>
          </template>
          <div v-if="statementDoc && !rows.length" class="audit-empty" :data-testid="`audit-statement-empty-${statement}`">
            {{ statementEmpty }}
          </div>
          <InlineValidation v-if="more.error" tone="error" :message="more.error" data-testid="audit-findings-more-error" />
          <div v-if="more.loading && !narrowed" class="audit-empty" data-testid="audit-findings-loading">Loading...</div>
        </section>
      </template>

      <!-- The deepest pick: on Run health the source, else the finding when one is open, else the statement and what checked it. -->
      <section class="audit-col audit-col--detail" :class="isHealth ? 'audit-col--3' : 'audit-col--4'" aria-label="Detail" :data-testid="isHealth ? 'audit-source-detail' : undefined">
        <!-- DAR-UI-108. Its own content and the agent, one tab each, only when the agent is on. -->
        <div v-if="agent && !wide" class="audit-detail-tabs" role="tablist" aria-label="Show" data-testid="audit-detail-tabs">
          <button type="button" role="tab" class="audit-detail-tab app-pill-tab" :aria-selected="agentShown ? 'false' : 'true'" data-testid="audit-tab-detail" @click="emit('agent', false)">{{ detailTabLabel }}</button>
          <button type="button" role="tab" class="audit-detail-tab app-pill-tab" :aria-selected="agentShown ? 'true' : 'false'" data-testid="audit-tab-agent" @click="emit('agent', true)">Agent</button>
        </div>
        <!-- DAR-UI-145. Wide: the agent opens in its own column beside this one, so one switch, not two tabs. -->
        <div v-if="agent && wide" class="audit-detail-tabs">
          <button type="button" class="audit-detail-tab app-pill-tab" :aria-pressed="agentOpen ? 'true' : 'false'" data-testid="audit-agent-toggle" @click="emit('agent', !agentOpen)">Agent</button>
        </div>
        <div v-if="agent && !wide" v-show="agentShown" class="audit-agent-slot" data-testid="audit-agent-slot"><slot name="agent" :card="agentCard" /></div>
        <template v-if="!agentShown">
          <template v-if="isHealth">
            <!-- DAR-UI-085. A play in progress: each run, the checks it feeds, where it is and whether it looks right. -->
            <template v-if="source === SOURCE_RUNNING && progress">
              <h2 class="micro-label">Running now</h2>
              <p class="audit-lead" data-testid="audit-running-lead">{{ progress.activeChecks }} of {{ progress.checks }} checks</p>
              <p class="section-note">Findings arrive as each check finishes.</p>
              <!-- DAR-UI-096. Each run on the design-system card: its steps in run order, a bar only with a percent, its
                   time against its usual only with one. A run that sends no steps keeps its one line. -->
              <article
                v-for="run in progress.active"
                :key="run.run"
                class="card audit-run-card"
                :data-testid="`audit-running-${run.checks[0]}`"
              >
                <div class="audit-detail-head">
                  <h3 class="audit-body">{{ run.run }}</h3>
                  <StatusBadge :label="runBadge(run).label" :tone="runBadge(run).tone" />
                </div>
                <template v-if="progressSteps(run).length">
                  <div
                    v-if="run.progressPercent != null"
                    class="audit-run-bar"
                    role="progressbar"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    :aria-valuenow="barPercent(run)"
                    :aria-label="`${run.run} progress`"
                    data-testid="audit-run-bar"
                  >
                    <span class="audit-run-bar-fill" :style="{ width: `${barPercent(run)}%` }"></span>
                  </div>
                  <ol class="audit-run-steps">
                    <li
                      v-for="step in progressSteps(run, progress?.asOf)"
                      :key="step.key"
                      class="audit-run-step"
                      :class="`audit-run-step--${step.status}`"
                      :data-testid="`audit-run-step-${step.key}`"
                    >
                      <span>{{ step.label }}</span>
                      <span class="audit-run-step-detail">{{ step.detail }}</span>
                    </li>
                  </ol>
                  <span v-if="elapsedLine(run)" class="audit-row-sub" data-testid="audit-run-elapsed">{{ elapsedLine(run) }}</span>
                </template>
                <span v-else-if="progressLine(run) !== runBadge(run).label" class="audit-row-sub">{{ progressLine(run) }}</span>
                <p v-if="run.healthReason" class="section-note">{{ run.healthReason }}</p>
                <!-- DAR-BE-350. A peak period slows reads on purpose: say so beside Slow. -->
                <p v-if="peakLine(run)" class="section-note" data-testid="audit-run-peak">{{ peakLine(run) }}</p>
                <span v-for="label in runCheckLabels(run)" :key="label" class="audit-row-sub">{{ label }}</span>
              </article>
            </template>
            <template v-else-if="source === SOURCE_CHECKS">
              <div class="audit-detail-head">
                <h2 class="micro-label">Checks</h2>
                <!-- DAR-UI-087. One retry for every check that did not run, not one per row; a row's statement keeps its own. -->
                <button
                  v-if="retryable && unrunChecks.length"
                  type="button"
                  class="audit-more"
                  data-testid="audit-retry-unrun"
                  data-needs="run"
                  :disabled="!canResolve || Boolean(retrying?.length)"
                  @click="emit('retry', unrunChecks)"
                >
                  Retry {{ unrunChecks.length }} not run
                </button>
              </div>
              <p class="audit-lead" data-testid="audit-health">{{ checksLead }}</p>
              <!-- DAR-UI-087. Each check by category, not the summary's sentence of ids; a row opens its statement. -->
              <section v-for="group in checkRows" :key="group.id" class="audit-check-group" :data-testid="`audit-check-group-${group.id}`">
                <h3 class="micro-label">{{ group.label }}</h3>
                <div v-for="row in group.rows" :key="row.id" class="audit-check-row" :data-testid="`audit-check-row-${row.id}`">
                  <button
                    type="button"
                    class="audit-check-row-main"
                    :title="row.id"
                    @click="emit('navigate', { category: by === 'priority' ? undefined : row.category, statement: row.statement, finding: undefined, source: undefined })"
                  >
                    <span>{{ row.label || row.id }}</span>
                    <span v-if="row.variants.length" class="audit-row-sub">{{ row.variants.join(' · ') }}</span>
                  </button>
                  <span
                    class="audit-tag"
                    :class="{ 'audit-tag--running': rowRunning(row), 'audit-tag--hot': !rowRunning(row) && row.status !== 'ran' }"
                  >{{ rowTag(row) }}</span>
                </div>
              </section>
            </template>
            <template v-else-if="source === SOURCE_NOT_COVERED">
              <h2 class="micro-label">Not covered</h2>
              <p class="audit-lead">No check reads these</p>
              <dl class="audit-facts">
                <template v-for="id in report.health.notCovered" :key="id">
                  <dt>{{ id }}</dt><dd>{{ statementText(id) }}</dd>
                </template>
              </dl>
            </template>
            <template v-else-if="sourceDoc">
              <h2 class="micro-label">{{ systemLabel(source) }}</h2>
              <p class="audit-lead"><StatusBadge :label="sourceReadBadge(sourceDoc.read).label" :tone="sourceReadBadge(sourceDoc.read).tone" /></p>
              <p v-if="sourceDoc.reason" class="section-note">{{ sourceDoc.reason }}</p>
              <dl class="audit-facts">
                <dt>Records</dt><dd>{{ sourceDoc.records == null ? '—' : sourceDoc.records.toLocaleString('en-US') }}</dd>
                <dt>Read</dt><dd>{{ shortDate(sourceDoc.readAt) || '—' }}</dd>
                <template v-if="sourceDoc.affects.length"><dt>Affects</dt><dd>{{ sourceDoc.affects.join(', ') }}</dd></template>
              </dl>
            </template>
          </template>
          <template v-else>
            <template v-if="finding">
              <AuditFindingDetail
                :finding="finding"
                :finding-doc="findingDoc"
                :finding-loading="findingLoading"
                :finding-error="findingError"
                :order-unit="orderUnit"
                :waiting="waiting"
                :statement="statement"
                :statement-doc="statementDoc"
                :row="findingRow"
                :acknowledgement="acknowledgement"
                :ack-error="ackError"
                :remind-days="remindDays"
                :time-zone="report.report.tenant.timeZone"
                :can-resolve="canResolve"
                :verifying="verifying"
                @verify="emit('verify')"
                @export="emit('export', 'finding')"
                @acknowledge="ack.acknowledge"
                @change-ack="ack.change"
                @reopen-ack="ack.reopen"
              />
            </template>

            <template v-else-if="statementDoc">
              <div class="audit-detail-head">
                <span class="audit-detail-code">{{ statementDoc.id }}</span>
                <span class="audit-tag">{{ statementDoc.weight }}</span>
              </div>
              <p class="audit-lead" data-testid="audit-statement-text">{{ statementDoc.text }}</p>
              <div v-if="statementDoc.status === 'notRun' && !statementDoc.checks.length" class="audit-empty audit-empty--attention" data-testid="audit-statement-no-check">
                {{ statementDoc.reason || 'No check yet' }}
              </div>
              <article v-for="check in statementDoc.checks" :key="check.id" class="audit-check" :data-testid="`audit-check-${check.id}`">
                <div class="audit-detail-head">
                  <h3 class="micro-label">Check</h3>
                  <StatusBadge v-if="runOf(check.id)" :label="runBadge(runOf(check.id)!).label" :tone="runBadge(runOf(check.id)!).tone" />
                  <StatusBadge v-else :label="checkStatusBadge(check.status).label" :tone="checkStatusBadge(check.status).tone" />
                </div>
                <p class="audit-body">{{ check.label }}</p>
                <!-- DAR-UI-085. Running now: where it is, in place of this morning's "did not run". -->
                <p
                  v-if="runOf(check.id)"
                  v-show="progressLine(runOf(check.id)!) !== runBadge(runOf(check.id)!).label"
                  class="section-note"
                  :data-testid="`audit-check-running-${check.id}`"
                >
                  {{ progressLine(runOf(check.id)!) }}
                </p>
                <p v-else-if="check.reason" class="section-note">{{ check.reason }}</p>
                <!-- DAR-UI-086. A check that did not run this morning runs again from what its run already read. -->
                <button
                  v-if="retryable && check.status !== 'ran' && !runOf(check.id)"
                  type="button"
                  class="audit-more"
                  :data-testid="`audit-retry-check-${check.id}`"
                  data-needs="run"
                  :disabled="!canResolve || Boolean(retrying?.includes(check.id))"
                  @click="emit('retry', [check.id])"
                >
                  Retry from last read
                </button>
                <div v-if="comparedBars(check).length" class="audit-bars">
                  <div v-for="bar in comparedBars(check)" :key="bar.system" class="audit-bar" data-testid="audit-compared-bar">
                    <span class="audit-row-sub">{{ bar.system }}</span>
                    <span class="audit-bar-track"><span class="audit-bar-fill" :style="{ width: bar.share }" /></span>
                    <span>{{ bar.count }}</span>
                    <button type="button" class="app-icon-action" :aria-label="`Export ${bar.system} extract`" :title="`Export ${bar.system} extract`" :data-testid="`audit-extract-${bar.key}`" :disabled="exporting" @click="emit('extract', check.id, bar.key)">
                      <AppIcon name="download" />
                    </button>
                  </div>
                </div>
                <p v-if="comparedGap(check)" class="section-note" data-testid="audit-compared-gap">{{ comparedGap(check) }}</p>
                <dl class="audit-facts">
                  <template v-if="check.matchedBy"><dt>Matched by</dt><dd>{{ check.matchedBy }}</dd></template>
                  <template v-if="check.window"><dt>Read</dt><dd>{{ shortRange(check.window.from, check.window.thru) }}</dd></template>
                </dl>
                <!-- D11 (OC53). What the run read that no rule of this check targets: no statement owns it, so it is listed, never counted. -->
                <details v-if="check.outsideRules?.count" class="audit-fold" :data-testid="`audit-outside-${check.id}`">
                  <summary class="micro-label">Not covered by any rule <span class="audit-fold-count">{{ check.outsideRules.count }}</span></summary>
                  <ul class="audit-history">
                    <li v-for="row in check.outsideRules.rows" :key="row.recordKey" data-testid="audit-outside-row">
                      <span>{{ row.recordKey }}</span><span v-if="row.note" class="audit-row-sub">{{ row.note }}</span>
                    </li>
                  </ul>
                  <p v-if="check.outsideRules.omitted" class="section-note" data-testid="audit-outside-more">{{ check.outsideRules.omitted }} more</p>
                  <button v-if="agent" type="button" class="audit-more" :data-testid="`audit-outside-agent-${check.id}`" @click="emit('agent', true)">
                    Explain to the agent
                  </button>
                </details>
              </article>
              <p class="audit-row-sub" data-testid="audit-statement-counts">
                {{ statementDoc.counts.open }} open · {{ statementDoc.counts.newToday }} new · {{ statementDoc.counts.fixedToday }} fixed today<template v-if="statementDoc.waiting"> · {{ statementDoc.waiting }} under an earlier step</template>
              </p>
            </template>

            <div v-else class="audit-empty">Pick a statement</div>
          </template>
        </template>
      </section>

      <!-- DAR-UI-145. Wide: the agent beside the detail. Hidden, not removed, when switched off, so the thread stays. -->
      <section v-if="agent && wide" v-show="agentOpen" class="audit-col audit-col--detail audit-col--agent" aria-label="Agent" data-testid="audit-agent-column">
        <div class="audit-agent-slot" data-testid="audit-agent-slot"><slot name="agent" :card="null" /></div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from '../ui/AppIcon.vue'
import InlineValidation from '../ui/InlineValidation.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import AuditFindingDetail from './AuditFindingDetail.vue'
import type { AgentFindingCard } from './AuditAgentPanel.vue'
import { ackWho, useFindingDetail } from '../../composables/useFindingDetail'
import { useOptimisticAck } from '../../composables/useOptimisticAck'
import type {
  AuditAcknowledgement,
  AuditFindingDocument,
  AuditFindingListItem,
  AuditFindingSummary,
  AuditLevel,
  AuditProgress,
  AuditProgressRun,
  AuditReport,
  AuditWaitingFinding,
} from '../../lib/api/auditTypes'
import { AUDIT_LEVELS } from '../../lib/api/auditTypes'
import {
  checkStatusBadge,
  findingRowName,
  findingStateBadge,
  recordRows,
  shortDate,
  shortRange,
  sourceReadBadge,
  systemLabel,
} from '../../lib/auditReport'
import {
  HEALTH,
  SOURCE_CHECKS,
  SOURCE_NOT_COVERED,
  SOURCE_RUNNING,
  categoryItems,
  checkGroups,
  comparedBars,
  comparedGap,
  countFor,
  findStatement,
  narrowedCounts,
  progressLine,
  progressSteps,
  peakLine,
  elapsedLine,
  priorityItems,
  sourceItems,
  statementFindings,
  findingRows,
  rowAlsoLabel,
  statementItems,
  statementItemsByPriority,
  type AuditFilter,
  type CategoryItem,
  type CheckRow,
  type FindingsMore,
} from '../../lib/auditColumns'
import { statementDraftTag, type BoardDrafts } from '../../lib/agentDrafts'

// DAR-UI-065. The audit report as drill-down columns: categories › statements › findings › the deepest pick. The page
// resolves what is picked (from the URL, else the defaults) and owns the URL; this only draws and asks to navigate.

const props = defineProps<{
  report: AuditReport
  category: string
  statement: string
  finding: string
  source: string
  filter: AuditFilter
  /** DAR-UI-140. Column 1 by record type (default) or by priority; by priority, category holds the level (P0…KNOWN). */
  by?: 'type' | 'priority'
  /** Which column a phone shows: 1 categories, 2 the list, 3 findings (or a source), 4 the open finding. */
  level: number
  findingDoc: AuditFindingDocument | null
  findingLoading: boolean
  findingError: string
  more: FindingsMore
  exporting: boolean
  /** DAR-UI-073. What the toolbar's filters left of the period's findings; null when none is on. */
  narrowed?: AuditFindingListItem[] | null
  /** DAR-UI-098. The toolbar's picked cause: an order with it sits under that heading. */
  cause?: string
  /** DAR-UI-075. The order open in the detail; findingDoc is then its stuck line's (its fix and history). */
  orderUnit?: AuditFindingSummary | null
  /** DAR-BE-250. Later steps' findings on the open finding's order (earliest step wins). */
  waiting?: AuditWaitingFinding[]
  verifying: boolean
  /** DAR-UI-147. A Re-check all is in flight (this statement's or the whole audit's). */
  rechecking?: boolean
  /** DAR-BE-292. The person may re-check a finding (run access); without it there is no Resolve. */
  canResolve?: boolean
  /** DAR-UI-085. What the checks are doing right now; null when nothing was read yet. */
  progress?: AuditProgress | null
  /** DAR-UI-086. The morning on show is today's, so a check that did not run can be retried from its last read. */
  retryable?: boolean
  /** The checks whose retry is being submitted. */
  retrying?: string[]
  /** DAR-UI-108. The agent is on for the person (and their grant live): the deepest column gets an Agent tab. */
  agent?: boolean
  /** DAR-UI-108. The Agent tab is the one showing. */
  agentOpen?: boolean
  /** DAR-UI-109. What the agent's waiting drafts would change. */
  drafts?: BoardDrafts | null
  /** DAR-UI-155. The person signed in: who an acknowledgement is by until the backend's answer replaces it. */
  me?: { id: string; label: string | null } | null
}>()

const emit = defineEmits<{ navigate: [patch: Record<string, string | undefined>]; by: [by: 'type' | 'priority']; export: [what: 'statement' | 'finding']; extract: [check: string, system: string]; verify: []; recheck: [statement: string]; retry: [checks: string[]]; agent: [open: boolean]
  /** DAR-UI-155. Shown at once: the finding's acknowledgement as the person set it (null: reopened), what the backend
   *  holds, and the save's number (the page's patch is that save's, so a later save's is never dropped for it). */
  acknowledging: [findingId: string, acknowledgement: AuditAcknowledgement | null, was: AuditAcknowledgement | null, seq: number]
  /** The backend saved it. */
  acknowledged: [findingId: string, seq: number]
  /** The backend refused it: why, whether it was said here, and what the backend holds, to put back. */
  ackFailed: [findingId: string, reason: string, shown: boolean, held: AuditAcknowledgement | null, seq: number] }>()

// DAR-UI-145 (Aditi: "i like B", artifact QabewkAY8iL1UvVVzqRSZG). A window wide enough gives the agent a column of its
// own beside the detail, so the finding stays in view; a narrower one keeps the Agent tab with the finding pinned in it.
const WIDE_QUERY = '(min-width: 1200px)'
const wideMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_QUERY) : null
const wide = ref(wideMedia?.matches ?? false)
const onWideChange = (event: MediaQueryListEvent) => { wide.value = event.matches }
onMounted(() => wideMedia?.addEventListener('change', onWideChange))
onBeforeUnmount(() => wideMedia?.removeEventListener('change', onWideChange))
/** The agent in its own column beside the detail. */
const agentBeside = computed(() => Boolean(props.agent && props.agentOpen && wide.value))
/** The agent in the deepest column's tab, in place of the detail. */
const agentShown = computed(() => Boolean(props.agent && props.agentOpen && !wide.value))
const closing = computed(() => new Set(props.drafts?.closing ?? []))
const addedStatements = computed(() => (props.drafts?.added ?? []).filter((added) => !added.category || added.category === props.category))

const BY_CHOICES: { id: 'type' | 'priority'; label: string }[] = [{ id: 'type', label: 'Record type' }, { id: 'priority', label: 'Priority' }]
const isHealth = computed(() => props.category === HEALTH)
const rail = computed(() => (!isHealth.value && Boolean(props.finding)) || agentBeside.value)
// DAR-UI-140. The level on show by priority; null by record type and on Run health.
const isLevel = (value: string): value is AuditLevel => (AUDIT_LEVELS as readonly string[]).includes(value)
const levelOn = computed<AuditLevel | null>(() => (props.by === 'priority' && isLevel(props.category) ? props.category : null))
// DAR-UI-073. With the toolbar's filters on, every column counts and lists what they left.
const narrowedBy = computed(() => (props.narrowed ? narrowedCounts(props.narrowed) : null))
const categories = computed<CategoryItem[]>(() => {
  // DAR-UI-140. By priority: the level and its word as plain text ("P0 today"; Aditi: no mark on rows), its count under
  // them. The toolbar's filters narrow the findings column only here; the rail and statements keep the morning's counts.
  if (props.by === 'priority') {
    return priorityItems(props.report, props.progress).map((item) => isLevel(item.id)
      ? { ...item, label: `${item.label} ${item.sub}`, sub: item.count ? `${item.count} open` : 'nothing found' }
      : item)
  }
  const drafted = (props.drafts?.added ?? []).map((added) => added.category).filter((id): id is string => Boolean(id))
  const items = categoryItems(props.report, props.progress, props.filter, drafted)
  const counted = narrowedBy.value
  if (!counted) return items
  return items.map((item) => item.id === HEALTH ? item : { ...item, count: counted.byCategory.get(item.id) ?? 0,
    sub: `${counted.byCategory.get(item.id) ?? 0} found`, attention: (counted.byCategory.get(item.id) ?? 0) > 0 })
})
const sources = computed(() => sourceItems(props.report, props.progress))
const healthFlat = computed(() => isHealth.value && sources.value.length === 1)
const checkRows = computed(() => checkGroups(props.report))
const checksLead = computed(() => {
  const { ran, partial, notRun } = props.report.health.checks
  return [`${ran} of ${ran + partial + notRun} checks ran`, partial ? `${partial} partial` : ''].filter(Boolean).join(' · ')
})
const unrunChecks = computed(() => checkRows.value.flatMap((group) => group.rows).flatMap((row) => row.checks)
  .filter((check) => check.status !== 'ran' && !runOf(check.id)).map((check) => check.id))
function rowRunning(row: CheckRow): boolean {
  return row.checks.some((check) => runOf(check.id))
}
function rowTag(row: CheckRow): string {
  const run = row.checks.map((check) => runOf(check.id)).find(Boolean)
  if (run) return runBadge(run).label.toLowerCase()
  const n = row.checks.length
  if (n > 1 && row.ran > 0 && row.ran < n) return `${row.ran} of ${n} ran`
  return checkStatusBadge(row.status).label.toLowerCase()
}
// DAR-UI-085. The run a check rides on, while it is in flight.
const runByCheck = computed(() => new Map((props.progress?.active ?? []).flatMap((run) => run.checks.map((code) => [code, run] as const))))
function runOf(checkId: string): AuditProgressRun | undefined {
  return runByCheck.value.get(checkId)
}
// The checks a run feeds, by their labels, not their codes.
const labelByCheck = computed(() => new Map(checkRows.value.flatMap((group) => group.rows)
  .flatMap((row) => row.checks.map((check) => [check.id, check.label || check.id] as const))))
function runCheckLabels(run: AuditProgressRun): string[] {
  return [...new Set(run.checks.map((code) => labelByCheck.value.get(code) ?? code))]
}
/** DAR-UI-096. The bar's fill, held to 0..100. */
function barPercent(run: AuditProgressRun): number {
  return Math.min(100, Math.max(0, Number(run.progressPercent) || 0))
}
function runBadge(run: AuditProgressRun): { label: string; tone: 'neutral' | 'warning' | 'danger' } {
  if (run.state === 'queued') return { label: 'Queued', tone: 'neutral' }
  if (run.health === 'stuck') return { label: 'Stuck', tone: 'danger' }
  if (run.health === 'slow') return { label: 'Slow', tone: 'warning' }
  return { label: 'Running', tone: 'neutral' }
}
const sourceDoc = computed(() => props.report.health.sources?.[props.source] ?? null)
const categoryDoc = computed(() => props.report.categories?.[props.category] ?? null)
const statements = computed(() => {
  if (levelOn.value) return statementItemsByPriority(props.report, levelOn.value, props.filter)
  const items = statementItems(categoryDoc.value, props.filter)
  const counted = narrowedBy.value
  return counted ? items.filter((item) => counted.byStatement.has(item.id))
    .map((item) => ({ ...item, badge: String(counted.byStatement.get(item.id)) })) : items
})
const statementDoc = computed(() => (levelOn.value ? (findStatement(props.report, props.statement)?.statement ?? null)
  : (categoryDoc.value?.statements?.[props.statement] ?? null)))
// A statement with no findings: says "Running" while one of its checks is in flight, not "Not run yet".
const statementEmpty = computed(() => {
  const doc = statementDoc.value
  if (!doc) return ''
  if (props.narrowed) return 'No match'
  if (doc.checks.some((check) => runOf(check.id))) return 'Running'
  if (doc.status === 'notRun') return doc.checks.length ? 'Not run yet' : 'No check yet'
  return 'Nothing found'
})
const findings = computed(() => props.narrowed ? props.narrowed.filter((item) => item.statement === props.statement)
  : statementFindings(statementDoc.value, props.more.findings, props.filter))
// DAR-UI-098. The column's rows: every finding under its cause, an order under each of its lines' causes.
const rows = computed(() => findingRows(findings.value, props.cause, levelOn.value ?? undefined))
// What the picked pill counts for the statement (DAR-UI-073), not the 50 the report lists or the pages loaded so far.
// DAR-UI-144. A level's count is of open rows only, so under another pill the rows listed are the count.
const findingsTotal = computed(() => {
  if (levelOn.value) {
    return statementDoc.value && !props.narrowed && props.filter === 'open'
      ? (statementDoc.value.counts.byPriority?.[levelOn.value] ?? 0) : rows.value.length
  }
  return statementDoc.value && !props.narrowed ? countFor(statementDoc.value.counts, props.filter) : findings.value.length
})

// DAR-UI-108. The deepest column's own tab, named for what it shows.
const detailTabLabel = computed(() => {
  if (isHealth.value) return 'Detail'
  if (props.finding) return 'Finding'
  return statementDoc.value ? 'Statement' : 'Detail'
})

const categoryLabel = computed(() => categories.value.find((item) => item.id === props.category)?.label ?? '')
const secondLabel = computed(() =>
  isHealth.value ? (sources.value.find((item) => item.key === props.source)?.label ?? '') : props.statement)

function ageShort(days: number | null | undefined): string {
  return days == null ? '' : `${days}d`
}

// Findings under a statement mostly share a conclusion; findingRows puts them together, so it is said once above them.
const rests = computed(() => rows.value.map((row) => row.cause))
function groupLabel(index: number): string {
  const rest = rests.value[index] ?? ''
  return rest && (index === 0 || rest !== rests.value[index - 1]) ? rest : ''
}

// DAR-UI-089. Causes fold, per statement; the open finding stays in view under its folded heading. DAR-UI-091 (Aditi:
// "by default collapsed"): a cause is folded until opened; a finding with no cause has no heading to open, so it shows.
const opened = ref(new Set<string>())
function groupKey(index: number): string {
  return `${props.statement}|${rests.value[index] ?? ''}`
}
function groupFolded(index: number): boolean {
  return Boolean(rests.value[index]) && !opened.value.has(groupKey(index))
}
function groupSize(index: number): number {
  return rests.value.filter((rest) => rest === rests.value[index]).length
}
function toggleGroup(index: number): void {
  const next = new Set(opened.value)
  const key = groupKey(index)
  if (!next.delete(key)) next.add(key)
  opened.value = next
}

const remindDays = computed(() => props.report.report.acknowledgeRemindDays ?? 5)
// DAR-UI-144/155. The row's acknowledgement, shown at once and saved behind (useOptimisticAck). The board holds the saves:
// a save still queued when the person moves on still tells the page (the mascot says a refusal they did not see).
const ackTarget = computed(() => props.findingDoc?.finding.id ?? props.finding)
const ack = useOptimisticAck({
  finding: () => props.finding,
  target: () => ackTarget.value,
  held: () => {
    const read = props.findingDoc?.finding.acknowledgement
    return read !== undefined ? read : (props.orderUnit?.acknowledgement ?? null)
  },
  remindDays: () => remindDays.value,
  me: () => props.me ?? { id: '', label: 'You' },
  timeZone: () => props.report.report.tenant.timeZone,
  on: {
    shown: (id, next, was, seq) => emit('acknowledging', id, next, was, seq),
    saved: (id, seq) => emit('acknowledged', id, seq),
    refused: (id, reason, shown, held, seq) => emit('ackFailed', id, reason, shown, held, seq),
  },
})
const acknowledgement = ack.acknowledgement
const ackError = ack.error

// DAR-UI-065/081. The finding detail is AuditFindingDetail (DAR-UI-165); the Agent tab's card needs its lead and basics too.
// DAR-UI-140. The finding's row in the column gives its level while the order carries none.
const findingRow = computed(() => findings.value.find((item) => item.id === props.finding) ?? null)
const { lead, basics } = useFindingDetail({
  findingDoc: () => props.findingDoc,
  orderUnit: () => props.orderUnit,
  statement: () => props.statement,
  statementDoc: () => statementDoc.value,
  row: () => findingRow.value,
  acknowledgement: () => acknowledgement.value,
  timeZone: () => props.report.report.tenant.timeZone,
})
// DAR-UI-145. What the Agent tab pins: the open finding's badge, lead and basics. None beside (the finding is in view).
const agentCard = computed<AgentFindingCard | null>(() => {
  const doc = props.findingDoc
  if (!props.finding || !doc || isHealth.value) return null
  return { findingId: props.finding, badge: findingStateBadge(doc.finding.status.state), lead: lead.value, facts: basics.value }
})

function rowAcknowledged(item: AuditFindingSummary): boolean {
  return item.state === 'open' && Boolean(item.acknowledgement && !item.acknowledgement.reminded)
}
// DAR-UI-175 (Aditi 2026-12-04: "just keep the name"): a list row names who acknowledged it; the card has when and the note.
function ackRowLine(ack: AuditAcknowledgement): string {
  return ackWho(ack)
}
function statementText(id: string): string {
  return findStatement(props.report, id)?.statement.text ?? ''
}
</script>

<style scoped>
.audit-columns {
  display: grid;
  gap: var(--space-2);
  --audit-col-head-height: 3.6rem;
}

.audit-path {
  /* DAR-UI-087. The columns show the path on a wide screen; a phone, one column at a time, needs it (below). */
  display: none;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
  color: var(--text-dim);
  font-size: var(--type-meta-size);
}

.audit-path-part {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
}

.audit-path-step {
  padding: 0;
  border: 0;
  background: none;
  color: var(--text-soft);
  font: inherit;
  cursor: pointer;
}

.audit-path-step:hover {
  color: var(--text);
}

.audit-path-step--current {
  color: var(--text);
  cursor: default;
}

.audit-columns-grid {
  display: grid;
  /* The deepest column gets the most room; the lists keep enough for a two-line statement. */
  grid-template-columns: minmax(10rem, 0.8fr) minmax(13rem, 1.1fr) minmax(13rem, 1fr) minmax(18rem, 1.5fr);
  /* DAR-UI-074. Held to the window, less the toolbar and path above it, so each column scrolls on its own and the pills
     stay in view. A phone stacks the columns at their own height (below). */
  height: max(28rem, calc(100dvh - 12rem));
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  overflow: hidden;
  transition: grid-template-columns var(--motion-base) var(--ease-in-out);
}

.audit-columns--rail .audit-columns-grid {
  grid-template-columns: 5.5rem minmax(12rem, 1fr) minmax(12rem, 1fr) minmax(20rem, 2fr);
}

.audit-columns--health .audit-columns-grid {
  grid-template-columns: minmax(10rem, 0.8fr) minmax(13rem, 1.1fr) minmax(18rem, 2.5fr);
}

.audit-columns--health-flat .audit-columns-grid {
  grid-template-columns: minmax(10rem, 0.8fr) minmax(18rem, 3.6fr);
}

/* DAR-UI-145. The agent beside the detail: the categories and statements turn to rails, the findings list narrows, so
   the detail and the agent both get the room to read. Only above the 1200px the page checks, so the minimums fit. */
.audit-columns--agent .audit-columns-grid {
  grid-template-columns: 5.5rem 5.5rem minmax(11rem, 0.9fr) minmax(18rem, 1.6fr) minmax(18rem, 1.3fr);
}

.audit-columns--agent.audit-columns--health .audit-columns-grid {
  grid-template-columns: 5.5rem minmax(11rem, 0.9fr) minmax(18rem, 1.6fr) minmax(18rem, 1.3fr);
}

.audit-columns--agent.audit-columns--health-flat .audit-columns-grid {
  grid-template-columns: 5.5rem minmax(18rem, 1.6fr) minmax(18rem, 1.3fr);
}

/* The statements rail: each row its code and count, the text in its label. The head keeps its height, empty. */
.audit-columns--agent .audit-col--2 .audit-col-head > *,
.audit-columns--agent .audit-col--2 .audit-row-text,
.audit-columns--agent .audit-col--2 .audit-draft-tag {
  display: none;
}

.audit-columns--agent .audit-col--2 .audit-row {
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1);
  padding-inline: var(--space-2);
}

.audit-columns--agent .audit-col--2 .audit-row-code {
  width: auto;
}

.audit-col {
  /* DAR-UI-090. Positioned, so a row's absolute .sr-only text is clipped by the column's scroll instead of stretching the
     page: 919 findings left ~3,500px of blank page under the board. */
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  border-right: 1px solid var(--border-soft);
}

.audit-col:last-child {
  border-right: 0;
}

.audit-col--detail {
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  background: var(--surface-2);
}

/*
 * Every column's first row starts on one line (Aditi: "the column start is not aligned... looks messy"): the column heads
 * and the categories' Run health row share --audit-col-head-height, the head with an icon action (2rem) included.
 */
.audit-col-head {
  flex: none;
  box-sizing: border-box;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-1);
  height: var(--audit-col-head-height);
  margin: 0;
  padding: 0 var(--space-3);
  border-bottom: 1px solid var(--border-soft);
}

/* DAR-UI-140. Column 1's head is the By switch: two words in the head's own type, the picked one in ink (Aditi: "the font
   color change is enough", no rule under it). */
.audit-by {
  justify-content: flex-start;
  gap: 0;
  padding-inline: var(--space-1-5);
}

.audit-by-choice {
  align-self: stretch;
  padding: 0 var(--space-1-5);
  border: 0;
  background: none;
  color: var(--text-dim);
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  cursor: pointer;
}

.audit-by-choice:hover,
.audit-by-choice--on {
  color: var(--text);
}

/* Outranks the rail's row padding (.audit-columns--rail .audit-col--1 .audit-row). */
.audit-columns .audit-col--1 .audit-row.audit-row--rule {
  box-sizing: border-box;
  height: var(--audit-col-head-height);
  min-height: 0;
  padding-block: 0;
}

.audit-row {
  /* Rows keep their height in the scrolling column instead of squeezing to fit it. */
  flex: none;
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

.audit-row:hover {
  background: color-mix(in oklab, var(--accent) 5%, var(--surface));
}

.audit-row--picked,
.audit-row--picked:hover {
  background: color-mix(in oklab, var(--accent) 12%, var(--surface));
}

.audit-row--rule {
  border-bottom-color: var(--border);
}

.audit-row--quiet {
  color: var(--text-muted);
}

.audit-row--statement {
  align-items: flex-start;
}

.audit-row--finding {
  flex-direction: column;
  align-items: stretch;
  gap: var(--space-1);
}

.audit-row-main {
  display: grid;
  gap: var(--space-00);
  min-width: 0;
}

.audit-row-sub {
  color: var(--text-muted);
  font-size: var(--type-meta-size);
}

.audit-more {
  justify-self: start;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: var(--type-meta-size);
  cursor: pointer;
}

.audit-more:hover:not(:disabled) {
  color: var(--text);
}

.audit-row-split {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
}

.audit-finding-subject {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--type-label-size);
}

.audit-col-note {
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--border-soft);
  color: var(--text-muted);
  font-size: var(--type-meta-size);
}

.audit-group-toggle {
  flex: none;
  display: flex;
  align-items: center;
  gap: var(--space-1);
  width: 100%;
  border: 0;
  border-bottom: 1px solid var(--border-soft);
  border-radius: 0;
  background: transparent;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.audit-group-toggle:hover {
  color: var(--text-soft);
}

.audit-group-chevron {
  transform: rotate(90deg);
}

.audit-group-toggle[aria-expanded='false'] .audit-group-chevron {
  transform: none;
}

.audit-col-head-end {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
}

.audit-fold summary {
  display: flex;
  gap: var(--space-1);
  cursor: pointer;
}

.audit-fold-count {
  color: var(--text-dim);
}

.audit-fold[open] summary {
  margin-bottom: var(--space-1);
}

.audit-row-code {
  flex: none;
  width: 2.6rem;
  color: var(--text-muted);
}

.audit-row-text {
  flex: 1;
  min-width: 0;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.audit-row-chevron {
  color: var(--text-dim);
}

.audit-rail-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--text-soft);
  font-size: var(--type-eyebrow-size);
  letter-spacing: var(--type-eyebrow-tracking);
  text-transform: uppercase;
}

.audit-columns--rail .audit-col--1 .audit-row {
  flex-direction: column;
  justify-content: center;
  gap: var(--space-00);
  padding: var(--space-2) var(--space-0);
}

.audit-rail-count {
  color: var(--text-dim);
}

.audit-rail-count--hot,
.audit-hot {
  color: var(--text);
}

/* Open = a filled count, clean = a quiet number. A check that has not run today still shows its count (DAR-UI-149). */
.audit-count {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.5rem;
  height: 1.5rem;
  padding: 0 var(--space-1);
  border: 1px solid transparent;
  border-radius: var(--radius-pill);
  font-size: var(--type-badge-size);
}

.audit-count--open {
  background: var(--accent);
  color: var(--accent-ink);
}

.audit-count--clean {
  color: var(--text-dim);
}

.audit-tag {
  flex: none;
  padding: 0 var(--space-1);
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  color: var(--text-soft);
  font-size: var(--type-badge-size);
}

.audit-tag--hot {
  border-color: var(--accent);
  color: var(--text);
}

.audit-tag--empty {
  border-style: dashed;
  border-color: var(--text-dim);
}

.audit-empty {
  margin: var(--space-3);
  padding: var(--space-3);
  border: 1px dashed var(--border);
  border-radius: var(--radius-md);
  color: var(--text-muted);
  font-size: var(--type-note-size);
}

.audit-col--detail .audit-empty {
  margin: 0;
}

.audit-empty--attention {
  border-color: var(--text-dim);
}

/* DAR-UI-108. The deepest column's two tabs: its own content and the agent. Pills, as the filters above the board. */
.audit-detail-tabs {
  display: flex;
  flex: none;
  gap: var(--space-1-5);
}

.audit-detail-tab {
  min-height: 2.25rem;
}

.audit-agent-slot {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

/* DAR-UI-109. What a waiting draft would change: a dashed new statement, a mark on what it rewords, switches or closes. */
.audit-row--draft {
  outline: 1px dashed var(--border);
  outline-offset: -3px;
  cursor: default;
}

.audit-row--closing {
  box-shadow: inset 2px 0 0 var(--text-muted);
}

.audit-draft-tag {
  color: var(--text-muted);
}

.audit-draft-tag--change::before {
  content: ' → ';
}

.audit-detail-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2);
}

.audit-detail-head .micro-label {
  margin: 0;
}

.audit-check-group {
  display: grid;
}

.audit-check-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1-5) 0;
  border-bottom: 1px solid var(--border-soft);
}

.audit-check-row-main {
  display: grid;
  align-content: center;
  flex: 1;
  min-height: 0;
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  color: var(--text);
  font: inherit;
  font-size: var(--type-label-size);
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.audit-check-row-main:hover {
  color: var(--text-soft);
}

.audit-detail-code {
  font-size: var(--type-heading-size);
}

.audit-lead {
  margin: 0;
  font-size: var(--type-tile-size);
  line-height: 1.5;
}

.audit-body {
  margin: 0;
  font-size: var(--type-label-size);
  line-height: 1.5;
}

.audit-col--detail h3.micro-label,
.audit-col--detail h2.micro-label {
  margin: var(--space-2) 0 0;
}

.audit-facts {
  display: grid;
  /* DRP-245: a long label (R9's return total) wraps at 45% so its value always shows; max-content gave it the row. */
  grid-template-columns: fit-content(45%) minmax(0, 1fr);
  gap: var(--space-1) var(--space-3);
  margin: 0;
  font-size: var(--type-label-size);
}

.audit-facts dt {
  color: var(--text-muted);
  overflow-wrap: anywhere;
}

.audit-facts dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.audit-check {
  display: grid;
  gap: var(--space-1-5);
  padding-top: var(--space-2);
  border-top: 1px solid var(--border-soft);
}

/* DAR-UI-096. A running run on the design-system card (.card gives the padding, border and radius). */
.audit-run-card {
  display: grid;
  gap: var(--space-1-5);
  margin-top: var(--space-2);
}

.audit-run-bar {
  height: 0.25rem;
  border-radius: var(--radius-pill);
  background: var(--border-soft);
  overflow: hidden;
}

.audit-run-bar-fill {
  display: block;
  height: 100%;
  background: var(--accent);
}

.audit-run-steps {
  display: grid;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.audit-run-step {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--space-2);
  font-size: var(--type-meta-size);
  color: var(--text-soft);
}

.audit-run-step-detail {
  color: var(--text-dim);
  font-variant-numeric: tabular-nums;
}

.audit-run-step--failed .audit-run-step-detail {
  color: var(--danger);
}

.audit-bars {
  display: grid;
  gap: var(--space-1);
}

.audit-bar {
  display: grid;
  grid-template-columns: 6rem minmax(0, 1fr) 4rem auto;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--type-meta-size);
}

.audit-bar > span:last-child {
  text-align: right;
}

.audit-bar-track {
  height: 0.5rem;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
  overflow: hidden;
}

.audit-bar-fill {
  display: block;
  height: 100%;
  background: var(--text-muted);
}

.audit-history {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--type-label-size);
}

.audit-history {
  gap: var(--space-1);
}

.audit-history li {
  display: grid;
  grid-template-columns: 7.5rem minmax(0, 1fr);
  gap: var(--space-2);
}

/* A phone shows one column at a time: the deepest the URL names. The path above steps back up. */
@media (max-width: 760px) {
  .audit-columns-grid,
  .audit-columns--rail .audit-columns-grid,
  .audit-columns--health .audit-columns-grid {
    grid-template-columns: minmax(0, 1fr);
    height: auto;
  }

  .audit-col {
    display: none;
    border-right: 0;
  }

  .audit-path {
    display: flex;
  }

  /* No list column: the detail is the second step. */
  .audit-columns--health-flat[data-level='2'] .audit-col--3 {
    display: flex;
  }

  .audit-columns[data-level='1'] .audit-col--1,
  .audit-columns[data-level='2'] .audit-col--2,
  .audit-columns[data-level='3'] .audit-col--3,
  .audit-columns[data-level='3'] .audit-col--4,
  .audit-columns[data-level='4'] .audit-col--4 {
    display: flex;
  }

  .audit-columns[data-level='3'] .audit-col--4 {
    border-top: 1px solid var(--border);
  }

  /* The path names only the columns the phone has walked through, not the defaults a desktop would show. */
  .audit-columns[data-level='1'] .audit-path-part--2,
  .audit-columns[data-level='1'] .audit-path-part--3,
  .audit-columns[data-level='2'] .audit-path-part--3 {
    display: none;
  }
}

/* DAR-UI-085. A play in progress: muted text inside the usual solid 1px lines (dashed means empty in this design system,
   and a running check is not empty). Run health says "running" in words; nothing on the page moves. */
.audit-tag--running {
  color: var(--text-muted);
}

@media (prefers-reduced-motion: reduce) {
  .audit-columns-grid,
  .audit-row {
    transition: none;
  }
}
</style>
