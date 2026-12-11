<template>
  <section class="audit-agent" aria-label="Agent" data-testid="agent-panel">
    <!-- DAR-UI-145. On a window too narrow for the agent's own column, the finding being asked about stays pinned here. -->
    <div v-if="card" class="audit-agent-card" data-testid="agent-finding-card">
      <span class="audit-agent-card-head">
        <StatusBadge :label="card.badge.label" :tone="card.badge.tone" />
        <span class="audit-agent-note">{{ card.findingId }}</span>
      </span>
      <p class="audit-agent-card-lead" data-testid="agent-finding-lead">{{ card.lead }}</p>
      <StaticFactStrip v-if="card.facts.length" :facts="card.facts" test-id="agent-finding-basics" />
    </div>
    <p v-else class="audit-agent-note" data-testid="agent-about">{{ about }}</p>
    <!-- DAR-UI-192. Drafts the agent made on its own (the run triage), in no one's conversation: this audit's runs, or this run. -->
    <section v-if="ownDrafts.length" class="audit-agent-proposals" aria-label="From the agent" data-testid="agent-own-drafts">
      <p class="audit-agent-note">From the agent</p>
      <ProposalCard
        v-for="proposal in ownDrafts"
        :key="proposal.proposalId"
        :proposal="proposal"
        :can-approve="canApprove"
        :replan-key="appliedCount"
        @planned="onPlanned"
        @changed="onProposalChanged"
        @reverted="(next) => mergeProposals([next])"
      />
    </section>
    <ol v-if="shownMessages.length" class="audit-agent-thread">
      <li
        v-for="message in shownMessages"
        :key="message.id"
        class="audit-agent-message"
        :class="`audit-agent-message--${message.kind.toLowerCase()}`"
        data-testid="agent-message"
        :data-kind="message.kind"
        :data-outcome="message.outcome"
        v-text="message.text"
      />
    </ol>

    <div v-if="openQuestion" class="audit-agent-question" data-testid="agent-question">
      <p>{{ openQuestion.text }}</p>
      <div v-if="openQuestion.options?.length" class="audit-agent-options">
        <button
          v-for="option in openQuestion.options"
          :key="option"
          type="button"
          class="ghost-btn"
          data-testid="agent-question-option"
          :disabled="sending"
          @click="void send(option)"
        >
          {{ option }}
        </button>
      </div>
    </div>

    <div v-if="proposals.length" class="audit-agent-proposals">
      <ProposalCard
        v-for="proposal in proposals"
        :key="proposal.proposalId"
        :proposal="proposal"
        :can-approve="canApprove"
        :highlighted="highlightedId === proposal.proposalId"
        :replan-key="appliedCount"
        @planned="onPlanned"
        @changed="onProposalChanged"
        @reverted="(next) => mergeProposals([next])"
      />
    </div>

    <p v-if="approveHint" class="audit-agent-note" data-testid="agent-approve-hint">{{ approveHint }}</p>
    <p v-if="maskedNotice" class="audit-agent-note" data-testid="agent-masked">{{ maskedNotice }}</p>
    <p v-if="sending" class="audit-agent-note" data-testid="agent-thinking">Thinking.</p>
    <InlineValidation v-if="error" tone="error" :message="error" data-testid="agent-error" />

    <form class="audit-agent-form" data-testid="agent-send" @submit.prevent="void send(draft, true)">
      <label class="wizard-input-shell">
        <span class="workflow-context-label">Ask the agent</span>
        <textarea
          v-model="draft"
          name="agentMessage"
          class="wizard-answer-control workflow-form-textarea"
          rows="2"
          data-testid="agent-input"
          :disabled="sending"
          @keydown.enter.exact.prevent="void send(draft, true)"
        />
      </label>
      <button type="submit" class="ghost-btn" data-testid="agent-submit" aria-label="Send to agent" :disabled="sending || !draft.trim()">
        Send
      </button>
    </form>
  </section>
</template>

<script lang="ts">
import type { StaticFact } from '../ui/StaticFactStrip.vue'

// DAR-UI-104. One conversation per tenant and audit, kept by id in this browser and reloaded with get#AgentConversation.
// main.ts forgets them all on login, logout and tenant switch, as it does every other per-user store.
const CONVERSATION_KEY_PREFIX = 'darpan.agentConversation:'

