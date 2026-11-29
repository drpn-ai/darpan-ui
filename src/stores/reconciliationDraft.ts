import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { RunConclusionSuggestedFilter, SavedRunSummary } from '../lib/api/types'
import type {
  ReconciliationAutomationDraft,
  ReconciliationAutomationDraftState,
  ReconciliationAutomationStepId,
} from '../lib/reconciliationAutomationDraft'
import type {
  ReconciliationRuleSetDraft,
  ReconciliationRuleSetDraftState,
  ReconciliationRuleSetDraftStepId,
} from '../lib/reconciliationRuleSetDraft'

export interface WorkflowOrigin {
  label: string
  path: string
  /** Where the origin page was itself opened from, kept across a detour it sends you on (S99-129: the create wizard). */
  back?: WorkflowOrigin
}

const SESSION_KEY = 'darpan.reconciliationDraftStore'

function readStoredDraftState<T extends { draft: object }>(value: unknown): T | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (!record.draft || typeof record.draft !== 'object') return null
  return value as T
}

function loadFromSession(): {
  automationDraftState: ReconciliationAutomationDraftState | null
  ruleSetDraftState: ReconciliationRuleSetDraftState | null
} | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const stored = JSON.parse(raw) as Record<string, unknown>
    return {
      automationDraftState: readStoredDraftState<ReconciliationAutomationDraftState>(stored.automationDraftState),
      ruleSetDraftState: readStoredDraftState<ReconciliationRuleSetDraftState>(stored.ruleSetDraftState),
    }
  } catch {
    return null
  }
}

export const useReconciliationDraftStore = defineStore('reconciliationDraft', () => {
  const persisted = loadFromSession()

  const _automationDraftState = ref<ReconciliationAutomationDraftState | null>(persisted?.automationDraftState ?? null)
  const _ruleSetDraftState = ref<ReconciliationRuleSetDraftState | null>(persisted?.ruleSetDraftState ?? null)
  const _workflowOrigin = ref<WorkflowOrigin | null>(null)
  // DAR-UI-044: the exclusion a run result's "Stop flagging in rules board" hands to the board. One-shot
  // and deliberately NOT persisted: a reload must not reopen an editor the operator already left.
  const _pendingExclusion = ref<RunConclusionSuggestedFilter | null>(null)

  const automationDraftState = computed(() => _automationDraftState.value)
  const ruleSetDraftState = computed(() => _ruleSetDraftState.value)
  const workflowOrigin = computed(() => _workflowOrigin.value)

  function _persist(): void {
    if (typeof window === 'undefined') return
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        automationDraftState: _automationDraftState.value ?? null,
        ruleSetDraftState: _ruleSetDraftState.value ?? null,
      }))
    } catch {
      // ignore storage errors
    }
  }

  function setAutomationDraft(
    draft: ReconciliationAutomationDraft,
    resumeStepId: ReconciliationAutomationStepId | null = null,
    savedRun: SavedRunSummary | null = null,
  ): void {
    _automationDraftState.value = { draft, resumeStepId, savedRun }
    _persist()
  }

  function clearAutomationDraft(): void {
    _automationDraftState.value = null
    _persist()
  }

  function setRuleSetDraft(
    draft: ReconciliationRuleSetDraft,
    resumeStepId: ReconciliationRuleSetDraftStepId | null = null,
  ): void {
    _ruleSetDraftState.value = { draft, resumeStepId }
    _persist()
  }

  function clearRuleSetDraft(): void {
    _ruleSetDraftState.value = null
    _persist()
  }

  function setWorkflowOrigin(label: string, path: string, back: WorkflowOrigin | null = null): void {
    _workflowOrigin.value = back ? { label, path, back } : { label, path }
  }

  function setPendingExclusion(exclusion: RunConclusionSuggestedFilter | null): void {
    _pendingExclusion.value = exclusion
  }

  /** Returns the pending exclusion and clears it, so the board opens it exactly once. */
  function takePendingExclusion(): RunConclusionSuggestedFilter | null {
    const pending = _pendingExclusion.value
    _pendingExclusion.value = null
    return pending
  }

  // resetAll() clears every in-memory draft and the persisted sessionStorage payload. Called on
  // logout / tenant switch via main.ts setApiCacheReset; without this, a draft created in tenant A
  // (with its savedRun summary) is re-hydrated into tenant B's context. Cross-tenant data leak.
  function resetAll(): void {
    _automationDraftState.value = null
    _ruleSetDraftState.value = null
    _workflowOrigin.value = null
    _pendingExclusion.value = null
    if (typeof window !== 'undefined') {
      try { window.sessionStorage.removeItem(SESSION_KEY) } catch { /* storage unavailable */ }
    }
  }

  // DAR-UI-156: a run's full save (rules editor, run settings, a read-option switch) runs behind the screen now, so two
  // could be out at once, each sending the whole run, and rules with no id yet could be sent twice. They go one at a time.
  let ruleSetSaves: Promise<unknown> = Promise.resolve()
  function afterRuleSetSaves<T>(work: () => Promise<T>): Promise<T> {
    const next = ruleSetSaves.then(work)
    ruleSetSaves = next.catch(() => undefined)
    return next
  }

  return {
    afterRuleSetSaves,
    automationDraftState,
    ruleSetDraftState,
    workflowOrigin,
    setAutomationDraft,
    clearAutomationDraft,
    setRuleSetDraft,
    clearRuleSetDraft,
    setWorkflowOrigin,
    setPendingExclusion,
    takePendingExclusion,
    resetAll,
  }
})
