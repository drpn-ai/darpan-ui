import type { GeneratedOutputDifferenceRow, GeneratedOutputDifferencesRuleOption, RunConclusion, RunConclusionCount, RunRecordAcknowledgement } from './api/types'
import { normalizeDisplayText } from './reconciliationDisplay'

/**
 * The server's row classes (DiffDetailClassifier.BUCKET_ORDER). 'duplicate' (OC52): rows a side reported under a key it
 * already had, split out of 'rule' so each tile matches its summary count. A server without it puts them in 'rule',
 * sends no 'duplicate' facet and ignores the unknown bucket in a request, so the tile simply stays hidden.
 */
export type DiffBucketKey = 'file-1' | 'file-2' | 'rule' | 'duplicate'

/** DAR-UI-172. The run page's records column scrolls like the audit's findings column: a column's worth per page. */
export const DIFF_DETAILS_PAGE_SIZE = 25
export const DIFF_BUCKET_ORDER: DiffBucketKey[] = ['file-1', 'file-2', 'rule', 'duplicate']
export const ALL_RULE_FILTER_KEY = 'all'
export const BASE_RULE_FILTER_KEY = 'base-diff'

/** What the page reads off the run summary. The tile counts are not here: they are the server's facets. */
export interface DiffDetailsSummary {
  totalDifferences?: number
  /** DAR-UI-044: present only when the run's scope had conclusion rules. */
  conclusions?: { enabled: boolean; counts: RunConclusionCount[] }
}

export interface DiffDetailsRecord {
  diffType?: string
  type?: string
  compareScopeId?: string
  objectType?: string
  id?: string | number
  primaryId?: string | number
  ids?: unknown
  sideRecords?: unknown
  presentIn?: string
  missingIn?: string
  data?: unknown
  field?: string
  file1Value?: unknown
  file2Value?: unknown
  ruleId?: string
  ruleName?: string
  ruleLabel?: string
  ruleDescription?: string
  severity?: string
  message?: string
}

export interface NormalizedDiffDetailRow {
  rowKey: string
  recordId: string
  bucket: DiffBucketKey
  detailValue: unknown
  detailText?: string
  ruleFilterKey: string
  ruleId: string
  ruleLabel: string
  /**
   * The disagreement in words, as the QUERY wrote it (STATE_CONTRADICTION). Lifted out of the record
   * so the table can show it beside the id: without it 57 findings render as identical rows and the
   * reason only appears once the JSON is expanded. Absent on every other kind of run.
   */
  contradictionBrief?: string
  /** DAR-UI-044: what the run concluded about this finding. Absent on runs without conclusion rules. */
  conclusion?: RunConclusion
  /** The present side's order name, shown under the record id on a conclusion row. */
  orderName?: string
  /** DAR-BE-157: a product row's SKU, shown in place of its key (a NetSuite id, or DUPLICATE:id:product). */
  recordLabel?: string
  /**
   * A rule row's two records as each system's read gave them (record.sideRecords), so its card draws each system's own
   * facts instead of a dash (DAR-UI-174).
   */
  sideReads?: { file1?: Record<string, unknown>; file2?: Record<string, unknown> }
  /** DAR-BE-450: a person acknowledged this record on the saved run; its note, by and when. */
  acknowledgement?: RunRecordAcknowledgement | null
  /** A duplicate row's own side (DUPLICATE_IN_FILE_n), and whether it is the partner of a key repeating on the other side
   *  (DUPLICATE_IN_FILE_n_PAIRED, OC14): its record is always its own side's read. */
  duplicateSide?: 'FILE_1' | 'FILE_2'
  duplicatePaired?: boolean
}

export interface RuleSelectorOption {
  key: string
  label: string
  detail: string
  count: number
  bucketKeys: DiffBucketKey[]
}

export function createEmptyDiffBucketCounts(): Record<DiffBucketKey, number> {
  return {
    'file-1': 0,
    'file-2': 0,
    rule: 0,
    duplicate: 0,
  }
}

