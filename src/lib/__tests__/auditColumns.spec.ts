import { describe, expect, it } from 'vitest'
import type { AuditCategory, AuditFindingListItem, AuditOrderLine, AuditProgress, AuditReport, AuditStatement, AuditStatementCheck } from '../api/auditTypes'
import {
  otherLineLabel,
  otherLineWhy,
  otherOrderLines,
  HEALTH,
  categoryItems,
  causeOptions,
  findingRows,
  orderCauses,
  rowAlsoLabel,
  causeHeading,
  checkGroups,
  comparedBars,
  comparedGap,
  countFor,
  countsLine,
  defaultCategory,
  defaultSource,
  defaultStatement,
  filterCounts,
  AUDIT_FILTERS,
  keepStatement,
  findStatement,
  findingsLeft,
  isAuditFilter,
  lineLabel,
  matchesFindingFilters,
  narrowedCounts,
  orderKey,
  progressLine,
  progressSteps,
  peakLine,
  elapsedLine,
  statementFindings,
  showsUnder,
  tenantToday,
  acknowledgedDaysAgo,
  sourceItems,
  statementItems,
  topLevel,
  priorityItems,
  statementItemsByPriority,
} from '../auditColumns'

function counts(open = 0) {
  return { open, newToday: 0, fixedToday: 0 }
}

function statement(id: string, open = 0, status: AuditStatement['status'] = 'ran'): AuditStatement {
  return { id, text: `${id} text`, weight: 'firm', status, reason: null, checks: [], counts: counts(open), findings: [], findingsOmitted: 0 }
}

function category(label: string, statements: AuditStatement[], open = 0): AuditCategory {
  return { label, counts: counts(open), statements: Object.fromEntries(statements.map((s) => [s.id, s])) }
}

function report(overrides: Partial<AuditReport['health']> = {}): AuditReport {
  return {
    schema: 'darpan.audit.report/v1',
    about: '',
    report: {
      tenant: { id: 'T', name: 'T', timeZone: 'UTC' },
      audit: { id: 'month-close', name: 'Month close', period: 'month' },
      date: '2026-10-22', window: { from: '2026-10-01', thru: '2026-10-22' }, running: true,
      period: '2026-10', generatedAt: '2026-10-22T06:12:00Z',
    },
    health: {
      complete: true, summary: 'ok',
      sources: {
        NetSuite: { read: 'complete', records: 4120, readAt: null, reason: null, affects: [] },
        OMS: { read: 'complete', records: 3871, readAt: null, reason: null, affects: [] },
      },
      checks: { ran: 4, partial: 0, notRun: 0 },
      notCovered: ['R5'],
      ...overrides,
    },
    summary: { ...counts(3), oldestOpen: null, byCategory: {} },
    categories: {
      orders: category('Orders', [statement('R1', 1), statement('R2'), statement('R19')], 1),
      refunds: category('Refunds and credits', [statement('R4', 2), statement('R5', 0, 'notRun')], 2),
      exchanges: category('Exchanges and warranty', [statement('R12')]),
    },
  }
}

