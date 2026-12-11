<template>
  <p v-if="findingLoading" class="section-note">Loading finding...</p>
  <InlineValidation v-if="findingError" tone="error" :message="findingError" data-testid="audit-finding-error" />
  <template v-if="findingDoc">
    <div class="audit-detail-head">
      <StatusBadge :label="detailBadge.label" :tone="detailBadge.tone" />
      <span class="audit-col-head-end">
        <span class="audit-row-sub">{{ sinceLine }}</span>
        <!-- DAR-UI-144. Feedback to Darpan on this statement and cause: recent notes and a box to send one. -->
        <AuditFeedbackBubble :finding-id="findingId" :record-label="feedbackRecord" :count="findingDoc.finding.feedback?.recentCount ?? 0" />
        <!-- DAR-UI-144. Acknowledge the row with a note: an open one with none, or one its reminder brought back. -->
        <AuditAcknowledgePopover v-if="canAcknowledge" ref="ackNew" test-id="audit-acknowledge" :initial="null" :remind-days="remindDays" :open="ackEditing === 'new'" @toggle="toggleAck('new')" @submit="(note: string, remind: boolean) => submitAck('new', note, remind)" @close="ackEditing = null" />
        <!-- DAR-BE-123. Re-checks this finding's record now; it closes if the problem is gone. -->
        <button v-if="findingDoc.finding.status.state !== 'fixed'" type="button" class="app-icon-action" aria-label="Resolve finding" title="Resolve finding" data-testid="audit-verify-finding" data-needs="run" :disabled="!canResolve || verifying" @click="emit('verify')">
          <AppIcon name="resolve" />
        </button>
        <button type="button" class="app-icon-action" aria-label="Export finding" title="Export finding" data-testid="audit-export-finding" @click="emit('export')">
          <AppIcon name="download" />
        </button>
      </span>
    </div>

    <!-- DAR-UI-144. The row's acknowledgement: who and when, or how long ago once its reminder brought it back.
         DAR-UI-175: folded to that line; the line opens the note. -->
    <div v-if="acknowledgement && findingDoc.finding.status.state === 'open'" class="audit-ack-card" data-testid="audit-ack-card">
      <div class="audit-detail-head">
        <button v-if="ackParagraphs.length" type="button" class="audit-ack-toggle audit-row-sub" :aria-expanded="ackOpen" aria-controls="audit-ack-note" data-testid="audit-ack-toggle" @click="ackOpen = !ackOpen">
          <AppIcon name="chevronDown" class="audit-ack-chevron" />
          <span>{{ ackCardLine }}</span>
        </button>
        <span v-else class="audit-row-sub">{{ ackCardLine }}</span>
        <span class="audit-col-head-end">
          <AuditAcknowledgePopover ref="ackEdit" test-id="audit-ack-edit" :initial="acknowledgement" :remind-days="remindDays" :open="ackEditing === 'edit'" @toggle="toggleAck('edit')" @submit="(note: string, remind: boolean) => submitAck('edit', note, remind)" @close="ackEditing = null" />
          <button v-if="!acknowledgement.reminded" type="button" class="audit-more" data-testid="audit-ack-reopen" @click="reopenAck">Reopen</button>
        </span>
      </div>
      <div v-if="ackParagraphs.length" v-show="ackOpen" id="audit-ack-note" class="audit-ack-note" data-testid="audit-ack-note">
        <div v-for="(para, index) in ackParagraphs" :key="index" class="audit-ack-para" data-testid="audit-ack-para">
          <span v-if="para.label" class="micro-label audit-ack-label">{{ para.label }}</span>
          <p>{{ para.text }}</p>
        </div>
      </div>
    </div>
    <!-- DAR-UI-155. A save the backend refused: the row is back as it was, and this says why. -->
    <InlineValidation v-if="ackError" tone="error" :message="ackError" data-testid="audit-ack-error" />

    <!-- DAR-UI-081. Verdict first: the statement and record, what is wrong, then what it is stuck on and what to do.
         DAR-UI-092: the record's own facts sit between the title and the verdict. -->
    <p v-if="eyebrow" class="micro-label audit-eyebrow" data-testid="audit-finding-eyebrow">{{ eyebrow }}</p>
    <!-- DAR-UI-140. Where the level came from: its statement, or the cause it was set on. -->
    <p v-if="levelLine" class="audit-row-sub audit-eyebrow" data-testid="audit-finding-level">{{ levelLine }}</p>
    <p class="audit-lead" data-testid="audit-finding-headline">{{ lead }}</p>

    <!-- DAR-UI-139 (Aditi: "all finding have the basix details row"). The same four cells on every finding: each
         system the check compared and its status, the amount, the day. -->
    <StaticFactStrip :facts="basics" test-id="audit-finding-basics" />

    <dl v-if="money.length" class="audit-facts">
      <template v-for="item in money" :key="item.label"><dt>{{ item.label }}</dt><dd>{{ item.value }}</dd></template>
    </dl>

    <!-- DAR-UI-092 (Aditi: "not logically ordered"). The record the finding is about, under its title: then the verdict,
         then the records it sits among. -->
    <!-- DAR-UI-139 ("based on type the detaisl are displayed slightly differently"): the rest of the record's
         facts under what it is, an order, a return or an exchange. -->
    <h3 v-if="details.length" class="micro-label" data-testid="audit-record-kind">{{ kind }}</h3>
    <dl v-if="details.length" class="audit-facts audit-records">
      <div v-for="fact in details" :key="fact.key" data-testid="audit-record-detail">
        <dt>{{ fact.label }}</dt>
        <dd>{{ fact.value }}<span v-if="fact.status" class="audit-muted"> · {{ fact.status }}</span></dd>
      </div>
    </dl>

    <!-- DAR-BE-368 (Aditi: "include the line item details, expecially the SKU", "show both shopify and HW"). An order
         finding's lines, each by SKU with every system's word for it; an order-line finding lists its lines below. -->
    <template v-if="recordLines.length && !orderUnit?.lines?.length">
      <h3 class="micro-label">Lines <span class="audit-fold-count">{{ recordLines.length }}</span></h3>
      <ul class="audit-lines audit-lines--grid">
        <li v-for="line in recordLines" :key="line.key" class="audit-line" data-testid="audit-record-line">
          <span>{{ line.label }}<span v-if="line.itemType" class="audit-row-sub" data-testid="audit-record-line-type"> · {{ line.itemType }}</span></span>
          <span class="audit-row-sub">{{ line.statuses.map((said) => `${said.system} ${said.status}`).join(' · ') }}</span>
          <span class="audit-row-sub">{{ line.quantity ? `× ${line.quantity}` : '' }}</span>
        </li>
      </ul>
    </template>

    <!-- DAR-BE-349. The statement's hints, judged on this finding's records: yes, no, or unknown (a dashed ring, never the
         no mark) when no record held the field or the hint is broken. The why shows on hover, and a tap opens it under the
         row, so it never covers the list. -->
    <section v-if="hints.length" class="audit-hints" aria-label="Hints" data-testid="audit-hints">
      <h3 class="micro-label">Hints <span class="audit-fold-count">{{ hints.length }}</span></h3>
      <ul class="audit-hint-list">
        <li v-for="hint in hints" :key="hint.id" class="audit-hint" :data-state="hint.state" data-testid="audit-hint">
          <span class="audit-hint-mark" :class="`audit-hint-mark--${hint.state}`" aria-hidden="true">
            <AppIcon v-if="hint.state === 'yes'" name="check" />
            <AppIcon v-else-if="hint.state === 'no'" name="cancel" />
          </span>
          <button
            v-if="hint.why"
            type="button"
            class="audit-hint-toggle"
            :title="hint.why"
            :aria-expanded="openHint === hint.id"
            :aria-controls="openHint === hint.id ? `audit-hint-why-${hint.id}` : undefined"
            data-testid="audit-hint-toggle"
            @click="toggleHint(hint.id)"
          >
            {{ hint.label }}
          </button>
          <span v-else>{{ hint.label }}</span>
          <span class="audit-row-sub" data-testid="audit-hint-answer">{{ HINT_ANSWER[hint.state] }}</span>
          <p v-if="hint.why && openHint === hint.id" :id="`audit-hint-why-${hint.id}`" class="audit-hint-why audit-row-sub" data-testid="audit-hint-why">{{ hint.why }}</p>
        </li>
      </ul>
    </section>

    <p v-if="whyLine && !findingDoc.finding.fix.action" class="audit-body audit-muted">{{ whyLine }}</p>

    <div v-if="stuckOn || findingDoc.finding.fix.action" class="audit-verdict" data-testid="audit-finding-verdict">
      <template v-if="stuckOn">
        <span class="micro-label">Stuck on</span>
        <p class="audit-body" data-testid="audit-finding-stuck">{{ stuckOn }}</p>
      </template>
      <template v-if="findingDoc.finding.fix.action">
        <span class="micro-label">Do this</span>
        <div class="audit-verdict-do">
          <p class="audit-body" data-testid="audit-finding-fix">{{ findingDoc.finding.fix.action }}</p>
          <p v-if="fixOwner" class="audit-row-sub audit-body">Owner · {{ fixOwner }}</p>
          <p v-if="passesWhen" class="audit-row-sub audit-body" data-testid="audit-finding-passes-when">Fixed when · {{ passesWhen }}</p>
        </div>
      </template>
    </div>

    <!-- DAR-UI-081/092. A return held behind another: each record after the one it is made from, a missing one dashed,
         the return holding it outlined on the first missing step. -->
    <ol v-if="chain.length" class="audit-chain" aria-label="Where it stopped">
      <li v-for="step in chain" :key="step.key" class="audit-chain-step" :class="{ 'audit-chain-step--missing': !step.present }" data-testid="audit-chain-step">
        <span class="audit-chain-mark" aria-hidden="true" />
        <span class="audit-chain-body">
          <span class="audit-chain-line">
            <span>{{ step.label }}<span v-if="step.sub" class="audit-row-sub audit-block">{{ step.sub }}</span></span>
            <span class="audit-row-sub">{{ step.status }}</span>
          </span>
          <span v-if="step.heldBy" class="audit-chain-line audit-chain-held" data-testid="audit-chain-held">
            <span><span class="audit-row-sub audit-block">Held by</span>{{ step.heldBy.label }}<span class="audit-row-sub audit-block">{{ step.heldBy.sub }}</span></span>
            <span class="audit-row-sub">{{ step.heldBy.status }}</span>
          </span>
        </span>
      </li>
    </ol>

    <!-- DAR-UI-075. An order's lines: the one holding it up outlined. DAR-UI-081 (Aditi: "all info needed is already
         available, remove the click"): each line says what it is in place, so it opens nothing. -->
    <template v-if="orderUnit?.lines?.length">
      <h3 class="micro-label">Lines <span class="audit-fold-count">{{ orderUnit.lines.length + otherLines.length }}</span></h3>
      <ul class="audit-lines">
        <li
          v-for="line in orderUnit.lines"
          :key="line.id"
          class="audit-line"
          :class="{ 'audit-line--stuck': orderUnit.stuck?.includes(line.id) }"
          data-testid="audit-order-line"
        >
          <span>{{ lineLabel(orderUnit.order ?? orderUnit.id, line, orderUnit.lines) }}</span>
          <span class="audit-row-sub">{{ lineWhy(line) }}</span>
          <!-- DAR-UI-081. The item fulfillment that shipped it and where it is fulfilled from (HotWax facility). -->
          <span class="audit-row-sub" data-testid="audit-line-location">{{ [lineFulfillments(line), lineLocation(line)].filter(Boolean).join(' · ') }}</span>
        </li>
        <!-- DAR-UI-099 (Aditi: "always make sure all lines are present within the order... a store credit line item
             is added"): the order's other lines, with no finding of their own, after the lines that have one. -->
        <li
          v-for="other in otherLines"
          :key="`other-${other.item}`"
          class="audit-line audit-line--other"
          data-testid="audit-order-other-line"
        >
          <span>{{ otherLineLabel(orderUnit.order ?? orderUnit.id, other, otherLines) }}</span>
          <span class="audit-row-sub">{{ otherLineWhy(other) }}</span>
          <span class="audit-row-sub"></span>
        </li>
        <!-- DAR-OPS-029 S99-012. The read keeps 60 lines of an order per side: the rest, counted per system, so an
             order past the cap never reads as whole. Other lines of the order too, so the same anchor. -->
        <li
          v-for="left in omittedLines"
          :key="`left-${left.why}`"
          class="audit-line audit-line--other"
          data-testid="audit-order-other-line"
        >
          <span>{{ left.label }}</span>
          <span class="audit-row-sub">{{ left.why }}</span>
          <span class="audit-row-sub"></span>
        </li>
      </ul>
    </template>

    <!-- DAR-BE-250. Earliest step wins: later statements' findings on this order are listed here, not counted there. -->
    <template v-if="waiting?.length">
      <h3 class="micro-label">Also on this order <span class="audit-fold-count">{{ waiting.length }}</span></h3>
      <ul class="audit-lines">
        <li v-for="item in waiting" :key="`${item.statement}-${item.id}`" class="audit-line audit-line--other" data-testid="audit-waiting">
          <!-- DAR-BE-254: the item first (Aditi: "it says R4 here.. shouldnt it be the SKU"); the statement after it. -->
          <span>{{ item.item || item.statement }}</span>
          <span class="audit-row-sub">{{ item.cause || item.headline }}</span>
          <span class="audit-row-sub">{{ item.item ? item.statement : '' }}</span>
        </li>
      </ul>
    </template>

    <!-- DAR-UI-071. A finding its cause explains needs no evidence: the fix and the records already say it. -->
    <details v-if="findingDoc.finding.evidence.checks.length && !findingDoc.finding.diagnosis.conclusion" class="audit-fold" :open="evidenceFailed">
      <summary class="micro-label">Evidence <span class="audit-fold-count">{{ evidenceLine }}</span></summary>
      <ul class="audit-evidence">
        <li v-for="(item, index) in findingDoc.finding.evidence.checks" :key="index" data-testid="audit-evidence-row">
          <span :class="item.passed ? 'audit-pass' : 'audit-hot'" aria-hidden="true">{{ item.passed ? '✓' : '✗' }}</span>
          <span>{{ item.label }}<span class="sr-only">{{ item.passed ? ' passed' : ' failed' }}</span></span>
          <span class="audit-row-sub">{{ item.value ?? '' }}</span>
        </li>
      </ul>
    </details>

    <details class="audit-fold">
      <summary class="micro-label">History <span class="audit-fold-count">{{ findingDoc.finding.history.length }}</span></summary>
      <ul class="audit-history">
        <li v-for="(event, index) in findingDoc.finding.history" :key="index" data-testid="audit-history-row">
          <span class="audit-row-sub">{{ shortDate(event.at) }}</span>
          <span>{{ eventLabel(event.event) }}<template v-if="event.by.type !== 'check' && event.by.label"> · {{ event.by.label }}</template></span>
        </li>
      </ul>
    </details>
  </template>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from '../ui/AppIcon.vue'
import InlineValidation from '../ui/InlineValidation.vue'
import StaticFactStrip from '../ui/StaticFactStrip.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import AuditAcknowledgePopover from './AuditAcknowledgePopover.vue'
import AuditFeedbackBubble from './AuditFeedbackBubble.vue'
import { lineFulfillments, lineLocation, lineWhy, useFindingDetail, type FindingHintRow } from '../../composables/useFindingDetail'
import type { AuditAcknowledgement, AuditFindingDocument, AuditFindingSummary, AuditStatement, AuditWaitingFinding } from '../../lib/api/auditTypes'
import { ackNoteParagraphs, eventLabel, shortDate } from '../../lib/auditReport'
import { lineLabel, otherLineLabel, otherLineWhy } from '../../lib/auditColumns'

// DAR-UI-065/081, split out of AuditColumns by DAR-UI-165 (the mascot now reads anchors from nested components). The
// audit board's open finding: verdict first, then the record's facts, what it is stuck on and what to do, its lines and
// evidence. What it shows comes from useFindingDetail. The board keeps the acknowledgement's saves (useOptimisticAck), so a
// save still queued when the person moves on still tells the page; this draws it and asks the board to save.

const props = defineProps<{
  /** The finding open in the URL. */
  finding: string
  findingDoc: AuditFindingDocument | null
  findingLoading: boolean
  findingError: string
  /** DAR-UI-075. The order open in the detail; findingDoc is then its stuck line's (its fix and history). */
  orderUnit?: AuditFindingSummary | null
  /** DAR-BE-250. Later steps' findings on the open finding's order (earliest step wins). */
  waiting?: AuditWaitingFinding[]
  /** The statement open on the board (e.g. R2), and its document. */
  statement: string
  statementDoc: AuditStatement | null | undefined
  /** DAR-UI-140. The finding's row in the findings column, for its level while the order carries none. */
  row: AuditFindingSummary | null | undefined
  /** DAR-UI-144/155. The row's acknowledgement as the board shows it, and a refusal of its save. */
  acknowledgement: AuditAcknowledgement | null
  ackError: string
  remindDays: number
  timeZone: string | null | undefined
  /** DAR-BE-292. The person may re-check a finding (run access); without it there is no Resolve. */
  canResolve?: boolean
  verifying: boolean
}>()

const emit = defineEmits<{ verify: []; export: []; acknowledge: [note: string, remind: boolean]; changeAck: [note: string, remind: boolean]; reopenAck: [] }>()

/** What feedback and an acknowledgement are on: the finding as read, else the one in the URL. */
const findingId = computed(() => props.findingDoc?.finding.id ?? props.finding)
const {
  lead, eyebrow, levelLine, basics, money, kind, details, recordLines, chain, stuckOn, fixOwner, passesWhen, whyLine, sinceLine,
  evidenceFailed, evidenceLine, otherLines, omittedLines, feedbackRecord, canAcknowledge, detailBadge, ackCardLine, hints,
} = useFindingDetail({
  findingDoc: () => props.findingDoc,
  orderUnit: () => props.orderUnit,
  statement: () => props.statement,
  statementDoc: () => props.statementDoc,
  row: () => props.row,
  acknowledgement: () => props.acknowledgement,
  timeZone: () => props.timeZone,
})

const ackEditing = ref<'new' | 'edit' | null>(null)
// DAR-UI-175. The acknowledgement's note, folded until its line is clicked; another finding starts folded.
const ackOpen = ref(false)
// DAR-BE-349. The hint whose why is open under it; another finding starts with none open.
const openHint = ref<string | null>(null)
const HINT_ANSWER: Record<FindingHintRow['state'], string> = { yes: 'Yes', no: 'No', unknown: 'Unknown' }
function toggleHint(id: string): void {
  openHint.value = openHint.value === id ? null : id
}
watch(() => props.finding, () => { ackEditing.value = null; ackOpen.value = false; openHint.value = null })
const ackParagraphs = computed(() => ackNoteParagraphs(props.acknowledgement?.note))
function toggleAck(kind: 'new' | 'edit'): void {
  ackEditing.value = ackEditing.value === kind ? null : kind
}
// Focus never falls to the page: Esc or a press outside hands it back to the trigger (AuditPopover), a save to the pencil
// (the Acknowledge icon is gone), a reopen to the Acknowledge icon (the pencil is gone).
const ackNew = ref<InstanceType<typeof AuditAcknowledgePopover> | null>(null)
const ackEdit = ref<InstanceType<typeof AuditAcknowledgePopover> | null>(null)
function focusAfterRender(target: typeof ackNew): void {
  void nextTick(() => target.value?.focus())
}
function submitAck(kind: 'new' | 'edit', note: string, remind: boolean): void {
  ackEditing.value = null
  if (kind === 'edit') emit('changeAck', note, remind)
  else emit('acknowledge', note, remind)
  focusAfterRender(ackEdit)
}
function reopenAck(): void {
  ackEditing.value = null
  emit('reopenAck')
  focusAfterRender(ackNew)
}
</script>

<style scoped>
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

.audit-col-head-end {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
}

.audit-lines {
  display: grid;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

/* DAR-BE-368 (browser look on prod, 2026-11-25): one grid for every row, so each line's SKU, statuses and quantity start
   where the row above's do; a long SKU no longer pushes only its own row's statuses right. */
.audit-lines--grid {
  grid-template-columns: minmax(4rem, max-content) minmax(0, 1fr) max-content;
}

.audit-lines--grid > .audit-line {
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
}

/* DAR-UI-075. One line of an order; the line holding the order up takes the solid border (attention). */
.audit-line {
  box-sizing: border-box;
  width: 100%;
  display: grid;
  grid-template-columns: minmax(4rem, max-content) minmax(0, 1fr) max-content;
  gap: var(--space-2);
  align-items: baseline;
  padding: var(--space-1-5) var(--space-2);
  border: 1px solid var(--border-soft);
  border-radius: var(--radius-sm);
  color: var(--text);
  font-size: var(--type-label-size);
}

.audit-line--stuck {
  border-color: var(--text-soft);
  background: var(--surface-3);
}

/* DAR-UI-099. A line with no finding of its own: present, quieter than the lines the finding is about (not dashed: in
   this design system dashed means empty). */
.audit-line--other {
  color: var(--text-muted);
}

.audit-muted {
  color: var(--text-muted);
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

.audit-hot {
  color: var(--text);
}

.audit-pass {
  color: var(--text-dim);
}

.audit-detail-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2);
}

.audit-ack-card {
  display: grid;
  gap: var(--space-1);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}

/* DAR-UI-175. The who-and-when line opens the note: the group toggle's look (AuditColumns .audit-group-toggle), no tween. */
.audit-ack-toggle {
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

.audit-ack-toggle:hover {
  color: var(--text-soft);
}

.audit-ack-chevron {
  flex: none;
  width: 0.875rem;
  height: 0.875rem;
}

.audit-ack-toggle[aria-expanded='false'] .audit-ack-chevron {
  transform: rotate(-90deg);
}

/* DAR-UI-175 (Aditi 2026-12-04 picked D with C's colour): open, the note reads as paragraphs in the muted grey, each
   leading "Word:" a micro label a step dimmer above its text, so a long note sits under the finding, not over it. */
.audit-ack-note {
  display: grid;
  gap: var(--space-2);
}

.audit-ack-para {
  display: grid;
  gap: var(--space-00);
}

.audit-ack-para p {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--type-label-size);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.audit-ack-label {
  color: var(--text-dim);
}

.audit-detail-head .micro-label {
  margin: 0;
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

/* DAR-UI-081. Verdict first: what it is stuck on and what to do, in the panel's one solid border (attention). */
.audit-eyebrow {
  margin: 0;
}

.audit-verdict {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: var(--space-1-5) var(--space-3);
  align-items: baseline;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--text-soft);
  border-radius: var(--radius-md);
}

.audit-col--detail .audit-verdict .micro-label {
  margin: 0;
}

.audit-verdict-do {
  display: grid;
  gap: var(--space-00);
}

/* A return held behind another: one step per record, joined by a rule; a missing record dashed, the record holding it
   outlined inside the first missing step. */
.audit-chain {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}

.audit-chain-step {
  position: relative;
  display: grid;
  grid-template-columns: var(--space-2) minmax(0, 1fr);
  gap: var(--space-2);
  padding-bottom: var(--space-2);
  font-size: var(--type-label-size);
}

.audit-chain-step:not(:last-child)::before {
  content: '';
  position: absolute;
  top: var(--space-4);
  bottom: 0;
  left: calc(var(--space-2) / 2);
  border-left: 1px solid var(--border);
}

.audit-chain-mark {
  width: var(--space-1-5);
  height: var(--space-1-5);
  margin-top: var(--space-1);
  border: 1px solid var(--text-soft);
  border-radius: var(--radius-pill);
  background: var(--text-soft);
}

.audit-chain-body {
  display: grid;
  gap: var(--space-1-5);
  overflow-wrap: anywhere;
}

.audit-chain-line {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
}

.audit-chain-step--missing .audit-chain-mark {
  border-style: dashed;
  border-color: var(--text-dim);
  background: none;
}

.audit-chain-step--missing .audit-chain-body {
  padding: var(--space-1-5) var(--space-2);
  border: 1px dashed var(--border);
  border-radius: var(--radius-sm);
}

.audit-chain-held {
  padding: var(--space-1-5) var(--space-2);
  border: 1px solid var(--text-soft);
  border-radius: var(--radius-sm);
  background: var(--surface-3);
}

.audit-block {
  display: block;
}

/* A record's dt and dd sit in the list's grid; the wrapper only groups them for the test and a reader. */
.audit-records > div {
  display: contents;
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

.audit-evidence,
.audit-history {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--type-label-size);
}

.audit-evidence li {
  display: grid;
  grid-template-columns: 1.25rem minmax(0, 1fr) auto;
  gap: var(--space-2);
  padding: var(--space-1) 0;
  border-bottom: 1px solid var(--border-soft);
}

.audit-history {
  gap: var(--space-1);
}

/* DAR-BE-349. A hint per row, the evidence list's grid: its mark, its label (the why's toggle when it has one), the answer
   in words. Greys only: no is the solid cross in the text colour, yes the soft tick, unknown an empty dashed ring (dashed =
   nothing to go on), so an unknown never reads as a no. */
.audit-hint-list {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--type-label-size);
}

.audit-hint {
  display: grid;
  grid-template-columns: 1.25rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 0 var(--space-2);
  padding: var(--space-1) 0;
  border-bottom: 1px solid var(--border-soft);
}

.audit-hint-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.audit-hint-mark :deep(svg) {
  width: 0.875rem;
  height: 0.875rem;
}

.audit-hint-mark--yes {
  color: var(--text-soft);
}

.audit-hint-mark--no {
  color: var(--text);
}

.audit-hint-mark--unknown::before {
  content: '';
  width: 0.625rem;
  height: 0.625rem;
  border: 1px dashed var(--text-dim);
  border-radius: var(--radius-pill);
}

.audit-hint[data-state='unknown'] {
  color: var(--text-muted);
}

/* The ack toggle's look: plain text, a step softer on hover, no tween. */
.audit-hint-toggle {
  justify-self: start;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.audit-hint-toggle:hover {
  color: var(--text-soft);
}

.audit-hint-why {
  grid-column: 2 / -1;
  margin: var(--space-1) 0 0;
  overflow-wrap: anywhere;
}

.audit-history li {
  display: grid;
  grid-template-columns: 7.5rem minmax(0, 1fr);
  gap: var(--space-2);
}
</style>
