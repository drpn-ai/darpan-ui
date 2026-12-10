import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { ApiCallError } from '../../../lib/api/client'
import { setDefaultDisplayTimeZone } from '../../../lib/utils/date'

const route = vi.hoisted(() => ({
  params: {
    savedRunId: 'RS_ORDER_CSV',
    outputFileName: 'CSV-Order-Compare-diff-20260331-063304.json',
  },
  query: {
    runName: 'CSV Order Compare',
    file1SystemLabel: 'OMS',
    file2SystemLabel: 'SHOPIFY',
  },
  fullPath:
    '/reconciliation/run-result/RS_ORDER_CSV/CSV-Order-Compare-diff-20260331-063304.json?runName=CSV%20Order%20Compare&file1SystemLabel=OMS&file2SystemLabel=SHOPIFY',
}))
const getGeneratedOutput = vi.hoisted(() => vi.fn())
const getGeneratedOutputDifferences = vi.hoisted(() => vi.fn())
const listSavedRuns = vi.hoisted(() => vi.fn())
const saveSavedRunName = vi.hoisted(() => vi.fn())
const listGeneratedOutputs = vi.hoisted(() => vi.fn())
const getReconciliationRunStatus = vi.hoisted(() => vi.fn())
const subscribeRunNotification = vi.hoisted(() => vi.fn())
const unsubscribeRunNotification = vi.hoisted(() => vi.fn())
const listTenantChatSpaces = vi.hoisted(() => vi.fn())
const saveUserNotificationDefault = vi.hoisted(() => vi.fn())
const cancelReconciliationRun = vi.hoisted(() => vi.fn())
const getRunPulseFlags = vi.hoisted(() => vi.fn())
const acknowledgeRunRecord = vi.hoisted(() => vi.fn())
const deleteRunRecordAcknowledgement = vi.hoisted(() => vi.fn())
const getAgentStatus = vi.hoisted(() => vi.fn())
const routerPush = vi.hoisted(() => vi.fn())
const routerReplace = vi.hoisted(() => vi.fn())
const authState = vi.hoisted(() => ({
  sessionInfo: {
    userId: 'editor',
    canRunActiveTenantReconciliation: true,
    canEditActiveTenantData: true,
    isSuperAdmin: false,
  },
}))

// Server search debounce on the page; tests wait slightly longer than this before asserting.
const SEARCH_DEBOUNCE_WAIT = 360

// The page reacts to route changes, so the mocked route is reactive, as the router's is. Tests set params on the raw
// `route` object before mount.
vi.mock('vue-router', async () => {
  const { reactive } = await vi.importActual<typeof import('vue')>('vue')
  const reactiveRoute = reactive(route)
  return {
    RouterLink: {
      props: ['to'],
      template: '<a :data-to="typeof to === \'string\' ? to : JSON.stringify(to)"><slot /></a>',
    },
    useRoute: () => reactiveRoute,
    useRouter: () => ({
      push: routerPush,
      replace: routerReplace,
    }),
  }
})

vi.mock('../../../lib/api/facade', () => ({
  reconciliationFacade: {
    getGeneratedOutput,
    getGeneratedOutputDifferences,
    listSavedRuns,
    saveSavedRunName,
    listGeneratedOutputs,
    getReconciliationRunStatus,
    subscribeRunNotification,
    unsubscribeRunNotification,
    cancelReconciliationRun,
    acknowledgeRunRecord,
    deleteRunRecordAcknowledgement,
  },
  pulseFacade: { getRunPulseFlags },
  // DAR-UI-176: the agent's gate; off unless a test turns it on. The panel's own reads are AuditAgentPanel.spec's.
  agentFacade: { getAgentStatus, getAgentConversation: vi.fn(), sendAgentTurn: vi.fn(), planAuditChange: vi.fn() },
  settingsFacade: {
    listTenantChatSpaces,
    saveUserNotificationDefault,
  },
}))

const permissionsShape = {
    get canRunActiveTenantReconciliation() {
      return authState.sessionInfo.canRunActiveTenantReconciliation === true ||
        authState.sessionInfo.canEditActiveTenantData === true ||
        authState.sessionInfo.isSuperAdmin === true
    },
    get canEditTenantSettings() {
      return authState.sessionInfo.canEditActiveTenantData === true || authState.sessionInfo.isSuperAdmin === true
    },
    get canManageGlobalSettings() {
      return authState.sessionInfo.isSuperAdmin === true
    },
    get canViewTenantSettings() {
      return Boolean(authState.sessionInfo.userId)
    },
}

vi.mock('../../../stores/auth', () => ({
  buildAuthRedirect: (redirect: unknown) => ({ name: 'login', query: { redirect } }),
  useAuthStore: () => ({
    ...authState,
    sessionInfo: authState.sessionInfo,
  }),
}))

vi.mock('../../../stores/permissions', () => ({
  usePermissionsStore: () => permissionsShape,
}))

const setPendingExclusion = vi.hoisted(() => vi.fn())

vi.mock('../../../stores/reconciliationDraft', () => ({
  useReconciliationDraftStore: () => ({
    setPendingExclusion,
    workflowOrigin: null,
    ruleSetDraftState: null,
    automationDraftState: null,
    setWorkflowOrigin: vi.fn(),
    setRuleSetDraft: vi.fn(),
    clearRuleSetDraft: vi.fn(),
    setAutomationDraft: vi.fn(),
    clearAutomationDraft: vi.fn(),
  }),
}))

import ReconciliationRunResultPage from '../ReconciliationRunResultPage.vue'
import AuditAgentPanel from '../../../components/audit/AuditAgentPanel.vue'
import RunRecordCard from '../../../components/reconciliation/RunRecordCard.vue'
import { isModalOpen } from '../../../lib/dialogLayer'
import { useRunResultsStore } from '../../../stores/runResults'
import { homeSavedRuns } from '../../../lib/api/queries'
import { invalidateReadCache, prefetchQuery } from '../../../lib/api/readCache'

// The reactive proxy the mounted page reads; write through this to change the route mid-test.

function buildGeneratedOutputFile(contentText: string, outputFileOverrides: Record<string, unknown> = {}) {
  return {
    ok: true,
    messages: [],
    errors: [],
    outputFile: {
      fileName: 'CSV-Order-Compare-diff-20260331-063304.json',
      downloadFileName: 'CSV-Order-Compare-diff-20260331-063304.json',
      sourceFormat: 'json',
      format: 'json',
      contentType: 'application/json',
      contentText,
      ...outputFileOverrides,
    },
  }
}

// ---------------------------------------------------------------------------
// Server simulator: a faithful port of the backend DiffDetailClassifier so the
// paginated get#GeneratedOutputDifferences mock reproduces real classification,
// faceting, filtering, and paging from a full diff-document fixture (audit #21).
// ---------------------------------------------------------------------------

const BUCKET_ORDER = ['file-1', 'file-2', 'rule', 'duplicate']
const BASE_RULE_FILTER_KEY = 'base-diff'
const ALL_RULE_FILTER_KEY = 'all'

type Rec = Record<string, unknown>

function sNormalizeText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}
function sNormalizeToken(value: unknown): string {
  return sNormalizeText(value).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}
function sResolveDiffType(record: Rec): string {
  return sNormalizeText(record.diffType || record.type)
}
function sFirstRecordValue(record: unknown, keys: string[]): unknown {
  if (!record || typeof record !== 'object') return undefined
  const source = record as Rec
  return keys.map((key) => source[key]).find((value) => value != null && String(value).trim())
}
function sParseDiffData(rawData: unknown): unknown {
  if (typeof rawData !== 'string') return rawData
  try {
    return JSON.parse(rawData)
  } catch {
    return rawData
  }
}
function sResolveDiffRecordId(record: Rec, rowIndex: number): string {
  if (record.id != null && String(record.id).trim()) return String(record.id).trim()
  if (record.primaryId != null && String(record.primaryId).trim()) return String(record.primaryId).trim()
  const candidate = sFirstRecordValue(record.data, ['primaryId', 'record_id', 'recordId', 'compare_id', 'compareId', 'id'])
  if (candidate != null) return String(candidate).trim()
  return `row-${rowIndex + 1}`
}
function sResolveMissingBucket(record: Rec, file1Label: string, file2Label: string): string {
  const missingToken = sNormalizeToken(record.missingIn)
  const file1Token = sNormalizeToken(file1Label)
  const file2Token = sNormalizeToken(file2Label)
  const typeToken = sNormalizeToken(sResolveDiffType(record))
  const presentToken = sNormalizeToken(record.presentIn)
  if (missingToken && missingToken === file1Token) return 'file-1'
  if (missingToken && missingToken === file2Token) return 'file-2'
  if (file1Token && typeToken.includes(`missing_in_${file1Token}`)) return 'file-1'
  if (file2Token && typeToken.includes(`missing_in_${file2Token}`)) return 'file-2'
  if (presentToken && presentToken === file1Token) return 'file-2'
  if (presentToken && presentToken === file2Token) return 'file-1'
  return 'rule'
}
function sIsMissing(record: Rec): boolean {
  const typeToken = sNormalizeToken(sResolveDiffType(record))
  // DAR-BE-063: a duplicate-key row carries presentIn but nothing is missing; it falls to the rule bucket.
  if (typeToken.startsWith('duplicate_in_')) return false
  return Boolean(record.missingIn || record.presentIn || typeToken.startsWith('missing_in_'))
}
// OC52: duplicate-key rows have their own class. `legacyDuplicates` is a server from before it, which kept them in rule.
function sResolveBucket(record: Rec, file1Label: string, file2Label: string, legacyDuplicates = false): string {
  if (!legacyDuplicates && sNormalizeToken(sResolveDiffType(record)).startsWith('duplicate_in_')) return 'duplicate'
  return sIsMissing(record) ? sResolveMissingBucket(record, file1Label, file2Label) : 'rule'
}
function sHumanize(ruleId: string): string {
  const normalized = sNormalizeText(ruleId)
  if (!normalized) return 'Rule difference'
  return normalized.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
}
function sRuleOptionLabel(ruleId: string, fallbackIndex: number): string {
  const normalized = sNormalizeText(ruleId)
  const numbered = normalized.match(/(?:^|[_\-\s])rule[_\-\s]*(\d+)$/i) ?? normalized.match(/(?:^|[_\-\s])(\d+)$/)
  if (numbered?.[1]) return `Rule ${Number(numbered[1])}`
  return `Rule ${fallbackIndex}`
}
function sRuleRowDetail(record: Rec, fallbackRuleId: string): string {
  return (
    sNormalizeText(record.ruleLabel) ||
    sNormalizeText(record.ruleName) ||
    sNormalizeText(record.ruleDescription) ||
    sNormalizeText(record.field) ||
    sNormalizeText(record.message) ||
    sHumanize(fallbackRuleId)
  )
}
function sRuleDescriptor(record: Rec, bucket: string, rowIndex: number) {
  if (bucket === 'file-1' || bucket === 'file-2') {
    return { ruleFilterKey: BASE_RULE_FILTER_KEY, ruleId: BASE_RULE_FILTER_KEY, ruleLabel: 'Base comparison' }
  }
  const ruleId =
    sNormalizeText(record.ruleId) || sNormalizeText(record.ruleName) || sResolveDiffType(record) || `rule-${rowIndex + 1}`
  const ruleFilterKey = sNormalizeToken(ruleId) || `rule_${rowIndex + 1}`
  return { ruleFilterKey, ruleId, ruleLabel: sRuleRowDetail(record, ruleId) }
}
function sClassify(record: Rec, index: number, file1Label: string, file2Label: string, legacyDuplicates = false) {
  const bucket = sResolveBucket(record, file1Label, file2Label, legacyDuplicates)
  const descriptor = sRuleDescriptor(record, bucket, index)
  const withParsed = { ...record, data: sParseDiffData(record.data) }
  const recordId = sResolveDiffRecordId(withParsed, index)
  return { rowKey: `${bucket}-${recordId}-${index}`, recordId, bucket, ...descriptor, record }
}
function sBucketCounts(rows: ReturnType<typeof sClassify>[]) {
  const counts: Record<string, number> = { 'file-1': 0, 'file-2': 0, rule: 0, duplicate: 0 }
  rows.forEach((row) => {
    const current = counts[row.bucket]
    if (current != null) counts[row.bucket] = current + 1
  })
  return counts
}
function sRuleOptions(rows: ReturnType<typeof sClassify>[]) {
  const baseRows = rows.filter((row) => row.ruleFilterKey === BASE_RULE_FILTER_KEY)
  const ruleEntries = new Map<string, { key: string; ruleId: string; detail: string; count: number; bucketKeys: Set<string> }>()
  rows.forEach((row) => {
    if (row.ruleFilterKey === BASE_RULE_FILTER_KEY) return
    const existing = ruleEntries.get(row.ruleFilterKey)
    if (existing) {
      existing.count += 1
      existing.bucketKeys.add(row.bucket)
      if (!existing.detail && row.ruleLabel) existing.detail = row.ruleLabel
      return
    }
    ruleEntries.set(row.ruleFilterKey, {
      key: row.ruleFilterKey,
      ruleId: row.ruleId,
      detail: row.ruleLabel,
      count: 1,
      bucketKeys: new Set([row.bucket]),
    })
  })
  const options: Array<{ key: string; label: string; detail: string; count: number; bucketKeys: string[] }> = []
  if (baseRows.length > 0) {
    const baseBuckets = BUCKET_ORDER.filter((bucket) => baseRows.some((row) => row.bucket === bucket))
    options.push({
      key: BASE_RULE_FILTER_KEY,
      label: 'Rule 0',
      detail: 'Base comparison',
      count: baseRows.length,
      bucketKeys: baseBuckets.length > 0 ? baseBuckets : ['file-1', 'file-2'],
    })
  }
  Array.from(ruleEntries.values()).forEach((entry, index) => {
    options.push({
      key: entry.key,
      label: sRuleOptionLabel(entry.ruleId, index + 1),
      detail: entry.detail || sHumanize(entry.ruleId),
      count: entry.count,
      bucketKeys: BUCKET_ORDER.filter((bucket) => entry.bucketKeys.has(bucket)),
    })
  })
  return options
}
function sEffectiveSummary(document: Rec, file1Label: string, file2Label: string) {
  const differences = (document.differences ?? []) as Rec[]
  const fileSummary = (document.summary ?? {}) as Rec
  let onlyInFile1Count = 0
  let onlyInFile2Count = 0
  differences.forEach((record) => {
    const bucket = sResolveMissingBucket(record, file1Label, file2Label)
    if (bucket === 'file-1') onlyInFile2Count += 1
    else if (bucket === 'file-2') onlyInFile1Count += 1
  })
  return {
    totalDifferences: fileSummary.totalDifferences != null ? fileSummary.totalDifferences : differences.length,
    onlyInFile1Count: fileSummary.onlyInFile1Count != null ? fileSummary.onlyInFile1Count : onlyInFile1Count,
    onlyInFile2Count: fileSummary.onlyInFile2Count != null ? fileSummary.onlyInFile2Count : onlyInFile2Count,
    ruleDifferenceCount: fileSummary.ruleDifferenceCount ?? null,
    ...(fileSummary.conclusions ? { conclusions: fileSummary.conclusions } : {}),
    missingObjectDifferenceCount: fileSummary.missingObjectDifferenceCount ?? null,
  }
}

interface DifferencesQuery {
  fileName: string
  pageIndex?: number
  pageSize?: number
  buckets?: string
  ruleFilterKey?: string
  search?: string
  includeFacets?: boolean
  conclusionCode?: string
  expected?: string
}

