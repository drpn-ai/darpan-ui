import type { StaticFact } from '../components/ui/StaticFactStrip.vue'
import type { AuditMoney, AuditRecord, AuditRecords } from './api/auditTypes'
import { basicFacts, orderNameOf, recordKind, recordRows, typeDetails, type RecordFact, type RecordKind } from './auditReport'
import type { NormalizedDiffDetailRow } from './runResultDiffDetails'
import { displayCalendarDayOf } from './utils/date'

/**
 * DAR-UI-172 (Aditi: the run page is "the child version of an audit"; its record detail shows "order id name, customer
 * name, order date, status and so on... like the audit details page does"). One record of a run, drawn as the audit's
 * finding card draws a finding: a label, a headline, the four basics and the record's facts under its kind. The basics and
 * the kind's rows come from the audit's own helpers (basicFacts, typeDetails), so the two cards cannot drift.
 */
export interface RunRecordCard {
  /** "Return M294376": the row's name in the records column. */
  subject: string
  /** "Unexplained · Return M294376". */
  eyebrow: string
  /** "Return not in NetSuite", or the conclusion that names it. */
  lead: string
  basics: StaticFact[]
  kind: RecordKind
  details: RecordFact[]
}

export interface RunRecordSystems {
  file1: string
  file2: string
  /** A single-sided run (scopeMode EVALUATE) compares one system. */
  singleSided: boolean
}

type RawData = Record<string, unknown>

const RETURN_FIELDS = ['returnId', 'returnDate', 'returnTotal', 'returnChannelEnumId', 'returnFromAccount'] as const
/** A read that carries an exchange's own id is an exchange (Shopify's exchanges read: exchange_id). */
const EXCHANGE_FIELDS = ['exchange_id', 'exchangeId'] as const

/** PARTIALLY_REFUNDED -> "Partially refunded"; RETURN_COMPLETED -> "Completed" (backend AuditRecordFacts.statusWords). */
function words(code: string): string {
  const spaced = code.replace(/_/g, ' ').toLowerCase()
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : ''
}
function statusWords(code: string): string {
  return code ? words(code.replace(/^(ORDER|RETURN|ITEM)_/, '')) : ''
}
/** NetSuite's status names its record type first ("Sales Order : Pending Billing"); the card's cell already says it. */
function withoutRecordType(status: string): string {
  return status.replace(/^[^:]+\s:\s+/, '').trim()
}
/** A Shopify order an app created carries the app's id as its sourceName: an id, not a channel anyone would name. */
const OPAQUE_ID = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{5,})$/i
function channelWords(code: string): string {
  if (OPAQUE_ID.test(code)) return ''
  const bare = code.replace(/_?(SALES_)?(CHANNEL|CHNL|CNL)$/i, '').trim()
  if (!bare) return ''
  return bare.toLowerCase() === 'pos' ? 'POS' : words(bare)
}

function text(data: RawData, field: string): string {
  const value = data[field]
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

/** The tenant's calendar day (YYYY-MM-DD) a record's date names: epoch millis, an ISO instant, a written date, M/d/yyyy. */
function dayOf(value: string): string {
  if (!value) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  const dayKey = (instant: Date) => {
    const day = displayCalendarDayOf(instant)
    return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
  }
  if (/^\d{10,}$/.test(value)) return dayKey(new Date(Number(value)))
  if (/^\d{4}-\d{2}-\d{2}T.+/.test(value)) {
    const instant = new Date(value)
    return Number.isNaN(instant.getTime()) ? '' : dayKey(instant)
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10)
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value)
  return us ? `${us[3]}-${pad(Number(us[1]))}-${pad(Number(us[2]))}` : ''
}

/** HotWax's billToCustomer {firstName, lastName}, as the backend's AuditRecordFacts.personName reads it. */
function personName(value: unknown): string {
  if (!value || typeof value !== 'object') return ''
  const person = value as RawData
  return [text(person, 'firstName'), text(person, 'lastName')].filter(Boolean).join(' ')
}

