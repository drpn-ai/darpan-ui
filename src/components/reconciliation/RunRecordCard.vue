<template>
  <!-- DAR-UI-172. One record of a run, in the audit finding card's order (AuditFindingDetail): its state and the
       Acknowledge icon, label, headline, the four basics, the record's rows under its kind, its
       evidence, then the raw record. DAR-BE-450: acknowledged on the saved run, it stays so on later runs until its remind day. -->
  <div class="run-record-card" data-testid="run-record-card">
    <div v-if="canAcknowledge || (pulseFlag && pulseRoute)" class="run-record-head">
      <StatusBadge
        v-if="canAcknowledge"
        :label="stateBadge.label"
        :tone="stateBadge.tone"
        data-testid="run-record-state"
      />
      <RouterLink v-if="pulseFlag && pulseRoute" class="run-record-sub run-record-pulse" data-testid="diff-details-pulse-flag" :to="pulseRoute">
        flagged by sync pulse {{ pulseFlag }}
      </RouterLink>
      <span class="run-record-head-end">
        <AuditAcknowledgePopover
          v-if="canAcknowledge && !acknowledgement"
          ref="ackNew"
          test-id="run-record-acknowledge"
          :initial="null"
          :remind-days="remindDays ?? 5"
          :open="ackEditing === 'new'"
          @toggle="toggleAck('new')"
          @submit="(note: string, remind: boolean) => submitAck(note, remind)"
          @close="ackEditing = null"
        />
      </span>
    </div>
    <!-- Who acknowledged it and when, the pencil that changes it, Reopen, and the note. DAR-UI-175: folded to the who
         and when line; the line opens the note. -->
    <div v-if="canAcknowledge && acknowledgement" class="run-record-ack" data-testid="run-record-ack-card">
      <div class="run-record-head">
        <button v-if="ackParagraphs.length" type="button" class="run-record-ack-toggle run-record-sub" :aria-expanded="ackOpen" aria-controls="run-record-ack-note" data-testid="run-record-ack-toggle" @click="ackOpen = !ackOpen">
          <AppIcon name="chevronDown" class="run-record-ack-chevron" />
          <span data-testid="run-record-ack-line">{{ ackLine }}</span>
        </button>
        <span v-else class="run-record-sub" data-testid="run-record-ack-line">{{ ackLine }}</span>
        <span class="run-record-head-end">
          <AuditAcknowledgePopover
            ref="ackEdit"
            test-id="run-record-ack-edit"
            :initial="acknowledgement"
            :remind-days="remindDays ?? 5"
            :open="ackEditing === 'edit'"
            @toggle="toggleAck('edit')"
            @submit="(note: string, remind: boolean) => submitAck(note, remind)"
            @close="ackEditing = null"
          />
          <button type="button" class="run-record-text-action" data-testid="run-record-ack-reopen" @click="reopenAck">Reopen</button>
        </span>
      </div>
      <div v-if="ackParagraphs.length" v-show="ackOpen" id="run-record-ack-note" class="run-record-ack-note" data-testid="run-record-ack-note">
        <div v-for="(para, index) in ackParagraphs" :key="index" class="run-record-ack-para" data-testid="run-record-ack-para">
          <span v-if="para.label" class="micro-label run-record-ack-label">{{ para.label }}</span>
          <p>{{ para.text }}</p>
        </div>
      </div>
    </div>
    <InlineValidation v-if="ackError" tone="error" :message="ackError" data-testid="run-record-ack-error" />
    <p class="micro-label run-record-eyebrow" data-testid="run-record-eyebrow">{{ card.eyebrow }}</p>
    <p class="run-record-lead" data-testid="run-record-headline">{{ card.lead }}</p>

    <StaticFactStrip :facts="card.basics" test-id="run-record-basics" />

    <h3 class="micro-label run-record-kind" data-testid="run-record-kind">{{ card.kind }}</h3>
    <dl class="run-record-facts">
      <div v-for="fact in card.details" :key="fact.key" data-testid="run-record-detail">
        <dt>{{ fact.label }}</dt>
        <dd :class="{ 'run-record-muted': fact.value === '—' }">{{ fact.value }}</dd>
      </div>
    </dl>

    <!-- Aditi 2026-12-03 ("show item details too? like SKU and item status"): the order's lines as the audit card lists
         them (DAR-BE-368), each by SKU with every system's word for it, then its quantity. -->
    <template v-if="card.lines.length">
      <h3 class="micro-label run-record-kind">Lines <span class="run-record-fold-count">{{ card.lines.length }}</span></h3>
      <ul class="run-record-lines" data-testid="run-record-lines">
        <li v-for="line in card.lines" :key="line.key" class="run-record-line" data-testid="run-record-line">
          <span>{{ line.label }}<span v-if="line.itemType" class="run-record-sub" data-testid="run-record-line-type"> · {{ line.itemType }}</span></span>
          <span class="run-record-sub">{{ line.statuses.map((said) => `${said.system} ${said.status}`).join(' · ') }}</span>
          <span class="run-record-sub">{{ line.quantity ? `× ${line.quantity}` : '' }}</span>
        </li>
      </ul>
    </template>

    <!-- The audit card's Evidence fold (AuditFindingDetail): each test the conclusion ran on this record, passed out of
         total, open when one failed. The systems' states are the basics above, so they are not said twice. -->
    <details v-if="conclusion?.checks.length" class="run-record-fold" :open="evidenceFailed" data-testid="run-record-evidence">
      <summary v-explain="'runEvidence'" class="micro-label">Evidence <span class="run-record-fold-count">{{ evidenceLine }}</span></summary>
      <ul class="run-record-evidence">
        <li v-for="check in conclusion.checks" :key="check.label" data-testid="conclusion-check">
          <span :class="check.passed ? 'run-record-pass' : 'run-record-hot'" aria-hidden="true">{{ check.passed ? '✓' : '✗' }}</span>
          <span>{{ check.label }}<span class="sr-only">{{ check.passed ? ' passed' : ' failed' }}</span></span>
          <span class="run-record-sub">{{ check.value ?? '' }}</span>
        </li>
      </ul>
    </details>

    <details class="run-record-fold" data-testid="run-record-raw">
      <summary v-explain="'rawRecord'" class="micro-label">Raw record</summary>
      <JsonCollapseViewer v-if="isJsonCollapseValue(rawValue)" class="run-record-raw" :value="rawValue" />
      <pre v-else class="run-record-raw">{{ stringifyDiffJson(rawValue) }}</pre>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import AuditAcknowledgePopover from '../audit/AuditAcknowledgePopover.vue'
