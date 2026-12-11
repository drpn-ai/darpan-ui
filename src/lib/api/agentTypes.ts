// DAR-BE-159 / DAR-BE-223. The embedded agent's panel (facade.AgentTurnFacadeServices, in the darpan-agent component)
// and the drafted changes it proposes (facade.AgentChangeFacadeServices). The tenant is always the session's active
// tenant; no call names one. A draft changes nothing until a person who may save the audit's checks plans and applies it.
import type { Schemas } from './generated'

/** Whether the agent can run for the person now. */
export type AgentState = 'ON' | 'AGENT_OFF' | 'AGENT_UNAVAILABLE' | 'AGENT_REFUSED'

/** The person's AI access in the active tenant. */
export type AgentGrantState = 'LIVE' | 'NOT_GRANTED' | 'EXPIRED' | 'PAUSED'

/** How a turn ended. */
export type AgentTurnOutcome =
  | 'AGENT_OFF'
  | 'AGENT_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'OVER_BUDGET'
  | 'DECLINED'
  | 'QUESTION'
  | 'DONE'
  | 'INCOMPLETE'
  | 'TENANT_CHANGED'
  | 'ERROR'

export type AuditChangeKind =
  | 'EXCLUSION_FILTER'
  | 'STATEMENT_NARROWING'
  | 'EXPECTED_CAUSES'
  | 'FIX_TEXT'
  | 'CONCLUSION_ROWS'
  | 'AUDIT_SETTINGS'
  | 'ADD_STATEMENT'
  | 'ADD_CHECK'
  /** DAR-BE-242: a statement's wording, its on/off, or both. */
  | 'STATEMENT_EDIT'

/** A drafted change as the panel lists it; status moves DRAFT -> PLANNED -> APPLIED (or REJECTED, STALE, INVALID, REVERTED). */
export interface AgentProposal {
  proposalId: string
  kind: AuditChangeKind
  status: string
  statusMessage: string | null
  provenanceStatus: string | null
  /** Identifiers the proposal names that nothing the person said or the agent read supports. */
  blockedIds: string[] | null
  backtest: Record<string, unknown> | null
  /** DAR-UI-192. Why the draft was made; a draft the agent made on its own (the run triage) has no conversation to say it. */
  reasonText?: string | null
}

/**
 * DAR-UI-192. One proposal as list#AuditChangeProposals has it (AuditChangePlanner.view, without before/after); empty
 * fields are left out. origin AGENT is a proposal with a conversation: a person's chat or the run triage's own.
 */
export interface ListedAuditChangeProposal {
  proposalId: string
  kind: AuditChangeKind
  status: string
  statusMessage?: string
  origin?: 'PERSON' | 'AGENT' | 'LOOP' | 'FOLD'
  provenanceStatus?: string
  /** Values nothing said or read supports; filled only when provenanceStatus is BLOCKED. */
  unconfirmedIds?: string[]
  target?: { savedRunId?: string } & Record<string, unknown>
  reasonText?: string
  planHash?: string
  backtest?: Record<string, unknown>
  updated?: string
  /** Made by the in-run triage. */
  runTriage?: boolean
}

export interface ListAuditChangeProposalsResponse {
  proposals: ListedAuditChangeProposal[]
}

export interface AgentTicket {
  ticketId: string
  category: string
  duplicate: boolean
}

/** A question the agent needs the person to answer before it can go on. */
export interface AgentQuestion {
  text: string
  options: string[] | null
  from: string | null
}

export interface GetAgentStatusResponse {
  state: AgentState
  grantState: AgentGrantState
  /** True only for someone allowed to save the audit's checks, so allowed to approve a draft. */
  canApprove: boolean
}

export type SendAgentTurnPayload = Schemas['SendAgentTurnParams']

export interface SendAgentTurnResponse {
  conversationId: string
  outcome: AgentTurnOutcome
  reply: string | null
  proposals: AgentProposal[] | null
  tickets: AgentTicket[] | null
  question: AgentQuestion | null
  /** The kinds of secret or personal data masked in the text, never the values. */
  masked: string[] | null
}

export interface AgentMessage {
  messageId: string
  kind: 'USER' | 'ASSISTANT'
  text: string
  question: AgentQuestion | null
}

export interface GetAgentConversationResponse {
  auditId: string | null
  findingId: string | null
  messages: AgentMessage[]
  proposals: AgentProposal[]
}

export interface PlanAuditChangeResponse {
  planHash: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  backtest: Record<string, unknown> | null
  status: string
  statusMessage: string | null
}

export interface ApplyAuditChangeResponse {
  appliedVersionId: string | null
  status: string
  statusMessage: string | null
}

export interface RejectAuditChangeResponse {
  status: string
}

export interface RevertAuditChangeResponse {
  /** The revert is itself a proposal, planned and waiting for approval. */
  newProposalId: string | null
  status: string
  statusMessage: string | null
  planHash: string | null
}