/**
 * The ids a record's read carries for each system, under the fields Darpan's reads give them: NetSuite's document number
 * (tranId) or internal id, HotWax's order id, Shopify's order id. Each names where to look the record up.
 */
const SYSTEM_ID_FIELDS: Array<[string, string[]]> = [
  ['NetSuite', ['tranId', 'tranid', 'internalId']],
  ['HotWax', ['hcOrderId', 'omsOrderId', 'orderId']],
  ['Shopify', ['shopifyOrderId', 'legacyResourceId']],
]
function systemIds(data: RawData, recordId: string): RecordFact[] {
  return SYSTEM_ID_FIELDS.flatMap(([system, fields]) => {
    const value = fields.map((field) => text(data, field)).find(Boolean) ?? ''
    return value && value !== recordId ? [{ key: `id|${system}`, label: `${system} id`, value, status: '' }] : []
  })
}

function money(data: RawData, field: string): AuditMoney | undefined {
  const amount = text(data, field)
  if (!amount || !Number.isFinite(Number(amount))) return undefined
  return { amount, currency: text(data, 'currencyUomId') || text(data, 'currencyCode') || null } as AuditMoney
}

/**
 * The card's facts from a run record's own read, under the fields Darpan's reads give them. A mirror of the backend's
 * AuditRecordFacts.recordFacts (the audit card's source), limited to what the card shows; delete it once the run's
 * difference rows carry those facts from the backend.
 */
export function runRecordFacts(data: RawData, recordType: 'order' | 'return', id: string, fallbackOrderName = ''): AuditRecord {
  const first = (...fields: string[]) => fields.map((field) => text(data, field)).find(Boolean) ?? ''
  const isReturn = recordType === 'return'
  const fulfilled = text(data, 'displayFulfillmentStatus')
  const orderTotalField = ['grandTotal', 'totalPrice', 'orderGrandTotal', 'total'].find((field) => text(data, field))
  return {
    id,
    internalId: null,
    // NetSuite's read gives its status as a letter (status G) and as words (statusWords); the words are what it shows.
    status: fulfilled ? words(fulfilled) : statusWords(text(data, 'statusId'))
      || withoutRecordType(text(data, 'statusWords') || text(data, 'status')),
    paymentStatus: text(data, 'displayFinancialStatus') ? words(text(data, 'displayFinancialStatus')) : null,
    orderName: first('omsOrderName', isReturn ? 'orderName' : 'name', 'shopifyOrderName') || fallbackOrderName,
    customer: text(data, 'customerName') || personName(data.billToCustomer),
    salesChannel: text(data, 'salesChannel') || channelWords(first('sourceName', 'salesChannelEnumId', 'orderSalesChannelEnumId')),
    channel: first('returnChannelEnumId', 'returnFromAccount'),
    orderDate: dayOf(first('omsOrderDate', 'orderDate', ...(isReturn ? [] : ['createdAt']), 'tranDate')),
    returnDate: isReturn ? dayOf(first('returnDate', 'entryDate', 'closedAt')) : '',
    orderTotal: orderTotalField ? money(data, orderTotalField) : undefined,
    returnTotal: isReturn ? money(data, 'returnTotal') : undefined,
  }
}

function rawData(row: NormalizedDiffDetailRow): RawData {
  return row.detailValue && typeof row.detailValue === 'object' && !Array.isArray(row.detailValue) ? row.detailValue as RawData : {}
}

/** The record's type as the card names it: a return when its read is a return's. */
function recordTypeOf(data: RawData): 'order' | 'return' {
  return RETURN_FIELDS.some((field) => text(data, field)) ? 'return' : 'order'
}

/**
 * The run row as the audit's records: the system that holds it, from its bucket (a row missing from file 1 is held by
 * file 2, and the reverse), with the other system left out so the basics say Missing. A rule or duplicate row is held by
 * both: the other system's cell is a dash, as the run kept only one side's read. Each system's status is the state the
 * run's conclusion gave it when it gave one ("Exchange created"), as an audit record carries the status its check stored
 * (AuditRecordFacts.recordsJson: recordStatus first), else the record's own read.
 */