/** DAR-UI-145. The open finding, pinned above the thread when the agent shares the finding's column. */
export interface AgentFindingCard {
  findingId: string
  badge: { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' }
  lead: string
  facts: StaticFact[]
}

export function agentConversationKey(tenantId: string, auditCode: string): string {
  return `${CONVERSATION_KEY_PREFIX}${tenantId}:${auditCode}`
}

/** DAR-UI-176. The run of a run results page the agent is on, and the result and record open there. */
export interface AgentRunScope {
  savedRunId: string
  runResultId: string
  /** The record open in that result; empty when none is. */
  recordKey: string
  runName?: string
}

/** DAR-UI-176. One conversation per tenant and run, beside the audits' (cleared with them). */
export function agentRunConversationKey(tenantId: string, savedRunId: string): string {
  return `${CONVERSATION_KEY_PREFIX}${tenantId}:run:${savedRunId}`
}

export function clearAgentConversations(): void {
  try {
    const keys: string[] = []
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index)
      if (key?.startsWith(CONVERSATION_KEY_PREFIX)) keys.push(key)
    }
    keys.forEach((key) => window.localStorage.removeItem(key))
  } catch {
    // Storage unavailable: nothing was kept.
  }
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import InlineValidation from '../ui/InlineValidation.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import StaticFactStrip from '../ui/StaticFactStrip.vue'
import ProposalCard, { OPEN_PROPOSAL_STATUSES } from './ProposalCard.vue'
import { agentFacade } from '../../lib/api/facade'
import { ApiCallError } from '../../lib/api/client'
import { cachedRead } from '../../lib/api/readCache'
import { auditSettings, openAgentProposals } from '../../lib/api/queries'
import type { AgentProposal, AgentQuestion, AgentTurnOutcome, ListedAuditChangeProposal, PlanAuditChangeResponse } from '../../lib/api/agentTypes'
import type { DraftPreview } from '../../lib/agentDrafts'

// DAR-UI-104. The embedded agent on the audit page (DAR-BE-159); every reply, a refusal included, is the server's words.
// DAR-UI-108: it lives in the Agent tab of the board's deepest column, which the page shows only when the agent is on
// for the person and their grant is live. The page also says whether they may approve.

const props = defineProps<{
  /** The audit the page is on; absent on a run results page (DAR-UI-176), where run says what the agent is on. */
  auditCode?: string
  tenantId: string
  /** The finding open on the page, sent with each message; empty or absent when none is open. */
  findingId?: string
  /** DAR-UI-176. On a run results page: the run, the result and the record open there, sent in place of an audit. */
  run?: AgentRunScope | null
  /** DAR-BE-252. The statement open on the page (e.g. R2), sent with each message; empty or absent when none is open. */
  statement?: string
  /** The audit's name, for the line saying what a message is about. */
  auditName?: string
  /** True only for someone allowed to save the audit's checks (get#AgentStatus canApprove). */
  canApprove: boolean
  /** DAR-UI-145. The open finding to pin above the thread; absent when the finding is in view beside the agent. */
  card?: AgentFindingCard | null
}>()

const emit = defineEmits<{
  /** DAR-UI-109. The plans of the drafts waiting for approval, for the board to mark. */
  preview: [DraftPreview[]]
  /** DAR-UI-117. A change was applied (a revert included): the audit moved, so the board reloads what it shows. */
  applied: []
}>()

interface PanelMessage {
  id: string
  kind: 'USER' | 'ASSISTANT'
  text: string
  question: AgentQuestion | null
  outcome?: AgentTurnOutcome
}

const messages = ref<PanelMessage[]>([])
const conversationId = ref('')
const draft = ref('')
const sending = ref(false)
const error = ref('')
const masked = ref<string[]>([])
const proposals = ref<AgentProposal[]>([])
// DAR-UI-192. The agent's own open drafts, tenant-wide, each with the run it changes; and the runs this panel is about
// (null: unknown, so every draft shows).
const agentDrafts = ref<Array<{ savedRunId: string; proposal: AgentProposal }>>([])
const draftRunIds = ref<ReadonlySet<string> | null>(null)
const highlightedId = ref('')
// DAR-UI-117. How many changes were applied here; each one moves the audit, so the open cards plan again.
const appliedCount = ref(0)
const plans = ref<Record<string, PlanAuditChangeResponse>>({})
const approveHint = ref('')
// DAR-UI-105: typing an approval never applies anything; the card it means is pointed at instead.
const TYPED_APPROVAL = /^\s*(?:yes[\s,.!]*)?(?:approve|apply|accept|go ahead|do it|ok(?:ay)?|yes)\b/i
let sequence = 0
const abort = new AbortController()
onBeforeUnmount(() => abort.abort())

