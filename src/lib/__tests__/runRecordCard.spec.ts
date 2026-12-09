import { describe, expect, it } from 'vitest'
import { duplicateRowLine, runDuplicateCard, runRecordCard } from '../runRecordCard'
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

  // DAR-UI-174 (Aditi 2026-12-04: "the order data is missing... if no order then return data should be present"). Gorjana
  // RS_100519, Dec 3: HotWax returns 642480 (Happiness Guarantee, requested, no items) and 642418 (a blind replacement:
  // one item, no order) belong to no order. The card says so once and shows the return's own facts, not four dashes.
  it("shows a return's own facts when it belongs to no order", () => {
    const empty = runRecordCard(row({ recordId: '642480', detailValue: {
      returnId: '642480', statusId: 'RETURN_REQUESTED', returnDate: '2026-12-03T22:07:53.101Z', returnTotal: '0', currencyUomId: 'USD',
      fromPartyId: 'HAPPINESS_GUARANTEE', returnFromAccount: 'HAPPINESS_GUARANTEE', items: [],
    } }), SYSTEMS, 'Unexplained')
    expect(empty.details.map((fact) => [fact.label, fact.value])).toEqual([
      ['Order', 'None'], ['Items', 'None'], ['Channel', 'HAPPINESS_GUARANTEE'],
    ])
    expect(empty.lines).toEqual([])

    const blind = runRecordCard(row({ recordId: '642418', detailValue: {
      returnId: '642418', statusId: 'RETURN_COMPLETED', returnDate: '2026-12-03T19:24:11.287Z', returnTotal: '78', currencyUomId: 'USD',
      customerName: 'Ada Lovelace',
      items: [{ returnItemSeqId: '00001', productId: '11428', sku: 'GOR-NK-01', returnQuantity: '1', returnPrice: '78',
        lineAmount: '78', returnReasonId: 'RTN_DMG_PLT', returnTypeId: 'RTN_REPLACE_EXACT', returnItemStatusId: 'RETURN_COMPLETED' }],
    } }), SYSTEMS, 'Unexplained')
    expect(blind.details.map((fact) => [fact.label, fact.value])).toEqual([['Order', 'None'], ['Customer', 'Ada Lovelace']])
    expect(blind.lines).toEqual([{ key: '00001', label: 'GOR-NK-01', quantity: '1', itemType: 'Replace exact',
      statuses: [{ system: 'HotWax', status: 'Completed' }] }])

    // A return read that names its order keeps the order's rows (control).
    const ordered = runRecordCard(row({ detailValue: { ...RETURN_READ, items: [] } }), SYSTEMS, 'Unexplained')
    expect(ordered.details.map((fact) => fact.label)).toEqual(['Order', 'Customer', 'Order date', 'Sales channel', 'Channel'])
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

  // Aditi 2026-12-03 ("basic order details missing here too"): RS_100307 run 104030's NetSuite read of EXC-DK5140306-1.
  it("reads a NetSuite order's total, its status without the record type, and every system's id it carries", () => {
    const read = {
      hcOrderId: '369128', internalId: '13999633', orderName: 'EXC-DK5140306-1', orderOrigin: 'HOTWAX', shopifyOrderId: '7474579112193',
      status: 'Sales Order : Pending Billing', total: '170.13', tranDate: '2026-12-01', tranId: 'SO1629710',
    }
    const card = runRecordCard(row({ recordId: 'EXC-DK5140306-1', bucket: 'file-1', detailValue: read }), { file1: 'Shopify', file2: 'NetSuite', singleSided: false }, '')
    expect(card.basics.map((fact) => [fact.label, fact.value])).toEqual([
      ['Shopify', 'Missing'], ['NetSuite', 'Pending Billing'], ['Order total', '170.13'], ['Ordered', 'Dec 1'],
    ])
    expect(card.details.map((fact) => [fact.label, fact.value])).toEqual([
      ['Customer', '—'], ['Sales channel', '—'], ['Ship method', '—'],
      ['NetSuite id', 'SO1629710'], ['HotWax id', '369128'], ['Shopify id', '7474579112193'],
    ])
  })

  it("names a HotWax customer from its bill-to, and leaves a sales channel that is only an app's id unsaid", () => {
    const hotwax = runRecordCard(row({ recordId: 'M1', bucket: 'file-2', detailValue: { orderId: 'M1', billToCustomer: { firstName: 'Ada', lastName: 'Lovelace' } } }), SYSTEMS, '')
    expect(hotwax.details.find((fact) => fact.label === 'Customer')?.value).toBe('Ada Lovelace')
    const app = runRecordCard(row({ recordId: '1905', bucket: 'file-2', detailValue: { name: '#771952-L', sourceName: '6d8dd531-7763-4646-8971-9b124d559e62' } }), { file1: 'Shopify', file2: 'NetSuite', singleSided: false }, '')
    expect(app.details.find((fact) => fact.label === 'Sales channel')?.value).toBe('—')
    const web = runRecordCard(row({ recordId: '1906', bucket: 'file-2', detailValue: { sourceName: 'web' } }), { file1: 'Shopify', file2: 'NetSuite', singleSided: false }, '')
    expect(web.details.find((fact) => fact.label === 'Sales channel')?.value).toBe('Web')
  })

  // Aditi 2026-12-03 ("this finding is confusing"): one key, three rows that read alike. They are one finding: the order's
  // two NetSuite records and the Shopify record they pair with, each named by its own system's id.
  it('draws the records that share a duplicated key as one finding that says where it repeats', () => {
    const systems = { file1: 'Shopify', file2: 'NetSuite', singleSided: false }
    const copies = [
      row({ rowKey: 'a', recordId: '19054402666590', bucket: 'duplicate', duplicateSide: 'FILE_2', detailValue: { tranId: 'SO1', status: 'Sales Order : Billed', tranDate: '2026-12-02' } }),
      row({ rowKey: 'b', recordId: '19054402666590', bucket: 'duplicate', duplicateSide: 'FILE_2', detailValue: { tranId: 'SO2', status: 'Sales Order : Pending Billing', tranDate: '2026-12-02' } }),
      row({ rowKey: 'c', recordId: '19054402666590', bucket: 'duplicate', duplicateSide: 'FILE_1', duplicatePaired: true, detailValue: { legacyResourceId: '19054402666590', name: '#771900-L', displayFulfillmentStatus: 'FULFILLED', totalPrice: '50.00' } }),
    ]
    const card = runDuplicateCard(copies, systems, 'Unexplained')
    expect(card.lead).toBe('Order in NetSuite 2 times')
    expect(card.basics.map((fact) => [fact.label, fact.value])).toEqual([
      ['Shopify', 'Fulfilled'], ['NetSuite', '2 records · Billed · Pending Billing'], ['Order total', '50.00'], ['Ordered', 'Dec 2'],
    ])
    expect(card.details.filter((fact) => fact.label === 'NetSuite id').map((fact) => fact.value)).toEqual(['SO1', 'SO2'])
    // One row alone (its key's other rows on another page) still names its own system, never the other one's read.
    const alone = runDuplicateCard([copies[0]!], systems, '')
    expect(alone.lead).toBe('Order in NetSuite more than once')
    expect(alone.basics[1]).toMatchObject({ label: 'NetSuite', value: 'Billed' })
  })

  // RS_100714 run 2026-12-03 (Malbon): the key's three records, as the server sends them. Each row says which record it is,
  // so the three a group counts are three rows; NetSuite's status is its words (statusWords), not its letter (status G).
  it("names each record of a duplicated key by its system and own id, and reads NetSuite's status words", () => {
    const systems = { file1: 'Shopify', file2: 'NetSuite', singleSided: false }
    const shopify = row({ rowKey: 'a', recordId: '19054402666590', bucket: 'duplicate', duplicateSide: 'FILE_1', duplicatePaired: true, detailValue: { legacyResourceId: '19054402666590', name: '#971079', returnStatus: 'RETURNED' } })
    const ns1 = row({ rowKey: 'b', recordId: '19054402666590', bucket: 'duplicate', duplicateSide: 'FILE_2', detailValue: { tranId: 'SO1545178', internalId: '11456068', orderId: '159383', status: 'G', statusWords: 'Sales Order : Billed', shopifyOrderId: '19054402666590' } })
    const ns2 = row({ rowKey: 'c', recordId: '19054402666590', bucket: 'duplicate', duplicateSide: 'FILE_2', detailValue: { tranId: 'SO1545229', internalId: '11456340', orderId: '159384', status: 'G', statusWords: 'Sales Order : Billed', shopifyOrderId: '19054402666590' } })
    expect([shopify, ns1, ns2].map((one) => duplicateRowLine(one, systems))).toEqual(['Shopify #971079', 'NetSuite SO1545178', 'NetSuite SO1545229'])
    const card = runDuplicateCard([shopify, ns1, ns2], systems, '')
    expect(card.basics[1]).toMatchObject({ label: 'NetSuite', value: '2 records · Billed' })
    expect(card.details.filter((fact) => fact.label === 'HotWax id').map((fact) => fact.value)).toEqual(['159383', '159384'])
  })
  // DAR-UI-174 (Aditi 2026-12-03: "dashes are unexeptable for information that is expected when order is created"). Shapes
  // from today's prod runs (Dolls Kill RS_100008, Gorjana RS_100205 / RS_100017), the customers made up.
  it("draws a rule difference's two systems from each system's own read, not dashes", () => {
    const card = runRecordCard(row({
      recordId: '7545724207361', bucket: 'rule', ruleLabel: 'Shopify isFulfilled required by HotWax orders isCompleted',
      sideReads: {
        file1: { name: 'DK5204068', displayFulfillmentStatus: 'UNFULFILLED', displayFinancialStatus: 'REFUNDED', createdAt: '2026-12-01T11:31:05Z',
          totalPrice: '1217.66', currencyCode: 'USD', sourceName: 'web', legacyResourceId: '7545724207361' },
        file2: { orderId: '368114', orderName: 'DK5204068', statusId: 'ORDER_COMPLETED', grandTotal: 1217.66, currencyUomId: 'USD',
          billToCustomer: { firstName: 'Ada', lastName: 'Lovelace' }, salesChannelEnumId: 'WEB_SALES_CHANNEL',
          shipGroups: [{ shipmentMethodTypeId: 'STANDARD' }, { shipmentMethodTypeId: 'STANDARD' }, { shipmentMethodTypeId: 'NEXT_DAY' }] },
      },
    }), { file1: 'Shopify', file2: 'HotWax', singleSided: false }, '')
    expect(card.basics.map((fact) => [fact.label, fact.value])).toEqual([
      ['Shopify', 'Unfulfilled · Refunded'], ['HotWax', 'Completed'], ['Order total', '1217.66 USD'], ['Ordered', 'Dec 1'],
    ])
    expect(card.details.map((fact) => [fact.label, fact.value])).toEqual([
      ['Order', 'DK5204068'], ['Customer', 'Ada Lovelace'], ['Sales channel', 'Web'], ['Ship method', 'Standard, Next day'], ['HotWax id', '368114'],
    ])
  })

  it("reads a NetSuite order's amount as its total, never a line's amount", () => {
    // A NetSuite query that asks the order's foreign total names it amount (DAR-UI-174's 12-03 sweep: Total dashes)
    const card = runRecordCard(row({ recordId: 'SO2002', bucket: 'file-1', detailValue: {
      tranId: 'SO2002', orderName: '#GOR2', statusWords: 'Sales Order : Billed', tranDate: '2026-12-02', amount: '61.50', currencyCode: 'USD',
    } }), { file1: 'HotWax', file2: 'NetSuite', singleSided: false }, '')
    expect(card.basics.find((fact) => fact.label === 'Order total')?.value).toBe('61.50 USD')
    expect(card.basics.some((fact) => fact.label === 'Line total')).toBe(false)
  })

  it("reads a NetSuite line's amount and its HotWax item's ship method", () => {
    const card = runRecordCard(row({ recordId: 'M1393001\u001F00001', bucket: 'file-1', detailValue: {
      tranId: 'SO2001', orderName: '#GOR1', statusWords: 'Sales Order : Pending Fulfillment', tranDate: '2026-12-01',
      lineAmount: '48', salesChannel: 'Web', omsItemShipmentMethodTypeId: 'SECOND_DAY',
    } }), { file1: 'HotWax', file2: 'NetSuite', singleSided: false }, '')
    expect(card.basics.find((fact) => fact.key === 'amount')).toEqual({ key: 'amount', label: 'Line total', value: '48' })
    expect(card.details.find((fact) => fact.label === 'Ship method')?.value).toBe('Second day')
  })

  it("reads a NetSuite return document's amount as its total, its order by id and its claim channel", () => {
    const card = runRecordCard(row({ recordId: 'M294496', bucket: 'file-2', detailValue: {
      tranId: 'RMA399286', returnId: 'M294496', orderId: 'M1396624', etailOrderId: '5325404078211', amount: '63.96',
      channel: 'AFTSHIP_RTN_CHANNEL', status: 'Return Authorization : Pending Receipt', tranDate: '2026-12-01',
    } }), SYSTEMS, '')
    expect(card.kind).toBe('Return')
    expect(card.basics.find((fact) => fact.key === 'amount')).toEqual({ key: 'amount', label: 'Return total', value: '63.96' })
    expect(card.details.find((fact) => fact.label === 'Order')?.value).toBe('M1396624')
    expect(card.details.find((fact) => fact.label === 'Channel')?.value).toBe('Aftship rtn')
    // Its tranDate is the return document's own day, never its order's.
    expect(card.basics.find((fact) => fact.key === 'day')).toEqual({ key: 'day', label: 'Returned', value: 'Dec 1' })
    expect(card.details.find((fact) => fact.label === 'Order date')?.value).toBe('—')
  })

  // DAR-BE-453: Shopify's read carries its shipping line's title and the app that created the order (live malbon
  // 2026-12-03); NetSuite's sales order query names its columns customerName, total, shipMethod and omsOrderName.
  it("reads a Shopify order's ship method and creating app, and a NetSuite order's queried columns, as written", () => {
    const shopify = runRecordCard(row({ recordId: '1905', bucket: 'file-2', detailValue: {
      name: '#771952-L', sourceName: '6d8dd531-7763-4646-8971-9b124d559e62', app: { name: 'Leap' },
      shippingLine: { title: 'Express Courier (Air)' }, totalPrice: '120.00', currencyCode: 'USD',
    } }), { file1: 'Shopify', file2: 'NetSuite', singleSided: false }, '')
    expect(shopify.details.find((fact) => fact.label === 'Sales channel')?.value).toBe('Leap')
    expect(shopify.details.find((fact) => fact.label === 'Ship method')?.value).toBe('Express Courier (Air)')
    const netsuite = runRecordCard(row({ recordId: 'SO1', bucket: 'file-1', detailValue: {
      tranId: 'SO1', customerName: 'Ada Lovelace', total: '88.5', shipMethod: 'Free Shipping', omsOrderName: '#971392',
      status: 'Sales Order : Pending Fulfillment', tranDate: '2026-12-02',
    } }), SYSTEMS, '')
    expect(netsuite.details.find((fact) => fact.label === 'Customer')?.value).toBe('Ada Lovelace')
    expect(netsuite.details.find((fact) => fact.label === 'Ship method')?.value).toBe('Free Shipping')
    expect(netsuite.basics.find((fact) => fact.key === 'amount')?.value).toBe('88.5')
  })

  // Aditi 2026-12-03 on RS_100714 #772051-L ("ship method is still missing"): a Leap store sale has no shipping line in
  // Shopify (null, so the record drops it). The read asks shippingLine and app together, so app present and no line is
  // Shopify's answer: no shipping, the word HotWax uses for these orders. A read from before 3.6.6 asked neither.
  it("names a Shopify order read with its app and no shipping line as No shipping, and leaves an older read's blank", () => {
    const leap = runRecordCard(row({ recordId: '19054945960030', bucket: 'file-2', detailValue: {
      name: '#772051-L', legacyResourceId: '19054945960030', app: { name: 'Leap Retail' }, totalPrice: '93.28',
    } }), { file1: 'Shopify', file2: 'NetSuite', singleSided: false }, '')
    expect(leap.details.find((fact) => fact.label === 'Ship method')?.value).toBe('No shipping')
    const older = runRecordCard(row({ recordId: '19054945960030', bucket: 'file-2', detailValue: {
      name: '#772051-L', legacyResourceId: '19054945960030', totalPrice: '93.28',
    } }), { file1: 'Shopify', file2: 'NetSuite', singleSided: false }, '')
    expect(older.details.find((fact) => fact.label === 'Ship method')?.value).toBe('—')
  })

  // Aditi 2026-12-03 ("can you show item details too? like SKU and item status"): a read's lines, as the audit card draws
  // them (DAR-BE-368): Shopify's lineItems (the read asked withLineItems), state from their quantities; HotWax's
  // orderItems, paired to Shopify's line by the externalId HotWax keeps.
  it("lists an order's lines by SKU with each system's word for each", () => {
    const shopify = runRecordCard(row({ recordId: '1905', bucket: 'file-2', detailValue: {
      name: '#772051-L', app: { name: 'Leap Retail' }, lineItems: [
        { id: 'gid://shopify/LineItem/1', sku: 'M1001-BLK-M', name: 'Tee', quantity: 2, currentQuantity: 2, unfulfilledQuantity: 0 },
        { id: 'gid://shopify/LineItem/2', sku: 'M2002-WHT', name: 'Cap', quantity: 1, currentQuantity: 1, unfulfilledQuantity: 1 },
        { id: 'gid://shopify/LineItem/3', sku: '', name: 'Gift card', quantity: 1, currentQuantity: 0, unfulfilledQuantity: 0 },
      ],
    } }), { file1: 'Shopify', file2: 'NetSuite', singleSided: false }, '')
    expect(shopify.lines).toEqual([
      { key: 'gid://shopify/LineItem/1', label: 'M1001-BLK-M', quantity: '2', statuses: [{ system: 'Shopify', status: 'Fulfilled' }] },
      { key: 'gid://shopify/LineItem/2', label: 'M2002-WHT', quantity: '1', statuses: [{ system: 'Shopify', status: 'Unfulfilled' }] },
      { key: 'gid://shopify/LineItem/3', label: 'Gift card', quantity: '1', statuses: [{ system: 'Shopify', status: 'Removed' }] },
    ])
    // Missing from Shopify (file 2): HotWax holds it.
    const hotwax = runRecordCard(row({ recordId: '159583', bucket: 'file-2', detailValue: {
      orderId: '159583', orderItems: [{ orderItemSeqId: '00101', externalId: '1', sku: 'M1001-BLK-M', quantity: 2, statusId: 'ITEM_COMPLETED' }],
    } }), { file1: 'HotWax', file2: 'Shopify', singleSided: false }, '')
    expect(hotwax.lines).toEqual([{ key: '1', label: 'M1001-BLK-M', quantity: '2', statuses: [{ system: 'HotWax', status: 'Completed' }] }])
    // A read without lines lists none.
    expect(runRecordCard(row({ recordId: '1', bucket: 'file-2', detailValue: { name: '#1' } }), SYSTEMS, '').lines).toEqual([])
  })

  // DAR-BE-454 (Aditi 2026-12-04: "if we are able to get the item type... digital goods.. automaticlly completed in HW"):
  // each line says what it is, as AuditRecordFacts.orderLines does: Shopify's isGiftCard, else requiresShipping; HotWax's
  // productTypeId in words. A line whose read gave neither says nothing.
  it('names each line\'s item type: gift card, digital or physical in Shopify, the product type in HotWax', () => {
    const shopify = runRecordCard(row({ recordId: '7551514902785', bucket: 'file-2', detailValue: {
      name: 'DK5207986', lineItems: [
        { id: 'L1', sku: 'BOOT-9', quantity: 1, currentQuantity: 1, unfulfilledQuantity: 0, requiresShipping: true, isGiftCard: false },
        { id: 'L2', sku: 'EGC-50', quantity: 1, currentQuantity: 1, unfulfilledQuantity: 1, requiresShipping: false, isGiftCard: true },
        { id: 'L3', sku: 'ONWARDINS01', quantity: 1, currentQuantity: 1, unfulfilledQuantity: 1, requiresShipping: false, isGiftCard: false },
        { id: 'L4', sku: 'OLD-READ', quantity: 1, currentQuantity: 1, unfulfilledQuantity: 1 },
      ],
    } }), { file1: 'Shopify', file2: 'HotWax', singleSided: false }, '')
    expect(shopify.lines.map((line) => [line.label, line.itemType])).toEqual([
      ['BOOT-9', 'Physical good'], ['EGC-50', 'Gift card'], ['ONWARDINS01', 'Digital good'], ['OLD-READ', undefined],
    ])
    const hotwax = runRecordCard(row({ recordId: '372290', bucket: 'file-2', detailValue: {
      orderId: '372290', orderItems: [{ orderItemSeqId: '00101', externalId: 'L3', sku: 'ONWARDINS01', productTypeId: 'DIGITAL_GOOD', quantity: 1, statusId: 'ITEM_COMPLETED' }],
    } }), { file1: 'HotWax', file2: 'Shopify', singleSided: false }, '')
    expect(hotwax.lines[0]?.itemType).toBe('Digital good')
  })
})