export function normalizeDiffBucketSelection(buckets: DiffBucketKey[]): DiffBucketKey[] {
  return DIFF_BUCKET_ORDER.filter((bucket) => buckets.includes(bucket))
}

export function stringifyDiffJson(value: unknown): string {
  if (value == null) return ''

  if (typeof value === 'string') {
    try {
      return JSON.stringify(JSON.parse(value), null, 2)
    } catch {
      return value
    }
  }

  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export function isJsonCollapseValue(value: unknown): boolean {
  return value !== null && typeof value === 'object'
}

export function parseDiffData(rawData: unknown): unknown {
  if (typeof rawData !== 'string') return rawData

  try {
    return JSON.parse(rawData)
  } catch {
    return rawData
  }
}

export interface DiffSideLabels {
  file1Label?: string
  file2Label?: string
}

function sideRecord(rawPair: unknown, side: 'file1' | 'file2'): unknown {
  const pair = parseDiffData(rawPair)
  return pair && typeof pair === 'object' ? (pair as Record<string, unknown>)[side] : undefined
}

/**
 * DAR-BE-155: a rule row reads like a missing-record row: what differs, by system, then each system's record as
 * read (sideRecords, else the pair's ids). Engine bookkeeping (rule id, severity, scope) stays out.
 */
export function buildDiffDetailPayload(record: DiffDetailsRecord, parsedData: unknown, labels: DiffSideLabels = {}): unknown {
  if (parsedData != null && !(typeof parsedData === 'string' && !parsedData.trim())) {
    return parsedData
  }

  let label1 = normalizeDisplayText(labels.file1Label) || 'File 1'
  let label2 = normalizeDisplayText(labels.file2Label) || 'File 2'
  if (label1 === label2) {
    label1 = `${label1} (file 1)`
    label2 = `${label2} (file 2)`
  }

  const detail: Record<string, unknown> = {}
  const field = normalizeDisplayText(record.field)
  const message = normalizeDisplayText(record.message)
  if (field) detail[field] = { [label1]: record.file1Value ?? null, [label2]: record.file2Value ?? null }
  else if (message) detail.rule = message
  const record1 = sideRecord(record.sideRecords, 'file1') ?? sideRecord(record.ids, 'file1')
  const record2 = sideRecord(record.sideRecords, 'file2') ?? sideRecord(record.ids, 'file2')
  if (record1 != null) detail[label1] = record1
  if (record2 != null) detail[label2] = record2
  return Object.keys(detail).length > 0 ? detail : null
}

// The server already classified each page row (bucket / rule descriptor / record id); the client only
// rebuilds the presentational detail payload it renders. See backend DiffDetailClassifier (audit #21).
/**
 * The written brief, if this run wrote one. Narrowed rather than cast: parseDiffData returns whatever
 * the record held, and asserting a shape onto it would turn a malformed payload into a render error
 * instead of an absent brief.
 */
function briefFromRecord(parsedData: unknown): { contradictionBrief?: string } {
  if (!parsedData || typeof parsedData !== 'object') return {}
  const value = (parsedData as Record<string, unknown>).contradictionBrief
  if (typeof value !== 'string') return {}
  const trimmed = value.trim()
  return trimmed ? { contradictionBrief: trimmed } : {}
}

/** Narrowed like the brief: a conclusion without a code and a label is not rendered at all. */
function conclusionFromRecord(record: Record<string, unknown>): { conclusion?: RunConclusion } {
  const value = record.conclusion
  if (!value || typeof value !== 'object') return {}
  const candidate = value as Partial<RunConclusion>
  if (typeof candidate.code !== 'string' || typeof candidate.label !== 'string') return {}
  return {
    conclusion: {
      code: candidate.code,
      label: candidate.label,
      systems: Array.isArray(candidate.systems) ? candidate.systems : [],
      checks: Array.isArray(candidate.checks) ? candidate.checks : [],
      question: candidate.question ?? null,
    },
  }
}

const ORDER_NAME_FIELDS = ['omsOrderName', 'shopifyOrderName', 'orderName'] as const

function orderNameFromData(parsedData: unknown): { orderName?: string } {
  if (!parsedData || typeof parsedData !== 'object') return {}
  for (const field of ORDER_NAME_FIELDS) {
    const value = (parsedData as Record<string, unknown>)[field]
    if (typeof value === 'string' && value.trim()) return { orderName: value.trim() }
  }
  return {}
}

// NetSuite's item read calls it sku, HotWax's product read internalName.
const SKU_FIELDS = ['sku', 'internalName'] as const

function skuLabelFromData(record: DiffDetailsRecord, parsedData: unknown): { recordLabel?: string } {
  if (record.objectType !== 'PRODUCT' || !parsedData || typeof parsedData !== 'object') return {}
  for (const field of SKU_FIELDS) {
    const value = (parsedData as Record<string, unknown>)[field]
    if (typeof value === 'string' && value.trim()) return { recordLabel: value.trim() }
  }
  return {}
}

function sideReadsOf(record: DiffDetailsRecord): Pick<NormalizedDiffDetailRow, 'sideReads'> {
  const read = (side: 'file1' | 'file2') => {
    const value = sideRecord(record.sideRecords, side)
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
  }
  const file1 = read('file1')
  const file2 = read('file2')
  return file1 || file2 ? { sideReads: { ...(file1 ? { file1 } : {}), ...(file2 ? { file2 } : {}) } } : {}
}

function duplicateSideOf(record: DiffDetailsRecord): Pick<NormalizedDiffDetailRow, 'duplicateSide' | 'duplicatePaired'> {
  const match = /^DUPLICATE_IN_(FILE_[12])(_PAIRED)?$/.exec(String(record.type ?? record.diffType ?? ''))
  return match ? { duplicateSide: match[1] as 'FILE_1' | 'FILE_2', ...(match[2] ? { duplicatePaired: true } : {}) } : {}
}

export function buildPageRow(serverRow: GeneratedOutputDifferenceRow, labels: DiffSideLabels = {}): NormalizedDiffDetailRow {
  const record = (serverRow.record ?? {}) as DiffDetailsRecord
  const parsedData = parseDiffData((record as Record<string, unknown>).data)
  return {
    rowKey: serverRow.rowKey,
    recordId: serverRow.recordId,
    bucket: serverRow.bucket as DiffBucketKey,
    detailValue: buildDiffDetailPayload(record, parsedData, labels),
    ruleFilterKey: serverRow.ruleFilterKey,
    ruleId: serverRow.ruleId,
    ruleLabel: serverRow.ruleLabel,
    ...briefFromRecord(parsedData),
    ...conclusionFromRecord(record as Record<string, unknown>),
    ...orderNameFromData(parsedData),
    ...skuLabelFromData(record, parsedData),
    ...duplicateSideOf(record),
    ...sideReadsOf(record),
    ...(serverRow.acknowledged && serverRow.acknowledgement ? { acknowledgement: serverRow.acknowledgement } : {}),
  }
}

export function normalizeServerBucketCounts(raw: Record<string, number> | undefined): Record<DiffBucketKey, number> {
  const counts = createEmptyDiffBucketCounts()
  if (raw) {
    DIFF_BUCKET_ORDER.forEach((bucket) => {
      const value = Number(raw[bucket])
      counts[bucket] = Number.isFinite(value) ? value : 0
    })
  }
  return counts
}

export function normalizeServerRuleOption(option: GeneratedOutputDifferencesRuleOption): RuleSelectorOption {
  return {
    key: option.key,
    label: option.label,
    detail: option.detail,
    count: option.count,
    bucketKeys: (option.bucketKeys ?? []).filter((bucket): bucket is DiffBucketKey =>
      DIFF_BUCKET_ORDER.includes(bucket as DiffBucketKey),
    ),
  }
}
