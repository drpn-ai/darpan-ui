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
function channelWords(code: string): string {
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
  const orderTotalField = ['grandTotal', 'totalPrice', 'orderGrandTotal'].find((field) => text(data, field))
  return {
    id,
    internalId: null,
    status: fulfilled ? words(fulfilled) : statusWords(text(data, 'statusId')),
    paymentStatus: text(data, 'displayFinancialStatus') ? words(text(data, 'displayFinancialStatus')) : null,
    orderName: first('omsOrderName', isReturn ? 'orderName' : 'name', 'shopifyOrderName') || fallbackOrderName,
    customer: text(data, 'customerName'),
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
  const holder = row.bucket === 'file-1' && !systems.singleSided ? systems.file2 : systems.file1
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
    [holder]: { [recordType]: [{ ...read, status: stateOf(holder) || read.status }] },
  }
  // Missing only when nothing says the other system has it: an EXCLUDED side exists (the run's filter dropped it) and an
  // UNKNOWN one was not checked, so both draw their own word instead.
  const otherPresence = judgedOf(other)?.presence
  const missing = (row.bucket === 'file-1' || row.bucket === 'file-2') && otherPresence !== 'UNKNOWN' && otherPresence !== 'EXCLUDED'
  if (!missing && !systems.singleSided && other && other !== holder) {
    records[other] = { [recordType]: [{ id, internalId: null, status: stateOf(other) || null }] }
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
  const details = typeDetails(rows, kind)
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