export function runRecordRecords(row: NormalizedDiffDetailRow, systems: RunRecordSystems): AuditRecords {
  const data = rawData(row)
  const recordType = recordTypeOf(data)
  const id = String(row.recordLabel ?? row.recordId ?? '')
  // A duplicate row is its own side's read (DUPLICATE_IN_FILE_n, and its _PAIRED partner).
  const holder = row.duplicateSide ? (row.duplicateSide === 'FILE_2' ? systems.file2 : systems.file1)
    : row.bucket === 'file-1' && !systems.singleSided ? systems.file2 : systems.file1
  const other = holder === systems.file1 ? systems.file2 : systems.file1
  const judgedOf = (system: string) => row.conclusion?.systems.find((judged) => judged.side === (system === systems.file1 ? 'FILE_1' : 'FILE_2'))
  // An UNKNOWN side is one the run could not check: it says so, never Missing.
  const stateOf = (system: string): string => {
    const judged = judgedOf(system)
    if (judged?.presence === 'UNKNOWN') return 'Not checked'
    return judged && judged.presence !== 'ABSENT' ? judged.state?.trim() ?? '' : ''
  }
  const read = runRecordFacts(data, recordType, id, row.orderName ?? '')
  const records: AuditRecords = {
    [holder]: { [recordType]: [{ ...read, status: withoutRecordType(stateOf(holder)) || read.status }] },
  }
  // Missing only when nothing says the other system has it: an EXCLUDED side exists (the run's filter dropped it) and an
  // UNKNOWN one was not checked, so both draw their own word instead.
  const otherPresence = judgedOf(other)?.presence
  const missing = (row.bucket === 'file-1' || row.bucket === 'file-2') && otherPresence !== 'UNKNOWN' && otherPresence !== 'EXCLUDED'
  if (!missing && !systems.singleSided && other && other !== holder) {
    records[other] = { [recordType]: [{ id, internalId: null, status: withoutRecordType(stateOf(other)) || null }] }
  }
  return records
}

const BUCKET_LEADS: Record<string, string> = { rule: 'Rule difference', duplicate: 'Duplicated' }

function sameText(a: string, b: string): boolean {
  const norm = (value: string) => value.trim().replace(/\.$/, '').toLowerCase()
  return norm(a) === norm(b)
}

/** DAR-UI-172. The card for one run record, in the audit card's order. */
export function runRecordCard(row: NormalizedDiffDetailRow, systems: RunRecordSystems, groupLabel: string): RunRecordCard {
  const rows = recordRows(runRecordRecords(row, systems))
  // A run has no audit category, so an exchange's read names its kind, as the audit's exchangesAndWarranty category does.
  const data = rawData(row)
  const kind = recordKind(EXCHANGE_FIELDS.some((field) => text(data, field)) ? 'exchangesAndWarranty' : '', rows)
  // A line's key joins its parts with the unit separator (order \u001F line): say it "M1017565 · 01".
  const subject = `${kind} ${String(row.recordLabel ?? row.recordId ?? '').split('\u001F').join(' · ')}`.trim()
  const compared = systems.singleSided ? [systems.file1] : [systems.file1, systems.file2]
  const missingFrom = row.bucket === 'file-1' ? systems.file1 : row.bucket === 'file-2' ? systems.file2 : ''
  const named = row.conclusion && row.conclusion.code !== 'UNEXPLAINED' ? row.conclusion.label : ''
  const lead = named
    || (missingFrom && !systems.singleSided ? `${kind} not in ${missingFrom}` : '')
    || (row.bucket === 'rule' && row.ruleLabel ? row.ruleLabel : '')
    || BUCKET_LEADS[row.bucket]
    || row.contradictionBrief
    || subject
  // DAR-UI-172 (Aditi: "the Order Name needs to be more visible"). The order's name closes the label, as the audit's
  // eyebrow does (useFindingDetail), and leads the details; said once when it is the record's own id.
  const recordId = String(row.recordLabel ?? row.recordId ?? '')
  const orderName = orderNameOf(rows)
  const ownName = orderName && orderName !== recordId ? orderName : ''
  // Aditi 2026-12-03 ("basic order details missing"): each system's id the read carries closes the record's rows.
  const details = [...typeDetails(rows, kind), ...systemIds(data, recordId)]
  return {
    subject,
    // Aditi: "this header area is very repetitive". The audit's rule (DAR-UI-066): what the headline says, the label
    // does not say again; a group named for its conclusion is the headline.
    eyebrow: [sameText(groupLabel, lead) ? '' : groupLabel, subject, ownName].filter(Boolean).join(' · '),
    lead,
    basics: basicFacts(rows, compared),
    kind,
    details: ownName && !details.some((fact) => fact.label === 'Order')
      ? [{ key: 'order', label: 'Order', value: ownName, status: '' }, ...details]
      : details,
  }
}

