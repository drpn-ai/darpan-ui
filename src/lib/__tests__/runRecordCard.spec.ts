import { describe, expect, it } from 'vitest'
import { runRecordCard } from '../runRecordCard'
import type { NormalizedDiffDetailRow } from '../runResultDiffDetails'

const SYSTEMS = { file1: 'HotWax', file2: 'NetSuite', singleSided: false }

function row(patch: Partial<NormalizedDiffDetailRow>): NormalizedDiffDetailRow {
  return { rowKey: 'k1', recordId: 'M294376', bucket: 'file-2', detailValue: {}, ruleFilterKey: 'base-diff', ruleId: '', ruleLabel: '', ...patch }
}

// The shape of Gorjana's return M294376 as RS_100519 read it from HotWax (run 103880), the customer made up.
const RETURN_READ = {
  returnId: 'M294376', statusId: 'RETURN_COMPLETED', orderName: '#GOR197591221', customerName: 'Ada Lovelace',
  orderDate: '2026-12-01', returnDate: '2026-12-01', salesChannelEnumId: 'STORE', returnChannelEnumId: 'ADMIN_RTN_CHANNEL',
  returnTotal: '8.66', currencyUomId: 'USD', orderGrandTotal: '97.43',
}

describe('runRecordCard', () => {
  // DAR-UI-172: the audit card's order — label, headline, the four basics, then the return's rows.
  it('draws a run record as the audit draws a finding', () => {
    const card = runRecordCard(row({ detailValue: RETURN_READ, conclusion: { code: 'UNEXPLAINED', label: 'Unexplained', systems: [], checks: [], question: null } }), SYSTEMS, 'Unexplained')
    expect(card.subject).toBe('Return M294376')
    expect(card.eyebrow).toBe('Unexplained · Return M294376 · #GOR197591221')
    expect(card.lead).toBe('Return not in NetSuite')
    expect(card.basics.map((fact) => [fact.label, fact.value])).toEqual([
      ['HotWax', 'Completed'], ['NetSuite', 'Missing'], ['Return total', '8.66 USD'], ['Returned', 'Dec 1'],
    ])
    expect(card.details.map((fact) => [fact.label, fact.value])).toEqual([
      ['Order', '#GOR197591221'], ['Customer', 'Ada Lovelace'], ['Order date', 'Dec 1'], ['Sales channel', 'Store'], ['Channel', 'ADMIN_RTN_CHANNEL'],
    ])
    // An order whose name is its id says it once.
    const named = runRecordCard(row({ recordId: '#GOR1', bucket: 'file-1', detailValue: { name: '#GOR1', statusId: 'ORDER_APPROVED' } }), SYSTEMS, '')
    expect(named.eyebrow).toBe('Order #GOR1')
    expect(named.details.map((fact) => fact.label)).not.toContain('Order')
  })

  it('heads a record with the conclusion that names it', () => {
    const card = runRecordCard(row({ detailValue: RETURN_READ, conclusion: { code: 'DC_PULLBACK', label: 'DC pullback', systems: [], checks: [], question: null } }), SYSTEMS, 'DC pullback')
    expect(card.lead).toBe('DC pullback')
  })

  // A row missing from file 1 is held by file 2; an order's read makes an order card.
  it('names the system a record is missing from, and an order as an order', () => {
    const card = runRecordCard(row({ recordId: '82902140', bucket: 'file-1', detailValue: { statusId: 'ORDER_APPROVED', grandTotal: '10.00' } }), SYSTEMS, 'Missing from HotWax')
    expect(card.lead).toBe('Order not in HotWax')
    expect(card.basics.slice(0, 3).map((fact) => [fact.label, fact.value])).toEqual([['HotWax', 'Missing'], ['NetSuite', 'Approved'], ['Order total', '10.00']])
  })

  // Both systems hold a rule difference: the other side is a dash, never Missing.
  it("says a rule difference by its rule, with neither side missing", () => {
    const card = runRecordCard(row({ bucket: 'rule', ruleLabel: 'Totals agree', detailValue: RETURN_READ }), SYSTEMS, 'Rule differences')
    expect(card.lead).toBe('Totals agree')
    expect(card.basics.slice(0, 2).map((fact) => fact.value)).toEqual(['Completed', '—'])
  })

  it('gives a single-sided run one system cell', () => {
    const card = runRecordCard(row({ bucket: 'file-2', detailValue: RETURN_READ }), { ...SYSTEMS, singleSided: true }, 'Findings')
    expect(card.basics.map((fact) => fact.label)).toEqual(['HotWax', 'Return total', 'Returned'])
    expect(card.lead).toBe('Return M294376')
  })

  // Eighth House's exchange EX-3305 as RS_100260 read it from Shopify: no statusId, but the conclusion says each system's
  // state, as an audit finding record carries the status its check stored (AuditRecordFacts: recordStatus first).
  it("takes each system's status from the conclusion that judged it", () => {
    const exchange = {
      exchange_id: 'EX-3305', status: 'exchanged', orderName: '8H-23237', customerName: 'Minji Park', salesChannel: 'Online',
      orderDate: '2026-11-22T00:48:10Z', totalPrice: 94.95,
    }
    const conclusion = {
      code: 'CONC_100466', label: 'Exchange not created in NetSuite', checks: [], question: null,
      systems: [
        { side: 'FILE_1' as const, system: 'Shopify', presence: 'KEPT' as const, state: 'Exchange created', facts: [] },
        { side: 'FILE_2' as const, system: 'NetSuite', presence: 'ABSENT' as const, state: null, facts: [] },
      ],
    }
    const card = runRecordCard(row({ recordId: 'EX-3305', bucket: 'file-2', detailValue: exchange, conclusion, orderName: '8H-23237' }),
      { file1: 'Shopify', file2: 'NetSuite', singleSided: false }, 'Exchange not created in NetSuite')
    expect(card.basics.slice(0, 3).map((fact) => [fact.label, fact.value])).toEqual([
      ['Shopify', 'Exchange created'], ['NetSuite', 'Missing'], ['Order total', '94.95'],
    ])
    // DAR-UI-172 (Aditi: "the Order Name needs to be more visible"): the order's name closes the label, as the audit's
    // eyebrow, and leads the details when it is not the record's own id.
    // Aditi: "what is Order EX-3305": it is the exchange's own id, so the card says Exchange, and the order it came from
    // is the Order row.
    expect(card.subject).toBe('Exchange EX-3305')
    expect(card.kind).toBe('Exchange')
    // Aditi: "this header area is very repetitive": the headline is the conclusion, so the label does not say it again.
    expect(card.eyebrow).toBe('Exchange EX-3305 · 8H-23237')
    expect(card.lead).toBe('Exchange not created in NetSuite')
    expect(card.details.map((fact) => [fact.label, fact.value])).toEqual([
      ['Order', '8H-23237'], ['Customer', 'Minji Park'], ['Sales channel', 'Online'], ['Warranty ID', '—'],
    ])

    // Both sides held (a rule row): the other system's state comes from the conclusion too, not a dash.
    const held = { ...conclusion, systems: [conclusion.systems[0]!, { ...conclusion.systems[1]!, presence: 'KEPT' as const, state: 'Pending approval' }] }
    const rule = runRecordCard(row({ recordId: 'EX-3305', bucket: 'rule', detailValue: exchange, conclusion: held }),
      { file1: 'Shopify', file2: 'NetSuite', singleSided: false }, '')
    expect(rule.basics.slice(0, 2).map((fact) => fact.value)).toEqual(['Exchange created', 'Pending approval'])

    // A side the run could not check says so, never Missing.
    const unchecked = { ...conclusion, systems: [conclusion.systems[0]!, { ...conclusion.systems[1]!, presence: 'UNKNOWN' as const }] }
    const notChecked = runRecordCard(row({ recordId: 'EX-3305', bucket: 'file-2', detailValue: exchange, conclusion: unchecked }),
      { file1: 'Shopify', file2: 'NetSuite', singleSided: false }, '')
    expect(notChecked.basics.slice(0, 2).map((fact) => fact.value)).toEqual(['Exchange created', 'Not checked'])

    // An EXCLUDED side exists (the run's own filter dropped it): its state, not Missing.
    const excluded = { ...conclusion, systems: [conclusion.systems[0]!, { ...conclusion.systems[1]!, presence: 'EXCLUDED' as const, state: 'Pending Fulfillment' }] }
    const kept = runRecordCard(row({ recordId: 'EX-3305', bucket: 'file-2', detailValue: exchange, conclusion: excluded }),
      { file1: 'Shopify', file2: 'NetSuite', singleSided: false }, '')
    expect(kept.basics.slice(0, 2).map((fact) => fact.value)).toEqual(['Exchange created', 'Pending Fulfillment'])
  })

  it("says a line's two-part key with a dot, not the unit separator", () => {
    expect(runRecordCard(row({ recordId: 'M1017565\u001F01', detailValue: {} }), SYSTEMS, '').subject).toBe('Order M1017565 · 01')
  })

  // An older server's page sends the document's rows as they are, with no recordId: the card still draws.
  it('draws a row with no id rather than throwing', () => {
    const card = runRecordCard(row({ recordId: undefined as unknown as string, detailValue: {} }), SYSTEMS, 'Findings')
    expect(card.subject).toBe('Order')
    expect(card.eyebrow).toBe('Findings · Order')
  })

  it('draws a record with no read as dashes, not a broken card', () => {
    const card = runRecordCard(row({ detailValue: null }), SYSTEMS, '')
    expect(card.eyebrow).toBe('Order M294376')
    expect(card.details.map((fact) => fact.value)).toEqual(['—', '—', '—'])
  })
})