function simulateDifferences(document: Rec, outputFileOverrides: Record<string, unknown> = {}, options: { legacyDuplicates?: boolean } = {}) {
  return async (payload: DifferencesQuery) => {
    const metadata = (document.metadata ?? {}) as Rec
    const file1Label = sNormalizeText(metadata.file1Label) || 'File 1'
    const file2Label = sNormalizeText(metadata.file2Label) || 'File 2'
    const differences = (document.differences ?? []) as Rec[]
    const classified = differences.map((record, index) => sClassify(record, index, file1Label, file2Label, options.legacyDuplicates))
    const facetBuckets = options.legacyDuplicates ? BUCKET_ORDER.filter((bucket) => bucket !== 'duplicate') : BUCKET_ORDER

    const requestedBuckets = (payload.buckets ?? '').split(',').map((token) => token.trim()).filter(Boolean)
    // An unknown bucket in the request is ignored, as DiffDetailClassifier ignores it.
    const activeBuckets = requestedBuckets.length > 0 ? facetBuckets.filter((b) => requestedBuckets.includes(b)) : [...facetBuckets]
    const ruleKey = sNormalizeText(payload.ruleFilterKey) || ALL_RULE_FILTER_KEY
    const search = (payload.search ?? '').trim().toLowerCase()

    // DAR-UI-044: mirrors DiffDetailClassifier — the conclusion filter, and facets that ignore it.
    const conclusionOf = (row: ReturnType<typeof sClassify>) => ((row.record as Rec).conclusion as Rec | undefined)?.code as string | undefined
    // DAR-BE-427: mirrors DiffDetailClassifier — a row marked counted false is listed per the expected filter, counted in
    // expectedCount alone.
    const isExpected = (row: ReturnType<typeof sClassify>) => ((row.record as Rec).conclusion as Rec | undefined)?.counted === false
    const counted = classified.filter((row) => !isExpected(row))
    const filtered = classified.filter((row) => {
      if (payload.expected === 'exclude' && isExpected(row)) return false
      if (payload.expected === 'only' && !isExpected(row)) return false
      if (payload.conclusionCode && conclusionOf(row) !== payload.conclusionCode) return false
      if (!activeBuckets.includes(row.bucket)) return false
      if (ruleKey !== ALL_RULE_FILTER_KEY && row.ruleFilterKey !== ruleKey) return false
      if (search && !row.recordId.toLowerCase().includes(search)) return false
      return true
    })

    const pageSize = Math.max(1, payload.pageSize ?? 50)
    const totalFiltered = filtered.length
    const pageCount = Math.max(1, Math.ceil(totalFiltered / pageSize))
    const pageIndex = Math.min(Math.max(payload.pageIndex ?? 0, 0), pageCount - 1)
    const start = pageIndex * pageSize
    const pageRows = filtered.slice(start, start + pageSize)

    const includeFacets = payload.includeFacets !== false
    return {
      ok: true,
      messages: [],
      errors: [],
      metadata,
      summary: sEffectiveSummary(document, file1Label, file2Label),
      ...(includeFacets ? { bucketCounts: Object.fromEntries(facetBuckets.map((b) => [b, sBucketCounts(counted)[b] ?? 0])), ruleOptions: sRuleOptions(counted),
        expectedCount: classified.length - counted.length } : {}),
      differences: pageRows,
      pageIndex,
      pageSize,
      pageCount,
      totalDifferences: counted.length,
      totalFiltered,
      outputFile: {
        fileName: 'CSV-Order-Compare-diff-20260331-063304.json',
        downloadFileName: 'CSV-Order-Compare-diff-20260331-063304.json',
        sourceFormat: 'json',
        format: 'json',
        contentType: 'application/json',
        ...outputFileOverrides,
      },
    }
  }
}

// DAR-UI-044: run C (HotWax vs NetSuite line fulfilment) as the conclude stage writes it.
function conclusionRow(orderId: string, seq: string, orderName: string, code: string, label: string, extra: Rec = {}) {
  return {
    diffType: 'missing_in_NetSuite',
    primaryId: `${orderId}\u001F${seq}`,
    presentIn: 'HotWax',
    missingIn: 'NetSuite',
    data: JSON.stringify({ omsOrderId: orderId, orderItemSeqId: seq, omsOrderName: orderName }),
    conclusion: {
      code,
      label,
      systems: [
        { side: 'FILE_1', system: 'HotWax', presence: 'KEPT', state: 'Completed', facts: ['217', seq] },
        code === 'UNEXPLAINED'
          ? { side: 'FILE_2', system: 'NetSuite', presence: 'ABSENT', state: null, facts: [] }
          : { side: 'FILE_2', system: 'NetSuite', presence: 'EXCLUDED', state: 'Pending Fulfillment', facts: [seq, '0', '1'] },
      ],
      checks: code === 'UNEXPLAINED' ? [] : [{ label: 'Nothing shipped, on backorder', value: '1', passed: true }],
      question: null,
      ...extra,
    },
  }
}

function conclusionDocument(options: { rows?: number; withQuestion?: boolean } = {}): Rec {
  const backordered = Array.from({ length: options.rows ?? 4 }, (_, i) =>
    conclusionRow('M1017565', String(i + 1).padStart(2, '0'), '#GOR197263793', 'CONC_NS_BACKORDERED', 'Backordered in NetSuite',
      options.withQuestion && i === 0
        ? { question: { text: 'Should gift-card-only orders reach NetSuite?', count: 37,
            suggestedFilter: { fileSide: 'FILE_1', fieldExpression: 'facilityId', operator: 'EXCLUDE_IN', values: ['_NA_'] } } }
        : {}))
  const rows = [...backordered, conclusionRow('M9', '01', '#GOR9', 'UNEXPLAINED', 'Unexplained')]
  return {
    // The mocked saved-run list holds RS_ORDER_CSV; naming it here lets "Stop flagging" resolve the run.
    metadata: { file1Label: 'HotWax', file2Label: 'NetSuite', savedRunId: 'RS_ORDER_CSV', ruleSetId: 'RS_ORDER_CSV' },
    summary: {
      totalDifferences: rows.length,
      onlyInFile1Count: rows.length,
      onlyInFile2Count: 0,
      conclusions: {
        enabled: true,
        counts: [
          { code: 'CONC_NS_BACKORDERED', label: 'Backordered in NetSuite', count: backordered.length },
          { code: 'UNEXPLAINED', label: 'Unexplained', count: 1 },
        ],
      },
    },
    differences: rows,
  }
}

function useConclusionDocument(options: { rows?: number; withQuestion?: boolean } = {}) {
  getGeneratedOutputDifferences.mockImplementation(simulateDifferences(conclusionDocument(options)))
}

/** DAR-BE-384: the result names the run it belongs to. */
function resultNamesRun(runId: string): void {
  getGeneratedOutputDifferences.mockImplementation(simulateDifferences(
    { ...defaultDiffDetails, metadata: { ...defaultDiffDetails.metadata, reconciliationRunResultId: runId } },
    { sourceDetails: defaultSourceDetails }))
}

const singleSidedDiffDetails = {
  metadata: {
    timestamp: '2026-09-29 15:22:34.662',
    file1Label: 'NetSuite SuiteQL',
    // Null, exactly as a single-sided run writes it — this is the signal, and the only one that
    // survives the page's own label fallbacks.
    file2Label: null,
    savedRunId: 'NS_ORDERS_NO_FULFILLMENT_RS',
    savedRunName: 'NetSuite chain \u2014 Orders that never shipped',
    savedRunType: 'ruleset',
    ruleSetId: 'NS_ORDERS_NO_FULFILLMENT_RS',
    compareScopeId: 'NS_ORDERS_NO_FULFILLMENT_SCOPE',
  },
  summary: {
    totalDifferences: 4,
    onlyInFile1Count: null,
    onlyInFile2Count: null,
  },
  differences: [
    {
      type: 'FINDING',
      id: '77993238',
      presentIn: 'NetSuite SuiteQL',
      missingIn: '',
      data: '{"internalId":"77993238","orderId":"M772118","status":"B"}',
      note: 'Orders that never shipped',
    },
  ],
}

const defaultDiffDetails = {
  metadata: {
    timestamp: '2026-03-31 08:11:06.134',
    file1Label: 'OMS',
    file2Label: 'SHOPIFY',
    savedRunId: 'RS_ORDER_CSV',
    savedRunName: 'CSV Order Compare',
    savedRunType: 'ruleset',
    ruleSetId: 'RS_ORDER_CSV',
    compareScopeId: 'CS_ORDER_CSV',
  },
  summary: {
    totalDifferences: 2,
    onlyInFile1Count: 1,
    onlyInFile2Count: 1,
  },
  differences: [
    {
      type: 'missing_in_SHOPIFY',
      id: '1001',
      presentIn: 'OMS',
      missingIn: 'SHOPIFY',
      data: '{"order_id":"1001"}',
    },
    {
      type: 'missing_in_OMS',
      id: '1003',
      presentIn: 'SHOPIFY',
      missingIn: 'OMS',
      data: '{"order_id":"1003"}',
    },
  ],
}

const defaultSourceDetails = {
  mode: 'FILES',
  files: [
    {
      side: 'file1',
      label: 'OMS',
      fileName: 'orders-1.csv',
      filePath: 'reconciliation-runs/RS_ORDER_CSV/20260331-081106134/RS_ORDER_CSV_file1_orders-1.csv',
      downloadFileName: 'orders-1.csv',
      sourceFormat: 'csv',
      canDownload: true,
    },
    {
      side: 'file2',
      label: 'SHOPIFY',
      fileName: 'orders-2.csv',
      filePath: 'reconciliation-runs/RS_ORDER_CSV/20260331-081106134/RS_ORDER_CSV_file2_orders-2.csv',
      downloadFileName: 'orders-2.csv',
      sourceFormat: 'csv',
      canDownload: true,
    },
  ],
}

function buildSavedRunSummary() {
  return {
    savedRunId: 'RS_ORDER_CSV',
    runName: 'CSV Order Compare',
    description: 'CSV Order Compare',
    runType: 'ruleset',
    ruleSetId: 'RS_ORDER_CSV',
    compareScopeId: 'CS_ORDER_CSV',
    requiresSystemSelection: false,
    defaultFile1SystemEnumId: 'OMS',
    defaultFile2SystemEnumId: 'SHOPIFY',
    systemOptions: [
      {
        fileSide: 'FILE_1',
        enumId: 'OMS',
        label: 'OMS',
        fileTypeEnumId: 'DftCsv',
        idFieldExpression: 'order_id',
      },
      {
        fileSide: 'FILE_2',
        enumId: 'SHOPIFY',
        label: 'SHOPIFY',
        fileTypeEnumId: 'DftCsv',
        idFieldExpression: 'id',
      },
    ],
    rules: [
      {
        ruleId: 'RS_ORDER_CSV_RULE_1',
        sequenceNum: 1,
        file1FieldPath: 'total',
        file2FieldPath: 'current_total',
        operator: '=',
      },
    ],
  }
}

/** Aditi 2026-12-03: a group opens on its own detail; a record draws once it is picked. */
async function openRecord(wrapper: { findAll: (selector: string) => Array<{ trigger: (event: string) => Promise<void> }> }, index = 0): Promise<void> {
  await wrapper.findAll('[data-testid="diff-details-row"]')[index]!.trigger('click')
  await flushPromises()
}