// A turn that only asks a question has no reply text; the question block shows it.
// DAR-UI-117. The thread is plain text: a reply's markdown emphasis (**x**, __x__) shows as its words, not its markers.
const shownMessages = computed(() => messages.value.filter((message) => message.text).map((message) =>
  message.kind === 'ASSISTANT' ? { ...message, text: message.text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1') } : message))
// What goes with the next message: the open finding, and always the audit; on a run, the open record and always the run.
const about = computed(() => ['About', (props.run
  ? [props.run.recordKey, props.run.runName || props.run.savedRunId]
  : [props.findingId, props.auditName || props.auditCode]).filter(Boolean).join(' · ')].join(' '))
// A draft already in the conversation stays in the thread.
const ownDrafts = computed(() => {
  const inThread = new Set(proposals.value.map((proposal) => proposal.proposalId))
  const runs = draftRunIds.value
  return agentDrafts.value
    .filter((draft) => (!runs || runs.has(draft.savedRunId)) && !inThread.has(draft.proposal.proposalId))
    .map((draft) => draft.proposal)
})
const previews = computed<DraftPreview[]>(() => [...ownDrafts.value, ...proposals.value].flatMap((proposal) => {
  const plan = plans.value[proposal.proposalId]
  if (!plan || !OPEN_PROPOSAL_STATUSES.has(proposal.status)) return []
  return [{ proposalId: proposal.proposalId, kind: proposal.kind, before: plan.before, after: plan.after, backtest: plan.backtest ?? proposal.backtest }]
}))
watch(previews, (next) => emit('preview', next), { immediate: true })
const storageKey = computed(() => props.run
  ? agentRunConversationKey(props.tenantId, props.run.savedRunId)
  : agentConversationKey(props.tenantId, props.auditCode ?? ''))
const openQuestion = computed(() => {
  const last = messages.value[messages.value.length - 1]
  return last?.kind === 'ASSISTANT' ? last.question : null
})
const maskedNotice = computed(() =>
  masked.value.length ? `Masked before sending: ${masked.value.map((kind) => kind.toLowerCase()).join(', ')}.` : '')

function nextId(): string {
  sequence += 1
  return `local-${sequence}`
}

function mergeProposals(next: AgentProposal[] | null | undefined): void {
  if (!next?.length) return
  const merged = [...proposals.value]
  for (const proposal of next) {
    const at = merged.findIndex((existing) => existing.proposalId === proposal.proposalId)
    if (at >= 0) merged[at] = proposal
    else merged.push(proposal)
  }
  proposals.value = merged
}

function onPlanned(planned: { proposalId: string; plan: PlanAuditChangeResponse }): void {
  plans.value = { ...plans.value, [planned.proposalId]: planned.plan }
}

function onProposalChanged(change: { proposalId: string; status: string }): void {
  proposals.value = proposals.value.map((proposal) =>
    proposal.proposalId === change.proposalId ? { ...proposal, status: change.status } : proposal)
  agentDrafts.value = agentDrafts.value.map((draft) =>
    draft.proposal.proposalId === change.proposalId ? { ...draft, proposal: { ...draft.proposal, status: change.status } } : draft)
  if (change.status === 'APPLIED') {
    appliedCount.value += 1
    emit('applied')
  }
  if (!OPEN_PROPOSAL_STATUSES.has(change.status) && highlightedId.value === change.proposalId) {
    highlightedId.value = ''
    approveHint.value = ''
  }
}

function readStored(): string {
  try {
    return window.localStorage.getItem(storageKey.value) ?? ''
  } catch {
    return ''
  }
}

function writeStored(id: string | null): void {
  try {
    if (id) window.localStorage.setItem(storageKey.value, id)
    else window.localStorage.removeItem(storageKey.value)
  } catch {
    // Storage unavailable: the conversation lasts as long as the page.
  }
}

async function reload(): Promise<void> {
  const stored = readStored()
  if (!stored) return
  try {
    const conversation = await agentFacade.getAgentConversation({ conversationId: stored }, abort.signal)
    conversationId.value = stored
    messages.value = conversation.messages.map((message) => ({
      id: message.messageId,
      kind: message.kind,
      text: message.text,
      question: message.question,
    }))
    proposals.value = []
    mergeProposals(conversation.proposals)
  } catch (loadError) {
    if (abort.signal.aborted) return
    // The server answered that it is gone, or not this person's: start a new one on the next message. Unreachable or
    // failing (5xx), it may still be there: keep the id for the next visit and say why the thread is empty.
    if (loadError instanceof ApiCallError && (loadError.status ?? 0) >= 500) error.value = loadError.message
    else writeStored(null)
  }
}

function draftOf(row: ListedAuditChangeProposal): AgentProposal {
  return {
    proposalId: row.proposalId,
    kind: row.kind,
    status: row.status,
    statusMessage: row.statusMessage ?? null,
    provenanceStatus: row.provenanceStatus ?? null,
    blockedIds: row.unconfirmedIds?.length ? row.unconfirmedIds : null,
    backtest: row.backtest ?? null,
    reasonText: row.reasonText ?? null,
  }
}

/** DAR-UI-192. The runs the agent's drafts must change to show here: this run, or the audit's checks' runs. */
async function loadDraftRuns(): Promise<void> {
  if (props.run) {
    draftRunIds.value = new Set([props.run.savedRunId])
    return
  }
  if (!props.auditCode) return
  const query = auditSettings(props.auditCode)
  try {
    await cachedRead(query.key, () => query.fetch(abort.signal), (got) => {
      const runs = (got.settings?.statements ?? []).flatMap((statement) => statement.checks.map((check) => check.savedRunId))
      draftRunIds.value = new Set(runs.filter((id): id is string => Boolean(id)))
    })
  } catch {
    // Unreadable: every open draft of the tenant shows rather than none.
  }
}

/** DAR-UI-192. The agent's open drafts; only the ones a card can still decide (an invalid one has no action). */
async function loadAgentDrafts(): Promise<void> {
  try {
    await cachedRead(openAgentProposals.key, () => openAgentProposals.fetch(abort.signal), (got) => {
      agentDrafts.value = got.proposals
        .filter((row) => OPEN_PROPOSAL_STATUSES.has(row.status) && row.target?.savedRunId)
        .map((row) => ({ savedRunId: row.target!.savedRunId!, proposal: draftOf(row) }))
    })
  } catch {
    // Refused or unreachable: the panel shows the conversation alone.
  }
}

/** What the next message is about: the audit (and its open finding or statement), or the run (and its open record). */
function scope(): Record<string, string> {
  const run = props.run
  if (run) {
    return {
      savedRunId: run.savedRunId,
      ...(run.runResultId ? { runResultId: run.runResultId } : {}),
      ...(run.recordKey && run.runResultId ? { recordKey: run.recordKey } : {}),
    }
  }
  return {
    auditCode: props.auditCode ?? '',
    ...(props.findingId ? { findingId: props.findingId } : {}),
    ...(props.statement ? { statement: props.statement } : {}),
  }
}

async function send(text: string, typed = false): Promise<void> {
  const words = text.trim()
  if (!words || sending.value) return
  const waiting = [...proposals.value].reverse().find((proposal) => OPEN_PROPOSAL_STATUSES.has(proposal.status))
  if (typed && waiting && words.length <= 40 && TYPED_APPROVAL.test(words)) {
    highlightedId.value = waiting.proposalId
    approveHint.value = 'Approve it on the card.'
    draft.value = ''
    return
  }
  approveHint.value = ''
  sending.value = true
  error.value = ''
  try {
    const response = await agentFacade.sendAgentTurn({
      ...(conversationId.value ? { conversationId: conversationId.value } : {}),
      ...scope(),
      text: words,
    }, abort.signal)
    if (response.conversationId) {
      conversationId.value = response.conversationId
      writeStored(response.conversationId)
    }
    messages.value = [
      ...messages.value,
      { id: nextId(), kind: 'USER', text: words, question: null },
      {
        id: nextId(),
        kind: 'ASSISTANT',
        text: response.reply ?? '',
        question: response.question,
        outcome: response.outcome,
      },
    ]
    masked.value = response.masked ?? []
    mergeProposals(response.proposals)
    if (text === draft.value) draft.value = ''
  } catch (sendError) {
    if (abort.signal.aborted) return
    error.value = sendError instanceof ApiCallError ? sendError.message : 'The agent did not answer. Try again.'
  } finally {
    sending.value = false
  }
}

onMounted(() => {
  void reload()
  void loadDraftRuns()
  void loadAgentDrafts()
})
</script>

<style scoped>
/* DAR-UI-108. Fills the column; the thread scrolls with the column and the box to write in stays at its foot. */
.audit-agent {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-height: 100%;
}

/* DAR-UI-145. The pinned finding: the same badge, lead and basics strip the Finding tab opens with. */
.audit-agent-card {
  display: grid;
  gap: var(--space-1-5);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface);
}

.audit-agent-card-head {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.audit-agent-card-lead {
  margin: 0;
  line-height: 1.45;
}

.audit-agent > .audit-agent-form {
  position: sticky;
  bottom: 0;
  margin-top: auto;
  padding-block: var(--space-2) 0;
  background: var(--surface-2);
}

.audit-agent-thread {
  display: grid;
  gap: var(--space-1-5);
  margin: 0;
  padding: 0;
  list-style: none;
}

.audit-agent-message {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.audit-agent-message--user {
  color: var(--text-soft);
}

.audit-agent-question {
  display: grid;
  gap: var(--space-1-5);
}

.audit-agent-question p {
  margin: 0;
}

.audit-agent-options {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1-5);
}

.audit-agent-proposals {
  display: grid;
  gap: var(--space-2);
}

.audit-agent-note {
  margin: 0;
  font-size: var(--type-meta-size);
  color: var(--text-dim);
}

.audit-agent-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--space-2);
  align-items: end;
}
</style>