/**
 * Aditi 2026-12-03 ("this finding is confusing"): the rows of one duplicated key are one finding. A key repeats on a
 * side (DUPLICATE_IN_FILE_n); the other side's record under it comes as its partner (_PAIRED). The card says where it
 * repeats and how often, each system's cell counts its records, and each copy is named by its own id.
 */
export function runDuplicateCard(rows: NormalizedDiffDetailRow[], systems: RunRecordSystems, groupLabel: string): RunRecordCard {
  const first = runRecordCard(rows[0]!, systems, groupLabel)
  const sideOf = (row: NormalizedDiffDetailRow) => (row.duplicateSide === 'FILE_2' ? systems.file2 : systems.file1)
  const recordId = String(rows[0]!.recordLabel ?? rows[0]!.recordId ?? '')
  const records: AuditRecords = {}
  rows.forEach((row) => {
    const data = rawData(row)
    const recordType = recordTypeOf(data)
    const read = runRecordFacts(data, recordType, recordId, row.orderName ?? '')
    const bySystem = (records[sideOf(row)] ??= {})
    ;(bySystem[recordType] ??= []).push(read)
  })
  const listed = recordRows(records)
  const own = rows.find((row) => !row.duplicatePaired)
  const paired = rows.find((row) => row.duplicatePaired)
  const repeating = own ? sideOf(own) : paired && sideOf(paired) === systems.file1 ? systems.file2 : systems.file1
  const times = rows.filter((row) => !row.duplicatePaired && sideOf(row) === repeating).length
  const lead = times > 1 ? `${first.kind} in ${repeating} ${times} times` : `${first.kind} in ${repeating} more than once`
  const compared = systems.singleSided ? [systems.file1] : [systems.file1, systems.file2]
  const basics = basicFacts(listed, compared).map((fact) => {
    const held = listed.filter((record) => record.system === fact.label)
    if (held.length < 2) return fact
    const states = [...new Set(held.map((record) => record.status).filter(Boolean))]
    return { ...fact, value: [`${held.length} records`, ...states].join(' · ') }
  })
  const seen = new Set<string>()
  const ids = rows.flatMap((row) => systemIds(rawData(row), recordId)).filter((fact) => {
    const key = `${fact.label}|${fact.value}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const details = [...typeDetails(listed, first.kind), ...ids]
  return {
    ...first,
    eyebrow: first.eyebrow,
    lead,
    basics,
    details: first.details.some((fact) => fact.key === 'order') ? [first.details.find((fact) => fact.key === 'order')!, ...details] : details,
  }
}

/** A duplicated key's records are listed one a row; each row names its system and its own id ("NetSuite SO1545178"). */
export function duplicateRowLine(row: NormalizedDiffDetailRow, systems: RunRecordSystems): string {
  const data = rawData(row)
  const system = row.duplicateSide === 'FILE_2' ? systems.file2 : systems.file1
  const own = ['tranId', 'name', 'orderName', 'internalId', 'orderId', 'legacyResourceId'].map((field) => text(data, field)).find(Boolean) ?? ''
  return [system, own].filter(Boolean).join(' ')
}