describe('auditColumns', () => {
  // OC80: a statement whose category is not one of the audit's is listed under "Uncategorised" (the report sends it after
  // the four, with its label), never dropped; the board takes the label from the report like any category.
  it('lists an uncategorised group after the categories, by the label the report gives it', () => {
    const r = report()
    r.categories.uncategorised = category('Uncategorised', [statement('X1', 1)], 1)
    const items = categoryItems(r)
    expect(items.at(-1)).toMatchObject({ id: 'uncategorised', label: 'Uncategorised', short: 'Uncategorised', open: 1, attention: true })
  })

  // DAR-UI-180 (Aditi 2026-12-07): a record type no statement checks is not listed; the report still sends it.
  it('leaves out a category with no statements, unless a draft adds one to it', () => {
    const r = report()
    r.categories.returns = category('Returns', [])
    expect(categoryItems(r).map((item) => item.id)).toEqual([HEALTH, 'orders', 'refunds', 'exchanges'])
    expect(categoryItems(r, null, 'open', ['returns']).map((item) => item.id)).toEqual([HEALTH, 'orders', 'refunds', 'exchanges', 'returns'])
  })

  it('lists Run health first, then each category with its counts and a one-word rail label', () => {
    const items = categoryItems(report())
    expect(items.map((item) => item.id)).toEqual([HEALTH, 'orders', 'refunds', 'exchanges'])
    expect(items[0]).toMatchObject({ label: 'Run health', sub: 'complete · 1 not covered', attention: false })
    expect(items[1]).toMatchObject({ sub: '1 open', attention: true, short: 'Orders' })
    expect(items[2]).toMatchObject({ sub: '2 open · 1 not checked', short: 'Refunds' })
    expect(items[3]).toMatchObject({ sub: 'nothing found', attention: false })
    // DAR-UI-087. A category nothing checked does not say nothing was found.
    const unchecked = report()
    unchecked.categories.exchanges = category('Exchanges and warranty', [statement('R12', 0, 'notRun')])
    expect(categoryItems(unchecked)[3]).toMatchObject({ sub: '1 not checked' })
    expect(categoryItems(report({ complete: false, notCovered: [] }))[0]).toMatchObject({ sub: 'not complete', attention: true })
  })

  it('filters a category\'s statements, and badges each by its count, run today or not (DAR-UI-149)', () => {
    const orders = report().categories.orders
    expect(statementItems(orders, 'all').map((item) => [item.id, item.badge, item.tone])).toEqual([
      ['R1', '1', 'open'], ['R2', '0', 'clean'], ['R19', '0', 'clean'],
    ])
    expect(statementItems(orders, 'open').map((item) => item.id)).toEqual(['R1'])
    expect(statementItems(report().categories.refunds, 'notChecked').map((item) => [item.id, item.badge, item.tone]))
      .toEqual([['R5', '0', 'clean']])
    // Gorjana R7 on a held morning: not run today, one finding still open.
    const held = category('Orders', [statement('R7', 1, 'notRun')], 1)
    expect(statementItems(held, 'all').map((item) => [item.id, item.badge, item.tone])).toEqual([['R7', '1', 'open']])
  })

  // DAR-BE-206. A finding is open or fixed: every column counts the open findings, and a pending pill is gone.
  it('counts open findings in every column, and offers no pending pill', () => {
    expect([countFor(counts(340)), countFor(undefined)]).toEqual([340, 0])
    expect(categoryItems(report()).map((item) => item.count)).toEqual([0, 1, 2, 0])
    expect(filterCounts(report())).toEqual({ open: 3, acknowledged: 0, notChecked: 1, all: 3 })
    expect(isAuditFilter('pending')).toBe(false)
  })

  it('counts acknowledged rows from the summary, 0 on older reports, and keeps statements that have them', () => {
    const doc = report()
    expect(filterCounts(doc).acknowledged).toBe(0)
    doc.summary.acknowledged = 4
    expect(filterCounts(doc).acknowledged).toBe(4)
    expect(AUDIT_FILTERS).toEqual(['open', 'acknowledged', 'notChecked', 'all'])
    expect(isAuditFilter('acknowledged')).toBe(true)
    const kept = statement('R1', 0)
    kept.counts.acknowledged = 2
    expect(keepStatement(kept, 'acknowledged')).toBe(true)
    expect(keepStatement(statement('R2', 3), 'acknowledged')).toBe(false)
    const category = { label: 'Orders', counts: counts(3), statements: { R1: kept, R2: statement('R2', 3) } }
    expect(statementItems(category, 'acknowledged').map((item) => [item.id, item.open, item.badge])).toEqual([['R1', 2, '2']])
  })

  // DAR-UI-144. Under all, a count is open plus acknowledged at the summary, category and statement; under acknowledged
  // only those; under open the acknowledged rows are left out.
  it('countsFollowThePill', () => {
    const withAck = { ...counts(3), acknowledged: 2 }
    expect([countFor(withAck), countFor(withAck, 'open'), countFor(withAck, 'acknowledged'), countFor(withAck, 'all'), countFor(withAck, 'notChecked')])
      .toEqual([3, 3, 2, 5, 3])
    expect([countFor(counts(3), 'all'), countFor(counts(3), 'acknowledged'), countFor(undefined, 'all')]).toEqual([3, 0, 0])
    const doc = report()
    doc.summary.acknowledged = 4
    doc.categories.orders!.counts.acknowledged = 2
    const r1 = doc.categories.orders!.statements.R1!
    r1.counts.acknowledged = 2
    expect(filterCounts(doc)).toEqual({ open: 3, acknowledged: 4, notChecked: 1, all: 7 })
    expect(categoryItems(doc, null, 'all').map((item) => item.count)).toEqual([0, 3, 2, 0])
    expect(categoryItems(doc, null, 'acknowledged').map((item) => item.count)).toEqual([0, 2, 0, 0])
    expect(categoryItems(doc, null, 'open').map((item) => item.count)).toEqual([0, 1, 2, 0])
    expect(statementItems(doc.categories.orders, 'all').find((item) => item.id === 'R1')).toMatchObject({ open: 3, badge: '3' })
    expect(statementItems(doc.categories.orders, 'open').find((item) => item.id === 'R1')).toMatchObject({ open: 1, badge: '1' })
    // A statement with only acknowledged rows still asks for more under acknowledged and all, not under open.
    const ackOnly = { ...statement('R7', 0), findingsOmitted: 60 }
    ackOnly.counts.acknowledged = 110
    expect([findingsLeft(ackOnly, 0, null), findingsLeft(ackOnly, 0, null, 'acknowledged'), findingsLeft(ackOnly, 50, null, 'all')]).toEqual([0, 110, 60])
  })

  it('opens on the category with the most open findings the filter keeps, and its first statement with findings', () => {
    const doc = report()
    expect(defaultCategory(doc, 'all')).toBe('refunds')
    expect(defaultCategory(doc, 'open')).toBe('refunds')
    // A morning with nothing open opens on the first category.
    doc.categories.refunds!.counts = counts(0)
    doc.categories.orders!.counts = counts(0)
    expect(defaultCategory(doc, 'all')).toBe('orders')
    expect(defaultStatement(doc.categories.orders, 'all')).toBe('R1')
    expect(defaultStatement(doc.categories.exchanges, 'all')).toBe('R12')
    expect(defaultStatement(doc.categories.exchanges, 'open')).toBe('')
  })

  it('lists each system read, the checks, and the uncovered statements under Run health', () => {
    expect(sourceItems(report()).map((item) => [item.key, item.label, item.sub])).toEqual([
      ['NetSuite', 'NetSuite', '4,120 records'],
      ['OMS', 'HotWax', '3,871 records'],
      ['checks', 'Checks', '4 ran'],
      ['notCovered', 'Not covered', 'R5'],
    ])
    expect(defaultSource(report())).toBe('checks')
    const partial = report({ sources: { NetSuite: { read: 'partial', records: 9, readAt: null, reason: 'page failed', affects: ['R1'] } } })
    expect(defaultSource(partial)).toBe('NetSuite')
  })

  // DAR-UI-085 (Aditi: "some sort of indicator on the run health.. to ensure the user can see that it is running").
  describe('a play in progress', () => {
    const progress: AuditProgress = {
      checks: 7,
      activeChecks: 3,
      active: [
        { run: 'Completed - HotWax vs NetSuite', checks: ['completed-not-billed'], state: 'running', attempt: 1,
          stage: 'EXTRACT_FILE2', progressPercent: 40, elapsedMs: 4 * 60000, health: 'healthy' },
        { run: 'Warranty claims - credit memos', checks: ['warranty-claims-without-a-credit-memo', 'warranty-memos-not-at-the-claimed-amount'],
          state: 'queued', attempt: 1 },
      ],
    }

    it('says on Run health that checks are running and how many, and marks it live', () => {
      const health = categoryItems(report({ complete: false, notCovered: [] }), progress)[0]
      expect(health).toMatchObject({ sub: 'running · 3 of 7 checks', running: true, attention: false })
      expect(categoryItems(report(), { checks: 7, activeChecks: 0, active: [] })[0]).toMatchObject({ running: false })
      expect(categoryItems(report())[0]).toMatchObject({ running: false })
    })

    it('a stuck run on Run health is attention, not just running', () => {
      const stuck = { ...progress, active: [{ ...progress.active[0]!, health: 'stuck' as const }] }
      expect(categoryItems(report(), stuck)[0]).toMatchObject({ running: true, attention: true })
    })

    it('lists Running now first under Run health and opens on it', () => {
      const items = sourceItems(report(), progress)
      expect(items[0]).toMatchObject({ key: 'running', label: 'Running now', sub: '1 running · 1 queued', tag: '3', attention: false })
      expect(items.find((item) => item.key === 'checks')?.sub).toBe('4 ran · 3 running')
      expect(defaultSource(report(), progress)).toBe('running')
      expect(sourceItems(report()).map((item) => item.key)).not.toContain('running')
    })

    it('says where each run is in words: stage, progress, time against its usual, or why it waits', () => {
      expect(progressLine({ ...progress.active[0]!, usualDurationMs: 10 * 60000 })).toBe('Extracting source 2 · 40% · 4m, usually 10m')
      expect(progressLine({ ...progress.active[0]!, stage: null, progressPercent: null, elapsedMs: 30000 })).toBe('Starting · <1m')
      expect(progressLine(progress.active[1]!)).toBe('Queued')
      expect(progressLine({ ...progress.active[1]!, attempt: 2 })).toBe('Queued · retry, attempt 2')
      expect(progressLine({ ...progress.active[0]!, elapsedMs: 125 * 60000 })).toBe('Extracting source 2 · 40% · 2h 5m')
    })

    // DAR-UI-096: a run's steps (DAR-BE-173 get#AuditProgress), each its own row, in run order.
    it('turns a run\'s steps into rows: reads named by system with live counts, the rest by stage', () => {
      const run = { ...progress.active[0]!, steps: [
        { stage: 'EXTRACT_FILE1', status: 'done', system: 'HotWax', records: 12400, startedDate: '2026-11-01T06:00:00Z', completedDate: '2026-11-01T06:02:05Z' },
        { stage: 'EXTRACT_FILE2', status: 'running', system: 'NetSuite', records: 3100, startedDate: '2026-11-01T06:00:00Z' },
        { stage: 'RECHECK', status: 'running', records: null, startedDate: '2026-11-01T06:02:05Z' },
        { stage: 'COMPARE', status: 'failed', records: 0, startedDate: '2026-11-01T06:03:00Z' },
      ] }
      expect(progressSteps(run).map((r) => [r.label, r.status, r.detail])).toEqual([
        ['Read HotWax', 'done', '12,400 · 2m 05s'],
        ['Reading NetSuite', 'running', '3,100'],
        ['Re-checking older findings', 'running', ''],
        ['Comparing records', 'failed', 'Failed'],
      ])
      // Both reads at once, as they run in parallel.
      const both = { ...run, steps: [{ stage: 'EXTRACT_FILE1', status: 'running', system: 'HotWax', records: 10 },
        { stage: 'EXTRACT_FILE2', status: 'running', system: 'NetSuite', records: 20 }] }
      expect(progressSteps(both).map((r) => r.label)).toEqual(['Reading HotWax', 'Reading NetSuite'])
      // A read without a system says what the stage says; no steps is today's single line.
      expect(progressSteps({ ...run, steps: [{ stage: 'EXTRACT_FILE1', status: 'running', records: 5 }] })[0]!.label).toBe('Extracting source 1')
      expect(progressSteps({ ...run, steps: null })).toEqual([])
      expect(progressSteps({ ...run, steps: [] })).toEqual([])
    })

    it('says how long a run has been going, with its usual only when one is known', () => {
      expect(elapsedLine({ ...progress.active[0]!, usualDurationMs: 10 * 60000 })).toBe('4m, usually 10m')
      expect(elapsedLine({ ...progress.active[0]!, usualDurationMs: null })).toBe('4m')
      expect(elapsedLine({ ...progress.active[0]!, elapsedMs: null })).toBe('')
    })

    // DAR-BE-350 (Aditi: "It says running, but after a long time. I want to make sure it is making progress").
    it('shows a running read is moving: count against its last run, when it last moved, its rate', () => {
      const at = (s: number) => Date.parse('2026-11-24T10:00:00Z') + s * 1000
      const step = { stage: 'EXTRACT_FILE1', status: 'running', system: 'NetSuite', records: 171000 as number | null,
        expectedRecords: 169014 as number | null, startedDate: at(-60 * 61), movedDate: at(-4) }
      const reading = { ...progress.active[0]!, steps: [step] }
      expect(progressSteps(reading, at(0))[0]!.detail).toBe('171,000 · last run 169,014 · moved 4s ago · 2,806/min')
      const under = { ...reading, steps: [{ ...step, records: 120000 }] }
      expect(progressSteps(under, at(0))[0]!.detail).toBe('120,000 of ~169,014 · moved 4s ago · 1,969/min')
      // No history, first minute: count and movement only. No asOf (older backend): today's wording plus the estimate.
      const fresh = { ...reading, steps: [{ ...step, records: 900, expectedRecords: null, startedDate: at(-30) }] }
      expect(progressSteps(fresh, at(0))[0]!.detail).toBe('900 · moved 4s ago')
      expect(progressSteps(reading)[0]!.detail).toBe('171,000 · last run 169,014')
      // A read that has not heartbeated (Shopify bulk, or waiting its turn): nothing to prove yet, so nothing claimed.
      expect(progressSteps({ ...reading, steps: [{ ...step, records: null, movedDate: null }] }, at(0))[0]!.detail).toBe('')
      // Minutes once past a minute.
      expect(progressSteps({ ...reading, steps: [{ ...step, movedDate: at(-125) }] }, at(0))[0]!.detail).toContain('moved 2m ago')
      // A finished read keeps today's wording.
      const done = { ...reading, steps: [{ ...step, status: 'done', completedDate: at(0) }] }
      expect(progressSteps(done, at(0))[0]!.detail).toBe(progressSteps(done)[0]!.detail)
      expect(progressSteps(done, at(0))[0]!.detail).not.toContain('moved')
    })

    it('names the peak period\'s read limits that apply, and nothing outside one', () => {
      const run = progress.active[0]!
      expect(peakLine({ ...run, limits: { hotwaxSharePct: 50, netsuiteSerial: true } })).toBe('Peak period: HotWax at 50%, NetSuite one read at a time')
      expect(peakLine({ ...run, limits: { hotwaxSharePct: null, netsuiteSerial: true } })).toBe('Peak period: NetSuite one read at a time')
      expect(peakLine({ ...run, limits: { hotwaxSharePct: 50, netsuiteSerial: false } })).toBe('Peak period: HotWax at 50%')
      expect(peakLine({ ...run, limits: null })).toBe('')
      expect(peakLine(run)).toBe('')
    })
  })

  it('finds a statement in any category', () => {
    expect(findStatement(report(), 'R4')?.categoryId).toBe('refunds')
    expect(findStatement(report(), 'R99')).toBeNull()
  })

  it('draws a check\'s compared counts as shares of the largest and says the gap', () => {
    const check = { id: 'c', label: 'c', status: 'ran' as const, reason: null, matchedBy: null, compared: { OMS: 412, NetSuite: 409 } }
    expect(comparedBars(check)).toEqual([
      { key: 'OMS', system: 'HotWax', count: '412', share: '100%' },
      { key: 'NetSuite', system: 'NetSuite', count: '409', share: '99%' },
    ])
    expect(comparedGap(check)).toBe('3 records not matched')
    expect(comparedGap({ ...check, compared: { NetSuite: 2210 } })).toBe('')
    expect(comparedGap({ ...check, compared: { OMS: 9, NetSuite: 9 } })).toBe('every record matched')
  })

  // DAR-UI-070. The report lists 50 a statement; "N more" pages through the rest.
  it('lists a statement\'s findings past the report\'s 50, without the fixed or a repeat', () => {
    const summary = (id: string, state: 'open' | 'fixed' = 'open') =>
      ({ id, headline: id, state, firstFound: '2026-10-01', ageDays: 1, records: {}, difference: null, next: '' })
    const doc = { ...statement('R1', 4), findings: [summary('F-1'), summary('F-2', 'fixed'), summary('F-3')], findingsOmitted: 2 }
    expect(statementFindings(doc, [])).toEqual([summary('F-1'), summary('F-3')])
    expect(statementFindings(doc, [summary('F-1'), summary('F-4'), summary('F-5')]).map((item) => item.id)).toEqual(['F-1', 'F-3', 'F-4', 'F-5'])
    expect(statementFindings(null, [])).toEqual([])
  })

  // DAR-UI-144. The report lists every open row, acknowledged ones too: the pill picks which show.
  it('listsTheRowsThePillKeeps', () => {
    const ack = (reminded: boolean) => ({ note: 'n', by: { id: 'u', label: null }, at: '2026-10-20T09:00:00', remindOn: null, reminded })
    const row = (id: string, acknowledgement: ReturnType<typeof ack> | null = null, state: 'open' | 'fixed' = 'open') =>
      ({ id, headline: id, state, firstFound: '2026-10-01', ageDays: 1, records: {}, difference: null, next: '', acknowledgement })
    const doc = { ...statement('R1', 2), findings: [row('F-1'), row('F-2', ack(false)), row('F-3', ack(true)), row('F-4', ack(false), 'fixed')] }
    const more = [row('F-5', ack(false)), row('F-6')]
    expect(statementFindings(doc, more, 'open').map((item) => item.id)).toEqual(['F-1', 'F-3', 'F-6'])
    expect(statementFindings(doc, more, 'acknowledged').map((item) => item.id)).toEqual(['F-2', 'F-5'])
    expect(statementFindings(doc, more, 'all').map((item) => item.id)).toEqual(['F-1', 'F-2', 'F-3', 'F-5', 'F-6'])
    expect([showsUnder(row('F-3', ack(true)), 'acknowledged'), showsUnder(row('F-4', ack(false), 'fixed'), 'all')]).toEqual([false, false])
  })

  // DAR-UI-144 (T10-M1). Days since an acknowledgement count to the tenant's today, not the report's morning or UTC.
  it('countsAcknowledgedDaysToTheTenantsToday', () => {
    // 03:00 UTC on the 25th is still the 24th in Los Angeles.
    const now = new Date('2026-11-25T03:00:00Z')
    expect(tenantToday('America/Los_Angeles', now)).toBe('2026-11-24')
    expect(tenantToday('UTC', now)).toBe('2026-11-25')
    expect(acknowledgedDaysAgo('2026-11-20T18:30:00', 'America/Los_Angeles', now)).toBe(4)
    expect(acknowledgedDaysAgo('2026-11-20T18:30:00', 'UTC', now)).toBe(5)
    expect(acknowledgedDaysAgo('2026-11-26T08:00:00', 'UTC', now)).toBe(0)
    expect(tenantToday('Not/AZone', now)).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('says how many findings are left to show, and none once the last page is in', () => {
    const doc = { ...statement('R1', 400), findingsOmitted: 350 }
    expect(findingsLeft(doc, 50, null)).toBe(350)
    expect(findingsLeft(doc, 150, true)).toBe(250)
    expect(findingsLeft(doc, 400, false)).toBe(0)
    expect(findingsLeft(doc, 380, false)).toBe(0)
    expect(findingsLeft({ ...doc, findingsOmitted: 0 }, 50, null)).toBe(0)
    expect(findingsLeft(null, 0, null)).toBe(0)
  })

  // DAR-UI-072. Findings of one order sit together under it; an order with one finding needs no heading.
  it('keys a finding by its order: HotWax first, then Shopify, then NetSuite', () => {
    const item = (records: Record<string, Record<string, { id: string }[]>>) =>
      ({ id: 'F', headline: '', state: 'open' as const, firstFound: '', ageDays: 0, difference: null, next: '',
        records: Object.fromEntries(Object.entries(records).map(([system, byType]) => [system,
          Object.fromEntries(Object.entries(byType).map(([type, list]) => [type, list.map((r) => ({ ...r, internalId: null, status: null }))]))])) })
    expect(orderKey(item({ OMS: { orderItem: [{ id: 'M1168149/02' }] }, NetSuite: { salesOrderLine: [{ id: 'SO7' }] } }))).toBe('M1168149')
    expect(orderKey(item({ OMS: { order: [{ id: 'M1168007' }] } }))).toBe('M1168007')
    expect(orderKey(item({ NetSuite: { invoice: [{ id: 'INV1' }] }, Shopify: { order: [{ id: '1895' }] } }))).toBe('1895')
    expect(orderKey(item({ NetSuite: { salesOrder: [{ id: 'SO9' }] } }))).toBe('SO9')
    expect(orderKey(item({ NetSuite: { creditMemo: [{ id: 'CM1' }] } }))).toBe('')
  })

  // DAR-UI-073. The toolbar's search, cause and age narrow the whole board.
  it('narrows findings by a search over ids, a cause and an age, and counts what is left per category and statement', () => {
    const item = (id: string, over: Partial<AuditFindingListItem>): AuditFindingListItem => ({
      id, headline: `Item ${id} is completed in HotWax and not billed in NetSuite`, state: 'open', firstFound: '', ageDays: 2,
      difference: null, next: '', audit: 'month-close', period: '2026-10', statement: 'R1', category: 'orders', cause: null,
      records: { OMS: { orderItem: [{ id: 'M1168149/01', internalId: null, status: null }] },
        NetSuite: { salesOrderLine: [{ id: 'SO7330652', internalId: '81049165', status: null }] } }, ...over })
    const a = item('F-1', { cause: 'Backordered in NetSuite', ageDays: 9 })
    const b = item('F-2', { records: {}, statement: 'R3', ageDays: 1 })
    const none = { q: '', cause: '', age: 0 }
    expect(matchesFindingFilters(a, none)).toBe(true)
    expect(['m1168149', 'SO7330652', '81049165', 'f-1', 'billed'].map((q) => matchesFindingFilters(a, { ...none, q }))).toEqual([true, true, true, true, true])
    expect(matchesFindingFilters(b, { ...none, q: 'M1168149' })).toBe(false)
    expect([a, b].filter((x) => matchesFindingFilters(x, { ...none, cause: 'Backordered in NetSuite' })).map((x) => x.id)).toEqual(['F-1'])
    expect([a, b].filter((x) => matchesFindingFilters(x, { ...none, age: 7 })).map((x) => x.id)).toEqual(['F-1'])
    expect(causeOptions([a, b, item('F-3', { cause: 'Another line backordered' }), item('F-4', { cause: 'Backordered in NetSuite' })]))
      .toEqual(['Another line backordered', 'Backordered in NetSuite'])
    const counted = narrowedCounts([a, b, item('F-5', { category: 'returns', statement: 'R8' })])
    expect([counted.byCategory.get('orders'), counted.byCategory.get('returns'), counted.byStatement.get('R1'), counted.byStatement.get('R3')]).toEqual([2, 1, 1, 1])
  })

  // DAR-UI-075. An order is one finding; its lines are named by their place in it, and the filters see every line.
  it('names an order\'s line by its place in the order, and filters an order by any of its lines', () => {
    const line = (id: string, item: string, cause: string | null, held = false) => ({
      id, headline: `Item ${item} is completed in HotWax and not billed in NetSuite`, state: 'open' as const, firstFound: '',
      ageDays: 2, difference: null, next: '', cause, held,
      records: { OMS: { orderItem: [{ id: item, internalId: null, status: 'Completed' }] } } })
    const lines = [line('F-1', 'M1168785/01', 'Backordered in NetSuite'),
      line('F-2', 'M1168785/02', 'Shipped, not billed: another line of its order is backordered in NetSuite', true)]
    expect(lines.map((l) => lineLabel('M1168785', l))).toEqual(['Line 1', 'Line 2'])
    // DAR-BE-372 rule 5: never the finding id. A line with no HotWax item reads the item its headline names (Gorjana R10
    // F-126830, keyed by NetSuite sales order SO7389324), else "Line".
    expect(lineLabel('M1168785', { ...lines[0]!, records: {} })).not.toBe('F-1')
    expect(lineLabel('SO7389324', { ...lines[0]!, id: 'F-126830', records: {},
      headline: 'Line M1230020/01 is open in NetSuite and not at the warehouse in HotWax' })).toBe('M1230020/01')
    expect(lineLabel('M1230020', { ...lines[0]!, id: 'F-126830', records: {}, headline: 'Line M1230020/01 is open in NetSuite' })).toBe('Line 1')
    expect(lineLabel('M1168785', { ...lines[0]!, id: 'F-9', records: {}, headline: 'Parked in HotWax' })).toBe('Line')
    // DAR-UI-081 (Aditi: "show SKU instead of line 1, line 2").
    expect(lineLabel('M1168785', { ...lines[0]!, records: { OMS: { orderItem: [{ id: 'M1168785/01', internalId: null, status: null, sku: '263-203-186-G' }] } } }))
      .toBe('263-203-186-G')
    // The same SKU on two lines of one order: each is named by its line too.
    const twins = lines.map((l, i) => ({ ...l, records: { OMS: { orderItem: [{ id: `M1168785/0${i + 1}`, internalId: null, status: null, sku: '259-118-G' }] } } }))
    expect(twins.map((l) => lineLabel('M1168785', l, twins))).toEqual(['259-118-G · line 1', '259-118-G · line 2'])
    const order: AuditFindingListItem = { id: 'M1168785', kind: 'order', order: 'M1168785', headline: 'Order M1168785: line 1 backordered in NetSuite, holding 1 more line',
      state: 'open', firstFound: '', ageDays: 2, difference: null, next: '', records: {}, statement: 'R1', category: 'orders',
      cause: 'Backordered in NetSuite', stuck: ['F-1'], lines }
    const none = { q: '', cause: '', age: 0 }
    expect(matchesFindingFilters(order, { ...none, q: 'M1168785/02' })).toBe(true)
    // DAR-UI-098 / DAR-OPS-029 F20: a held line's cause is not its order's while the line holding it is listed.
    expect(matchesFindingFilters(order, { ...none, cause: 'Backordered in NetSuite' })).toBe(true)
    expect(matchesFindingFilters(order, { ...none, cause: 'Shipped, not billed: another line of its order is backordered in NetSuite' })).toBe(false)
    expect(causeOptions([order])).toEqual(['Backordered in NetSuite'])
  })

  it('reads counts and filters in words', () => {
    expect(countsLine(counts(0))).toBe('nothing found')
    expect(countsLine(counts(2))).toBe('2 open')
    expect(isAuditFilter('open')).toBe(true)
    expect(isAuditFilter('everything')).toBe(false)
  })

  // DAR-BE-125 (Aditi: "the findings subheadings are not organized properly"). A cause is said once (findingRows): its findings
  // sit together under it, causes in the order their first finding came, findings in their own order within a cause.
  it('keeps each cause\'s findings together under one heading', () => {
    const f = (id: string, rest: string, kind?: 'order') => ({ id, headline: `Return ${id}: ${rest}`, kind }) as AuditFindingListItem
    const items = [f('a', 'Waits'), f('b', 'No order'), f('c', 'Backordered'), f('d', 'No order'), f('e', 'Backordered'), f('o', 'Held', 'order')]
    expect(findingRows(items).map((row) => row.item.id)).toEqual(['a', 'b', 'd', 'c', 'e', 'o'])
  })

  // DAR-UI-098 (Aditi: "order findings in a few named categories"). gorjana R1 2026-11-01: 14 orders read only "Order M…: N
  // lines" with no cause of their own, while every line had one. An order's causes are its lines' own causes (a line held by
  // another's cause adds none); an order whose lines name none keeps its own cause, so there is never a no-cause bucket.
  // 2026-11-04 (Aditi, prod R1: "the numbers dont add up here", FINDINGS 79 against headings 54 + 50 + 1; "the 3 of 4 is also
  // confusing"): an order sits under ONE heading — its stuck line's cause, else the cause on most of its lines, a tie to the
  // first line — so the headings sum to the findings; its row names only its other causes.
  it('puts an order under one heading, its stuck line\'s cause else its most lines\', and names its other causes on its row', () => {
    const line = (id: string, cause: string | null, held = false) => ({ id, headline: '', state: 'open', firstFound: '', ageDays: 0,
      difference: null, next: '', records: {}, cause, held }) as NonNullable<AuditFindingListItem['lines']>[number]
    const order = (id: string, lines: ReturnType<typeof line>[], cause: string | null = null, stuck: string[] = [],
      headline = `Order ${id}: ${lines.length} lines`) =>
      ({ id, kind: 'order', order: id, headline, state: 'open', firstFound: '', ageDays: 0, difference: null, next: '', records: {},
        statement: 'R1', category: 'orders', cause, stuck, lines }) as AuditFindingListItem
    const shipped = 'Shipped, not billed'
    const mixed = order('M1211771', [line('F-1', shipped), line('F-2', shipped), line('F-3', 'Backordered'), line('F-4', shipped)])
    const stuckFirst = order('M1211800', [line('F-a', shipped), line('F-b', shipped), line('F-c', 'Backordered')], null, ['F-c'])
    const tie = order('M1211900', [line('F-d', 'Backordered'), line('F-e', shipped)])
    const held = order('M1168785', [line('F-5', 'Backordered'), line('F-6', 'Shipped, not billed: another line is backordered', true)], 'Backordered')
    const bare = order('M77', [line('F-7', null)], null, [], 'Order M77: line 1 is completed in HotWax and not billed in NetSuite')
    const ret = { id: 'F-9', headline: 'Return M9: No RMA', cause: null } as AuditFindingListItem
    expect(orderCauses(mixed)).toEqual([{ cause: shipped, lines: 3 }, { cause: 'Backordered', lines: 1 }])
    expect(orderCauses(stuckFirst)).toEqual([{ cause: 'Backordered', lines: 1 }, { cause: shipped, lines: 2 }])
    expect(orderCauses(tie)).toEqual([{ cause: 'Backordered', lines: 1 }, { cause: shipped, lines: 1 }])
    expect(orderCauses(held)).toEqual([{ cause: 'Backordered', lines: 1 }])
    expect(orderCauses(bare)).toEqual([{ cause: 'line 1 is completed in HotWax and not billed in NetSuite', lines: 1 }])
    const items = [mixed, ret, held, stuckFirst, tie, bare]
    const rows = findingRows(items)
    expect(rows.map((r) => `${r.cause} · ${r.item.id}`)).toEqual([`${shipped} · M1211771`, 'No RMA · F-9', 'Backordered · M1168785',
      'Backordered · M1211800', 'Backordered · M1211900', 'line 1 is completed in HotWax and not billed in NetSuite · M77'])
    // Every finding once, so the headings sum to the findings column's count.
    expect(rows.map((r) => r.item.id)).toEqual(['M1211771', 'F-9', 'M1168785', 'M1211800', 'M1211900', 'M77'])
    expect(rows.map(rowAlsoLabel)).toEqual(['Also Backordered · 1 line', '', '', `Also ${shipped} · 2 lines`, `Also ${shipped} · 1 line`, ''])
    // The toolbar's cause filter heads an order by the cause picked, so it never shows under another heading.
    expect(findingRows([mixed, stuckFirst], 'Backordered').map((r) => `${r.cause} · ${r.item.id} · ${rowAlsoLabel(r)}`))
      .toEqual([`Backordered · M1211771 · Also ${shipped} · 3 lines`, `Backordered · M1211800 · Also ${shipped} · 2 lines`])
  })

  // DAR-OPS-029 U05a F20. A held line's cause ("another line is backordered") is not a cause of its order while the line
  // holding it is listed, so the cause picker never offers it and picking it never lists the order under another heading.
  // When no line holding it is listed (every cause-bearing line is held), the held cause is the only one the order has: the
  // backend heads the order by it too (AuditReportAssembler.unitFinding), and the board does, so the picker offers it.
  it('filters and offers an order\'s causes as its headings name them, never a held line\'s beside its holder', () => {
    const line = (id: string, cause: string | null, held = false) => ({ id, headline: '', state: 'open', firstFound: '', ageDays: 0,
      difference: null, next: '', records: {}, cause, held }) as NonNullable<AuditFindingListItem['lines']>[number]
    const order = (id: string, lines: ReturnType<typeof line>[], cause: string | null) =>
      ({ id, kind: 'order', order: id, headline: `Order ${id}: ${lines.length} lines`, state: 'open', firstFound: '', ageDays: 0,
        difference: null, next: '', records: {}, statement: 'R1', category: 'orders', cause, stuck: [], lines }) as AuditFindingListItem
    const waits = 'Shipped, not billed: another line is backordered'
    const holder = order('M1', [line('F-1', 'Backordered'), line('F-2', waits, true)], 'Backordered')
    const orphan = order('M2', [line('F-3', waits, true), line('F-4', waits, true)], waits)
    const none = { q: '', cause: '', age: 0 }
    expect(causeOptions([holder])).toEqual(['Backordered'])
    expect(matchesFindingFilters(holder, { ...none, cause: waits })).toBe(false)
    expect(matchesFindingFilters(holder, { ...none, cause: 'Backordered' })).toBe(true)
    expect(orderCauses(orphan)).toEqual([{ cause: waits, lines: 2 }])
    expect(causeOptions([holder, orphan])).toEqual(['Backordered', waits])
    // Whatever the picker offers, every order it keeps sits under that heading.
    for (const cause of causeOptions([holder, orphan])) {
      const kept = [holder, orphan].filter((item) => matchesFindingFilters(item, { ...none, cause }))
      expect(findingRows(kept, cause).map((row) => row.cause)).toEqual(kept.map(() => cause))
    }
  })

  // A finding written before its cause was renamed heads by the cause's new words, beside one written after.
  it('heads a finding by its cause as the catalog names it now', () => {
    const old = { id: 'a', headline: 'Return a: Its order is backordered in NetSuite', cause: 'Order backordered' } as AuditFindingListItem
    const fresh = { id: 'b', headline: 'Return b: Order backordered', cause: 'Order backordered' } as AuditFindingListItem
    const bare = { id: 'c', headline: 'Return c: No RMA', cause: null } as AuditFindingListItem
    expect([old, fresh, bare].map(causeHeading)).toEqual(['Order backordered', 'Order backordered', 'No RMA'])
    expect(findingRows([old, bare, fresh]).map((row) => row.item.id)).toEqual(['a', 'b', 'c'])
  })

  // DAR-UI-087 (Aditi: "i dont like how this looks"): Run health › Checks lists every check under its category, a
  // statement's per-store checks as one row naming the stores, the ones that did not run first.
  it('groups the checks by category, folds a statement\'s per-store checks into one row, and puts not run first', () => {
    const check = (id: string, status: AuditStatementCheck['status'] = 'notRun', label = `${id} label`): AuditStatementCheck =>
      ({ id, label, status, reason: null, matchedBy: null, compared: null })
    const withChecks = (id: string, checks: AuditStatementCheck[]) => ({ ...statement(id), checks })
    const doc = report()
    doc.categories = {
      orders: category('Orders', [
        withChecks('R1', [check('completed-not-billed', 'ran'), check('completed-not-shipped')]),
        withChecks('R2', [
          check('shopify-orders-not-in-hotwax-usa', 'ran', 'Rails US Shopify orders HotWax does not have'),
          check('shopify-orders-not-in-hotwax-eu', 'notRun', 'Rails EU Shopify orders HotWax does not have'),
          check('shopify-orders-not-in-hotwax-uk', 'partial', 'Rails UK Shopify orders HotWax does not have'),
        ]),
        // The same check under a second statement is listed once.
        withChecks('R3', [check('completed-not-billed', 'ran')]),
      ]),
      // No labels to compare: the family falls back to its id stem and suffixes.
      returns: category('Returns', [withChecks('R6', [check('refunded-returns-without-credit-memo-usa', 'ran', ''), check('refunded-returns-without-credit-memo-uk', 'ran', '')])]),
      exchanges: category('Exchanges and warranty', [statement('R12')]),
    }
    const groups = checkGroups(doc)
    expect(groups.map((group) => group.label)).toEqual(['Orders', 'Returns'])
    const [orders, returns] = groups
    // Two checks in one statement that only share a prefix are not a family: a family is one statement's stores.
    expect(orders!.rows.map((row) => [row.id, row.variants, row.status, row.ran, row.checks.length])).toEqual([
      ['completed-not-shipped', [], 'notRun', 0, 1],
      ['shopify-orders-not-in-hotwax', ['US', 'EU', 'UK'], 'notRun', 1, 3],
      ['completed-not-billed', [], 'ran', 1, 1],
    ])
    expect(orders!.rows[0]).toMatchObject({ label: 'completed-not-shipped label', category: 'orders', statement: 'R1' })
    // A family reads as the words its members' labels share, and each store as its labels name it.
    expect(orders!.rows[1]).toMatchObject({ label: 'Rails Shopify orders HotWax does not have', statement: 'R2' })
    expect(returns!.rows.map((row) => [row.id, row.label, row.variants, row.status])).toEqual([
      ['refunded-returns-without-credit-memo', '', ['usa', 'uk'], 'ran'],
    ])
  })
})

// DAR-UI-099. An order's lines with no finding of their own: an item the check set aside, a line only NetSuite has.
describe('order lines with no finding', () => {
  const lines: AuditOrderLine[] = [
    { line: '1', item: 'M9/01', sku: '203-104-G', status: 'Completed', finding: 'F-1' },
    { line: '2', item: 'M9/02', sku: '212-120-G', status: 'Approved', quantity: 2, setAside: true },
    { line: '3', item: 'M9/03', sku: '212-120-G', status: 'Cancelled' },
    { line: '4', item: 'M9/04', status: 'Completed' },
    { system: 'NetSuite', item: 'Store Credit - Redemption', itemType: 'Payment', amount: { amount: '-89.30', currency: null } },
  ]
  it('keeps only the lines with no finding, in order', () => {
    expect(otherOrderLines({ orderLines: lines }).map((l) => l.item)).toEqual(['M9/02', 'M9/03', 'M9/04', 'Store Credit - Redemption'])
    expect(otherOrderLines(null)).toEqual([])
  })
  it('names a line by its SKU, its number when another line shares it, else its number; a NetSuite line by its item', () => {
    const others = otherOrderLines({ orderLines: lines })
    expect(others.map((l) => otherLineLabel('M9', l, others))).toEqual(['212-120-G · line 2', '212-120-G · line 3', 'Line 4', 'Store Credit - Redemption'])
  })
  it('says its status and units, or the system, type and amount', () => {
    expect(otherLineWhy(lines[1]!)).toBe('Approved · 2 units')
    expect(otherLineWhy(lines[2]!)).toBe('Cancelled')
    expect(otherLineWhy(lines[4]!)).toBe('NetSuite · Payment · -89.30')
  })
})

describe('audit priorities (DAR-UI-140)', () => {
  const by = (P0 = 0, P1 = 0, P2 = 0, KNOWN = 0) => ({ P0, P1, P2, KNOWN })
  const withPriority = (): AuditReport => {
    const r = report()
    r.summary = { ...r.summary, byPriority: by(10, 2, 7, 4) }
    r.categories.orders!.counts = { ...counts(12), byPriority: by(10, 2, 0, 0) }
    r.categories.refunds!.counts = { ...counts(9), byPriority: by(0, 0, 5, 4) }
    const r5 = r.categories.refunds!.statements.R5!
    r5.status = 'ran'
    r5.counts = { ...counts(9), byPriority: by(0, 0, 5, 4) }
    const r4 = r.categories.refunds!.statements.R4!
    r4.counts = { ...counts(0), byPriority: by(0, 0, 0, 0) }
    r.categories.orders!.statements.R1!.counts = { ...counts(7), byPriority: by(7, 0, 0, 0) }
    r.categories.orders!.statements.R2!.counts = { ...counts(5), byPriority: by(3, 2, 0, 0) }
    return r
  }

  it('categorySubSaysTheMostUrgentLevel', () => {
    const items = categoryItems(withPriority())
    expect(items.find((i) => i.id === 'orders')!.sub).toBe('10 at P0')
    expect(items.find((i) => i.id === 'refunds')!.sub).toBe('5 at P2')
    // A statement nothing checked is still said beside the level.
    const unchecked = withPriority()
    unchecked.categories.orders!.statements.R19!.status = 'notRun'
    expect(categoryItems(unchecked).find((i) => i.id === 'orders')!.sub).toBe('10 at P0 · 1 not checked')
    // No byPriority: today's text.
    expect(categoryItems(report()).find((i) => i.id === 'orders')!.sub).toBe('1 open')
    expect(topLevel(undefined)).toBeNull()
    expect(topLevel({ ...counts(1), byPriority: by(0, 0, 0, 3) })).toEqual({ level: 'KNOWN', count: 3 })
  })

  it('priorityRailCountsEachLevel', () => {
    const items = priorityItems(withPriority())
    expect(items.map((i) => i.id)).toEqual([HEALTH, 'P0', 'P1', 'P2', 'KNOWN'])
    expect(items.slice(1).map((i) => [i.label, i.sub, i.count, i.attention])).toEqual([
      ['P0', 'today', 10, true], ['P1', 'this week', 2, true], ['P2', 'later', 7, false], ['Known', 'owned', 4, false]])
    expect(items[4]!.open).toBe(4)
    const old = priorityItems(report())
    expect(old.slice(1).map((i) => [i.count, i.attention])).toEqual([[0, false], [0, false], [0, false], [0, false]])
  })

  it('statementUnderTwoLevels', () => {
    const r = withPriority()
    const p2 = statementItemsByPriority(r, 'P2', 'open')
    const known = statementItemsByPriority(r, 'KNOWN', 'open')
    expect(p2.map((s) => [s.id, s.open, s.badge])).toEqual([['R5', 5, '5']])
    expect(known.map((s) => [s.id, s.open])).toEqual([['R5', 4]])
    const p0 = statementItemsByPriority(r, 'P0', 'open')
    expect(p0.map((s) => [s.id, s.open])).toEqual([['R1', 7], ['R2', 3]])
    // 'all' lists what is at the level too: no statement at 0 (controller ruling, Task 3 review).
    expect(statementItemsByPriority(r, 'P1', 'all').map((s) => s.id)).toEqual(statementItemsByPriority(r, 'P1', 'open').map((s) => s.id))
    expect(statementItemsByPriority(r, 'P1', 'all').map((s) => [s.id, s.open])).toEqual([['R2', 2]])
    expect(statementItemsByPriority(r, 'P0', 'all').map((s) => s.id)).toEqual(['R1', 'R2'])
    expect(statementItemsByPriority(report(), 'P0', 'open')).toEqual([])
  })

  const unit = (id: string, priority?: AuditFindingListItem['priority'], cause: string | null = 'C') =>
    ({ id, headline: `Return ${id}: x`, cause, priority }) as AuditFindingListItem

  it('findingRowsKeepOneLevel', () => {
    const items = [unit('a', 'P0'), unit('b', 'P1'), unit('c'), unit('d', 'P2')]
    expect(findingRows(items, '', 'P0').map((r) => r.item.id)).toEqual(['a'])
    expect(findingRows(items, '', 'P2').map((r) => r.item.id)).toEqual(['c', 'd'])
    expect(findingRows(items).map((r) => r.item.id)).toEqual(['a', 'b', 'c', 'd'])
  })

  // Final review: an order sits under the cause of the line that sets its level.
  it('groupsAnOrderUnderItsLevelLinesCause', () => {
    const line = (id: string, cause: string, priority: AuditFindingListItem['priority']) =>
      ({ id, headline: id, state: 'open', cause, held: false, priority }) as unknown as NonNullable<AuditFindingListItem['lines']>[number]
    const order = {
      ...unit('M1', 'P0', 'X'), kind: 'order', order: 'M1', priorityLine: 'F-4', prioritySource: 'reason', priorityReason: 'Y',
      lines: [line('F-1', 'X', 'KNOWN'), line('F-2', 'X', 'KNOWN'), line('F-3', 'X', 'KNOWN'), line('F-4', 'Y', 'P0')],
    } as AuditFindingListItem
    const rows = findingRows([unit('a', 'KNOWN', 'X'), order])
    expect(rows.map((r) => [r.item.id, r.cause])).toEqual([['a', 'X'], ['M1', 'Y']])
    expect(rows.find((r) => r.item.id === 'M1')!.also).toEqual([{ cause: 'X', lines: 3 }])
    // The toolbar's picked cause still wins.
    expect(findingRows([order], 'X')[0]!.cause).toBe('X')
  })
})