import AppIcon from '../ui/AppIcon.vue'
import InlineValidation from '../ui/InlineValidation.vue'
import JsonCollapseViewer from '../ui/JsonCollapseViewer.vue'
import StaticFactStrip from '../ui/StaticFactStrip.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import { vExplain } from '../../directives/vExplain'
import { ackNoteParagraphs, findingStateBadge, shortDate } from '../../lib/auditReport'
import type { RunConclusion, RunRecordAcknowledgement } from '../../lib/api/types'
import { isJsonCollapseValue, stringifyDiffJson } from '../../lib/runResultDiffDetails'
import type { RunRecordCard } from '../../lib/runRecordCard'

const props = defineProps<{
  card: RunRecordCard
  rawValue: unknown
  conclusion?: RunConclusion
  /** Clock time the sync pulse had flagged this order at, before the run started (DAR-BE-328). */
  pulseFlag?: string
  pulseRoute?: RouteLocationRaw
  /** DAR-BE-450. Whether the backend keeps acknowledgements (an older one does not: no badge, no icon). */
  canAcknowledge?: boolean
  acknowledgement?: RunRecordAcknowledgement | null
  remindDays?: number
  /** A save the backend refused, in its words. */
  ackError?: string
}>()

const emit = defineEmits<{
  acknowledge: [note: string, remind: boolean]
  reopen: []
}>()

// The audit's popover, opened from the Acknowledge icon or the pencil; one open at a time, closed on another record.
const ackEditing = ref<'new' | 'edit' | null>(null)
// DAR-UI-175. The acknowledgement's note, folded until its line is clicked; another record starts folded.
const ackOpen = ref(false)
watch(() => props.card, () => { ackEditing.value = null; ackOpen.value = false })
const ackParagraphs = computed(() => ackNoteParagraphs(props.acknowledgement?.note))
function toggleAck(kind: 'new' | 'edit'): void {
  ackEditing.value = ackEditing.value === kind ? null : kind
}
// Focus never falls to the page: a save hands it to the pencil, a reopen to the Acknowledge icon (AuditFindingDetail).
const ackNew = ref<InstanceType<typeof AuditAcknowledgePopover> | null>(null)
const ackEdit = ref<InstanceType<typeof AuditAcknowledgePopover> | null>(null)
function submitAck(note: string, remind: boolean): void {
  ackEditing.value = null
  emit('acknowledge', note, remind)
  void nextTick(() => ackEdit.value?.focus())
}
function reopenAck(): void {
  ackEditing.value = null
  emit('reopen')
  void nextTick(() => ackNew.value?.focus())
}
// The audit's words and tones: Acknowledged neutral, Open as an open finding.
const stateBadge = computed(() => props.acknowledgement ? { label: 'Acknowledged', tone: 'neutral' as const } : findingStateBadge('open'))
const ackLine = computed(() => {
  const ack = props.acknowledgement
  if (!ack) return ''
  const until = ack.remindOn ? ` · until ${shortDate(ack.remindOn)}` : ''
  return `${ack.by.label || ack.by.id} · ${shortDate(ack.at.slice(0, 10))}${until}`
})