describe('ReconciliationRunResultPage', () => {
  beforeEach(() => {
    // DAR-UI-156: run settings read list#SavedRuns through the shared read cache; no test inherits another's copy.
    invalidateReadCache()
    authState.sessionInfo = {
      userId: 'editor',
      canRunActiveTenantReconciliation: true,
      canEditActiveTenantData: true,
      isSuperAdmin: false,
    }
    route.params.savedRunId = 'RS_ORDER_CSV'
    route.params.outputFileName = 'CSV-Order-Compare-diff-20260331-063304.json'
    delete (route.params as Record<string, unknown>).runResultId
    route.query.runName = 'CSV Order Compare'
    for (const key of ['tab', 'record', 'group']) delete (route.query as Record<string, unknown>)[key]
    getAgentStatus.mockReset()
    getAgentStatus.mockResolvedValue({ state: 'AGENT_OFF', grantState: 'NOT_GRANTED', canApprove: false })
    route.query.file1SystemLabel = 'OMS'
    route.query.file2SystemLabel = 'SHOPIFY'
    route.fullPath =
      '/reconciliation/run-result/RS_ORDER_CSV/CSV-Order-Compare-diff-20260331-063304.json?runName=CSV%20Order%20Compare&file1SystemLabel=OMS&file2SystemLabel=SHOPIFY'

    useRunResultsStore().reset()
    listGeneratedOutputs.mockReset()
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 25, totalCount: 0, pageCount: 0 },
      generatedOutputs: [],
    })
    getReconciliationRunStatus.mockReset()
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_SUCCESS', steps: [] })
    subscribeRunNotification.mockReset()
    unsubscribeRunNotification.mockReset()
    cancelReconciliationRun.mockReset()
    getRunPulseFlags.mockReset()
    getRunPulseFlags.mockResolvedValue({ ok: true, syncPairId: null, flags: {} })
    listTenantChatSpaces.mockReset()
    saveUserNotificationDefault.mockReset()
    getGeneratedOutput.mockReset()
    getGeneratedOutputDifferences.mockReset()
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences(defaultDiffDetails, { sourceDetails: defaultSourceDetails }))
    saveSavedRunName.mockReset()
    listSavedRuns.mockReset()
    listSavedRuns.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: {
        pageIndex: 0,
        pageSize: 100,
        totalCount: 1,
        pageCount: 1,
      },
      savedRuns: [buildSavedRunSummary()],
    })
    routerPush.mockReset()
    routerReplace.mockReset()
    saveSavedRunName.mockResolvedValue({
      ok: true,
      messages: ['Saved run CSV Order Compare Revised.'],
      errors: [],
      savedRun: {
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare Revised',
        runType: 'ruleset',
        requiresSystemSelection: false,
        systemOptions: [],
      },
    })
  })

  // DAR-UI-156: the list Home and the session preload keep warm answers the click, so it navigates at once.
  it('opens run settings at once from the warm saved-run list, before list#SavedRuns answers again', async () => {
    await prefetchQuery(homeSavedRuns)
    listSavedRuns.mockClear()
    listSavedRuns.mockReturnValue(new Promise(() => {}))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    await wrapper.get('.run-hero-actions [data-testid="run-result-open-settings"]').trigger('click')
    await flushPromises()

    expect(listSavedRuns).not.toHaveBeenCalled()
    expect(routerPush).toHaveBeenCalledWith({ name: 'reconciliation-ruleset-manager' })
  })

  it('shows why run settings did not open when list#SavedRuns is refused', async () => {
    listSavedRuns.mockRejectedValue(new ApiCallError('Saved runs are unavailable.'))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    await wrapper.get('.run-hero-actions [data-testid="run-result-open-settings"]').trigger('click')
    await flushPromises()

    expect(routerPush).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Saved runs are unavailable.')
    expect(wrapper.get('.run-hero-actions [data-testid="run-result-open-settings"]').attributes('disabled')).toBeUndefined()
  })

  // DAR-UI-176 (Aditi 2026-12-04: "lets add agent to the run results page too", on every run): the audit page's agent, gated
  // the same way (on for the person, a live grant, may approve), on the run, its result and the open record.
  describe('the agent', () => {
    const on = { state: 'ON', grantState: 'LIVE', canApprove: true }
    function windowWide(matches: boolean): void {
      Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true,
        value: (query: string) => ({ matches, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) })
    }
    beforeEach(() => {
      windowWide(false)
      Object.assign(route.params, { runResultId: '104035' })
    })

    it('is not offered while the agent is off for the person, or they may not approve', async () => {
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      await openRecord(wrapper)
      expect(getAgentStatus).toHaveBeenCalled()
      expect(wrapper.find('[data-testid="run-detail-tabs"]').exists()).toBe(false)
      expect(wrapper.findComponent(AuditAgentPanel).exists()).toBe(false)

      getAgentStatus.mockResolvedValue({ ...on, canApprove: false })
      const viewer = mount(ReconciliationRunResultPage)
      await flushPromises()
      await openRecord(viewer)
      expect(viewer.find('[data-testid="run-detail-tabs"]').exists()).toBe(false)
    })

    it('opens on a narrow window in place of the record, on the run, its result and the open record, pinned above', async () => {
      getAgentStatus.mockResolvedValue(on)
      const wrapper = mount(ReconciliationRunResultPage, { attachTo: document.body })
      await flushPromises()
      await openRecord(wrapper)
      const recordId = wrapper.getComponent(RunRecordCard).props('card').subject
      await wrapper.get('[data-testid="run-tab-agent"]').trigger('click')
      await flushPromises()
      expect(routerReplace).toHaveBeenLastCalledWith(expect.objectContaining({ query: expect.objectContaining({ tab: 'agent' }) }))
      const panel = wrapper.getComponent(AuditAgentPanel)
      expect(panel.isVisible()).toBe(true)
      const run = panel.props('run') as { savedRunId: string; runResultId: string; recordKey: string; runName: string }
      expect([run.savedRunId, run.runResultId, run.runName]).toEqual(['RS_ORDER_CSV', '104035', 'CSV Order Compare'])
      expect(recordId).toContain(run.recordKey)
      expect(panel.props('card')).not.toBeNull()
      expect(wrapper.findComponent(RunRecordCard).exists()).toBe(false)

      await wrapper.get('[data-testid="run-tab-detail"]').trigger('click')
      expect(wrapper.findComponent(RunRecordCard).exists()).toBe(true)
      expect(wrapper.getComponent(AuditAgentPanel).isVisible()).toBe(false)
      wrapper.unmount()
    })

    it('opens beside the record on a wide window, the record kept in view', async () => {
      windowWide(true)
      getAgentStatus.mockResolvedValue(on)
      Object.assign(route.query, { tab: 'agent' })
      const wrapper = mount(ReconciliationRunResultPage, { attachTo: document.body })
      await flushPromises()
      await openRecord(wrapper)
      expect(wrapper.get('[data-testid="run-agent-toggle"]').attributes('aria-pressed')).toBe('true')
      expect(wrapper.get('[data-testid="run-agent-column"]').isVisible()).toBe(true)
      expect(wrapper.findComponent(RunRecordCard).exists()).toBe(true)
      expect(wrapper.getComponent(AuditAgentPanel).props('card')).toBeNull()
      expect(wrapper.find('[data-testid="run-tab-agent"]').exists()).toBe(false)
      wrapper.unmount()
    })
  })

  // DAR-UI-176: the agent speaks of the open record, so the record (and its group) stays in the address for a reload.
  it('keeps the picked group and record in the address, and opens them again from there', async () => {
    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    await openRecord(wrapper)
    const call = routerReplace.mock.calls.at(-1)?.[0] as { query: Record<string, string> }
    expect(call.query.record).toBeTruthy()
    expect(call.query.group).toBeTruthy()
    const subject = wrapper.getComponent(RunRecordCard).props('card').subject

    Object.assign(route.query, { record: call.query.record, group: call.query.group })
    const again = mount(ReconciliationRunResultPage)
    await flushPromises()
    expect(again.getComponent(RunRecordCard).props('card').subject).toBe(subject)
  })

  // DRP-232. A query change no longer remounts the page, so a link to another record of the open run (the mascot,
  // Cmd+K, a chat card) is followed by the page itself; its own writes, the same values, change nothing.
  it('follows a changed ?record and ?group while it stays mounted', async () => {
    const live = reactive(route) as typeof route
    useConclusionDocument({ rows: 30 })
    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    await openRecord(wrapper, 1)
    const second = routerReplace.mock.calls.at(-1)?.[0] as { query: Record<string, string> }
    const secondSubject = wrapper.getComponent(RunRecordCard).props('card').subject
    await openRecord(wrapper, 0)
    expect(wrapper.getComponent(RunRecordCard).props('card').subject).not.toBe(secondSubject)

    Object.assign(live.query, { group: second.query.group, record: second.query.record })
    await flushPromises()
    expect(wrapper.getComponent(RunRecordCard).props('card').subject).toBe(secondSubject)

    delete (live.query as Record<string, unknown>).record
    await flushPromises()
    expect(wrapper.findComponent(RunRecordCard).exists()).toBe(false)
  })

  // DAR-BE-450 (Aditi 2026-12-03: "bring back acknowledged, open and all filters").
  describe('acknowledged records', () => {
    /** The default run as a backend that keeps acknowledgements answers it: open, acknowledged and all, and rows marked. */
    function withAcknowledged(held: Map<string, Rec>) {
      const base = simulateDifferences(defaultDiffDetails, { sourceDetails: defaultSourceDetails })
      getGeneratedOutputDifferences.mockImplementation(async (payload: DifferencesQuery & { state?: string }) => {
        const all = await base({ ...payload, pageSize: 500, pageIndex: 0 })
        const rows = (all.differences as Rec[]).map((row) => held.has(row.recordId as string)
          ? { ...row, acknowledged: true, acknowledgement: held.get(row.recordId as string) }
          : { ...row, acknowledged: false })
        const listed = rows.filter((row) => payload.state === 'acknowledged' ? row.acknowledged : payload.state === 'open' ? !row.acknowledged : true)
        const counts = { open: all.totalDifferences - held.size, acknowledged: held.size, all: all.totalDifferences }
        return { ...all, differences: listed, totalFiltered: listed.length,
          ...(payload.includeFacets !== false ? { stateCounts: counts, remindDays: 5 } : {}) }
      })
    }
    const ack = { note: 'known', by: { id: 'U1', label: 'Minji Park' }, at: '2026-12-03T10:00:00-08:00', remindOn: '2026-12-08', reminded: false }

    it('opens on the open records, counts each state, and lists the acknowledged ones under their pill', async () => {
      withAcknowledged(new Map([['1003', ack]]))
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(getGeneratedOutputDifferences).toHaveBeenCalledWith(expect.objectContaining({ state: 'open', includeFacets: true }), expect.any(AbortSignal))
      expect(wrapper.get('[data-testid="run-state-open"]').attributes('aria-pressed')).toBe('true')
      expect(['open', 'acknowledged', 'all'].map((state) => wrapper.get(`[data-testid="run-state-${state}"]`).text()))
        .toEqual(['1 open', '1 acknowledged', '2 all'])

      await wrapper.get('[data-testid="run-state-all"]').trigger('click')
      await flushPromises()
      expect(getGeneratedOutputDifferences).toHaveBeenLastCalledWith(expect.objectContaining({ state: 'all', pageIndex: 0 }), expect.any(AbortSignal))
      wrapper.unmount()
    })

    it('acknowledges the record on screen for its saved run, and reopens it', async () => {
      withAcknowledged(new Map())
      acknowledgeRunRecord.mockResolvedValue({ ok: true, messages: [], errors: [], acknowledgement: ack })
      deleteRunRecordAcknowledgement.mockResolvedValue({ ok: true, messages: [], errors: [] })
      const wrapper = mount(ReconciliationRunResultPage, { attachTo: document.body })
      await flushPromises()
      await openRecord(wrapper)
      expect(wrapper.get('[data-testid="run-record-state"]').text()).toBe('Open')

      await wrapper.get('[data-testid="run-record-acknowledge"]').trigger('click')
      await wrapper.get('[data-testid="audit-ack-note-input"]').setValue('known')
      await wrapper.get('[data-testid="audit-ack-popover"] form').trigger('submit')
      await flushPromises()
      const recordId = acknowledgeRunRecord.mock.calls[0]![1] as string
      expect(acknowledgeRunRecord).toHaveBeenCalledWith('RS_ORDER_CSV', recordId, 'known', true)
      expect(wrapper.get('[data-testid="run-record-state"]').text()).toBe('Acknowledged')
      expect(wrapper.get('[data-testid="diff-details-ack-mark"]').text()).toBe('Minji Park')
      expect(wrapper.get('[data-testid="run-state-acknowledged"]').text()).toBe('1 acknowledged')

      await wrapper.get('[data-testid="run-record-ack-reopen"]').trigger('click')
      await flushPromises()
      expect(deleteRunRecordAcknowledgement).toHaveBeenCalledWith('RS_ORDER_CSV', recordId)
      expect(wrapper.get('[data-testid="run-record-state"]').text()).toBe('Open')
      expect(wrapper.get('[data-testid="run-state-acknowledged"]').text()).toBe('0 acknowledged')
      wrapper.unmount()
    })

    it('says why a save was refused, and keeps the record open', async () => {
      withAcknowledged(new Map())
      acknowledgeRunRecord.mockRejectedValue(new ApiCallError('Saved run RS_ORDER_CSV was not found'))
      const wrapper = mount(ReconciliationRunResultPage, { attachTo: document.body })
      await flushPromises()
      await openRecord(wrapper)
      await wrapper.get('[data-testid="run-record-acknowledge"]').trigger('click')
      await wrapper.get('[data-testid="audit-ack-popover"] form').trigger('submit')
      await flushPromises()
      expect(wrapper.get('[data-testid="run-record-ack-error"]').text()).toContain('Saved run RS_ORDER_CSV was not found')
      expect(wrapper.get('[data-testid="run-record-state"]').text()).toBe('Open')
      wrapper.unmount()
    })

    it('shows no pills and no acknowledge against a backend that keeps no acknowledgements', async () => {
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(wrapper.find('[data-testid="run-state-open"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="run-record-state"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="run-record-acknowledge"]').exists()).toBe(false)
    })
  })

  it('loads saved result details on the static surface and links back to history and workflow', async () => {
    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(getGeneratedOutputDifferences).toHaveBeenCalledWith(
      expect.objectContaining({
        fileName: 'CSV-Order-Compare-diff-20260331-063304.json',
        pageIndex: 0,
        includeFacets: true,
      }),
      expect.any(AbortSignal),
    )
    expect(wrapper.find('.static-page-frame').exists()).toBe(true)
    expect(wrapper.find('.wizard-progress-track').exists()).toBe(false)
    expect(wrapper.text()).toContain('CSV Order Compare')
    const editableTitle = wrapper.get('[data-testid="run-result-title"]')
    expect(editableTitle.element.tagName).toBe('H1')
    expect(editableTitle.attributes('contenteditable')).toBe('plaintext-only')
    expect(editableTitle.attributes('aria-label')).toBe('Run name')
    expect(editableTitle.classes()).toContain('static-page-inline-edit-title')
    // DAR-UI-172: the bucket rows head column 1 (a rail beside the first record, as the mockup; each row names itself), by system name (the stamped labels on this fixture are the raw enum ids
    // 'OMS'/'SHOPIFY', as runs recorded before the 2026-08-13 seed correction have); the first with records opens.
    expect(wrapper.get('[data-testid="diff-bucket-file-1"]').attributes('aria-label')).toBe('Missing from HotWax, 1 record')
    expect(wrapper.get('[data-testid="diff-bucket-file-2"]').attributes('aria-label')).toBe('Missing from Shopify, 1 record')
    expect(wrapper.find('[data-testid="diff-bucket-rule"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Rule differences')
    expect(wrapper.get('[data-testid="diff-bucket-file-1"]').attributes('aria-current')).toBe('true')
    expect(wrapper.findAll('[data-testid="diff-details-row"]')).toHaveLength(1)
    await openRecord(wrapper)
    expect(wrapper.get('[data-testid="run-record-headline"]').text()).toBe('Order not in HotWax')
    expect(wrapper.text()).toContain('{ ... }')
    expect(wrapper.text()).toContain('1 key')
    expect(wrapper.get('[data-testid="run-result-download"]').attributes('aria-label')).toBe('Download saved result')
    // A run with no recorded steps offers every compared file on Run health.
    await wrapper.get('[data-testid="run-result-health"]').trigger('click')
    const detail = wrapper.get('.run-col--detail')
    // The file names the SYSTEM, not the raw enum id the backend stamped into the run.
    expect(detail.text()).toContain('HotWax')
    expect(detail.text()).toContain('orders-1.csv')
    expect(detail.text()).toContain('Shopify')
    expect(detail.text()).toContain('orders-2.csv')
    expect(detail.findAll('[data-testid="run-result-source-download"]')).toHaveLength(2)
    expect(wrapper.find('.static-page-board [data-testid="run-result-view-history"]').exists()).toBe(false)
    const footerActions = wrapper.findAll('.run-hero-actions > *')
    expect(footerActions.map((action) => action.attributes('data-testid'))).toEqual([
      'run-result-open-workflow',
      'run-result-download',
      'run-result-view-history',
      'run-result-open-settings',
    ])
    const viewHistoryAction = wrapper.get('.run-hero-actions [data-testid="run-result-view-history"]')
    expect(viewHistoryAction.classes()).toContain('app-icon-action')
    expect(viewHistoryAction.classes()).toContain('app-icon-action--large')
    expect(viewHistoryAction.attributes('aria-label')).toBe('View previous runs')
    expect(viewHistoryAction.text()).not.toContain('View all previous runs')
    expect(viewHistoryAction.get('svg').attributes('viewBox')).toBe('0 0 20 20')
    expect(JSON.parse(viewHistoryAction.attributes('data-to') ?? '{}')).toEqual({
      name: 'reconciliation-run-history',
      params: {
        savedRunId: 'RS_ORDER_CSV',
      },
      query: {
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
      },
    })
    expect(wrapper.find('.static-page-board [data-testid="run-result-open-workflow"]').exists()).toBe(false)
    const openWorkflowAction = wrapper.get('.run-hero-actions [data-testid="run-result-open-workflow"]')
    expect(openWorkflowAction.classes()).toContain('app-icon-action')
    expect(openWorkflowAction.classes()).toContain('app-icon-action--large')
    expect(openWorkflowAction.attributes('aria-label')).toBe('Open run')
    expect(openWorkflowAction.find('svg').exists()).toBe(true)
    expect(openWorkflowAction.text()).not.toContain('Open Run')
    expect(JSON.parse(openWorkflowAction.attributes('data-to') ?? '{}')).toEqual({
      name: 'reconciliation-diff',
      query: {
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
      }
    })
    expect(wrapper.find('.static-page-board [data-testid="run-result-open-settings"]').exists()).toBe(false)
    const openSettingsAction = wrapper.get('.run-hero-actions [data-testid="run-result-open-settings"]')
    expect(openSettingsAction.classes()).toContain('app-icon-action')
    expect(openSettingsAction.classes()).toContain('app-icon-action--large')
    expect(openSettingsAction.attributes('aria-label')).toBe('Run settings')
    expect(openSettingsAction.find('svg').exists()).toBe(true)
    const settingsIcon = openSettingsAction.get('svg')
    expect(settingsIcon.attributes('viewBox')).toBe('0 0 24 24')
    expect(settingsIcon.attributes('fill')).toBe('none')
    expect(settingsIcon.attributes('stroke')).toBe('currentColor')
    expect(settingsIcon.attributes('stroke-width')).toBe('1.8')
    expect(openSettingsAction.get('circle').attributes('r')).toBe('3')
    expect(openSettingsAction.text()).not.toContain('Run settings')
    expect(openSettingsAction.element.tagName).toBe('BUTTON')

    await openSettingsAction.trigger('click')
    await flushPromises()

    expect(listSavedRuns).toHaveBeenCalledWith({
      pageIndex: 0,
      pageSize: 100,
      query: '',
    })
    expect(routerPush).toHaveBeenCalledWith(expect.objectContaining({
      name: 'reconciliation-ruleset-manager',
    }))

    editableTitle.element.textContent = 'CSV Order Compare Revised'
    await editableTitle.trigger('input')
    await editableTitle.trigger('blur')
    await flushPromises()

    expect(saveSavedRunName).toHaveBeenCalledWith({
      savedRunId: 'RS_ORDER_CSV',
      runName: 'CSV Order Compare Revised',
    })
  })

  // A single-sided run has no second system, so "Missing from <system>" describes nothing. The run
  // document already says so — file2Label is null, the onlyIn* counts are null, and every row is
  // typed FINDING — but the page resolved a label through a route-query fallback ("System 2") and
  // captioned 4 real findings as missing from a system that does not exist.
  // DAR-UI-050: a Lifecycle place's records lead back to the lifecycle run they came from, not to the check behind it.
  it('opened from a Lifecycle run, leads back to it', async () => {
    Object.assign(route.query, { fromLifecycle: '100153', fromLifecycleRun: 'E7' })
    try {
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      const actions = wrapper.findAll('.run-hero-actions > *')
      expect(actions.map((a) => a.attributes('data-testid'))).toEqual(['run-result-back-to-lifecycle'])
      expect(JSON.parse(actions[0]!.attributes('data-to') ?? '{}')).toEqual(
        { name: 'reconciliation-run-flowchart', params: { reconciliationId: '100153', reconciliationExecutionId: 'E7' } })
    } finally {
      delete (route.query as Record<string, string>).fromLifecycle
      delete (route.query as Record<string, string>).fromLifecycleRun
    }
  })

  it('shows findings rather than a phantom second system on a single-sided run', async () => {
    getGeneratedOutputDifferences.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      ...singleSidedDiffDetails,
      pagination: { pageIndex: 0, pageSize: 50, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.text()).not.toContain('Missing from')
    expect(wrapper.text()).not.toContain('System 2')
    const findings = wrapper.get('[data-testid="diff-bucket-findings"]')
    expect(findings.text()).toContain('Findings')
    expect(findings.text()).toContain('4')
    expect(wrapper.find('[data-testid="diff-bucket-file-1"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="diff-bucket-file-2"]').exists()).toBe(false)
  })

  it('keeps both missing-from buckets on a two-sided run', async () => {
    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Missing from')
    expect(wrapper.find('[data-testid="diff-bucket-findings"]').exists()).toBe(false)
  })

  it('offers a finished result nothing that belongs to a run still going', async () => {
    const { hintsFor } = await import('../../../lib/mascotHints')
    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    // DAR-UI-157: a finished run shows at its short address (route reconciliation-run-live) too. It offers what the
    // old address did, and nothing that belongs to a run still going: no Cancel that is gone.
    const short = hintsFor('reconciliation-run-live', wrapper.element)
    expect(short.some((text) => /^(Cancel run|Notify me|Run steps)/.test(text))).toBe(false)
    expect(new Set(short)).toEqual(new Set(hintsFor('reconciliation-run-result', wrapper.element)))
    expect(short.length).toBeGreaterThan(0)
  })

  it('renders API date range source details and downloads compared source files', async () => {
    const createObjectUrl = vi.fn(() => 'blob:source')
    const revokeObjectUrl = vi.fn()
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    vi.stubGlobal(
      'URL',
      {
        createObjectURL: createObjectUrl,
        revokeObjectURL: revokeObjectUrl,
      } as unknown as typeof URL,
    )
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences(defaultDiffDetails, {
      sourceDetails: {
        mode: 'API',
        dateRange: {
          start: '2026-05-01T04:00:00Z',
          end: '2026-05-02T04:00:00Z',
        },
        files: [
          {
            side: 'file1',
            label: 'HotWax',
            fileName: 'HotWax-orders-api.json',
            filePath: 'reconciliation-runs/RS_API_ORDER_SYNC/20260502-054559147/RS_API_ORDER_SYNC_file1_HotWax-orders-api.json',
            downloadFileName: 'HotWax-orders-api.json',
            sourceFormat: 'json',
            canDownload: true,
          },
          {
            side: 'file2',
            label: 'SHOPIFY',
            fileName: 'SHOPIFY-orders-api.json',
            filePath: 'reconciliation-runs/RS_API_ORDER_SYNC/20260502-054559147/RS_API_ORDER_SYNC_file2_SHOPIFY-orders-api.json',
            downloadFileName: 'SHOPIFY-orders-api.json',
            sourceFormat: 'json',
            canDownload: true,
          },
        ],
      },
    }))
    getGeneratedOutput.mockResolvedValueOnce(buildGeneratedOutputFile('{"orders":[]}', {
      fileName: 'reconciliation-runs/RS_API_ORDER_SYNC/20260502-054559147/RS_API_ORDER_SYNC_file1_HotWax-orders-api.json',
      downloadFileName: 'HotWax-orders-api.json',
      sourceFormat: 'json',
      format: 'json',
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    // Single-day API run: dateRange.end is an exclusive next-day boundary (start=May 1, end=May 2),
    // so the label collapses to the one covered date instead of reading as a two-day range.
    const read = wrapper.get('[data-testid="run-result-date-range"] .static-fact__value')
    expect(read.text()).toBe('May 1, 2026')
    await wrapper.get('[data-testid="run-result-health"]').trigger('click')
    const sourceDetails = wrapper.get('.run-col--detail')
    expect(sourceDetails.text()).toContain('HotWax')
    expect(sourceDetails.text()).toContain('HotWax-orders-api.json')
    expect(sourceDetails.text()).toContain('SHOPIFY-orders-api.json')

    await sourceDetails.findAll('[data-testid="run-result-source-download"]')[0]!.trigger('click')
    await flushPromises()

    expect(getGeneratedOutput).toHaveBeenLastCalledWith({
      fileName: 'reconciliation-runs/RS_API_ORDER_SYNC/20260502-054559147/RS_API_ORDER_SYNC_file1_HotWax-orders-api.json',
      format: 'json',
    })
    expect(createObjectUrl).toHaveBeenCalledTimes(1)
    expect(anchorClick).toHaveBeenCalledTimes(1)
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:source')
  })

  it('answers the date range with the exact instants the run used', async () => {
    // The label is a calendar day resolved in the viewer's zone, so on its own it cannot
    // settle whether a record was really inside the window. The answer carries the pair
    // of instants, and names the zone it is showing them in.
    const { useMascotStore } = await import('../../../stores/mascot')
    setDefaultDisplayTimeZone('Asia/Kolkata')
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences(defaultDiffDetails, {
      sourceDetails: {
        mode: 'API',
        dateRange: { start: '2026-05-01T04:00:00Z', end: '2026-05-02T04:00:00Z' },
        files: [],
      },
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="run-result-date-range"] .static-fact__value').text()).toBe('May 1, 2026')

    await wrapper.get('[data-testid="run-result-date-range"] .static-page-summary-label').trigger('focus')
    const mascot = useMascotStore()
    expect(mascot.entry?.title).toBe('API date range')
    expect(mascot.entry?.body).toContain('May 1, 2026, 9:30 AM to May 2, 2026, 9:30 AM IST')
    expect(mascot.entry?.body).not.toContain('{detail}')

    setDefaultDisplayTimeZone(undefined)
  })

  it('reads back the zone-less stamps a real run row sends', async () => {
    // The exact shape from the screenshot that reported this: windowStartDate serialised
    // by Timestamp.toString(). It used to answer "with no time of day recorded".
    const { useMascotStore } = await import('../../../stores/mascot')
    setDefaultDisplayTimeZone('Asia/Kolkata')
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences(defaultDiffDetails, {
      sourceDetails: {
        mode: 'API',
        dateRange: { start: '2026-09-01 00:00:00.0', end: '2026-09-02 00:00:00.0' },
        files: [],
      },
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    await wrapper.get('[data-testid="run-result-date-range"] .static-page-summary-label').trigger('focus')
    const mascot = useMascotStore()

    expect(mascot.entry?.body).toBe('the window this run pulled: Sep 1, 2026, 12:00 AM to Sep 2, 2026, 12:00 AM.')
    setDefaultDisplayTimeZone(undefined)
  })

  it('downloads the saved result on demand instead of retaining the loaded payload copy', async () => {
    const createObjectUrl = vi.fn(() => 'blob:result')
    const revokeObjectUrl = vi.fn()
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    vi.stubGlobal(
      'URL',
      {
        createObjectURL: createObjectUrl,
        revokeObjectURL: revokeObjectUrl,
      } as unknown as typeof URL,
    )
    getGeneratedOutput.mockResolvedValueOnce(buildGeneratedOutputFile('{"download":true}', {
      downloadFileName: 'downloaded-result.json',
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    await wrapper.get('[data-testid="run-result-download"]').trigger('click')
    await flushPromises()

    // The diff page is loaded via the paginated service; the full file is only fetched on explicit download.
    expect(getGeneratedOutput).toHaveBeenCalledTimes(1)
    expect(getGeneratedOutput).toHaveBeenLastCalledWith({
      fileName: 'CSV-Order-Compare-diff-20260331-063304.json',
      format: 'json',
    })
    expect(createObjectUrl).toHaveBeenCalledTimes(1)
    expect(anchorClick).toHaveBeenCalledTimes(1)
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:result')

    anchorClick.mockRestore()
  })

  /**
   * Reported from prod 2026-08-26 (Gorjana RS_RETURNS, result 100617). metadata.timestamp is a
   * ZONE-LESS wall clock written in the reconciliation host's zone; `new Date(string)` then assumes
   * the BROWSER's zone, and the value is finally rendered in the tenant's zone — two stacked
   * guesses. A 09:10 UTC run surfaced as "Aug 25, 4:40 PM" to an IST viewer on an
   * America/Los_Angeles tenant: a day early and 9h30m out, and wrong by a DIFFERENT amount for
   * every viewer. The backend now ships ReconciliationRunResult.createdDate, a real instant, which
   * needs no parsing guess and also repairs runs already written to disk.
   */
  it('renders the run time from the authoritative instant, not the zone-less string', async () => {
    setDefaultDisplayTimeZone('America/Los_Angeles')
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
      metadata: {
        ...defaultDiffDetails.metadata,
        // Exactly what prod holds for result 100617.
        timestamp: '2026-08-26 05:10:38.673',
        createdDate: 1787735438940,
      },
      summary: defaultDiffDetails.summary,
      differences: defaultDiffDetails.differences,
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Aug 26, 2026')
    expect(wrapper.text()).toContain('2:10 AM')
    // The shape the old code produced for an IST viewer. Asserting its absence keeps the parse from
    // creeping back in behind a passing date check.
    expect(wrapper.text()).not.toContain('4:40 PM')
  })

  it('falls back to the zone-less string when no authoritative instant is available', async () => {
    // Runs written before the backend shipped createdDate still have to render something.
    setDefaultDisplayTimeZone('America/Los_Angeles')
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
      metadata: { ...defaultDiffDetails.metadata, timestamp: '2026-08-26 05:10:38.673' },
      summary: defaultDiffDetails.summary,
      differences: defaultDiffDetails.differences,
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.text()).toContain('2026')
  })

  it('does not stringify every object detail while rendering a large saved result page', async () => {
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
      metadata: defaultDiffDetails.metadata,
      summary: {
        totalDifferences: 6,
        onlyInFile1Count: 6,
        onlyInFile2Count: 0,
      },
      differences: Array.from({ length: 6 }, (_item, index) => ({
        type: 'missing_in_SHOPIFY',
        id: `30${index}`,
        presentIn: 'OMS',
        missingIn: 'SHOPIFY',
        data: JSON.stringify({ order_id: `30${index}` }),
      })),
    }))
    const stringifySpy = vi.spyOn(JSON, 'stringify')

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.findAll('[data-testid="diff-details-row"]')).toHaveLength(6)
    const eagerDetailStringifyCalls = stringifySpy.mock.calls.filter(([value, , space]) =>
      space === 2 &&
      value !== null &&
      typeof value === 'object' &&
      Object.prototype.hasOwnProperty.call(value, 'order_id'),
    )
    expect(eagerDetailStringifyCalls).toHaveLength(0)

    stringifySpy.mockRestore()
  })

  // DAR-UI-172: column 1 picks the bucket, column 2 lists its records a column's worth (25) at a time.
  it('filters and paginates saved diff details', async () => {
    const shopifyOnly = Array.from({ length: 27 }, (_item, index) => String(3001 + index))
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
      metadata: defaultDiffDetails.metadata,
      summary: { totalDifferences: 30, onlyInFile1Count: 27, onlyInFile2Count: 3 },
      differences: [
        ...['2001', '2002', '2003'].map((id) => ({ type: 'missing_in_OMS', id, presentIn: 'SHOPIFY', missingIn: 'OMS', data: `{"order_id":"${id}"}` })),
        ...shopifyOnly.map((id) => ({ type: 'missing_in_SHOPIFY', id, presentIn: 'OMS', missingIn: 'SHOPIFY', data: `{"order_id":"${id}"}` })),
      ],
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.findAll('[data-testid="diff-details-row"]')).toHaveLength(3)
    expect(wrapper.find('[data-testid="diff-details-pagination"]').exists()).toBe(false)

    await wrapper.get('[data-testid="diff-bucket-file-2"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="diff-details-row"]')).toHaveLength(25)
    expect(wrapper.get('[data-testid="diff-details-pagination"]').text()).toBe('1 of 2')
    expect(wrapper.get('[data-testid="run-records-count"]').text()).toBe('27')
    expect(wrapper.text()).not.toContain('3027')

    await wrapper.get('[data-testid="diff-page-next"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="diff-details-pagination"]').text()).toBe('2 of 2')
    expect(wrapper.text()).toContain('3027')

    await wrapper.get('[data-testid="diff-details-search"]').setValue('3002')
    await new Promise((resolve) => setTimeout(resolve, SEARCH_DEBOUNCE_WAIT))
    await flushPromises()

    expect(wrapper.findAll('[data-testid="diff-details-row"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="diff-details-row"]').text()).toContain('3002')
    expect(wrapper.find('[data-testid="diff-details-pagination"]').exists()).toBe(false)
    // The close icon, named and drawn once in icons.ts, never a typed ×.
    const clear = wrapper.get('[data-testid="diff-details-search-clear"]')
    expect(clear.find('svg').exists()).toBe(true)
    expect(clear.text()).not.toContain('×')
    expect(clear.attributes('aria-label')).toBe('Clear record search')

    await clear.trigger('click')
    await new Promise((resolve) => setTimeout(resolve, SEARCH_DEBOUNCE_WAIT))
    await flushPromises()

    expect((wrapper.get('[data-testid="diff-details-search"]').element as HTMLInputElement).value).toBe('')
    expect(wrapper.findAll('[data-testid="diff-details-row"]')).toHaveLength(25)
    expect(wrapper.get('[data-testid="diff-details-pagination"]').text()).toBe('1 of 2')
  })

  it('a revisit draws the last visit\'s result before the network answers (DAR-UI-051)', async () => {
    mount(ReconciliationRunResultPage).unmount()
    await flushPromises()

    getGeneratedOutputDifferences.mockReturnValue(new Promise(() => {}))
    const revisit = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(revisit.get('[data-testid="run-result-title"]').text()).toBe('CSV Order Compare')
    expect(revisit.findAll('[data-testid="diff-details-row"]')).toHaveLength(2)
    expect(revisit.text()).toContain('1003')
    expect(revisit.find('[data-testid="run-result-loading"]').exists()).toBe(false)
  })

  it('a revisit\'s late first page does not undo a page the user already moved to (DAR-UI-051)', async () => {
    const simulate = simulateDifferences({
      metadata: defaultDiffDetails.metadata,
      summary: { totalDifferences: 30, onlyInFile1Count: 0, onlyInFile2Count: 30 },
      differences: Array.from({ length: 30 }, (_item, index) => String(2001 + index)).map((id) => ({
        type: 'missing_in_OMS', id, data: `{"order_id":"${id}"}`,
      })),
    })
    getGeneratedOutputDifferences.mockImplementation(simulate)
    mount(ReconciliationRunResultPage).unmount()
    await flushPromises()

    let firstPageArrives!: () => void
    getGeneratedOutputDifferences.mockImplementation((payload: DifferencesQuery) => payload.includeFacets
      ? new Promise((resolve) => { firstPageArrives = () => resolve(simulate(payload)) })
      : simulate(payload))
    const revisit = mount(ReconciliationRunResultPage)
    await flushPromises()
    await revisit.get('[data-testid="diff-page-next"]').trigger('click')
    await flushPromises()
    expect(revisit.get('[data-testid="diff-details-pagination"]').text()).toBe('2 of 2')

    firstPageArrives()
    await flushPromises()
    expect(revisit.get('[data-testid="diff-details-pagination"]').text()).toBe('2 of 2')
    expect(revisit.text()).toContain('2030')
  })

  it('a revisit\'s fresh answer keeps a rename already under way (DAR-UI-051)', async () => {
    mount(ReconciliationRunResultPage).unmount()
    await flushPromises()

    const fresh = getGeneratedOutputDifferences.getMockImplementation()
    let firstPageArrives!: () => void
    getGeneratedOutputDifferences.mockImplementation((payload: DifferencesQuery) => payload.includeFacets
      ? new Promise((resolve) => { firstPageArrives = () => resolve(fresh ? fresh(payload) : defaultDiffDetails) })
      : Promise.resolve(fresh ? fresh(payload) : defaultDiffDetails))
    const revisit = mount(ReconciliationRunResultPage)
    await flushPromises()
    const title = revisit.findComponent({ name: 'StaticEditableTitle' })
    title.vm.$emit('update:modelValue', 'Renamed mid-load')
    await flushPromises()
    expect(revisit.findComponent({ name: 'StaticEditableTitle' }).props('modelValue')).toBe('Renamed mid-load')

    firstPageArrives()
    await flushPromises()
    expect(revisit.findComponent({ name: 'StaticEditableTitle' }).props('modelValue')).toBe('Renamed mid-load')
  })

  it('renders rule difference rows with primary ids and diff metadata instead of empty JSON objects', async () => {
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
      metadata: defaultDiffDetails.metadata,
      summary: {
        totalDifferences: 3,
        onlyInFile1Count: 1,
        onlyInFile2Count: 1,
        missingObjectDifferenceCount: 2,
        ruleDifferenceCount: 1,
      },
      differences: [
        defaultDiffDetails.differences[0],
        defaultDiffDetails.differences[1],
        {
          diffType: 'FIELD_MISMATCH',
          primaryId: '6678202450051',
          field: 'grand_total = total_amount',
          file1Value: '89.89',
          file2Value: '90.32',
          ruleId: 'FIELD_COMPARISON_1',
          severity: 'WARN',
          message: 'Field comparison failed: grand_total = total_amount',
          sideRecords: JSON.stringify({ file1: { grand_total: '89.89' }, file2: { total_amount: '90.32' } }),
        },
      ],
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    await wrapper.get('[data-testid="diff-bucket-rule"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="diff-bucket-rule"]').attributes('aria-label')).toBe('Rule differences, 1 record')
    expect(wrapper.get('[data-testid="diff-details-row"]').text()).toContain('6678202450051')
    await openRecord(wrapper)
    expect(wrapper.get('[data-testid="run-record-eyebrow"]').text()).toBe('Rule differences · Order 6678202450051')
    const raw = wrapper.get('[data-testid="run-record-raw"]')
    expect(raw.text()).toContain('{ ... }')
    expect(raw.text()).toContain('3 keys')

    await raw.get('[data-testid="json-collapse-toggle"]').trigger('click')

    // DAR-BE-155: what differs, by system, then each system's record; no engine bookkeeping.
    expect(wrapper.text()).toContain('"grand_total = total_amount"')
    expect(wrapper.text()).toContain('"OMS"')
    expect(wrapper.text()).toContain('"SHOPIFY"')
    expect(wrapper.text()).not.toContain('"severity"')
    expect(wrapper.text()).not.toContain('"diffType"')
    expect(wrapper.text()).not.toContain('"ruleId"')
    expect(wrapper.text()).not.toContain('row-3')
    expect(wrapper.text()).not.toContain('{}')
  })

  it('renders diff JSON collapsed by default with bracket-level expand controls', async () => {
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
      metadata: defaultDiffDetails.metadata,
      summary: {
        totalDifferences: 1,
        onlyInFile1Count: 1,
        onlyInFile2Count: 0,
      },
      differences: [
        {
          type: 'missing_in_SHOPIFY',
          id: '6550852436099',
          presentIn: 'OMS',
          missingIn: 'SHOPIFY',
          data: JSON.stringify({
            _entity: 'org.apache.ofbiz.order.order.OrderHeader',
            adjustments: [
              {
                orderAdjustmentId: 'M263327',
                amount: 7.5,
              },
              {
                orderAdjustmentId: 'M263328',
                amount: 0.31,
              },
            ],
          }),
        },
      ],
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    await openRecord(wrapper)

    expect(wrapper.find('[data-testid="json-collapse-viewer"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('{ ... }')
    expect(wrapper.text()).toContain('2 keys')
    expect(wrapper.text()).not.toContain('"adjustments": [')
    expect(wrapper.text()).not.toContain('"orderAdjustmentId": "M263327"')

    const rootToggle = wrapper.findAll('[data-testid="json-collapse-toggle"]').find((button) =>
      button.attributes('aria-label') === 'Expand JSON object'
    )
    expect(rootToggle).toBeTruthy()
    expect(rootToggle?.attributes('aria-expanded')).toBe('false')

    await rootToggle!.trigger('click')

    expect(wrapper.text()).toContain('"adjustments": [')
    expect(wrapper.text()).toContain('2 items')
    expect(wrapper.text()).not.toContain('"orderAdjustmentId": "M263327"')

    const collapsedAdjustmentsToggle = wrapper.findAll('[data-testid="json-collapse-toggle"]').find((button) =>
      button.attributes('aria-label') === 'Expand adjustments array'
    )
    expect(collapsedAdjustmentsToggle?.attributes('aria-expanded')).toBe('false')

    await collapsedAdjustmentsToggle!.trigger('click')

    const firstAdjustmentToggle = wrapper.findAll('[data-testid="json-collapse-toggle"]').find((button) =>
      button.attributes('aria-label') === 'Expand item 1 object'
    )
    expect(firstAdjustmentToggle?.attributes('aria-expanded')).toBe('false')

    await firstAdjustmentToggle!.trigger('click')

    expect(wrapper.text()).toContain('"orderAdjustmentId": "M263327"')
  })

  it('shows a collapsible rule selector that filters result rows by rule', async () => {
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
      metadata: defaultDiffDetails.metadata,
      summary: {
        totalDifferences: 4,
        onlyInFile1Count: 1,
        onlyInFile2Count: 1,
        missingObjectDifferenceCount: 2,
        ruleDifferenceCount: 2,
      },
      differences: [
        defaultDiffDetails.differences[0],
        defaultDiffDetails.differences[1],
        {
          diffType: 'FIELD_MISMATCH',
          primaryId: '1002',
          field: 'OMS order id = Shopify order id',
          file1Value: '1002',
          file2Value: 'gid://shopify/Order/1002',
          ruleId: 'ORDER_ID_MATCH',
          severity: 'WARN',
        },
        {
          diffType: 'FIELD_MISMATCH',
          primaryId: '1004',
          field: 'Payment total = Shopify total',
          file1Value: '40.00',
          file2Value: '42.00',
          ruleId: 'PAYMENT_TOTAL_MATCH',
          severity: 'WARN',
        },
      ],
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    // DAR-UI-172: column 1's head switches the run's result between its buckets and its rules, as the audit's "By".
    // No record is drawn until one is picked, so the column is whole: its title and the Rule toggle.
    expect(wrapper.get('[data-testid="run-result-by"]').text()).toBe('Result Rule')
    expect(wrapper.get('[data-testid="run-result-by-rule"]').attributes('aria-pressed')).toBe('false')
    expect(wrapper.find('[data-testid="diff-bucket-file-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="diff-bucket-file-2"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="diff-bucket-rule"]').exists()).toBe(true)

    await wrapper.get('[data-testid="run-result-by-rule"]').trigger('click')
    await flushPromises()
    // The rail's rows name themselves in full.
    const column = { text: () => wrapper.get('.run-col--1').findAll('button.run-row').map((row) => row.attributes('aria-label')).join(' | ') }
    expect(column.text()).toContain('Rule 0')
    expect(column.text()).toContain('Base comparison')
    expect(column.text()).toContain('Rule 1')
    expect(column.text()).toContain('OMS order id = Shopify order id')
    expect(column.text()).toContain('Rule 2')
    expect(column.text()).toContain('Payment total = Shopify total')
    expect(wrapper.find('[data-testid="diff-bucket-file-1"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="run-result-rule-all"]').attributes('aria-current')).toBe('true')
    expect(wrapper.findAll('[data-testid="diff-details-row"]')).toHaveLength(4)

    await wrapper.get('[data-testid="run-result-rule-order_id_match"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="diff-details-row"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="diff-details-row"]').text()).toContain('1002')
    expect(wrapper.text()).not.toContain('1004')
    expect(wrapper.get('[data-testid="run-result-rule-order_id_match"]').attributes('aria-current')).toBe('true')

    await wrapper.get('[data-testid="run-result-rule-base-diff"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="diff-details-row"]')).toHaveLength(2)
    expect(wrapper.text()).not.toContain('1002')

    await wrapper.get('[data-testid="run-result-by-rule"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="diff-bucket-file-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="run-result-rule-all"]').exists()).toBe(false)
  })

  // DAR-BE-299: a named rule's option is its name alone (label = name, detail = ''); an unnamed one keeps its formula.
  it('shows a named rule by its name with no formula line', async () => {
    const simulate = simulateDifferences({
      metadata: defaultDiffDetails.metadata,
      differences: [
        { diffType: 'FIELD_MISMATCH', primaryId: '1002', field: 'OMS order id = Shopify order id', ruleId: 'ORDER_ID_MATCH' },
        { diffType: 'FIELD_MISMATCH', primaryId: '1004', field: 'Payment total = Shopify total', ruleId: 'PAYMENT_TOTAL_MATCH' },
      ],
    })
    getGeneratedOutputDifferences.mockImplementation(async (payload: DifferencesQuery) => {
      const response = await simulate(payload)
      return {
        ...response,
        ruleOptions: response.ruleOptions?.map((option) =>
          option.key === 'order_id_match' ? { ...option, label: 'Order Sync', detail: '' } : option),
      }
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    await wrapper.get('[data-testid="run-result-by-rule"]').trigger('click')
    const named = wrapper.get('[data-testid="run-result-rule-order_id_match"]')
    expect(named.attributes('aria-label')).toBe('Order Sync, 1 record')
    const unnamed = wrapper.get('[data-testid="run-result-rule-payment_total_match"]')
    expect(unnamed.attributes('aria-label')).toBe('Rule 2, Payment total = Shopify total')
  })

  it('shows an inline error when the saved result cannot be loaded', async () => {
    getGeneratedOutputDifferences.mockReset()
    getGeneratedOutputDifferences.mockRejectedValue(new ApiCallError('This saved result got saved somewhere we cannot reach.', 503))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.text()).toContain('This saved result got saved somewhere we cannot reach.')
  })

  // DAR-UI-061: a tenant switch remounts the page under the new tenant, and the backend refuses a
  // run that belongs to the old one. Nothing on the page can recover from that, so go home.
  it('goes home when the saved result belongs to another tenant', async () => {
    getGeneratedOutputDifferences.mockReset()
    getGeneratedOutputDifferences.mockRejectedValue(new ApiCallError(
      "Generated output 'reconciliation-runs/RS_RETURNS_GRAPHQL/20261022-050014098/RS_RETURNS_GRAPHQL_result.json' is not available in your active tenant.",
      200,
    ))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(routerReplace).toHaveBeenCalledWith({ name: 'hub' })
    expect(wrapper.text()).not.toContain('is not available in your active tenant')
  })

  // DAR-UI-172: the run page is the audit board one level down, drawn with the shared parts, not a page-local table.
  it('draws the run as audit columns with the shared facts strip and record card', () => {
    const source = readFileSync('src/pages/reconciliation/ReconciliationRunResultPage.vue', 'utf8')

    expect(source).toContain('<StaticFactStrip')
    expect(source).toContain('<RunRecordCard')
    expect(source).toMatch(/\.run-columns--rail \{[^}]*grid-template-columns: 5\.5rem/)
    expect(source).not.toContain('<AppTableFrame')
    expect(source).not.toContain('run-result-rule-selector')
    expect(source).not.toContain('font-weight')
  })

  describe('sync pulse flags (DAR-BE-328)', () => {
    function withRunId(): void {
      resultNamesRun('RR_PULSE')
    }

    it('a flagged row says when the pulse flagged it, in the tenant zone, and links to the pair', async () => {
      setDefaultDisplayTimeZone('America/New_York')
      withRunId()
      getRunPulseFlags.mockResolvedValue({ ok: true, syncPairId: 'SP1', flags: { '1001': '2026-03-31T12:05:00Z' } })
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(getRunPulseFlags).toHaveBeenCalledTimes(1)
      expect(getRunPulseFlags).toHaveBeenCalledWith({ reconciliationRunResultId: 'RR_PULSE' })
      // Order 1001 is missing from Shopify: its row says when, and its card links to the pair.
      await wrapper.get('[data-testid="diff-bucket-file-2"]').trigger('click')
      await flushPromises()
      await openRecord(wrapper)
      expect(wrapper.get('[data-testid="diff-details-pulse-mark"]').text()).toBe('flagged by sync pulse 08:05')
      const flags = wrapper.findAll('[data-testid="diff-details-pulse-flag"]')
      expect(flags).toHaveLength(1)
      expect(flags[0]!.text()).toBe('flagged by sync pulse 08:05')
      expect(flags[0]!.attributes('data-to')).toContain('pulse')
      expect(flags[0]!.attributes('data-to')).toContain('SP1')
      setDefaultDisplayTimeZone(undefined)
    })

    it('rows the pulse did not flag read as before', async () => {
      withRunId()
      getRunPulseFlags.mockResolvedValue({ ok: true, syncPairId: 'SP1', flags: { NOT_A_ROW: '2026-03-31T12:05:00Z' } })
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(wrapper.findAll('[data-testid="diff-details-row"]').length).toBeGreaterThan(0)
      expect(wrapper.find('[data-testid="diff-details-pulse-flag"]').exists()).toBe(false)
    })

    it('a failed flags call shows nothing and no error', async () => {
      withRunId()
      getRunPulseFlags.mockRejectedValue(new Error('boom'))
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(wrapper.find('[data-testid="diff-details-pulse-flag"]').exists()).toBe(false)
      expect(wrapper.text()).not.toContain('boom')
    })
  })

  it('renders the step timeline for a run with recorded steps', async () => {
    resultNamesRun('RR_TIMELINE')
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_SUCCESS',
      steps: [
        { stageCode: 'RESOLVE', stageSequence: 1, statusEnumId: 'AUT_STAT_SUCCESS', startedDate: 1784955159000, completedDate: 1784955160000 },
        { stageCode: 'EXTRACT_FILE2', stageSequence: 3, statusEnumId: 'AUT_STAT_SUCCESS', startedDate: 1784955160000, completedDate: 1784955472000, recordCount: 4965 },
        { stageCode: 'COMPARE', stageSequence: 4, statusEnumId: 'AUT_STAT_FAILED', startedDate: 1784955472000, completedDate: 1784955484000, errorMessage: 'Spark compare failed: boom' },
      ],
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(getReconciliationRunStatus).toHaveBeenCalledWith({ reconciliationRunResultId: 'RR_TIMELINE' })
    // DAR-UI-172 (Aditi: "run steps should be in run health"): a finished run opens on its records; Run health lists the steps.
    expect(wrapper.find('[data-testid="run-result-step-timeline"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="run-result-health"]').attributes('aria-label')).toBe('Run health, done · 3 steps')
    await wrapper.get('[data-testid="run-result-health"]').trigger('click')

    // The mockup's Run health: each step a row with its time; the detail opens on the step the run stopped at.
    const timeline = wrapper.get('[data-testid="run-result-step-timeline"]')
    expect(timeline.get('.run-col-head').text()).toBe('Steps3')
    const rows = timeline.findAll('[data-testid="run-result-step"]')
    expect(rows.map((row) => row.text())).toEqual(['Preparing runDone1s', 'Extracting ShopifyDone5m 12s', 'Comparing recordsFailed12s'])
    expect(rows[2]!.attributes('aria-current')).toBe('true')
    const detail = wrapper.get('.run-col--detail')
    expect(detail.get('[data-testid="run-step-title"]').text()).toBe('Comparing records')
    expect(detail.get('[data-testid="run-step-status"]').text()).toBe('Failed')
    expect(detail.get('[data-testid="run-step-error"]').text()).toBe('Spark compare failed: boom')

    // Picking another step draws it: its time and its record count.
    await rows[1]!.trigger('click')
    expect(rows[1]!.attributes('aria-current')).toBe('true')
    expect(detail.get('[data-testid="run-step-title"]').text()).toBe('Extracting Shopify')
    expect(detail.text()).toContain('Took5m 12s')
    expect(detail.text()).toContain(`Records${(4965).toLocaleString()}`)
    expect(detail.find('[data-testid="run-step-error"]').exists()).toBe(false)
  })

  it('shows the legacy empty state when a run has no recorded steps', async () => {
    resultNamesRun('RR_LEGACY')

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    await wrapper.get('[data-testid="run-result-health"]').trigger('click')
    expect(wrapper.get('[data-testid="run-result-step-timeline-empty"]').text()).toContain('No step detail (legacy run)')
  })

  it('subscribes via notify-me while the run is active', async () => {
    resultNamesRun('RR_NOTIFY')
    getReconciliationRunStatus
      .mockResolvedValueOnce({ ok: true, statusEnumId: 'AUT_STAT_RUNNING', mySubscription: false, steps: [] })
      .mockResolvedValueOnce({
        ok: true,
        statusEnumId: 'AUT_STAT_RUNNING',
        mySubscription: true,
        mySubscriptionSpaceName: 'Ops Room',
        steps: [],
      })
    subscribeRunNotification.mockResolvedValue({ ok: true, messages: [], errors: [], subscribed: true })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    const notifyButton = wrapper.get('[data-testid="run-result-notify-me"]')
    // DAR-UI-172: a bell beside the run's name, its words in its name.
    expect(notifyButton.attributes('aria-label')).toBe('Notify me')
    expect(notifyButton.text()).toBe('')

    await notifyButton.trigger('click')
    await flushPromises()

    expect(subscribeRunNotification).toHaveBeenCalledTimes(1)
    expect(subscribeRunNotification).toHaveBeenCalledWith({ reconciliationRunResultId: 'RR_NOTIFY' })
    expect(getReconciliationRunStatus).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="run-result-notify-me"]').attributes('aria-label')).toBe('Notifying — Ops Room')
  })

  it('prompts for a default space when subscribe reports needsDefaultChatSpace, then retries after picking one', async () => {
    resultNamesRun('RR_NEEDS_DEFAULT')
    getReconciliationRunStatus
      .mockResolvedValueOnce({ ok: true, statusEnumId: 'AUT_STAT_RUNNING', mySubscription: false, steps: [] })
      .mockResolvedValueOnce({
        ok: true,
        statusEnumId: 'AUT_STAT_RUNNING',
        mySubscription: true,
        mySubscriptionSpaceName: 'Ops Room',
        steps: [],
      })
    // callService throws on ok:false envelopes -- it never resolves with one -- so the
    // backend's needsDefaultChatSpace signal only ever reaches the UI via a thrown
    // ApiCallError whose details.result carries the raw envelope (see client.ts's
    // withMethodDetails(method, { candidateUrl, result }) attached before throwing).
    subscribeRunNotification
      .mockRejectedValueOnce(new ApiCallError('Set a default chat space first.', 200, {
        method: 'facade.ReconciliationFacadeServices.subscribe#RunNotification',
        result: { ok: false, messages: [], errors: ['Set a default chat space first.'], needsDefaultChatSpace: true },
      }))
      .mockResolvedValueOnce({ ok: true, messages: [], errors: [], subscribed: true })
    listTenantChatSpaces.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      chatSpaces: [
        { chatSpaceId: 'CS1', spaceName: 'Ops Room', webhookConfigured: true, isActive: 'Y', inUse: true },
        { chatSpaceId: 'CS2', spaceName: 'Archived Room', webhookConfigured: true, isActive: 'N', inUse: false },
      ],
    })
    saveUserNotificationDefault.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      userNotificationDefault: { chatSpaceId: 'CS1', spaceName: 'Ops Room' },
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    await wrapper.get('[data-testid="run-result-notify-me"]').trigger('click')
    await flushPromises()

    expect(subscribeRunNotification).toHaveBeenCalledTimes(1)
    expect(listTenantChatSpaces).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="notify-space-choice-CS1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="notify-space-choice-CS2"]').exists()).toBe(false)

    await wrapper.get('[data-testid="notify-space-choice-CS1"]').trigger('click')
    await flushPromises()

    expect(saveUserNotificationDefault).toHaveBeenCalledWith({ chatSpaceId: 'CS1' })
    expect(subscribeRunNotification).toHaveBeenCalledTimes(2)
    expect(subscribeRunNotification).toHaveBeenLastCalledWith({ reconciliationRunResultId: 'RR_NEEDS_DEFAULT' })
    expect(wrapper.find('[data-testid="notify-space-choice-CS1"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="run-result-notify-me"]').attributes('aria-label')).toBe('Notifying — Ops Room')
  })

  it('shows an empty-state line when a tenant has no active chat spaces to pick from', async () => {
    resultNamesRun('RR_NO_SPACES')
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_RUNNING', mySubscription: false, steps: [] })
    subscribeRunNotification.mockRejectedValue(new ApiCallError('Set a default chat space first.', 200, {
      method: 'facade.ReconciliationFacadeServices.subscribe#RunNotification',
      result: { ok: false, messages: [], errors: ['Set a default chat space first.'], needsDefaultChatSpace: true },
    }))
    listTenantChatSpaces.mockResolvedValue({ ok: true, messages: [], errors: [], chatSpaces: [] })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    await wrapper.get('[data-testid="run-result-notify-me"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('No chat spaces yet — add one in Tenant Settings.')

    // A centred modal on AppDialog (DAR-UI-166): it now blurs the page like every other popup, and Esc or a press
    // outside puts it away.
    expect(wrapper.get('[role="dialog"]').attributes('aria-labelledby')).toBe('notify-space-workflow-title')
    expect(isModalOpen.value).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(isModalOpen.value).toBe(false)

    await wrapper.get('[data-testid="run-result-notify-me"]').trigger('click')
    await flushPromises()
    await wrapper.get('[role="dialog"]').trigger('pointerdown')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('surfaces a plain subscribe failure through the page error affordance instead of swallowing it', async () => {
    resultNamesRun('RR_SUBSCRIBE_FAIL')
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_RUNNING', mySubscription: false, steps: [] })
    subscribeRunNotification.mockRejectedValue(new ApiCallError('Google Chat webhook rejected the request.', 200, {
      method: 'facade.ReconciliationFacadeServices.subscribe#RunNotification',
      result: { ok: false, messages: [], errors: ['Google Chat webhook rejected the request.'] },
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    await wrapper.get('[data-testid="run-result-notify-me"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Google Chat webhook rejected the request.')
    expect(wrapper.get('[data-testid="run-result-notify-me"]').attributes('aria-label')).toBe('Notify me')
  })

  it('surfaces a save-default failure inside the picker instead of hiding it behind the popup', async () => {
    resultNamesRun('RR_SAVE_DEFAULT_FAIL')
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_RUNNING', mySubscription: false, steps: [] })
    subscribeRunNotification.mockRejectedValue(new ApiCallError('Set a default chat space first.', 200, {
      method: 'facade.ReconciliationFacadeServices.subscribe#RunNotification',
      result: { ok: false, messages: [], errors: ['Set a default chat space first.'], needsDefaultChatSpace: true },
    }))
    listTenantChatSpaces.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      chatSpaces: [{ chatSpaceId: 'CS1', spaceName: 'Ops Room', webhookConfigured: true, isActive: 'Y', inUse: true }],
    })
    saveUserNotificationDefault.mockRejectedValue(new ApiCallError('Chat space is no longer active.', 200, {
      method: 'facade.SettingsFacadeServices.save#UserNotificationDefault',
      result: { ok: false, messages: [], errors: ['Chat space is no longer active.'] },
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    await wrapper.get('[data-testid="run-result-notify-me"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="notify-space-choice-CS1"]').trigger('click')
    await flushPromises()

    expect(subscribeRunNotification).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="notify-space-choice-CS1"]').exists()).toBe(true)
    expect(wrapper.get('.popup-workflow-overlay').text()).toContain('Chat space is no longer active.')
  })

  // Live mode: opened from an In Progress tile, keyed by run id with no output file yet.
  function enterLiveRunRoute(reconciliationRunResultId = 'RR_LIVE'): void {
    route.params.outputFileName = ''
    ;(route.params as Record<string, unknown>).runResultId = reconciliationRunResultId
    route.fullPath = `/reconciliation/run-live/RS_ORDER_CSV/${reconciliationRunResultId}`
  }

  it('offers the live run only the hints whose controls this render actually has', async () => {
    // The hint preconditions are selectors against THIS component. A synthetic fixture
    // cannot catch a change to showCancelRun or showStepTimeline; a real render can.
    const { hintsFor } = await import('../../../lib/mascotHints')
    enterLiveRunRoute()
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_RUNNING',
      currentStage: 'EXTRACT_FILE2',
      startedDate: 1784955159000,
      steps: [{ stageCode: 'RESOLVE', stageSequence: 1, statusEnumId: 'AUT_STAT_SUCCESS', startedDate: 1784955159000, completedDate: 1784955160000 }],
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    const offered = hintsFor('reconciliation-run-live', wrapper.element)

    expect(offered.some((text) => text.startsWith('Cancel run'))).toBe(true)
    expect(offered.some((text) => text.startsWith('Run steps'))).toBe(true)
    // It has not failed, so the line about a failed run must not be offered.
    expect(offered.some((text) => text.includes('run failed'))).toBe(false)
    // Nor a line about the result it does not have yet.
    expect(offered.some((text) => /bucket|Download|All counts|Rest on any count/.test(text))).toBe(false)
  })

  it('shows completed, running, and remaining steps for a run still in progress', async () => {
    enterLiveRunRoute()
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_RUNNING',
      currentStage: 'EXTRACT_FILE2',
      startedDate: 1784955159000,
      steps: [
        { stageCode: 'RESOLVE', stageSequence: 1, statusEnumId: 'AUT_STAT_SUCCESS', startedDate: 1784955159000, completedDate: 1784955160000 },
        { stageCode: 'EXTRACT_FILE1', stageSequence: 2, statusEnumId: 'AUT_STAT_SUCCESS', startedDate: 1784955160000, completedDate: 1784955175000, recordCount: 4063 },
        { stageCode: 'EXTRACT_FILE2', stageSequence: 3, statusEnumId: 'AUT_STAT_RUNNING', startedDate: 1784955175000 },
      ],
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(getReconciliationRunStatus).toHaveBeenCalledWith({ reconciliationRunResultId: 'RR_LIVE' })
    // No saved result exists yet, so the page must not try to fetch differences.
    expect(getGeneratedOutputDifferences).not.toHaveBeenCalled()

    // DAR-UI-172: a run with nothing to list opens on Run health, its steps the column beside it.
    expect(wrapper.get('[data-testid="run-result-health"]').attributes('aria-current')).toBe('true')
    expect(wrapper.get('[data-testid="run-result-health"]').text()).toContain('running · Extracting Shopify')
    // The facts strip counts each system's read as its step finishes.
    expect(wrapper.get('[data-testid="run-result-facts"]').text()).toContain(`HotWax${(4063).toLocaleString()} records`)
    expect(wrapper.get('[data-testid="run-result-facts"]').text()).toContain('ShopifyReading…')
    const timeline = wrapper.get('[data-testid="run-result-step-timeline"]')
    expect(timeline.text()).toContain('Preparing run')
    expect(timeline.text()).toContain('Extracting HotWax')
    expect(timeline.text()).toContain('Extracting Shopify')
    // The detail opens on the running step.
    expect(wrapper.get('[data-testid="run-step-title"]').text()).toBe('Extracting Shopify')
    expect(timeline.text()).toContain('Running')
    // Remaining stages are synthesized from the canonical order so the operator sees what is left.
    expect(timeline.text()).toContain('Comparing records')
    expect(timeline.text()).toContain('Writing results')
    expect(timeline.text()).toContain('Sending notifications')
    expect(timeline.text()).toContain('Pending')
    expect(wrapper.get('[data-testid="run-result-live-note"]').text())
      .toContain('Results will appear here when this reconciliation finishes')
  })

  // A live run has no saved output to carry the persisted name, so the title has to fall back to
  // the run name the submitting page put on the route rather than the generic placeholder.
  it('titles a live run with the run name from the route', async () => {
    enterLiveRunRoute()
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_RUNNING',
      currentStage: 'EXTRACT_FILE1',
      startedDate: 1784955159000,
      steps: [
        { stageCode: 'RESOLVE', stageSequence: 1, statusEnumId: 'AUT_STAT_SUCCESS', startedDate: 1784955159000, completedDate: 1784955160000 },
        { stageCode: 'EXTRACT_FILE1', stageSequence: 2, statusEnumId: 'AUT_STAT_RUNNING', startedDate: 1784955160000 },
      ],
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="run-result-title"]').text()).toBe('CSV Order Compare')
  })

  // Regression guard, not new behavior: the timeline already renders a count whenever the step
  // carries one. Pinning it because the backend's mid-extract heartbeat now depends on it — a
  // change that showed counts only for completed steps would silently kill live progress again.
  it('shows the record count on a step that is still running', async () => {
    enterLiveRunRoute()
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_RUNNING',
      currentStage: 'EXTRACT_FILE1',
      startedDate: 1784955159000,
      steps: [
        { stageCode: 'RESOLVE', stageSequence: 1, statusEnumId: 'AUT_STAT_SUCCESS', startedDate: 1784955159000, completedDate: 1784955160000 },
        // Mid-extract heartbeat: a count so far, and no completedDate because it is still going.
        { stageCode: 'EXTRACT_FILE1', stageSequence: 2, statusEnumId: 'AUT_STAT_RUNNING', startedDate: 1784955160000, recordCount: 8450 },
      ],
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    // The detail opens on the running step, and draws its count so far.
    expect(wrapper.get('[data-testid="run-step-title"]').text()).toBe('Extracting HotWax')
    expect(wrapper.get('.run-col--detail').text()).toContain(`Records${(8450).toLocaleString()}`)
  })

  // The longest stage of a run (a paged API extract) reports no record count until it ends, so
  // elapsed time is the only thing that can prove to an operator that the run is still moving.
  it('ticks elapsed time on the running step while the run is live', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1784955190000)
    try {
      enterLiveRunRoute()
      getReconciliationRunStatus.mockResolvedValue({
        ok: true,
        statusEnumId: 'AUT_STAT_RUNNING',
        currentStage: 'EXTRACT_FILE1',
        startedDate: 1784955159000,
        steps: [
          { stageCode: 'RESOLVE', stageSequence: 1, statusEnumId: 'AUT_STAT_SUCCESS', startedDate: 1784955159000, completedDate: 1784955160000 },
          // Running for 30s as of the mocked "now", and no completedDate to measure against.
          { stageCode: 'EXTRACT_FILE1', stageSequence: 2, statusEnumId: 'AUT_STAT_RUNNING', startedDate: 1784955160000 },
        ],
      })

      const wrapper = mount(ReconciliationRunResultPage)
      await vi.advanceTimersByTimeAsync(0)

      const timeline = () => wrapper.get('[data-testid="run-result-step-timeline"]').text()
      expect(timeline()).toContain('30s')

      await vi.advanceTimersByTimeAsync(5000)
      expect(timeline()).toContain('35s')
    } finally {
      vi.useRealTimers()
    }
  })

  it('populates compared files mid-run as extract stages produce them', async () => {
    enterLiveRunRoute()
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_RUNNING',
      steps: [{ stageCode: 'EXTRACT_FILE1', stageSequence: 2, statusEnumId: 'AUT_STAT_SUCCESS' }],
      sourceDetails: {
        mode: 'API',
        dateRange: { start: '2026-07-30', end: '2026-07-31' },
        files: [
          {
            side: 'file1',
            label: 'OMS',
            fileName: 'RS_LIVE_file1.json',
            filePath: 'reconciliation/RS_LIVE_file1.json',
            downloadFileName: 'RS_LIVE_file1.json',
            sourceFormat: 'json',
            canDownload: true,
          },
        ],
      },
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    const sourceDetails = wrapper.get('.run-col--detail')
    expect(sourceDetails.text()).toContain('RS_LIVE_file1.json')
    expect(sourceDetails.text()).toContain('HotWax')
    expect(sourceDetails.text()).not.toContain('file2')
    expect(wrapper.get('[data-testid="run-result-date-range"]').text()).toContain('Jul 30, 2026')
  })

  // DAR-UI-157 (Aditi: make the run-result URL short). The run's address does not change when it finishes: the
  // result shows in place, read from the file its status names.
  it('shows the result in place once the run succeeds, at the same short address', async () => {
    enterLiveRunRoute()
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_RUNNING',
      steps: [{ stageCode: 'COMPARE', stageSequence: 4, statusEnumId: 'AUT_STAT_RUNNING' }],
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    expect(getGeneratedOutputDifferences).not.toHaveBeenCalled()

    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_SUCCESS',
      resultFileName: 'reconciliation/CSV-Order-Compare-diff-20260331-063304.json',
      steps: [{ stageCode: 'NOTIFY', stageSequence: 7, statusEnumId: 'AUT_STAT_SUCCESS' }],
    })
    await useRunResultsStore().refreshRunStatus('RR_LIVE')
    await flushPromises()

    expect(routerReplace).not.toHaveBeenCalled()
    expect(getGeneratedOutputDifferences.mock.calls.at(-1)?.[0]).toMatchObject({ fileName: 'reconciliation/CSV-Order-Compare-diff-20260331-063304.json' })
    expect(wrapper.find('[data-testid="run-result-live-note"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="diff-details-row"]').length).toBeGreaterThan(0)
  })

  // A shared short link to a finished run: until its status answers the page cannot tell a finished run from a
  // running one, so it shows it is loading rather than a run that looks like it is still going.
  it('opens a finished run from its short address with no running view first', async () => {
    enterLiveRunRoute()
    route.query = {} as typeof route.query
    let answer: (value: unknown) => void = () => {}
    getReconciliationRunStatus.mockReturnValue(new Promise((resolve) => { answer = resolve }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    expect(wrapper.find('[data-testid="run-result-loading"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="run-result-live-note"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="run-result-step-timeline"]').exists()).toBe(false)

    answer({ ok: true, statusEnumId: 'AUT_STAT_SUCCESS', resultFileName: 'CSV-Order-Compare-diff-20260331-063304.json', steps: [] })
    await flushPromises()
    expect(wrapper.find('[data-testid="run-result-loading"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="diff-details-row"]').length).toBeGreaterThan(0)
    expect(routerReplace).not.toHaveBeenCalled()
  })

  // DRP-156: a run that is gone, or in another tenant, used to spin "Loading run" for ever.
  it('says plainly when the run at its short address cannot be found, with no spinner or run actions', async () => {
    enterLiveRunRoute()
    route.query = {} as typeof route.query
    getReconciliationRunStatus.mockRejectedValue(new ApiCallError("Reconciliation run 'RR_LIVE' was not found.", 200))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    expect(wrapper.find('[data-testid="run-result-loading"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="run-result-unreadable"]').text()).toBe('Run not found in this tenant.')
    expect(wrapper.find('.run-hero-actions').exists()).toBe(false)
    expect(wrapper.find('[data-testid="run-result-step-timeline"]').exists()).toBe(false)
  })

  // The short address carries no name or systems: the saved run has them.
  it('names a run and its systems from the saved run when the address carries neither', async () => {
    enterLiveRunRoute()
    route.query = {} as typeof route.query
    listSavedRuns.mockResolvedValue({
      ok: true, messages: [], errors: [],
      pagination: { pageIndex: 0, pageSize: 100, totalCount: 1, pageCount: 1 },
      savedRuns: [{ ...buildSavedRunSummary(), systemOptions: buildSavedRunSummary().systemOptions.map((option) => ({ ...option, label: option.enumId === 'OMS' ? 'HotWax' : 'Shopify' })) }],
    })
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_RUNNING',
      steps: [{ stageCode: 'EXTRACT_FILE1', stageSequence: 2, statusEnumId: 'AUT_STAT_RUNNING' }],
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    expect(wrapper.get('[data-testid="run-result-title"]').text()).toBe('CSV Order Compare')
    expect(wrapper.get('[data-testid="run-result-step-timeline"]').text()).toContain('Extracting HotWax')
  })

  // A result written without the run's name: the saved run names it, even when it answers after the result has drawn.
  it('names a finished run from the saved run that answers after its result', async () => {
    enterLiveRunRoute()
    route.query = {} as typeof route.query
    let listed: (value: unknown) => void = () => {}
    listSavedRuns.mockReturnValue(new Promise((resolve) => { listed = resolve }))
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_SUCCESS', resultFileName: 'CSV-Order-Compare-diff-20260331-063304.json', steps: [] })
    const unnamed = { ...defaultDiffDetails, metadata: { ...(defaultDiffDetails.metadata as Record<string, unknown>), savedRunName: undefined, reconciliationMappingName: undefined } }
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences(unnamed, { sourceDetails: defaultSourceDetails }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    expect(wrapper.findAll('[data-testid="diff-details-row"]').length).toBeGreaterThan(0)
    expect(wrapper.get('[data-testid="run-result-title"]').text()).toBe('Selected Run')

    listed({ ok: true, messages: [], errors: [], pagination: { pageIndex: 0, pageSize: 100, totalCount: 1, pageCount: 1 }, savedRuns: [buildSavedRunSummary()] })
    await flushPromises()
    expect(wrapper.get('[data-testid="run-result-title"]').text()).toBe('CSV Order Compare')
  })

  // A click inside the app hands the page what it knows (history state, never the address): the result draws at once.
  it('uses the name, systems and result file the opening page handed over', async () => {
    enterLiveRunRoute()
    route.query = {} as typeof route.query
    window.history.replaceState({ runName: 'Handed Over', file1SystemLabel: 'HotWax', file2SystemLabel: 'Shopify', resultFileName: 'CSV-Order-Compare-diff-20260331-063304.json' }, '')
    getReconciliationRunStatus.mockReturnValue(new Promise(() => {}))
    try {
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(getGeneratedOutputDifferences.mock.calls.at(-1)?.[0]).toMatchObject({ fileName: 'CSV-Order-Compare-diff-20260331-063304.json' })
      expect(wrapper.findAll('[data-testid="diff-details-row"]').length).toBeGreaterThan(0)
      expect(wrapper.find('[data-testid="run-result-loading"]').exists()).toBe(false)
    } finally {
      window.history.replaceState(null, '')
    }
  })

  // Links already sent (chat cards, emails) carry the long address. It opens as before, then becomes the short one,
  // but only once the run's own status names this same file: a short address that could not find its result is worse.
  // DAR-BE-384: the result names its run; the page never lists every output the tenant has to find it (10-20 s on prod).
  it('moves an old long address to the run the result names, once the run is known to have this result', async () => {
    const at = route as unknown as { name?: string }
    at.name = 'reconciliation-run-result'
    ;(route.query as Record<string, string>).tenantId = 'ACME'
    const file = 'CSV-Order-Compare-diff-20260331-063304.json'
    const namedRun = (runId?: string) => simulateDifferences(
      { ...defaultDiffDetails, metadata: { ...defaultDiffDetails.metadata, ...(runId ? { reconciliationRunResultId: runId } : {}) } },
      { sourceDetails: defaultSourceDetails })
    getGeneratedOutputDifferences.mockImplementation(namedRun('RR_9'))
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_SUCCESS', resultFileName: file, steps: [] })
    try {
      let wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(routerReplace).toHaveBeenCalledWith({
        name: 'reconciliation-run-live',
        params: { savedRunId: 'RS_ORDER_CSV', runResultId: 'RR_9' },
        query: { tenantId: 'ACME' },
        state: { runName: 'CSV Order Compare', file1SystemLabel: 'OMS', file2SystemLabel: 'SHOPIFY', resultFileName: file },
      })
      expect(listGeneratedOutputs).not.toHaveBeenCalled()

      routerReplace.mockReset()
      getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_SUCCESS', resultFileName: 'another.json', steps: [] })
      wrapper.unmount()
      useRunResultsStore().reset()
      wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(routerReplace).not.toHaveBeenCalled()

      // A result its run does not name (a backend before DAR-BE-384, a legacy output) keeps its long address.
      getGeneratedOutputDifferences.mockImplementation(namedRun())
      wrapper.unmount()
      getReconciliationRunStatus.mockClear()
      useRunResultsStore().reset()
      invalidateReadCache()
      wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(routerReplace).not.toHaveBeenCalled()
      expect(getReconciliationRunStatus).not.toHaveBeenCalled()
      expect(listGeneratedOutputs).not.toHaveBeenCalled()
    } finally {
      delete at.name
      delete (route.query as Record<string, string>).tenantId
    }
  })

  // Prod 2026-11-27, RAILS: the address now turns short before the saved run has answered; handing over the placeholder made
  // the short page keep "Selected Run" for good. A name not known yet is not handed over, so the short page asks the saved run.
  it('never hands the placeholder name to the short address', async () => {
    const at = route as unknown as { name?: string }
    at.name = 'reconciliation-run-result'
    const query = route.query
    route.query = { tenantId: 'RAILS' } as unknown as typeof route.query
    const file = 'CSV-Order-Compare-diff-20260331-063304.json'
    listSavedRuns.mockReturnValue(new Promise(() => {}))
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences(
      { ...defaultDiffDetails, metadata: { ...(defaultDiffDetails.metadata as Record<string, unknown>), savedRunName: undefined, reconciliationMappingName: undefined, reconciliationRunResultId: 'RR_9' } },
      { sourceDetails: defaultSourceDetails }))
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_SUCCESS', resultFileName: file, steps: [] })
    try {
      mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(routerReplace).toHaveBeenCalledTimes(1)
      const next = routerReplace.mock.calls[0]?.[0] as { params: unknown, state: Record<string, unknown> }
      expect(next.params).toEqual({ savedRunId: 'RS_ORDER_CSV', runResultId: 'RR_9' })
      expect(next.state.runName).toBe('')
      expect(next.state.resultFileName).toBe(file)
    } finally {
      delete at.name
      route.query = query
    }
  })

  it('cancels a running run and reports that it is stopping until the run ends', async () => {
    enterLiveRunRoute('RR_LIVE_CANCEL')
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_RUNNING',
      steps: [{ stageCode: 'EXTRACT_FILE2', stageSequence: 3, statusEnumId: 'AUT_STAT_RUNNING' }],
    })
    cancelReconciliationRun.mockResolvedValue({ ok: true, messages: ['Stopping this run.'], errors: [], cancelRequested: true })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    // Destructive, so it confirms rather than firing on the first click.
    await wrapper.get('[data-testid="run-result-cancel"]').trigger('click')
    expect(cancelReconciliationRun).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="run-result-cancel-confirm-no"]').trigger('click')
    expect(wrapper.find('[data-testid="run-result-cancel-confirm"]').exists()).toBe(false)

    await wrapper.get('[data-testid="run-result-cancel"]').trigger('click')
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_RUNNING',
      cancelRequestedDate: 1784955484000,
      steps: [{ stageCode: 'EXTRACT_FILE2', stageSequence: 3, statusEnumId: 'AUT_STAT_RUNNING' }],
    })
    await wrapper.get('[data-testid="run-result-cancel-confirm-yes"]').trigger('click')
    await flushPromises()

    expect(cancelReconciliationRun).toHaveBeenCalledWith({ reconciliationRunResultId: 'RR_LIVE_CANCEL' })
    // Cooperative cancel: still running, so the page says stopping instead of claiming it stopped.
    expect(wrapper.get('[data-testid="run-result-cancel"]').attributes('aria-label')).toBe('Stopping run…')
    expect(wrapper.get('[data-testid="run-result-live-note"]').text()).toContain('Stopping this run')

    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_CANCELLED',
      cancelRequestedDate: 1784955484000,
      steps: [{ stageCode: 'EXTRACT_FILE2', stageSequence: 3, statusEnumId: 'AUT_STAT_CANCELLED' }],
    })
    await useRunResultsStore().refreshRunStatus('RR_LIVE_CANCEL')
    await flushPromises()

    expect(wrapper.get('[data-testid="run-result-live-note"]').text()).toContain('Run cancelled')
    expect(wrapper.get('[data-testid="run-result-step-timeline"]').text()).toContain('Cancelled')
    expect(wrapper.find('[data-testid="run-result-cancel"]').exists()).toBe(false)
    expect(routerReplace).not.toHaveBeenCalled()
  })

  // DAR-UI-156: the screen changes when the person confirms; the backend catches up.
  it('says the run is stopping the moment the person confirms, before cancel#ReconciliationRun answers', async () => {
    enterLiveRunRoute('RR_LIVE_CANCEL_NOW')
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_RUNNING', steps: [] })
    cancelReconciliationRun.mockReturnValue(new Promise(() => {}))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    getReconciliationRunStatus.mockClear()

    await wrapper.get('[data-testid="run-result-cancel"]').trigger('click')
    await wrapper.get('[data-testid="run-result-cancel-confirm-yes"]').trigger('click')

    expect(cancelReconciliationRun).toHaveBeenCalledWith({ reconciliationRunResultId: 'RR_LIVE_CANCEL_NOW' })
    expect(wrapper.find('[data-testid="run-result-cancel-confirm"]').exists()).toBe(false)
    const cancel = wrapper.get('[data-testid="run-result-cancel"]')
    expect(cancel.attributes('aria-label')).toBe('Stopping run…')
    expect(cancel.attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="run-result-live-note"]').text()).toContain('Stopping this run')
    // The poll confirms it; the click asks for no status read of its own.
    expect(getReconciliationRunStatus).not.toHaveBeenCalled()
  })

  it('puts Cancel run back with the reason when the backend refuses to stop the run', async () => {
    enterLiveRunRoute('RR_LIVE_CANCEL_REFUSED')
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_RUNNING', steps: [] })
    let refuse: (error: unknown) => void = () => {}
    cancelReconciliationRun.mockReturnValue(new Promise((_, reject) => { refuse = reject }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    await wrapper.get('[data-testid="run-result-cancel"]').trigger('click')
    await wrapper.get('[data-testid="run-result-cancel-confirm-yes"]').trigger('click')
    expect(wrapper.get('[data-testid="run-result-cancel"]').attributes('aria-label')).toBe('Stopping run…')

    refuse(new ApiCallError('This run already finished.'))
    await flushPromises()

    // DAR-UI-172: the app's cancel X beside the run's name, back with the reason on Run health.
    const cancel = wrapper.get('[data-testid="run-result-cancel"]')
    expect(cancel.attributes('aria-label')).toBe('Cancel run')
    expect(cancel.attributes('disabled')).toBeUndefined()
    expect(wrapper.get('.run-col--detail').text()).toContain('This run already finished.')
    expect(wrapper.get('[data-testid="run-result-live-note"]').text()).not.toContain('Stopping this run')
  })

  it('keeps cancel on the page, disabled, for a viewer who cannot run reconciliations (DAR-UI-173)', async () => {
    authState.sessionInfo = {
      userId: 'viewer',
      canRunActiveTenantReconciliation: false,
      canEditActiveTenantData: false,
      isSuperAdmin: false,
    }
    enterLiveRunRoute('RR_LIVE_VIEWER')
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_RUNNING', steps: [] })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    const cancel = wrapper.get('[data-testid="run-result-cancel"]')
    expect(cancel.attributes('disabled')).toBeDefined()
    expect(cancel.attributes('data-needs')).toBe('run')
    const open = wrapper.get('[data-testid="run-result-open-workflow"]')
    expect(open.attributes('aria-disabled')).toBe('true')
    expect(open.attributes('href')).toBeUndefined()
    expect(open.attributes('data-needs')).toBe('run')
    await cancel.trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('prefers the untruncated errorDetail over the 255-char errorMessage', async () => {
    // errorMessage is capped at 255 chars to fit a text-medium column, which cuts real Spark
    // errors off mid-sentence — losing exactly the part that names the fix. The run row already
    // stores the full text in errorDetail; the operator-facing surface must show that instead.
    enterLiveRunRoute('RR_LIVE_FAIL_DETAIL')
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_FAILED',
      errorMessage: 'A column or function parameter with name `returns` cannot be re',
      errorDetail: 'A column or function parameter with name `returns` cannot be resolved. '
        + 'Did you mean one of the following? [`records`, `metadata`].',
      steps: [{ stageCode: 'COMPARE', stageSequence: 4, statusEnumId: 'AUT_STAT_FAILED' }],
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    const failed = wrapper.get('[data-testid="run-result-live-failed"]').text()
    expect(failed).toContain('Did you mean one of the following? [`records`, `metadata`]')
  })

  it('falls back to errorMessage when no errorDetail was captured', async () => {
    enterLiveRunRoute('RR_LIVE_FAIL_NODETAIL')
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_FAILED',
      errorMessage: 'Spark compare failed: boom',
      steps: [{ stageCode: 'COMPARE', stageSequence: 4, statusEnumId: 'AUT_STAT_FAILED' }],
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="run-result-live-failed"]').text()).toContain('Spark compare failed: boom')
  })

  it('surfaces the failure and the failing step when a live run fails', async () => {
    enterLiveRunRoute('RR_LIVE_FAIL')
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_FAILED',
      errorMessage: 'Spark compare failed: boom',
      steps: [
        { stageCode: 'RESOLVE', stageSequence: 1, statusEnumId: 'AUT_STAT_SUCCESS' },
        { stageCode: 'COMPARE', stageSequence: 4, statusEnumId: 'AUT_STAT_FAILED', errorMessage: 'Spark compare failed: boom' },
      ],
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(routerReplace).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="run-result-live-failed"]').text()).toContain('Spark compare failed: boom')
    // A failed run has no remaining work, so no pending remainder is synthesized.
    const timeline = wrapper.get('[data-testid="run-result-step-timeline"]')
    expect(timeline.text()).toContain('Failed')
    expect(timeline.text()).not.toContain('Pending')
    expect(wrapper.find('[data-testid="run-result-live-note"]').exists()).toBe(false)
  })

  // No hollow green. A run whose rules did not fully evaluate ends FAILED after it wrote its result
  // (runSavedRunDiff: failRun with no open step, so every step reads Done). Run history links it as a
  // result, so the page opens on the file: its counts must not read as a clean run.
  it('says a run failed even when it is opened on the result file it wrote', async () => {
    resultNamesRun('RR_RULES_FAILED')
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_FAILED',
      errorMessage: 'rule execution failed',
      steps: [
        { stageCode: 'COMPARE', stageSequence: 5, statusEnumId: 'AUT_STAT_SUCCESS' },
        { stageCode: 'WRITE_OUTPUT', stageSequence: 10, statusEnumId: 'AUT_STAT_SUCCESS' },
      ],
    })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="run-result-live-failed"]').text()).toContain('rule execution failed')
    expect(wrapper.findAll('[data-testid="diff-details-row"]').length).toBeGreaterThan(0)
    // The live-only controls stay live-only: nothing to cancel, and the retry offer belongs to a run with no result.
    expect(wrapper.find('[data-testid="run-result-cancel"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="run-result-retry"]').exists()).toBe(false)
  })

  it('says a failed run\'s result may be incomplete when the run gave no reason', async () => {
    resultNamesRun('RR_FAILED_NO_REASON')
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_FAILED', steps: [] })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    const failed = wrapper.get('[data-testid="run-result-live-failed"]').text()
    expect(failed).not.toContain('before any results were produced')
    expect(failed).toContain('may be incomplete')
  })

  it.each([
    ['AUT_STAT_CANCELLED', 'Run cancelled.'],
    ['AUT_STAT_NO_DATA', 'Run finished with no data to compare.'],
  ])('says a %s run is not a clean result when opened on its file', async (statusEnumId, note) => {
    resultNamesRun(`RR_${statusEnumId}`)
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId, steps: [] })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="run-result-live-note"]').text()).toBe(note)
  })

  it('a successful run opened on its file shows no failure and no status note', async () => {
    resultNamesRun('RR_OK')

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.find('[data-testid="run-result-live-failed"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="run-result-live-note"]').exists()).toBe(false)
  })

  // Every tile is the number of rows its click shows, so the tiles read the whole-document facets, never the run summary.
  const withDuplicates = {
    ...defaultDiffDetails,
    summary: { totalDifferences: 4, onlyInFile1Count: 1, onlyInFile2Count: 1, ruleDifferenceCount: 1, duplicateDifferenceCount: 1 },
    differences: [
      ...defaultDiffDetails.differences,
      { type: 'RULE_TOTAL', id: '1005', ruleId: 'RS_ORDER_CSV_RULE_1', field: 'total', file1Value: 10, file2Value: 12 },
      { type: 'DUPLICATE_IN_FILE_1', id: '1007', presentIn: 'OMS', data: '{"order_id":"1007"}' },
    ],
  }

  // OC52: duplicate-id rows are their own class, so each tile matches its summary count.
  it('counts duplicate-id rows in a Duplicated tile and rule failures alone in Rule differences', async () => {
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences(withDuplicates))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="diff-bucket-rule"]').attributes('aria-label')).toBe('Rule differences, 1 record')
    expect(wrapper.get('[data-testid="diff-bucket-duplicate"]').attributes('aria-label')).toBe('Duplicated, 1 record')
    expect(wrapper.get('[data-testid="diff-bucket-file-1"]').text()).toContain('1')
    expect(wrapper.get('[data-testid="diff-bucket-file-2"]').text()).toContain('1')

    // A pick lists exactly the rows it counts.
    await wrapper.get('[data-testid="diff-bucket-duplicate"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="diff-details-row"]').map((row) => row.text())).toEqual([expect.stringContaining('1007')])
  })

  // A server from before OC52 keeps duplicates in the rule bucket and sends no duplicate facet: the rule tile counts
  // what its click shows, and no Duplicated tile appears.
  it('reads a server without the duplicate class: duplicates stay in Rule differences, no Duplicated tile', async () => {
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences(withDuplicates, {}, { legacyDuplicates: true }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="diff-bucket-rule"]').attributes('aria-label')).toBe('Rule differences, 2 records')
    expect(wrapper.find('[data-testid="diff-bucket-duplicate"]').exists()).toBe(false)
    await wrapper.get('[data-testid="diff-bucket-rule"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="diff-details-row"]')).toHaveLength(2)
  })

  // DAR-BE-404 OC-3. A backend with the counts record sends it beside the summary; the tiles read it as-is, even where
  // the document's rows say otherwise (a verify clamp or a HIDE the rows never saw). The facets keep filtering the table.
  // The tests above, which send no counts, are the older backend's shape: the tiles keep its facets.
  function withCounts(document: Rec, counts: Rec, options: { legacyDuplicates?: boolean } = {}) {
    const simulate = simulateDifferences(document, {}, options)
    return async (payload: DifferencesQuery) => ({ ...(await simulate(payload)), counts })
  }
  const hiddenNone = { MISSING_IN_FILE_1: 0, MISSING_IN_FILE_2: 0, RULE: 0, DUPLICATE: 0 }

  it('reads each tile from the run counts record, not the row facets, and a click still filters to the rows', async () => {
    getGeneratedOutputDifferences.mockImplementation(withCounts(withDuplicates, {
      total: 17, twoSided: true, missingInFile1: 5, missingInFile2: 7, rule: 3, duplicate: 2, hidden: 4,
      hiddenByBucket: { ...hiddenNone, RULE: 4 },
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="diff-bucket-file-1"]').attributes('aria-label')).toBe('Missing from HotWax, 5 records')
    expect(wrapper.get('[data-testid="diff-bucket-file-2"]').attributes('aria-label')).toBe('Missing from Shopify, 7 records')
    expect(wrapper.get('[data-testid="diff-bucket-rule"]').attributes('aria-label')).toBe('Rule differences, 3 records')
    expect(wrapper.get('[data-testid="diff-bucket-duplicate"]').attributes('aria-label')).toBe('Duplicated, 2 records')
    // hidden is offered, not shown: no tile carries it.
    expect(wrapper.text()).not.toContain('Hidden')

    await wrapper.get('[data-testid="diff-bucket-rule"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="diff-details-row"]').map((row) => row.text())).toEqual([expect.stringContaining('1005')])
  })

  it('hides the Rule differences and Duplicated tiles when the record has none, whatever the rows hold', async () => {
    getGeneratedOutputDifferences.mockImplementation(withCounts(withDuplicates, {
      total: 2, twoSided: true, missingInFile1: 1, missingInFile2: 1, rule: 0, duplicate: 0, hidden: 2,
      hiddenByBucket: { ...hiddenNone, RULE: 1, DUPLICATE: 1 },
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.find('[data-testid="diff-bucket-rule"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="diff-bucket-duplicate"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="diff-bucket-file-1"]').exists()).toBe(true)
  })

  it('shows one Findings tile with the record total on a single-sided run, whose missing counts are null', async () => {
    getGeneratedOutputDifferences.mockImplementation(withCounts(singleSidedDiffDetails, {
      total: 9, twoSided: false, missingInFile1: null, missingInFile2: null, rule: 9, duplicate: 0, hidden: 0,
      hiddenByBucket: hiddenNone,
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="diff-bucket-findings"]').attributes('aria-label')).toBe('Findings, 9 records')
    expect(wrapper.find('[data-testid="diff-bucket-file-1"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="diff-bucket-file-2"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="diff-bucket-rule"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Missing from')
  })

  it('takes a single-sided run from the record even when the document names a second side', async () => {
    getGeneratedOutputDifferences.mockImplementation(withCounts(withDuplicates, {
      total: 4, twoSided: false, missingInFile1: null, missingInFile2: null, rule: 4, duplicate: 0, hidden: 0,
      hiddenByBucket: hiddenNone,
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="diff-bucket-findings"]').attributes('aria-label')).toBe('Findings, 4 records')
    expect(wrapper.find('[data-testid="diff-bucket-file-1"]').exists()).toBe(false)
  })

  it('a run whose only non-missing rows are duplicate ids shows Duplicated and no Rule differences', async () => {
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
      ...defaultDiffDetails,
      summary: { totalDifferences: 3, onlyInFile1Count: 1, onlyInFile2Count: 1, ruleDifferenceCount: 0, duplicateDifferenceCount: 1 },
      differences: [
        ...defaultDiffDetails.differences,
        { type: 'DUPLICATE_IN_FILE_2', id: '1009', presentIn: 'SHOPIFY', data: '{"order_id":"1009"}' },
      ],
    }))

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="diff-bucket-duplicate"]').attributes('aria-label')).toBe('Duplicated, 1 record')
    expect(wrapper.find('[data-testid="diff-bucket-rule"]').exists()).toBe(false)
  })

  // Aditi 2026-12-03 ("this finding is confusing"): a duplicated key's records are one row, which says where it repeats.
  it("lists each record of a duplicated key on its own row, each drawing the key's card", async () => {
    getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
      ...defaultDiffDetails,
      summary: { totalDifferences: 3, onlyInFile1Count: 0, onlyInFile2Count: 0, ruleDifferenceCount: 0, duplicateDifferenceCount: 3 },
      differences: [
        { type: 'DUPLICATE_IN_FILE_2', id: '1009', presentIn: 'SHOPIFY', data: '{"order_id":"1009","statusId":"ORDER_APPROVED"}' },
        { type: 'DUPLICATE_IN_FILE_2', id: '1009', presentIn: 'SHOPIFY', data: '{"order_id":"1009","statusId":"ORDER_COMPLETED"}' },
        { type: 'DUPLICATE_IN_FILE_1_PAIRED', id: '1009', presentIn: 'OMS', data: '{"order_id":"1009","statusId":"ORDER_APPROVED"}' },
      ],
    }))
    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    // Aditi 16:21 ("dont see 3 records"): the group's three records are three rows, each named by its system.
    expect(wrapper.get('[data-testid="diff-bucket-duplicate"]').attributes('aria-label')).toBe('Duplicated, 3 records')
    expect(wrapper.findAll('[data-testid="diff-details-copy"]').map((line) => line.text())).toEqual(['Shopify', 'Shopify', 'HotWax'])
    await openRecord(wrapper, 2)
    expect(wrapper.get('[data-testid="run-record-headline"]').text()).toBe('Order in Shopify 2 times')
  })

  // Aditi 2026-12-03 ("there is no rule detail page first before see individual finding"): as an audit statement opens on
  // its check, a group opens on its own detail: what its records are, each system's read, its count. No record yet.
  it("opens a group on its detail, each system's read beside it, and a record only once picked", async () => {
    resultNamesRun('RR_GROUP')
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_SUCCESS',
      steps: [
        { stageCode: 'EXTRACT_FILE1', stageSequence: 2, statusEnumId: 'AUT_STAT_SUCCESS', startedDate: 1784955160000, completedDate: 1784955175000, recordCount: 932 },
        { stageCode: 'EXTRACT_FILE2', stageSequence: 3, statusEnumId: 'AUT_STAT_SUCCESS', startedDate: 1784955160000, completedDate: 1784955472000, recordCount: 986 },
      ],
    })
    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()
    expect(wrapper.find('[data-testid="run-record-card"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="run-columns"]').classes()).not.toContain('run-columns--rail')
    expect(wrapper.get('[data-testid="run-group-title"]').text()).toBe('Missing from HotWax')
    expect(wrapper.get('[data-testid="run-group-meaning"]').text()).toBe('In Shopify, not in HotWax.')
    expect(wrapper.findAll('[data-testid="run-group-bar"]').map((bar) => bar.text())).toEqual(['HotWax932', 'Shopify986'])
    expect(wrapper.get('[data-testid="run-group-count"]').text()).toBe('1 record')

    await openRecord(wrapper)
    expect(wrapper.find('[data-testid="run-group-detail"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="run-columns"]').classes()).toContain('run-columns--rail')
    // The group again, from its rail: back to its detail.
    await wrapper.get('[data-testid="diff-bucket-file-1"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="run-group-detail"]').exists()).toBe(true)
  })

  it('hides notify-me once the run is terminal', async () => {
    resultNamesRun('RR_TERMINAL')
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_SUCCESS', mySubscription: false, steps: [] })

    const wrapper = mount(ReconciliationRunResultPage)
    await flushPromises()

    expect(wrapper.find('[data-testid="run-result-notify-me"]').exists()).toBe(false)
  })

  // DAR-UI-172, Aditi 2026-12-03 15:57 ("missing from Netsuite should be listed like that... conclusion is unexplaind"):
  // the Result column names what is wrong with the records; a record's conclusion is said on its row and its card.
  describe('conclusions (DAR-UI-044)', () => {
    it('groups a concluded run by what is wrong, never by its conclusions', async () => {
      useConclusionDocument()
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(wrapper.find('[data-testid^="conclusion-tile-"]').exists()).toBe(false)
      const groups = wrapper.findAll('[data-testid^="diff-bucket-"]')
      // A drawn record folds the column to its rail; the group's words are its label there.
      expect(groups.map((g) => g.attributes('aria-label'))).toEqual(['Missing from NetSuite, 5 records'])
    })

    it('opens on the group with records, and each record row says its conclusion', async () => {
      useConclusionDocument()
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      const rows = wrapper.findAll('[data-testid="diff-details-row"]')
      expect(rows).toHaveLength(5)
      expect(rows.map((row) => row.get('[data-testid="diff-details-conclusion"]').text())).toEqual([
        'Backordered in NetSuite', 'Backordered in NetSuite', 'Backordered in NetSuite', 'Backordered in NetSuite', 'Unexplained',
      ])
      expect(rows[0]!.get('.run-record-subject').text()).toBe('Order M1017565 · 01')
      expect(rows[0]!.get('[data-testid="diff-details-order-name"]').text()).toBe('#GOR197263793')
      expect(rows[0]!.find('[data-testid="diff-details-brief"]').exists()).toBe(false)
    })

    it("the card's label carries the record's conclusion, unless its headline already says it", async () => {
      useConclusionDocument()
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      await openRecord(wrapper)
      expect(wrapper.get('[data-testid="run-record-headline"]').text()).toBe('Backordered in NetSuite')
      expect(wrapper.get('[data-testid="run-record-eyebrow"]').text()).toBe('Order M1017565 · 01 · #GOR197263793')
      await wrapper.findAll('[data-testid="diff-details-row"]')[4]!.trigger('click')
      expect(wrapper.get('[data-testid="run-record-eyebrow"]').text()).toBe('Unexplained · Order M9 · 01 · #GOR9')
    })

    it("shows a record's systems in the basics and its checks in the card's Evidence fold", async () => {
      useConclusionDocument()
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      await openRecord(wrapper)
      expect(wrapper.get('[data-testid="run-record-headline"]').text()).toBe('Backordered in NetSuite')
      // Each system's state is the conclusion's, said once in the basics; the fold holds only the checks.
      expect(wrapper.get('[data-testid="run-record-basics"]').text()).toContain('Pending Fulfillment')
      const evidence = wrapper.get('[data-testid="run-record-evidence"]')
      expect(evidence.get('summary').text()).toMatch(/^Evidence \d+\/\d+$/)
      expect(evidence.find('[data-testid="conclusion-system"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="run-record-raw"]').exists()).toBe(true)
    })

    it('a pick shows its record and folds the groups to a rail, and a page change goes back to the group', async () => {
      useConclusionDocument({ rows: 30 })
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      // Aditi 2026-12-03: the group's detail first, the column whole beside it.
      expect(wrapper.get('[data-testid="run-columns"]').classes()).not.toContain('run-columns--rail')
      expect(wrapper.find('[data-testid="run-group-detail"]').exists()).toBe(true)

      await wrapper.findAll('[data-testid="diff-details-row"]')[1]!.trigger('click')
      expect(wrapper.get('[data-testid="run-record-eyebrow"]').text()).toBe('Order M1017565 · 02 · #GOR197263793')
      expect(wrapper.findAll('[data-testid="diff-details-row"]')[1]!.attributes('aria-current')).toBe('true')
      expect(wrapper.get('[data-testid="run-columns"]').classes()).toContain('run-columns--rail')

      await wrapper.get('[data-testid="diff-page-next"]').trigger('click')
      await flushPromises()
      // The picked record is not on the next page: the group's detail again, and that page's first row a pick away.
      expect(wrapper.find('[data-testid="run-record-card"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="run-group-detail"]').exists()).toBe(true)
      await openRecord(wrapper)
      expect(wrapper.get('[data-testid="run-record-eyebrow"]').text()).toBe('Order M1017565 · 26 · #GOR197263793')
    })

    it('a conclusion with a question draws no question on the record (Aditi 2026-12-03: not for now)', async () => {
      useConclusionDocument({ withQuestion: true })
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      await openRecord(wrapper)
      expect(wrapper.find('[data-testid="run-record-card"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="conclusion-decision"]').exists()).toBe(false)
    })

    // Aditi 2026-12-03 15:58 ("no finding should have a better way to show it"): no group of 0 records, one quiet line.
    it('a run with no findings lists no empty groups, only that it found nothing', async () => {
      getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
        ...defaultDiffDetails,
        summary: { totalDifferences: 0, onlyInFile1Count: 0, onlyInFile2Count: 0,
          conclusions: { enabled: true, counts: [{ code: 'UNEXPLAINED', label: 'Unexplained', count: 0 }] } },
        differences: [],
      }))
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(wrapper.find('[data-testid^="diff-bucket-"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid^="conclusion-tile-"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="run-result-no-findings"]').text()).toBe('No findings')
      expect(wrapper.get('[data-testid="run-result-health"]').attributes('aria-current')).toBe('true')
    })

    // DAR-BE-427 (Aditi 2026-12-09): "Expected is not shown as a finding, it should not be affecting the numbers."
    function expectedRows(document: Rec, ids: string[]): Rec {
      return { ...document, differences: (document.differences as Rec[]).map((row) => ids.includes(String(row.primaryId ?? row.id))
        ? { ...row, conclusion: { code: 'CONC_PLACED_LAST_DAY', label: 'Placed in the last day', expected: true, counted: false } }
        : row) }
    }

    it('a run whose rows are all expected reads as no findings, its expected rows a quiet group of their own', async () => {
      const all = (defaultDiffDetails.differences as Rec[]).map((row) => String(row.primaryId ?? row.id))
      getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
        ...expectedRows(defaultDiffDetails, all),
        summary: { totalDifferences: 0, onlyInFile1Count: 0, onlyInFile2Count: 0 },
      }))
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(wrapper.find('[data-testid^="diff-bucket-"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="run-result-no-findings"]').text()).toBe('No findings')
      // clean stays clean: an expected-only run opens on Run health, as a run that found nothing does
      expect(wrapper.get('[data-testid="run-result-health"]').attributes('aria-current')).toBe('true')
      const group = wrapper.get('[data-testid="run-result-expected"]')
      expect(group.text()).toContain('Expected')
      expect(group.text()).toContain(`${all.length} records`)

      await group.trigger('click')
      await flushPromises()
      expect(getGeneratedOutputDifferences).toHaveBeenLastCalledWith(expect.objectContaining({ expected: 'only', pageIndex: 0 }), expect.any(AbortSignal))
      expect(wrapper.findAll('[data-testid="diff-details-row"]')).toHaveLength(all.length)
    })

    it('a mixed run lists only the rows that count under their bucket, and the expected one apart', async () => {
      const rows = defaultDiffDetails.differences as Rec[]
      const quiet = String(rows[0]!.primaryId ?? rows[0]!.id)
      getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
        ...expectedRows(defaultDiffDetails, [quiet]),
        summary: { totalDifferences: rows.length - 1 },
      }))
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(getGeneratedOutputDifferences).toHaveBeenCalledWith(expect.objectContaining({ expected: 'exclude', includeFacets: true }), expect.any(AbortSignal))
      expect(wrapper.find('[data-testid="run-result-no-findings"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="run-result-expected"]').text()).toContain('1 record')
      expect(wrapper.findAll('[data-testid="diff-details-row"]').map((row) => row.text()).join(' ')).not.toContain(quiet)
    })

    it('a run with no expected rows shows no Expected group', async () => {
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(wrapper.find('[data-testid="run-result-expected"]').exists()).toBe(false)
    })

    it('a group with no records is left out beside one that has them', async () => {
      getGeneratedOutputDifferences.mockImplementation(simulateDifferences({
        ...defaultDiffDetails,
        summary: { totalDifferences: 1, onlyInFile1Count: 0, onlyInFile2Count: 1 },
        differences: [defaultDiffDetails.differences[1]],
      }))
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(wrapper.findAll('[data-testid^="diff-bucket-"]')).toHaveLength(1)
      expect(wrapper.find('[data-testid="run-result-no-findings"]').exists()).toBe(false)
    })

    it('a document without conclusions keeps its buckets and shows the raw record, not evidence', async () => {
      const wrapper = mount(ReconciliationRunResultPage)
      await flushPromises()
      expect(wrapper.find('[data-testid="diff-bucket-file-2"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid^="conclusion-tile-"]').exists()).toBe(false)
      await openRecord(wrapper)
      expect(wrapper.find('[data-testid="run-record-evidence"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="run-record-raw"]').exists()).toBe(true)
    })
  })
})
