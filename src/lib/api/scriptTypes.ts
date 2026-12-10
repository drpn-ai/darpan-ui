// DAR-BE-334. The active tenant's queries (facade.TenantScriptFacadeServices) on moqui-jexl: a read over what its audits
// already keep (kept datasets, saved runs' newest differences, audit findings) and a JEXL script over it that returns a
// summary and up to five CSV files. A schedule sends the answer by email and/or chat; whoever saves it owns it.
import type { Schemas } from './generated'

export interface TenantQuery {
  tenantQueryId: string
  queryName: string
  description: string | null
  readSpecJson: string | null
  /** The read in words ("Reads dataset D1, last 30 days, status = B, 2 fields"); null when there is no read. */
  readText: string | null
  scriptBody: string
  sampleInputJson: string | null
  isActive: boolean
  ownerUserId: string | null
}

export interface ScriptLibraryFunction {
  name: string
  help: string
}

export interface QueryLimits {
  maxReadRows?: number
  units?: number
  timeoutMs?: number
  [limit: string]: number | undefined
}

export interface ListTenantQueriesResponse {
  queries: TenantQuery[]
  library: ScriptLibraryFunction[]
  limits: QueryLimits
  /** DAR-UI-138. The signed-in user's pinned queries for this tenant, in pin order. */
  pinnedQueryIds?: string[]
}

export interface SaveTenantQueryPinsResponse {
  pinnedQueryIds: string[]
}

// DAR-UI-138. get#TenantQueryCatalog (QueryCatalog.catalog): what a query may read, by name.
export interface QueryCatalogDataset {
  datasetId: string
  /** the system's name, e.g. "HotWax" */
  system: string
  idField: string | null
  /** the date field a window ("last N days") applies to */
  windowField: string | null
  recordCount: number | null
  /** the kept fields; null when the dataset keeps whole records */
  fields: string[] | null
  wholeRecords: boolean
}

export interface QueryCatalogSavedRun {
  savedRunId: string
  runName: string
  fields: string[]
  note?: string
}

export interface QueryCatalogAudit {
  auditId: string
  auditCode: string | null
  auditName: string | null
  fields: string[]
}

export interface GetTenantQueryCatalogResponse {
  datasets: QueryCatalogDataset[]
  savedRuns: QueryCatalogSavedRun[]
  audits: QueryCatalogAudit[]
}

export type SaveTenantQueryPayload = Schemas['SaveTenantQueryParams']

export interface SaveTenantQueryResponse {
  query: TenantQuery
  notes?: string[]
}

export interface QueryError {
  kind: string
  message: string
  line?: number
  column?: number
}

export interface QueryFile {
  name: string
  columns: string[]
  rowCount: number
  /** DAR-UI-188: every row (run#TenantQuery). A schedule preview's file carries its first rows only (outcomeFile). */
  rows: unknown[][]
}

export interface QueryRun {
  ok: boolean
  summary: string | null
  files: QueryFile[]
  data: unknown
  /** The script returned nothing: nothing would be sent. */
  nothing: boolean
  /** Why the result is not a summary/files result, when it is not. */
  invalid: string | null
  readCounts: Record<string, number> | null
  units: number | null
  elapsedMs: number | null
  logs: string[] | null
  error: QueryError | null
  readText: string | null
}

export type RunTenantQueryPayload = Schemas['RunTenantQueryParams']

export interface RunTenantQueryResponse {
  result: QueryRun
}

/** moqui-jexl's run statuses ("Contract as built"). */
export type QueryRunStatus =
  | 'OK' | 'NOTHING_TO_SEND' | 'PREVIEW' | 'HELD' | 'DISABLED' | 'OWNER_LOST' | 'READ_ERROR' | 'READ_NOT_ALLOWED'
  | 'READ_TOO_LARGE' | 'SCRIPT_ERROR' | 'RESULT_INVALID' | 'DELIVERY_PARTIAL' | 'DELIVERY_FAILED' | 'STUCK'
  | 'SCRIPT_MISSING' | 'NO_INPUT' | 'WAITING' | 'EXPIRED'

export interface QueryDeliveryOutcome {
  kind: 'email' | 'chat'
  lastOutcome: string | null
  lastMessage: string | null
}

export interface TenantQuerySchedule {
  scheduleId: string
  tenantQueryId: string
  /** null when it runs after an audit or an automation. */
  cronExpression: string | null
  /** DAR-BE-449, DAR-BE-452: it runs once each time this audit's run, or this automation's run, is done. */
  afterAuditId?: string | null
  afterAuditName?: string | null
  afterAutomationId?: string | null
  afterAutomationName?: string | null
  /** DAR-BE-463: MON..SUN, only that weekday's run fires it; null: every run. */
  afterRunDay?: string | null
  timeZone: string | null
  isActive: boolean | 'Y' | 'N'
  ownerUserId: string | null
  ownerName: string | null
  /** Comma-separated addresses. */
  emailTo: string | null
  emailCc: string | null
  chatSpaceId: string | null
  recipientCount: number
  nextRunDate: string | number | null
  lastRunDate: string | number | null
  lastRunStatus: QueryRunStatus | string | null
  lastRunMessage: string | null
  deliveries: QueryDeliveryOutcome[]
}

export interface ListTenantQuerySchedulesResponse {
  schedules: TenantQuerySchedule[]
  timeZone: string
}

export interface SaveTenantQuerySchedulePayload {
  scheduleId?: string
  tenantQueryId: string
  /** The trigger: exactly one of a time (dailyAt or cronExpression), afterAuditId or afterAutomationId; none keeps the
   *  stored one. */
  dailyAt?: string
  cronExpression?: string
  afterAuditId?: string
  afterAutomationId?: string
  /** DAR-BE-463: with an after-id, MON..SUN; left out, every run. */
  afterRunDay?: string
  isActive: boolean
  emailTo?: string
  emailCc?: string
  chatSpaceId?: string
}

export interface SaveTenantQueryScheduleResponse {
  schedule: TenantQuerySchedule
}

/** run#TenantQuerySchedule's file: a preview's carries rowCount and its first rows in previewRows; a send's is the script's
 *  own file, every row in rows. */
export interface QueryOutcomeFile {
  name: string
  columns?: string[] | null
  rowCount?: number | null
  previewRows?: unknown[][] | null
  rows?: unknown[][] | null
}

export interface QueryScheduleOutcome {
  status: QueryRunStatus | string
  message: string | null
  result?: { summary?: string | null; files?: QueryOutcomeFile[] } | null
  readCounts?: Record<string, number> | null
}

export interface RunTenantQueryScheduleResponse {
  outcome: QueryScheduleOutcome
}

// The queries page's agent (send#AgentQueryTurn): it proposes one query that has already run; nothing is saved.

export interface QueryProposal {
  proposal: { queryName: string; description: string | null; readSpecJson: string | null; scriptBody: string; readText: string | null }
  preview: QueryRun
}

export interface SendAgentQueryTurnResponse {
  conversationId: string | null
  outcome: string
  reply: string | null
  queryProposal: QueryProposal | null
  question: { text: string; options?: string[]; from?: string } | null
  masked: string[] | null
}