const evidenceLine = computed(() => {
  const checks = props.conclusion?.checks ?? []
  return `${checks.filter((check) => check.passed).length}/${checks.length}`
})
const evidenceFailed = computed(() => (props.conclusion?.checks ?? []).some((check) => !check.passed))
</script>

<style scoped>
/* The audit finding card's measures (AuditFindingDetail.vue), so a run's record reads as a finding does. */
.run-record-card {
  display: grid;
  gap: var(--space-2);
}

.run-record-head {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 2rem;
}

.run-record-head-end {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  margin-left: auto;
}

/* DAR-BE-450. As the audit's acknowledgement card (AuditFindingDetail .audit-ack-card). */
.run-record-ack {
  display: grid;
  gap: var(--space-1);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}

/* DAR-UI-175. As the audit card's fold (AuditFindingDetail .audit-ack-toggle). */
.run-record-ack-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: 0;
  border: 0;
  background: transparent;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.run-record-ack-toggle:hover {
  color: var(--text-soft);
}

.run-record-ack-chevron {
  flex: none;
  width: 0.875rem;
  height: 0.875rem;
}

.run-record-ack-toggle[aria-expanded='false'] .run-record-ack-chevron {
  transform: rotate(-90deg);
}

/* DAR-UI-175 (Aditi 2026-12-04 picked D with C's colour): open, the note reads as paragraphs in the muted grey, each
   leading "Word:" a micro label a step dimmer above its text, so a long note sits under the finding, not over it. */
.run-record-ack-note {
  display: grid;
  gap: var(--space-2);
}

.run-record-ack-para {
  display: grid;
  gap: var(--space-00);
}

.run-record-ack-para p {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--type-label-size);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.run-record-ack-label {
  color: var(--text-dim);
}

.run-record-sub {
  color: var(--text-muted);
  font-size: var(--type-meta-size);
}

.run-record-pulse:hover {
  color: var(--text);
}

.run-record-eyebrow,
.run-record-kind {
  margin: 0;
}

.run-record-kind {
  margin-top: var(--space-2);
}

.run-record-lead {
  margin: 0;
  font-size: var(--type-tile-size);
  line-height: 1.5;
}

.run-record-facts {
  display: grid;
  /* The mockup's 7.5rem label column. */
  grid-template-columns: 7.5rem minmax(0, 1fr);
  gap: var(--space-1) var(--space-2);
  margin: 0;
  font-size: var(--type-label-size);
}

.run-record-facts > div {
  display: contents;
}

.run-record-facts dt {
  color: var(--text-muted);
}

.run-record-facts dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.run-record-muted {
  color: var(--text-muted);
}

/* The audit card's line grid (AuditFindingDetail .audit-lines--grid): each line's SKU, statuses and quantity line up. */
.run-record-lines {
  display: grid;
  grid-template-columns: minmax(4rem, max-content) minmax(0, 1fr) max-content;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.run-record-line {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: subgrid;
  gap: var(--space-2);
  align-items: baseline;
  padding: var(--space-1-5) var(--space-2);
  border: 1px solid var(--border-soft);
  border-radius: var(--radius-sm);
  font-size: var(--type-label-size);
  overflow-wrap: anywhere;
}

.run-record-fold {
  margin-top: var(--space-1);
}

/* The audit card's folds: the summary is a label with its count. */
.run-record-fold summary {
  display: flex;
  gap: var(--space-1);
  cursor: pointer;
}

.run-record-fold-count {
  color: var(--text-dim);
}

.run-record-evidence {
  display: grid;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--type-label-size);
}

.run-record-evidence li {
  display: grid;
  grid-template-columns: 1rem minmax(0, 1fr) auto;
  gap: var(--space-2);
  align-items: baseline;
}

.run-record-hot {
  color: var(--text);
}

.run-record-pass {
  color: var(--text-dim);
}

.run-record-text-action {
  padding: 0;
  border: 0;
  background: none;
  color: var(--text-muted);
  font: inherit;
  font-size: var(--type-meta-size);
  cursor: pointer;
}

.run-record-text-action:hover {
  color: var(--text);
}

.run-record-fold[open] summary {
  margin-bottom: var(--space-1);
}

.run-record-raw {
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border-soft);
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text-soft);
  font-size: var(--type-meta-size);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
