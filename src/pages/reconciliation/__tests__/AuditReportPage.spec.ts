import { config, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const { route, replace, push, routerLinkStub } = vi.hoisted(() => ({
  route: { params: { audit: 'month-close' }, query: {} as Record<string, string | undefined> },
  replace: vi.fn(),
  push: vi.fn(),
  routerLinkStub: { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' },
}))
vi.mock('vue-router', async () => {
  const { reactive: r } = await import('vue')
  const reactiveRoute = r(route)
  return {
    useRoute: () => reactiveRoute,
    useRouter: () => ({ replace, push }),
    RouterLink: routerLinkStub,
  }
})
vi.mock('../../../lib/api/facade', () => ({
  auditFacade: { getAuditReport: vi.fn(), getAuditFinding: vi.fn(), getAuditFindingsByOrder: vi.fn(), getAuditCheckExtracts: vi.fn(), getAudits: vi.fn(), verifyAuditFinding: vi.fn(), verifyAuditFindings: vi.fn(), getAuditRecheckProgress: vi.fn(), getAuditProgress: vi.fn(), retryAuditCheck: vi.fn() },
  reconciliationFacade: { getGeneratedOutput: vi.fn() },
  agentFacade: { getAgentStatus: vi.fn(), getAgentConversation: vi.fn(), sendAgentTurn: vi.fn() },
}))

vi.mock('../../../lib/utils/download', () => ({ downloadTextFile: vi.fn() }))
// DAR-BE-292: play, Retry and Resolve follow run access; a view-only member has none.
const permissions = vi.hoisted(() => ({ canRunActiveTenantReconciliation: true }))
vi.mock('../../../stores/permissions', () => ({ usePermissionsStore: () => permissions }))

import { downloadTextFile } from '../../../lib/utils/download'
import { useRoute } from 'vue-router'
import { WORKFLOW_HINT_REQUEST_EVENT } from '../../../lib/uiEvents'
import { useMascotStore } from '../../../stores/mascot'
import { agentFacade, auditFacade, reconciliationFacade } from '../../../lib/api/facade'
import { ApiCallError } from '../../../lib/api/client'
import { installLocalStorageStub } from '../../../test/localStorage'
import { invalidateReadCache } from '../../../lib/api/readCache'
import AuditReportPage from '../AuditReportPage.vue'
import AuditAgentPanel from '../../../components/audit/AuditAgentPanel.vue'
import AuditColumns from '../../../components/audit/AuditColumns.vue'
import type { AuditReport } from '../../../lib/api/auditTypes'

const f = vi.mocked(auditFacade)
// DAR-UI-143: a page a test leaves mounted still reacts to the shared route and counts as reads in the next test.
enableAutoUnmount(afterEach)
// The page reads the reactive route the mock hands out; change it through that, or nothing reacts.
const liveRoute = useRoute() as unknown as { query: Record<string, string | undefined> }

function counts(open = 0) {
  return { open, newToday: 0, fixedToday: 0 }
}

// The darpan.audit.report/v1 shape the assembler writes, cut to two statements.
function report(overrides: Partial<AuditReport['health']> = {}): AuditReport {
  return {
    schema: 'darpan.audit.report/v1',
    about: 'Month close audit for Gorjana, 2026-10.',
    report: {
      tenant: { id: 'GORJANA', name: 'Gorjana', timeZone: 'America/Los_Angeles' },
      audit: { id: 'month-close', name: 'Month close', period: 'month' },
      date: '2026-10-08',
      window: { from: '2026-10-01', thru: '2026-10-08' },
      running: true,
      period: '2026-10',
      generatedAt: '2026-10-08T06:12:40-07:00',
    },
    health: {
      complete: true,
      summary: 'Every configured check ran over complete reads.',
      sources: {
        NetSuite: { read: 'complete', records: 4120, readAt: null, reason: null, affects: [] },
        OMS: { read: 'complete', records: 3871, readAt: null, reason: null, affects: [] },
      },
      checks: { ran: 2, partial: 0, notRun: 0 },
      notCovered: [],
      ...overrides,
    },
    summary: { ...counts(2), newToday: 2, fixedToday: 0, oldestOpen: { id: 'F-1', statement: 'R2', firstFound: '2026-10-02', ageDays: 6 }, byCategory: {} },
    categories: {
      orders: {
        label: 'Orders',
        counts: counts(2),
        statements: {
          R2: {
            id: 'R2', text: 'Every invoice carries the Etail id.', weight: 'firm', status: 'ran', reason: null,
            checks: [{ id: 'invoices-without-etail-id', label: 'Invoices with no Etail id', status: 'ran', reason: null, matchedBy: null, compared: { NetSuite: 3311 } }],
            counts: counts(2),
            findings: [
              { id: 'F-1', headline: 'Invoice INV1 has no Etail id', state: 'open', firstFound: '2026-10-02', ageDays: 6, records: { NetSuite: { invoice: [{ id: 'INV1', internalId: '801', status: 'Invoice : Open' }] } }, difference: null, next: 'darpan findings show F-1' },
              { id: 'F-2', headline: 'Invoice INV2 has no Etail id', state: 'open', firstFound: '2026-10-08', ageDays: 0, records: { NetSuite: { invoice: [{ id: 'INV2', internalId: null, status: null }] } }, difference: null, next: 'darpan findings show F-2' },
            ],
            findingsOmitted: 0,
          },
          R3: {
            id: 'R3', text: 'Every store sale carries its store.', weight: 'derived', status: 'ran', reason: null,
            checks: [], counts: counts(), findings: [], findingsOmitted: 0,
          },
        },
      },
    },
  }
}

const findingDocument = {
  schema: 'darpan.audit.finding/v1',
  finding: {
    id: 'F-1', headline: 'Invoice INV1 has no Etail id', audit: { id: 'month-close', name: 'Month close' }, period: '2026-10',
    category: { id: 'orders', label: 'Orders' }, statement: { id: 'R2', text: 'Every invoice carries the Etail id.', weight: 'firm' },
    check: { id: 'invoices-without-etail-id', label: 'Invoices with no Etail id', matchedBy: null },
    status: { state: 'open', firstFound: '2026-10-02', lastSeen: '2026-10-08', lastChecked: null, ageDays: 6, timesSeen: 7, closedAt: null, closedBy: null },
    records: { NetSuite: { invoice: [{ id: 'INV1', internalId: '801', status: 'Invoice : Open' }] }, OMS: { order: [{ id: 'M1', internalId: null, status: null }] } },
    evidence: { rule: null, expected: null, actual: null, difference: null, checks: [{ label: 'The invoice has no Etail id', passed: true, value: null }] },
    diagnosis: { conclusion: { code: 'CONC_NO_ETAIL', label: 'No Shopify order id (Etail id)' }, explanation: null },
    fix: { owner: 'Gorjana Accounting', where: 'NETSUITE', action: 'Enter the Shopify order id on invoice INV1.', verify: { by: 'next check', nextCheck: null, passesWhen: 'the invoice carries the Etail id.' }, darpanChanges: 'Nothing.' },
    history: [{ at: '2026-10-02T06:10:00-07:00', event: 'found', by: { type: 'check', id: 'invoices-without-etail-id', label: 'scheduled check' } }],
  },
  access: { mode: 'read-only', note: '' },
}

// DAR-UI-173: AppActionLink resolves RouterLink globally (the app registers it through the router plugin).
const previousComponents = config.global.components
beforeAll(() => {
  config.global.components = { ...previousComponents, RouterLink: routerLinkStub }
})
afterAll(() => {
  config.global.components = previousComponents
})

beforeEach(() => {
  // DAR-UI-170: the report's first draw is cached per tab; each test starts from an empty cache.
  invalidateReadCache()
  Object.values(f).forEach((fn) => (fn as ReturnType<typeof vi.fn>).mockReset())
  replace.mockReset()
  push.mockReset()
  liveRoute.query = {}
  installLocalStorageStub()
  f.getAuditReport.mockResolvedValue({ ok: true, report: report() } as never)
  f.getAuditFinding.mockResolvedValue({ ok: true, finding: findingDocument } as never)
  f.getAuditProgress.mockResolvedValue({ ok: true, progress: { checks: 1, activeChecks: 0, active: [] } } as never)
  vi.mocked(agentFacade.getAgentStatus).mockReset().mockResolvedValue({ state: 'AGENT_OFF', grantState: 'NOT_GRANTED', canApprove: false })
  permissions.canRunActiveTenantReconciliation = true
})

// DAR-UI-091. A cause starts folded; open every one to see its findings.
async function openCauses(w: ReturnType<typeof mount>): Promise<void> {
  for (const group of w.findAll('[data-testid="audit-findings-group"]')) {
    if (group.attributes('aria-expanded') === 'false') await group.trigger('click')
  }
}

describe('AuditReportPage', () => {
  // DAR-UI-170. A revisit draws the morning's last copy at once, then the fresh answer; the key names the morning.
  it('draws the cached report at once on a revisit, then the fresh answer', async () => {
    liveRoute.query = { period: '2026-10', date: '2026-10-08' }
    mount(AuditReportPage).unmount()
    await flushPromises()
    let land: (value: unknown) => void = () => {}
    const fresh = report()
    fresh.summary = { ...fresh.summary, newToday: 5 }
    f.getAuditReport.mockReturnValueOnce(new Promise((resolve) => (land = resolve)) as never)
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(f.getAuditReport).toHaveBeenLastCalledWith({ audit: 'month-close', period: '2026-10', date: '2026-10-08' }, expect.anything())
    expect(w.find('[data-testid="page-loading"]').exists()).toBe(false)
    expect(w.get('[data-testid="audit-today"]').text()).toBe('2 new · 0 fixed today · oldest R2, 6d')
    land({ ok: true, report: fresh })
    await flushPromises()
    expect(w.get('[data-testid="audit-today"]').text()).toBe('5 new · 0 fixed today · oldest R2, 6d')
    // Another morning is another key: it waits for its own answer.
    f.getAuditReport.mockReturnValueOnce(new Promise(() => {}) as never)
    liveRoute.query = { period: '2026-09' }
    await flushPromises()
    expect(w.find('[data-testid="page-loading"]').exists()).toBe(true)
  })

  // DAR-UI-065. Drill-down columns: category › statement › finding › the deepest pick.
  it('opens on the category with the most open findings, its first statement with findings, and that statement\'s check', async () => {
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(f.getAuditReport).toHaveBeenCalledWith({ audit: 'month-close' }, expect.anything())
    expect(w.get('h1').text()).toBe('Month close')
    // DAR-UI-087. The period is the hero's select, so the badge does not say it again.
    expect(w.get('[data-testid="run-type-audit"]').text()).toBe('Audit')
    expect(w.findAllComponents({ name: 'AppSelect' }).find((c) => c.props('testId') === 'audit-period')!.element.closest('.static-page-hero')).not.toBeNull()
    expect(w.get('[data-testid="audit-window"]').text()).toBe('Oct 1 – 8')
    // Column 1: Run health first, then the categories.
    expect(w.get('[data-testid="audit-category-health"]').text()).toContain('complete')
    expect(w.get('[data-testid="audit-category-orders"]').attributes('aria-current')).toBe('true')
    expect(w.get('[data-testid="audit-category-orders"]').text()).toContain('2 open')
    // Column 2: the category's statements; R2 has findings, so it is picked.
    const rows = w.findAll('[data-testid="audit-statement-row-orders"]')
    expect(rows.map((row) => row.text())).toEqual([expect.stringContaining('R2'), expect.stringContaining('R3')])
    expect(rows[0]!.attributes('aria-current')).toBe('true')
    // Column 3: its findings. Column 4: what checked it.
    await openCauses(w)
    const findings = w.findAll('[data-testid="audit-finding-row"]')
    expect(findings).toHaveLength(2)
    expect(findings[0]!.text()).toContain('F-1')
    expect(findings[0]!.text()).toContain('Open · 6d')
    expect(w.get('[data-testid="audit-statement-text"]').text()).toBe('Every invoice carries the Etail id.')
    expect(w.get('[data-testid="audit-check-invoices-without-etail-id"]').text()).toContain('Invoices with no Etail id')
    expect(w.get('[data-testid="audit-compared-bar"]').text()).toContain('3,311')
    // DAR-BE-206. A finding is open or fixed: the statement's counts say no pending.
    expect(w.get('[data-testid="audit-statement-counts"]').text()).toBe('2 open · 0 new · 0 fixed today')
    // The counts are the filters.
    expect(w.get('[data-testid="audit-filter-open"]').text()).toBe('2 open')
    expect(w.get('[data-testid="audit-filter-all"]').text()).toBe('2 all')
    expect(w.find('[data-testid="audit-filter-pending"]').exists()).toBe(false)
    expect(w.get('[data-testid="audit-filter-all"]').attributes('aria-pressed')).toBe('true')
    expect(w.get('[data-testid="audit-today"]').text()).toBe('2 new · 0 fixed today · oldest R2, 6d')
    // DAR-UI-074. The day's note describes the morning, so it sits under the window in the hero; the toolbar holds controls.
    expect(w.find('.static-page-hero [data-testid="audit-today"]').exists()).toBe(true)
    expect(w.find('.audit-toolbar [data-testid="audit-today"]').exists()).toBe(false)
    expect(w.get('[data-testid="audit-columns"]').attributes('data-level')).toBe('1')
  })

  it('shows the run\'s health as its own column: each read, the checks, and why a morning is not complete', async () => {
    liveRoute.query = { category: 'health' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.findAll('[data-testid^="audit-source-"]').map((row) => row.attributes('data-testid'))).toEqual([
      'audit-source-NetSuite', 'audit-source-HotWax', 'audit-source-Checks', 'audit-source-detail',
    ])
    expect(w.get('[data-testid="audit-source-HotWax"]').text()).toContain('3,871 records')
    // Every read complete: it opens on the checks.
    expect(w.get('[data-testid="audit-health"]').text()).toBe('2 of 2 checks ran')
    expect(w.get('[data-testid="audit-check-row-invoices-without-etail-id"]').text()).toContain('ran')

    f.getAuditReport.mockResolvedValue({ ok: true, report: report({
      complete: false,
      summary: 'Not complete: the NetSuite read was partial.',
      sources: { NetSuite: { read: 'partial', records: 900, readAt: null, reason: 'one page failed', affects: ['R2'] } },
      checks: { ran: 1, partial: 1, notRun: 0 },
    }) } as never)
    const w2 = mount(AuditReportPage)
    await flushPromises()
    expect(w2.get('[data-testid="audit-category-health"]').text()).toContain('not complete')
    // A partial read is what needs a look, so it opens on that.
    const detail = w2.get('[data-testid="audit-source-detail"]')
    expect(detail.text()).toContain('Partial')
    expect(detail.text()).toContain('one page failed')
    expect(detail.text()).toContain('R2')
  })

  // DAR-UI-087 (Aditi: "i dont like how this looks"). Nothing read and every check not run: no one-row list column, and the
  // checks by category in place of the summary's sentence of ids; a store family is one row and retries each store.
  it('lists the checks that did not run by category, folds a statement\'s stores into one row, and retries them all', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-08T18:00:00Z'))
    try {
      const check = (id: string, label = `${id} label`) => ({ id, label, status: 'notRun' as const, reason: null, matchedBy: null, compared: null })
      const doc = report({
        complete: false, summary: 'Not complete: checks a, b and c did not run.', sources: {}, checks: { ran: 0, partial: 0, notRun: 5 },
      })
      const orders = doc.categories.orders!
      orders.statements.R2!.status = 'notRun'
      orders.statements.R2!.checks = [check('invoices-without-etail-id')]
      orders.statements.R3!.status = 'notRun'
      orders.statements.R3!.checks = [check('orders-not-in-hotwax-usa', 'Rails US orders HotWax does not have'), check('orders-not-in-hotwax-eu', 'Rails EU orders HotWax does not have')]
      doc.categories.returns = { label: 'Returns', counts: counts(), statements: {
        R6: { id: 'R6', text: 'Every refund has a memo.', weight: 'firm', status: 'notRun', reason: null, checks: [check('refunds-without-memo-usa'), check('refunds-without-memo-eu')], counts: counts(), findings: [], findingsOmitted: 0 },
      } }
      f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
      f.retryAuditCheck.mockResolvedValue({ ok: true, submitted: true, extracts: [] } as never)
      liveRoute.query = { category: 'health' }
      const w = mount(AuditReportPage)
      await flushPromises()

      expect(w.get('[data-testid="audit-columns"]').classes()).toContain('audit-columns--health-flat')
      expect(w.find('[data-testid="audit-source-Checks"]').exists()).toBe(false)
      expect(w.get('[data-testid="audit-health"]').text()).toBe('0 of 5 checks ran')
      expect(w.text()).not.toContain('did not run.')
      expect(w.findAll('[data-testid^="audit-check-group-"]').map((g) => g.find('h3').text())).toEqual(['Orders', 'Returns'])
      const family = w.get('[data-testid="audit-check-row-orders-not-in-hotwax"]')
      // Readable: the label the stores share and the stores as the labels name them, not the ids.
      expect(family.text()).toContain('Rails orders HotWax does not have')
      expect(family.text()).toContain('US · EU')
      expect(family.text()).not.toContain('orders-not-in-hotwax')
      expect(family.text()).toContain('not run')

      // One retry at the head for every check that did not run, each submitted in turn; the rows carry none.
      expect(w.find('[data-testid^="audit-retry-row-"]').exists()).toBe(false)
      expect(w.get('[data-testid="audit-retry-unrun"]').text()).toBe('Retry 5 not run')
      await w.get('[data-testid="audit-retry-unrun"]').trigger('click')
      await flushPromises()
      expect(f.retryAuditCheck.mock.calls.map(([args]) => args.check)).toEqual([
        'invoices-without-etail-id', 'orders-not-in-hotwax-usa', 'orders-not-in-hotwax-eu', 'refunds-without-memo-usa', 'refunds-without-memo-eu',
      ])

      // A row opens the statement its check sits under.
      await family.get('.audit-check-row-main').trigger('click')
      expect(push).toHaveBeenLastCalledWith({ query: { category: 'orders', statement: 'R3', finding: undefined, source: undefined } })
      w.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  // DAR-UI-085 (Aditi: "when an audit is running... i cannot see any indication"). Mid-play every check still reads
  // "not run" in the report, so Run health says it is running and where each run is.
  it('says Queued once on a queued check, in the badge, not again beneath it', async () => {
    const queued = { run: 'Invoices vs Shopify', checks: ['invoices-without-etail-id'], state: 'queued', attempt: 1 }
    f.getAuditProgress.mockResolvedValue({ ok: true, progress: { checks: 1, activeChecks: 1, active: [queued] } } as never)
    const w = mount(AuditReportPage)
    await flushPromises()

    expect(w.get('[data-testid="audit-check-invoices-without-etail-id"]').text()).toContain('Queued')
    expect(w.get('[data-testid="audit-check-running-invoices-without-etail-id"]').isVisible()).toBe(false)
    liveRoute.query = { category: 'health', source: 'checks' }
    await flushPromises()
    expect(w.get('[data-testid="audit-check-row-invoices-without-etail-id"]').text()).toContain('queued')
    w.unmount()
  })

  it('shows a play in progress on Run health and in the running check, then reloads the report when it finishes', async () => {
    vi.useFakeTimers()
    try {
      const running = {
        run: 'Invoices vs Shopify', checks: ['invoices-without-etail-id'], state: 'running', attempt: 1,
        stage: 'COMPARE', progressPercent: 60, elapsedMs: 6 * 60000, usualDurationMs: 5 * 60000, health: 'healthy',
      }
      f.getAuditProgress.mockResolvedValue({ ok: true, progress: { checks: 1, activeChecks: 1, active: [running] } } as never)
      const w = mount(AuditReportPage)
      await flushPromises()

      const health = w.get('[data-testid="audit-category-health"]')
      // Words only: "running" on the row, no animated mark (the design system allows no continuous motion).
      expect(health.text()).toContain('running · 1 of 1 checks')
      // The statement's check says where it is instead of this morning's status.
      expect(w.get('[data-testid="audit-check-invoices-without-etail-id"]').text()).toContain('Running')
      expect(w.get('[data-testid="audit-check-running-invoices-without-etail-id"]').text()).toBe('Comparing records · 60% · 6m, usually 5m')

      liveRoute.query = { category: 'health' }
      await flushPromises()
      expect(w.get('[data-testid="audit-running-lead"]').text()).toBe('1 of 1 checks')
      const runningCard = w.get('[data-testid="audit-running-invoices-without-etail-id"]')
      expect(runningCard.text()).toContain('Invoices vs Shopify')
      // The checks it feeds by their labels, not their codes.
      expect(runningCard.text()).toContain('Invoices with no Etail id')
      expect(runningCard.text()).not.toContain('invoices-without-etail-id')

      // The run ends: the next read finds nothing in flight, the report is read again, and polling stops.
      const reportReads = f.getAuditReport.mock.calls.length
      f.getAuditProgress.mockResolvedValue({ ok: true, progress: { checks: 1, activeChecks: 0, active: [] } } as never)
      await vi.advanceTimersByTimeAsync(10_000)
      await flushPromises()
      expect(f.getAuditReport.mock.calls.length).toBe(reportReads + 1)
      expect(w.get('[data-testid="audit-category-health"]').text()).toContain('complete')
      expect(w.get('[data-testid="audit-category-health"]').text()).not.toContain('running')
      const progressReads = f.getAuditProgress.mock.calls.length
      await vi.advanceTimersByTimeAsync(60_000)
      expect(f.getAuditProgress.mock.calls.length).toBe(progressReads)
      w.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  // DAR-UI-143 (Aditi: "while an audit is running there is a brief moment when the tab says open and the finding detail
  // says fixed"). The list and the detail are read at different times; while a play runs, the later read wins both.
  describe('row and detail agree while a play runs', () => {
    const running = {
      run: 'Invoices vs Shopify', checks: ['invoices-without-etail-id'], state: 'running', attempt: 1,
      stage: 'COMPARE', progressPercent: 60, elapsedMs: 60000, usualDurationMs: 300000, health: 'healthy',
    }
    const fixedDocument = { ...findingDocument, finding: { ...findingDocument.finding,
      status: { ...findingDocument.finding.status, state: 'fixed', closedAt: '2026-10-08T06:20:00-07:00' } } }
    function reportWithF1(state: 'open' | 'fixed'): AuditReport {
      const doc = report()
      const listed = doc.categories.orders!.statements.R2!.findings
      listed[0] = { ...listed[0]!, state }
      return doc
    }
    const rowSays = (w: ReturnType<typeof mount>, id: string) =>
      w.findAll('[data-testid="audit-finding-row"]').find((row) => row.attributes('title') === id)?.text() ?? ''
    const detailSays = (w: ReturnType<typeof mount>) => w.get('.audit-detail-head').text()

    it('reads the report again when a fresh finding says Fixed and its row still says Open', async () => {
      f.getAuditProgress.mockResolvedValue({ ok: true, progress: { checks: 1, activeChecks: 1, active: [running] } } as never)
      f.getAuditReport.mockResolvedValueOnce({ ok: true, report: reportWithF1('open') } as never)
        .mockResolvedValue({ ok: true, report: reportWithF1('fixed') } as never)
      f.getAuditFinding.mockResolvedValue({ ok: true, finding: fixedDocument } as never)
      liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
      const w = mount(AuditReportPage)
      await flushPromises()

      expect(f.getAuditReport).toHaveBeenCalledTimes(2)
      expect(detailSays(w)).toContain('Fixed')
      // Fixed findings leave the list, so no row says Open beside a Fixed detail.
      expect(rowSays(w, 'F-1')).not.toContain('Open')
      w.unmount()
    })

    it('reads the open finding again when a check finishes, keeping it on screen meanwhile', async () => {
      vi.useFakeTimers()
      f.getAuditProgress.mockResolvedValue({ ok: true, progress: { checks: 1, activeChecks: 1, active: [running] } } as never)
      liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
      const w = mount(AuditReportPage)
      try {
        await flushPromises()
        expect(detailSays(w)).toContain('Open')
        expect(f.getAuditReport).toHaveBeenCalledTimes(1)

        // The check closes F-1 and finishes: the report is read again, then the finding, without a "Loading" blank.
        f.getAuditReport.mockResolvedValue({ ok: true, report: reportWithF1('fixed') } as never)
        let answer: (value: unknown) => void = () => {}
        f.getAuditFinding.mockImplementation(() => new Promise((resolve) => (answer = resolve)) as never)
        f.getAuditProgress.mockResolvedValue({ ok: true, progress: { checks: 1, activeChecks: 0, active: [] } } as never)
        await vi.advanceTimersByTimeAsync(10_000)
        await flushPromises()
        expect(f.getAuditReport).toHaveBeenCalledTimes(2)
        expect(f.getAuditFinding).toHaveBeenCalledTimes(2)
        expect(w.text()).not.toContain('Loading finding...')
        expect(w.get('[data-testid="audit-finding-headline"]').text()).toBe('Invoice INV1 has no Etail id')

        answer({ ok: true, finding: fixedDocument })
        await flushPromises()
        expect(detailSays(w)).toContain('Fixed')
      } finally {
        w.unmount()
        vi.useRealTimers()
      }
    })

    it('reads nothing more when no play is in flight', async () => {
      f.getAuditReport.mockResolvedValue({ ok: true, report: reportWithF1('open') } as never)
      f.getAuditFinding.mockResolvedValue({ ok: true, finding: fixedDocument } as never)
      liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
      const w = mount(AuditReportPage)
      await flushPromises()
      expect(f.getAuditReport).toHaveBeenCalledTimes(1)
      expect(f.getAuditFinding).toHaveBeenCalledTimes(1)
      w.unmount()
    })
  })

  // DAR-UI-096: Running now lists a run's steps in run order on the card, both reads at once while they run in parallel.
  it('lists a running run\'s steps with their counts, a bar only with a percent, and its usual only with one', async () => {
    const running = {
      run: 'Invoices vs Shopify', checks: ['invoices-without-etail-id'], state: 'running', attempt: 1, stage: 'EXTRACT_FILE2',
      progressPercent: null, elapsedMs: 3 * 60000, usualDurationMs: null, health: 'healthy',
      steps: [
        { stage: 'RESOLVE', status: 'done', records: null, startedDate: '2026-11-01T06:00:00Z', completedDate: '2026-11-01T06:00:01Z' },
        { stage: 'EXTRACT_FILE1', status: 'running', system: 'NetSuite', records: 4200 },
        { stage: 'EXTRACT_FILE2', status: 'running', system: 'Shopify', records: 1350 },
      ],
    }
    f.getAuditProgress.mockResolvedValue({ ok: true, progress: { checks: 1, activeChecks: 1, active: [running] } } as never)
    liveRoute.query = { category: 'health' }
    const w = mount(AuditReportPage)
    await flushPromises()

    const card = w.get('[data-testid="audit-running-invoices-without-etail-id"]')
    expect(card.classes()).toContain('card')
    expect(card.findAll('.audit-run-step').map((r) => r.findAll('span').map((x) => x.text()))).toEqual([
      ['Preparing run', '1s'], ['Reading NetSuite', '4,200'], ['Reading Shopify', '1,350']])
    expect(card.find('[data-testid="audit-run-bar"]').exists()).toBe(false)
    expect(card.get('[data-testid="audit-run-elapsed"]').text()).toBe('3m')
    expect(card.text()).not.toContain('usually')

    f.getAuditProgress.mockResolvedValue({ ok: true, progress: { checks: 1, activeChecks: 1,
      active: [{ ...running, progressPercent: 40, usualDurationMs: 10 * 60000 }] } } as never)
    const again = mount(AuditReportPage)
    await flushPromises()
    const withBar = again.get('[data-testid="audit-running-invoices-without-etail-id"]')
    expect(withBar.get('[data-testid="audit-run-bar"]').attributes('aria-valuenow')).toBe('40')
    expect(withBar.get('[data-testid="audit-run-elapsed"]').text()).toBe('3m, usually 10m')
    w.unmount()
    again.unmount()
  })

  // DAR-UI-086 (Aditi: "do the followups"): a check that did not run this morning runs again from what it already read.
  it('offers "Retry from last read" on today\'s check that did not run, submits it for that morning, and watches it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-08T18:00:00Z'))
    try {
      const doc = report()
      const r2 = doc.categories.orders!.statements.R2!
      r2.status = 'notRun'
      r2.checks = [{ ...r2.checks[0]!, status: 'notRun', reason: 'The compare failed: UNRESOLVED_COLUMN' }]
      f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
      f.retryAuditCheck.mockResolvedValue({ ok: true, submitted: true, extracts: [] } as never)
      const w = mount(AuditReportPage)
      await flushPromises()
      const progressReads = f.getAuditProgress.mock.calls.length

      await w.get('[data-testid="audit-retry-check-invoices-without-etail-id"]').trigger('click')
      await flushPromises()

      expect(f.retryAuditCheck).toHaveBeenCalledWith({ audit: 'month-close', check: 'invoices-without-etail-id', date: '2026-10-08', period: '2026-10' })
      expect(f.getAuditProgress.mock.calls.length).toBe(progressReads + 1)

      // Another morning: a retry runs now and reports on today, so it is not offered.
      vi.setSystemTime(new Date('2026-10-20T18:00:00Z'))
      const past = mount(AuditReportPage)
      await flushPromises()
      expect(past.find('[data-testid="audit-retry-check-invoices-without-etail-id"]').exists()).toBe(false)
      w.unmount()
      past.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  // DAR-UI-156 (Aditi: "UI changes should always be immediate.. backend can do its thing"). Retry says so the moment it
  // is pressed; the submit answers behind it, and only a refusal speaks again.
  it('says a retry is going before its submit answers, then says a refusal', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-08T18:00:00Z'))
    const heard: string[] = []
    const listener = (event: Event) => heard.push((event as CustomEvent<{ message: string }>).detail.message)
    document.addEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
    try {
      const doc = report()
      const r2 = doc.categories.orders!.statements.R2!
      r2.status = 'notRun'
      r2.checks = [{ ...r2.checks[0]!, status: 'notRun', reason: 'The compare failed: UNRESOLVED_COLUMN' }]
      f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
      let answer: (value: unknown) => void = () => {}
      f.retryAuditCheck.mockReturnValue(new Promise((resolve) => { answer = resolve }) as never)
      const w = mount(AuditReportPage)
      await flushPromises()

      await w.get('[data-testid="audit-retry-check-invoices-without-etail-id"]').trigger('click')
      expect(heard).toEqual(['Retrying from the last read. Nothing is read again.'])

      answer({ ok: false, errors: ['The check is already running.'] })
      await flushPromises()
      expect(heard).toEqual(['Retrying from the last read. Nothing is read again.', 'The check is already running.'])
      w.unmount()
    } finally {
      document.removeEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
      vi.useRealTimers()
    }
  })

  // DAR-UI-078 (walked in Chrome): a new audit's statement with a check that has not run yet is not "No check yet".
  it('says a statement whose check has not run is not run yet, and one with no check has none', async () => {
    const doc = report()
    const orders = doc.categories.orders!
    const check = orders.statements.R2!.checks[0]!
    orders.statements.R3 = { ...orders.statements.R3!, status: 'notRun', checks: [{ ...check, status: 'notRun' }] }
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    liveRoute.query = { category: 'orders', statement: 'R3' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.get('[data-testid="audit-statement-empty-R3"]').text()).toBe('Not run yet')
    orders.statements.R3 = { ...orders.statements.R3!, checks: [] }
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    const w2 = mount(AuditReportPage)
    await flushPromises()
    expect(w2.get('[data-testid="audit-statement-empty-R3"]').text()).toBe('No check yet')
  })

  it('walks the columns through the URL, one history step per pick, and says why a statement has no findings', async () => {
    const w = mount(AuditReportPage)
    await flushPromises()
    await w.findAll('[data-testid="audit-statement-row-orders"]')[1]!.trigger('click')
    expect(push).toHaveBeenCalledWith({ query: { category: 'orders', statement: 'R3', finding: undefined } })

    liveRoute.query = { category: 'orders', statement: 'R3' }
    await flushPromises()
    expect(w.get('[data-testid="audit-statement-empty-R3"]').text()).toBe('Nothing found')
    expect(w.get('[data-testid="audit-columns"]').attributes('data-level')).toBe('3')

    await w.get('[data-testid="audit-category-health"]').trigger('click')
    expect(push).toHaveBeenLastCalledWith({ query: { category: 'health', statement: undefined, finding: undefined, source: undefined } })
  })

  it('opens a finding in the last column and folds the categories to a rail', async () => {
    const w = mount(AuditReportPage)
    await flushPromises()
    await openCauses(w)
    await w.findAll('[data-testid="audit-finding-row"]')[0]!.trigger('click')
    expect(push).toHaveBeenCalledWith({ query: { category: 'orders', statement: 'R2', finding: 'F-1' } })

    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    await flushPromises()
    expect(f.getAuditFinding).toHaveBeenCalledWith({ findingId: 'F-1' }, expect.anything())
    expect(w.get('[data-testid="audit-columns"]').classes()).toContain('audit-columns--rail')
    expect(w.get('[data-testid="audit-columns"]').attributes('data-level')).toBe('4')
    expect(w.get('[data-testid="audit-finding-headline"]').text()).toBe('Invoice INV1 has no Etail id')
    // DAR-UI-150 (Aditi: "we can get rid of this then.. because that is covered in the top"): each system's status is in
    // the basics row; there are no per-system cards under the fix.
    const basics = w.get('[data-testid="audit-finding-basics"]').text()
    expect(basics).toContain('NetSuite')
    expect(basics).toContain('Invoice : Open')
    expect(w.find('[data-testid="audit-record-row"]').exists()).toBe(false)
    // A finding its cause explains needs no evidence: the fix and the records say it.
    expect(w.find('[data-testid="audit-evidence-row"]').exists()).toBe(false)
    expect(w.get('[data-testid="audit-finding-fix"]').text()).toBe('Enter the Shopify order id on invoice INV1.')
    // DAR-UI-169. One line under the owner: when the check closes it.
    expect(w.get('[data-testid="audit-finding-passes-when"]').text()).toBe('Fixed when · the invoice carries the Etail id.')
    expect(w.findAll('[data-testid="audit-history-row"]')).toHaveLength(1)
    // DAR-UI-081. Verdict first: what is wrong, then the fix.
    const order = ['audit-finding-headline', 'audit-finding-fix']
      .map((id) => w.get('[data-testid="audit-columns"]').html().indexOf(`data-testid="${id}"`))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(w.find('.audit-record-id').exists()).toBe(false)
    // Half the words: the fix is written per cause, so the cause, "done when", the internal id and the sighting count go.
    const detail = w.get('[aria-label="Detail"]').text()
    for (const gone of ['No Shopify order id', 'Done when', '801', 'seen']) expect(detail).not.toContain(gone)
    // Nothing is stuck beyond what the headline says, so the verdict holds the fix alone.
    expect(w.find('[data-testid="audit-finding-stuck"]').exists()).toBe(false)

    // The path steps back up: the statement drops the finding.
    await w.get('[data-testid="audit-path-statement"]').trigger('click')
    expect(push).toHaveBeenLastCalledWith({ query: { category: 'orders', statement: 'R2', finding: undefined } })
  })

  it('opens a linked finding under its own category and statement', async () => {
    const doc = report()
    // A busier category would win the default; the link still lands on the finding's own.
    doc.categories.returns = {
      label: 'Returns',
      counts: counts(5),
      statements: { R8: { id: 'R8', text: 'Every return reaches NetSuite.', weight: 'derived', status: 'ran', reason: null, checks: [], counts: counts(5), findings: [], findingsOmitted: 0 } },
    }
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    liveRoute.query = { finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.get('[data-testid="audit-category-orders"]').attributes('aria-current')).toBe('true')
    expect(w.findAll('[data-testid="audit-finding-row"]')[0]!.attributes('aria-current')).toBe('true')
    expect(w.get('[data-testid="audit-finding-headline"]').text()).toBe('Invoice INV1 has no Etail id')
  })

  it('filters the statements by a count pill and starts the columns over', async () => {
    const w = mount(AuditReportPage)
    await flushPromises()
    await w.get('[data-testid="audit-filter-open"]').trigger('click')
    expect(replace).toHaveBeenCalledWith({
      query: { show: 'open', category: undefined, statement: undefined, finding: undefined, source: undefined },
    })

    liveRoute.query = { show: 'open' }
    await flushPromises()
    expect(w.get('[data-testid="audit-filter-open"]').attributes('aria-pressed')).toBe('true')
    expect(w.findAll('[data-testid="audit-statement-row-orders"]').map((row) => row.text())).toEqual([expect.stringContaining('R2')])

    // DAR-BE-206. No pending state: a link from before saying ?show=pending opens on open.
    liveRoute.query = { show: 'pending' }
    await flushPromises()
    expect(w.get('[data-testid="audit-filter-open"]').attributes('aria-pressed')).toBe('true')
    expect(w.findAll('[data-testid="audit-statement-row-orders"]').map((row) => row.text())).toEqual([expect.stringContaining('R2')])

    liveRoute.query = { show: 'notChecked', category: 'orders' }
    await flushPromises()
    expect(w.get('[data-testid="audit-statements-empty"]').text()).toBe('Nothing here for this filter')
  })

  it('reloads for another period and drops the open finding', async () => {
    const w = mount(AuditReportPage)
    await flushPromises()
    // DAR-UI-073: the toolbar's cause and age selects come first; take the period's by its test id.
    const select = w.findAllComponents({ name: 'AppSelect' }).find((c) => c.props('testId') === 'audit-period')!
    expect(select.props('options').map((o: { value: string }) => o.value)).toEqual(['2026-10', '2026-09', '2026-08'])
    select.vm.$emit('update:modelValue', '2026-09')
    expect(replace).toHaveBeenCalledWith({ query: { period: '2026-09', finding: undefined } })

    liveRoute.query = { period: '2026-09' }
    await flushPromises()
    expect(f.getAuditReport).toHaveBeenLastCalledWith({ audit: 'month-close', period: '2026-09' }, expect.anything())
  })

  // DAR-UI-069. A fixed finding is gone from the board: the report keeps it for the day's "fixed today" count only.
  it('lists only open findings', async () => {
    const doc = report()
    doc.categories.orders!.statements.R2!.findings.push({ id: 'F-3', headline: 'Invoice INV3 has no Etail id', state: 'fixed',
      firstFound: '2026-10-01', ageDays: 7, records: {}, difference: null, next: 'darpan findings show F-3' })
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    liveRoute.query = { category: 'orders', statement: 'R2' }
    const w = mount(AuditReportPage)
    await flushPromises()
    await openCauses(w)
    expect(w.findAll('[data-testid="audit-finding-row"]').map((row) => row.attributes('title'))).toEqual(['F-1', 'F-2'])
  })

  // DAR-UI-070. The report lists 50 a statement. DAR-UI-091 (Aditi: "all results loaded... no '119 more'"): the rest are
  // read as soon as the statement shows.
  it('reads a statement\'s findings past the report\'s 50 as soon as it shows', async () => {
    const doc = report()
    const r2 = doc.categories.orders!.statements.R2!
    r2.counts = counts(4)
    r2.findingsOmitted = 2
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    const summary = (id: string) => ({ id, headline: `Invoice ${id} has no Etail id`, state: 'open', firstFound: '2026-10-08',
      ageDays: 0, records: {}, difference: null, next: '' })
    // DAR-UI-075. The rest as the report lists them, one per order, in one call.
    f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [summary('F-1'), summary('F-2'), summary('F-4'), summary('F-5')] } as never)
    liveRoute.query = { category: 'orders', statement: 'R2' }
    const w = mount(AuditReportPage)
    await flushPromises()
    const rows = async () => {
      await openCauses(w)
      return w.findAll('[data-testid="audit-finding-row"]').map((row) => row.attributes('title'))
    }
    expect(f.getAuditFindingsByOrder).toHaveBeenLastCalledWith({ audit: 'month-close', statement: 'R2', period: '2026-10', date: '2026-10-08' }, expect.anything())
    expect(await rows()).toEqual(['F-1', 'F-2', 'F-4', 'F-5'])
    expect(w.find('[data-testid="audit-findings-more"]').exists()).toBe(false)
    expect(w.get('[data-testid="audit-findings-count"]').text()).toBe('4')

    // A statement the report lists whole asks for nothing more.
    const reads = f.getAuditFindingsByOrder.mock.calls.length
    liveRoute.query = { category: 'orders', statement: 'R3' }
    await flushPromises()
    expect(f.getAuditFindingsByOrder.mock.calls.length).toBe(reads)
    // Back again, it reads the rest again.
    liveRoute.query = { category: 'orders', statement: 'R2' }
    await flushPromises()
    expect(f.getAuditFindingsByOrder.mock.calls.length).toBe(reads + 1)
    expect(await rows()).toEqual(['F-1', 'F-2', 'F-4', 'F-5'])
    // Left mounted, it would read again on later tests' route changes.
    w.unmount()
  })

  // DAR-UI-071. With no cause to explain it, the checks are the only explanation, so the evidence shows.
  // DAR-UI-092 (Aditi on R2 M253406: "this UI is also not logically ordered"): the record first, then the verdict, then
  // the held chain in the order its records come to be.
  it('reads a held return as its record, the verdict, then the chain in lifecycle order', async () => {
    f.getAuditFinding.mockResolvedValue({ ok: true, finding: { ...findingDocument, finding: { ...findingDocument.finding,
      headline: 'Exchange held by open return',
      records: { OMS: { return: [{ id: 'M253406', internalId: null, status: 'Completed', returnDate: '2026-10-09', channel: 'AFTSHIP_RTN_CHANNEL',
        warrantyId: 'K7Z706YO', heldBy: { id: 'M247105', status: 'Requested' }, exchange: { id: 'EXC-#GOR196940093-2', netsuiteId: null } }] } },
      fix: { ...findingDocument.finding.fix, owner: 'HotWax Support', where: 'OMS', action: 'Close return M247105 (RETURN_REQUESTED) in HotWax.' } } } } as never)
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()

    const html = w.get('[data-testid="audit-columns"]').html()
    const at = (id: string) => html.indexOf(`data-testid="${id}"`)
    const order = ['audit-finding-headline', 'audit-record-detail', 'audit-finding-verdict', 'audit-chain-step', 'audit-history-row'].map(at)
    expect(order.every((index) => index >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    // Aditi 2026-11-10: the RMA comes before the exchange's sales order; the open return sits on the step it holds.
    const steps = w.findAll('[data-testid="audit-chain-step"]')
    expect(steps.map((step) => step.text().split(/\s{2,}|\n/)[0]?.trim())).toEqual([
      expect.stringContaining('Return M253406'), expect.stringContaining('Exchange EXC-#GOR196940093-2'),
      expect.stringContaining('RMA for M253406'), expect.stringContaining('Exchange in NetSuite'),
    ])
    expect(w.findAll('[data-testid="audit-chain-held"]')).toHaveLength(1)
    expect(steps[2]?.get('[data-testid="audit-chain-held"]').text()).toContain('Return M247105')
  })

  // DAR-UI-139 (Aditi: "all finding have the basix details row. and then based on type the detaisl are displayed
  // slightly differently"). Four even cells under the lead on every finding, then the rest of the record under its kind.
  it('opens every finding on its basics, then the record under what it is', async () => {
    f.getAuditFinding.mockResolvedValue({ ok: true, finding: { ...findingDocument, finding: { ...findingDocument.finding,
      records: { OMS: { order: [{ id: '#931462', internalId: '118451', status: 'Approved', customer: 'Ada Lovelace', orderDate: '2026-11-16',
        salesChannel: 'Web', orderTotal: { amount: '486.53', currency: 'USD' } }] } } } } } as never)
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()

    // The check compares NetSuite alone (the report's statement R2); the finding holds no NetSuite record, so its cell says
    // Missing (DAR-BE-372 rule 7). DAR-BE-371: only the compared system, never the HotWax record beside it.
    const cells = w.get('[data-testid="audit-finding-basics"]').findAll('.static-fact')
    expect(cells.map((cell) => cell.text())).toEqual(['NetSuiteMissing', 'Order total486.53 USD', 'OrderedNov 16'])
    expect(w.get('[data-testid="audit-record-kind"]').text()).toBe('Order')
    // Said once: the total and day sit in the basics, not again under the order.
    expect(w.findAll('[data-testid="audit-record-detail"]').map((row) => row.text())).toEqual(['CustomerAda Lovelace', 'Sales channelWeb', 'Ship method—'])
    const html = w.get('[data-testid="audit-columns"]').html()
    const at = (id: string) => html.indexOf(`data-testid="${id}"`)
    expect(at('audit-finding-headline')).toBeLessThan(at('audit-finding-basics'))
    expect(at('audit-finding-basics')).toBeLessThan(at('audit-record-kind'))
    expect(at('audit-record-kind')).toBeLessThan(at('audit-finding-verdict'))
  })

  it('shows the evidence only for a finding no cause explains', async () => {
    f.getAuditFinding.mockResolvedValue({ ok: true, finding: { ...findingDocument,
      finding: { ...findingDocument.finding, diagnosis: { conclusion: null, explanation: null } } } } as never)
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.get('[data-testid="audit-evidence-row"]').text()).toContain('The invoice has no Etail id')
  })

  // DAR-UI-072. The findings of one order sit together under it.
  // DAR-UI-075. An order is one finding: its row names the order, its detail the line holding it up and every line.
  it('shows an order as one finding and names the line holding it up', async () => {
    const doc = report()
    const line = (id: string, item: string, cause: string, held: boolean) => ({ id, headline: `Item ${item} is completed in HotWax and not billed in NetSuite`,
      state: 'open' as const, firstFound: '2026-10-02', ageDays: 6, difference: null, next: '', cause, held,
      records: { OMS: { orderItem: [{ id: item, internalId: null, status: 'Completed', location: '58', locationName: 'Chicago' }] },
        NetSuite: { salesOrderLine: [{ id: 'SO1', internalId: null, status: null, fulfillments: held ? ['IF7456843'] : [] }] } } })
    doc.categories.orders!.statements.R2!.findings = [{ id: 'M1168785', kind: 'order', order: 'M1168785',
      headline: 'Order M1168785: line 1 backordered in NetSuite, holding 1 more line', state: 'open', firstFound: '2026-10-02', ageDays: 6,
      difference: null, next: 'darpan findings show F-1', records: {}, cause: 'Backordered in NetSuite', stuck: ['F-1'],
      lines: [line('F-1', 'M1168785/01', 'Backordered in NetSuite', false),
        line('F-2', 'M1168785/02', 'Shipped, not billed: another line of its order is backordered in NetSuite', true)] }]
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    liveRoute.query = { category: 'orders', statement: 'R2' }
    const w = mount(AuditReportPage)
    await flushPromises()
    // DAR-UI-098: the order sits under its line's own cause (the held line adds none), folded like any cause. 2026-11-04 (Aditi:
    // "the 3 of 4 is also confusing"): no line count; a row says only another cause of its order, and this one has none.
    expect(w.findAll('[data-testid="audit-findings-group"]').map((g) => g.text())).toEqual([expect.stringContaining('Backordered in NetSuite1')])
    await openCauses(w)
    const row = w.get('[data-testid="audit-finding-row"]')
    expect(row.text()).toContain('Order M1168785')
    expect(row.text()).not.toContain('lines')
    expect(w.find('[data-testid="audit-finding-also"]').exists()).toBe(false)

    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'M1168785' }
    await flushPromises()
    expect(f.getAuditFinding).toHaveBeenLastCalledWith({ findingId: 'F-1' }, expect.anything())
    // DAR-UI-081. The record moves up beside the statement; the lead says what is wrong, the verdict what holds it.
    expect(w.get('[data-testid="audit-finding-eyebrow"]').text()).toBe('R2 · Order M1168785')
    expect(w.get('[data-testid="audit-finding-headline"]').text()).toBe('Line 1 backordered in NetSuite, holding 1 more line')
    expect(w.get('[data-testid="audit-finding-stuck"]').text()).toBe('Line 1: Backordered in NetSuite')
    const lines = w.findAll('[data-testid="audit-order-line"]')
    expect(lines.map((l) => l.text())).toEqual([expect.stringContaining('Line 1'), expect.stringContaining('Line 2')])
    expect(lines.map((l) => l.text()).join(' ')).not.toContain('/0')
    expect(lines[0]!.classes()).toContain('audit-line--stuck')
    // DAR-UI-081: a held line reads as its item's own status, not "Held by".
    expect(lines[1]!.text()).toContain('Completed')
    expect(lines[1]!.text()).not.toContain('Held by')
    // DAR-UI-081 (Aditi: "add location ID to the line box", "show the location name").
    // And "add the IF id here too": the shipped line names its item fulfillment.
    expect(w.findAll('[data-testid="audit-line-location"]').map((l) => l.text())).toEqual(['Chicago · 58', 'IF7456843 · Chicago · 58'])
    // DAR-UI-081 (Aditi: "remove the click and detail page"): a line opens nothing, and has no page: its id opens its order.
    expect(w.find('button[data-testid="audit-order-line"]').exists()).toBe(false)
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-2' }
    await flushPromises()
    expect(w.findAll('[data-testid="audit-order-line"]')).toHaveLength(2)
    expect(w.get('[data-testid="audit-finding-eyebrow"]').text()).toBe('R2 · Order M1168785')

    // DAR-UI-079. Resolve on the order re-checks the line holding it up, not the order id.
    f.verifyAuditFinding.mockResolvedValue({ ok: true, submitted: true } as never)
    await w.get('[data-testid="audit-verify-finding"]').trigger('click')
    expect(f.verifyAuditFinding).toHaveBeenCalledWith({ findingId: 'F-1' })
    w.unmount()
  })

  // DAR-BE-250 (Aditi: "earliest step wins"). An order broken at two steps counts at the earliest; the later step's
  // finding is listed under it, and the later statement says how many of its findings sit under an earlier step.
  it('lists a later step\'s finding on the same order under the earlier one, and counts it there only', async () => {
    const doc = report()
    const r2 = doc.categories.orders!.statements.R2!
    r2.waiting = 1
    r2.findings = [{ id: 'M1210830', kind: 'order', order: 'M1210830', headline: 'Order M1210830: line 1 is in HotWax\'s brokering queue',
      state: 'open', firstFound: '2026-10-02', ageDays: 6, difference: null, next: 'darpan findings show F-1', records: {}, cause: 'In HotWax\'s brokering queue',
      lines: [{ id: 'F-1', headline: 'Line M1210830/01 is open in NetSuite', state: 'open', firstFound: '2026-10-02', ageDays: 6, difference: null, next: '',
        cause: 'In HotWax\'s brokering queue', held: false, records: { OMS: { orderItem: [{ id: 'M1210830/01', internalId: null, status: 'Approved' }] } } }],
      waiting: [{ statement: 'R1', id: 'M1210830', headline: 'Order M1210830: line 2 is completed in HotWax and not billed in NetSuite', cause: 'Held by a backordered line' }] }]
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'M1210830' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.findAll('[data-testid="audit-waiting"]').map((row) => row.text())).toEqual([expect.stringMatching(/^R1\s*Held by a backordered line/)])
    liveRoute.query = { category: 'orders', statement: 'R2' }
    await flushPromises()
    expect(w.get('[data-testid="audit-statement-counts"]').text()).toBe('2 open · 0 new · 0 fixed today · 1 under an earlier step')
    w.unmount()
  })

  // DAR-BE-254 (Aditi on RAILS #1028236: "it says R4 here.. shouldnt it be the SKU"): a waiting finding that names its
  // item leads with it; the statement follows.
  it('names the item a waiting finding is about, then its statement', async () => {
    const doc = report()
    const r2 = doc.categories.orders!.statements.R2!
    r2.waiting = 1
    r2.findings = [{ id: 'M1210830', kind: 'order', order: 'M1210830', headline: 'Order M1210830: line 1 is in HotWax\'s brokering queue',
      state: 'open', firstFound: '2026-10-02', ageDays: 6, difference: null, next: 'darpan findings show F-1', records: {}, cause: 'In HotWax\'s brokering queue',
      lines: [{ id: 'F-1', headline: 'Line M1210830/01 is open in NetSuite', state: 'open', firstFound: '2026-10-02', ageDays: 6, difference: null, next: '',
        cause: 'In HotWax\'s brokering queue', held: false, records: { OMS: { orderItem: [{ id: 'M1210830/01', internalId: null, status: 'Approved' }] } } }],
      waiting: [{ statement: 'R4', id: 'F-142790', headline: 'Order 165068: line 2 is completed in HotWax and not billed in NetSuite',
        cause: 'Sold in store; NetSuite has no stock at that store', item: '889C-369B-82848284:S' }] }]
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'M1210830' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.findAll('[data-testid="audit-waiting"]').map((row) => row.text()))
      .toEqual([expect.stringMatching(/^889C-369B-82848284:S\s*Sold in store; NetSuite has no stock at that store\s*R4$/)])
    w.unmount()
  })

  // DAR-UI-118 (Dolls Kill DK5153827). The morning's report keeps a line fixed that day beside the order's open one; the
  // order reads Open, so its detail opens the open line, not the fixed one listed first.
  it('opens an order\'s open line when a line fixed that morning is listed first', async () => {
    const doc = report()
    const line = (id: string, state: 'open' | 'fixed') => ({ id, headline: `Order DK1 is not in NetSuite (${id})`, state,
      firstFound: '2026-10-02', ageDays: 1, difference: null, next: '', cause: null, held: false, records: {} })
    doc.categories.orders!.statements.R2!.findings = [{ id: 'DK1', kind: 'order', order: 'DK1', headline: 'Order DK1 is not in NetSuite',
      state: 'open', firstFound: '2026-10-02', ageDays: 1, difference: null, next: '', records: {}, cause: null, stuck: [],
      lines: [line('F-3', 'fixed'), line('F-4', 'open')] }]
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'DK1' }
    mount(AuditReportPage)
    await flushPromises()
    expect(f.getAuditFinding).toHaveBeenLastCalledWith({ findingId: 'F-4' }, expect.anything())
    expect(f.getAuditFinding).not.toHaveBeenCalledWith({ findingId: 'F-3' }, expect.anything())
  })

  // DAR-UI-075. An order past the report's 50 (a reload, a link) is found by reading the statement's orders first.
  it('opens an order the report does not list by reading the statement\'s orders', async () => {
    const line = { id: 'F-7', headline: 'Item M77/01 is completed in HotWax and not billed in NetSuite', state: 'open' as const,
      firstFound: '2026-10-02', ageDays: 6, difference: null, next: '', cause: null, held: false,
      records: { OMS: { orderItem: [{ id: 'M77/01', internalId: null, status: 'Completed' }] } } }
    f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [{ id: 'M77', kind: 'order', order: 'M77',
      headline: 'Order M77: line 1 is completed in HotWax and not billed in NetSuite', state: 'open', firstFound: '2026-10-02',
      ageDays: 6, difference: null, next: '', records: {}, cause: null, stuck: [], lines: [line], statement: 'R2', category: 'orders' }] } as never)
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'M77' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(f.getAuditFindingsByOrder).toHaveBeenLastCalledWith({ audit: 'month-close', statement: 'R2', period: '2026-10', date: '2026-10-08' }, expect.anything())
    expect(f.getAuditFinding).toHaveBeenLastCalledWith({ findingId: 'F-7' }, expect.anything())
    expect(f.getAuditFinding).not.toHaveBeenCalledWith({ findingId: 'M77' }, expect.anything())
    expect(w.get('[data-testid="audit-finding-headline"]').text()).toBe('Line 1 is completed in HotWax and not billed in NetSuite')
  })

  // DAR-UI-099 (Aditi: "always make sure all lines are present within the order... in the case of store credit, a store
  // credit line item is added"). gorjana M1132010: line 01 is the finding, line 02 is still approved (R1 never checked it),
  // and NetSuite carries "Store Credit - Redemption". Every line is listed; the two with no finding come after, quieter.
  it('lists every line of the order, the ones with no finding and NetSuite\'s store-credit line too', async () => {
    const line = { id: 'F-7', headline: 'Item M1132010/01 is completed in HotWax and not billed in NetSuite', state: 'open' as const,
      firstFound: '2026-10-02', ageDays: 6, difference: null, next: '', cause: null, held: false,
      records: { OMS: { orderItem: [{ id: 'M1132010/01', internalId: null, status: 'Completed', sku: '203-104-G' }] } } }
    f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [{ id: 'M1132010', kind: 'order', order: 'M1132010',
      headline: 'Order M1132010: line 1 is completed in HotWax and not billed in NetSuite', state: 'open', firstFound: '2026-10-02',
      ageDays: 6, difference: null, next: '', records: {}, cause: null, stuck: [], lines: [line], statement: 'R2', category: 'orders',
      orderLines: [
        { line: '1', item: 'M1132010/01', sku: '203-104-G', status: 'Completed', finding: 'F-7', state: 'open' },
        { line: '2', item: 'M1132010/02', sku: '212-120-G', status: 'Approved', quantity: 2, setAside: true },
        { system: 'NetSuite', item: 'Store Credit - Redemption', itemType: 'Payment', amount: { amount: '-89.30', currency: null } },
      ] }] } as never)
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'M1132010' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.findAll('[data-testid="audit-order-line"]')).toHaveLength(1)
    expect(w.findAll('[data-testid="audit-order-other-line"]').map((l) => l.findAll('span').map((s) => s.text()).filter(Boolean))).toEqual([
      ['212-120-G', 'Approved · 2 units'],
      ['Store Credit - Redemption', 'NetSuite · Payment · -89.30'],
    ])
    expect(w.text()).toContain('Lines 3')
  })

  // DAR-OPS-029 S99-012. A read keeps 60 lines of an order per side; the report says how many more each system has, so an
  // order past the cap never reads as whole. Absent (above) when none were left off.
  it('says how many more lines each system has when the read left some of the order off', async () => {
    const line = { id: 'F-8', headline: 'Item M88/01 is completed in HotWax and not billed in NetSuite', state: 'open' as const,
      firstFound: '2026-10-02', ageDays: 6, difference: null, next: '', cause: null, held: false,
      records: { OMS: { orderItem: [{ id: 'M88/01', internalId: null, status: 'Completed', sku: '203-104-G' }] } } }
    f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [{ id: 'M88', kind: 'order', order: 'M88',
      headline: 'Order M88: line 1 is completed in HotWax and not billed in NetSuite', state: 'open', firstFound: '2026-10-02',
      ageDays: 6, difference: null, next: '', records: {}, cause: null, stuck: [], lines: [line], statement: 'R2', category: 'orders',
      orderLines: [{ line: '1', item: 'M88/01', sku: '203-104-G', status: 'Completed', finding: 'F-8', state: 'open' }],
      orderLinesOmitted: { NetSuite: 1, OMS: 12 } }] } as never)
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'M88' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.findAll('[data-testid="audit-order-other-line"]').map((l) => l.findAll('span').map((s) => s.text()).filter(Boolean))).toEqual([
      ['1 more line', 'Not read from NetSuite'],
      ['12 more lines', 'Not read from OMS'],
    ])
  })

  // DAR-UI-072. JSON exports: the morning's report, every page of a statement's findings, the open finding.
  it('exports the report, a statement\'s findings and the open finding as JSON', async () => {
    const download = vi.mocked(downloadTextFile)
    download.mockReset()
    const summary = (id: string, item: string) => ({ id, headline: id, state: 'open', firstFound: '2026-10-02', ageDays: 6,
      difference: null, next: '', records: { OMS: { orderItem: [{ id: item, internalId: null, status: null }] } } })
    f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [summary('F-1', 'M1/01'), summary('F-9', 'M2/01')] } as never)
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()

    await w.get('[data-testid="audit-export-report"]').trigger('click')
    expect(download).toHaveBeenLastCalledWith('month-close-2026-10-08.json', JSON.stringify(report(), null, 2), 'application/json')

    await w.get('[data-testid="audit-export-findings"]').trigger('click')
    await flushPromises()
    expect(f.getAuditFindingsByOrder).toHaveBeenLastCalledWith({ audit: 'month-close', statement: 'R2', period: '2026-10', date: '2026-10-08' }, expect.anything())
    const [name, text] = download.mock.lastCall!
    expect(name).toBe('month-close-2026-10-R2-findings.json')
    const doc = JSON.parse(text)
    expect([doc.audit, doc.period, doc.statement]).toEqual(['month-close', '2026-10', 'R2'])
    expect(doc.findings.map((item: { id: string; order: string }) => [item.id, item.order])).toEqual([['F-1', 'M1'], ['F-9', 'M2']])

    await w.get('[data-testid="audit-export-finding"]').trigger('click')
    expect(download).toHaveBeenLastCalledWith('F-1.json', JSON.stringify(findingDocument, null, 2), 'application/json')
  })

  // DAR-UI-072. Each system's bar on a check downloads what that system's read wrote that morning.
  it('downloads a check\'s extract for one system', async () => {
    const download = vi.mocked(downloadTextFile)
    download.mockReset()
    f.getAuditCheckExtracts.mockResolvedValue({ ok: true, extracts: [
      { system: 'NetSuite', records: 3311, filePath: 'reconciliation-runs/GORJANA/ns.json' }] } as never)
    vi.mocked(reconciliationFacade.getGeneratedOutput).mockResolvedValue({ ok: true,
      outputFile: { contentText: '[{"tranId":"INV1"}]', contentType: 'application/json' } } as never)
    liveRoute.query = { category: 'orders', statement: 'R2' }
    const w = mount(AuditReportPage)
    await flushPromises()

    await w.get('[data-testid="audit-extract-NetSuite"]').trigger('click')
    await flushPromises()
    expect(f.getAuditCheckExtracts).toHaveBeenCalledWith(
      { audit: 'month-close', check: 'invoices-without-etail-id', date: '2026-10-08', period: '2026-10' }, expect.anything())
    expect(reconciliationFacade.getGeneratedOutput).toHaveBeenCalledWith({ fileName: 'reconciliation-runs/GORJANA/ns.json', format: 'json' })
    expect(download).toHaveBeenLastCalledWith('month-close-2026-10-08-invoices-without-etail-id-NetSuite.json', '[{"tranId":"INV1"}]', 'application/json')
  })

  it('says so when a check\'s run kept no extract', async () => {
    f.getAuditCheckExtracts.mockResolvedValue({ ok: true, extracts: [] } as never)
    liveRoute.query = { category: 'orders', statement: 'R2' }
    const w = mount(AuditReportPage)
    await flushPromises()
    await w.get('[data-testid="audit-extract-NetSuite"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="audit-export-error"]').text()).toContain('No NetSuite extract')
  })

  // DAR-UI-073. The pill decides what every column counts and lists.
  it('counts and lists what the picked pill shows, in every column', async () => {
    const rows = async (w: ReturnType<typeof mount>) => {
      await openCauses(w)
      return w.findAll('[data-testid="audit-finding-row"]').map((row) => row.attributes('title'))
    }
    liveRoute.query = { show: 'open', category: 'orders', statement: 'R2' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(await rows(w)).toEqual(['F-1', 'F-2'])
    expect(w.get('[data-testid="audit-findings-count"]').text()).toBe('2')

    liveRoute.query = { category: 'orders', statement: 'R2' }
    await flushPromises()
    expect(await rows(w)).toEqual(['F-1', 'F-2'])
    expect(w.get('[data-testid="audit-findings-count"]').text()).toBe('2')
  })

  // DAR-UI-089 (Aditi: "make the finding categories collapsable"). DAR-UI-091 (Aditi: "by default collapsed").
  it('folds a cause\'s findings under its heading until it is opened', async () => {
    const doc = report()
    doc.categories.orders!.statements.R2!.findings.forEach((item) => Object.assign(item, { cause: 'Invoice unpaid' }))
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    const rows = (w: ReturnType<typeof mount>) => w.findAll('[data-testid="audit-finding-row"]').map((row) => row.attributes('title'))
    liveRoute.query = { category: 'orders', statement: 'R2' }
    const w = mount(AuditReportPage)
    await flushPromises()
    const group = w.get('[data-testid="audit-findings-group"]')
    expect(group.text()).toContain('Invoice unpaid')
    expect(group.text()).toContain('2')
    expect(group.attributes('aria-expanded')).toBe('false')
    expect(rows(w)).toEqual([])
    await group.trigger('click')
    expect(w.get('[data-testid="audit-findings-group"]').attributes('aria-expanded')).toBe('true')
    expect(rows(w)).toEqual(['F-1', 'F-2'])
    await w.get('[data-testid="audit-findings-group"]').trigger('click')
    expect(rows(w)).toEqual([])

    // The open finding stays in view under its folded heading.
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-2' }
    await flushPromises()
    expect(rows(w)).toEqual(['F-2'])
  })

  it('reads the next statement\'s rest when it is picked while the last one\'s read is still out', async () => {
    const doc = report()
    const statements = doc.categories.orders!.statements
    ;[statements.R2!, statements.R3!].forEach((statement) => {
      statement.counts = counts(3)
      statement.findingsOmitted = 1
    })
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    const summary = (id: string) => ({ id, headline: `Invoice ${id} has no Etail id`, state: 'open', firstFound: '2026-10-08',
      ageDays: 0, records: {}, difference: null, next: '' })
    let answerR2: (value: unknown) => void = () => {}
    f.getAuditFindingsByOrder.mockImplementation(((params: { statement?: string }) => params.statement === 'R2'
      ? new Promise((resolve) => (answerR2 = resolve))
      : Promise.resolve({ ok: true, findings: [summary('F-30'), summary('F-31')] })) as never)
    liveRoute.query = { category: 'orders', statement: 'R2' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.find('[data-testid="audit-findings-loading"]').exists()).toBe(true)

    liveRoute.query = { category: 'orders', statement: 'R3' }
    await flushPromises()
    expect(f.getAuditFindingsByOrder).toHaveBeenLastCalledWith({ audit: 'month-close', statement: 'R3', period: '2026-10', date: '2026-10-08' }, expect.anything())
    // R2's read answering late changes nothing on R3.
    answerR2({ ok: true, findings: [summary('F-20'), summary('F-21')] })
    await flushPromises()
    await openCauses(w)
    const rows = w.findAll('[data-testid="audit-finding-row"]').map((row) => row.attributes('title'))
    expect(rows).toEqual(expect.arrayContaining(['F-30', 'F-31']))
    expect(rows).not.toContain('F-20')
    expect(w.find('[data-testid="audit-findings-loading"]').exists()).toBe(false)
    w.unmount()
  })

  it('asks only for the picked pill\'s findings when it reads the rest', async () => {
    const doc = report()
    doc.categories.orders!.statements.R2!.counts = counts(4)
    doc.categories.orders!.statements.R2!.findingsOmitted = 2
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [] } as never)
    liveRoute.query = { show: 'open', category: 'orders', statement: 'R2' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(f.getAuditFindingsByOrder).toHaveBeenLastCalledWith({ audit: 'month-close', statement: 'R2', period: '2026-10', date: '2026-10-08', state: 'open' }, expect.anything())
    w.unmount()
  })

  // DAR-UI-073. The toolbar's search, cause and age narrow the whole board, over every finding of the period.
  it('narrows the whole board by a search, a cause and an age', async () => {
    const item = (id: string, statement: string, invoice: string, cause: string | null, ageDays: number) => ({
      id, headline: `Invoice ${invoice} has no Etail id`, state: 'open', firstFound: '2026-10-02', ageDays, difference: null, next: '',
      audit: 'month-close', period: '2026-10', statement, category: 'orders', cause,
      records: { NetSuite: { invoice: [{ id: invoice, internalId: null, status: null }] } } })
    f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [
      item('F-1', 'R2', 'INV1', 'Never reached NetSuite', 6), item('F-2', 'R2', 'INV2', 'Backordered in NetSuite', 0),
      item('F-9', 'R3', 'INV9', 'Backordered in NetSuite', 9)] } as never)
    const rows = async (w: ReturnType<typeof mount>) => {
      await openCauses(w)
      return w.findAll('[data-testid="audit-finding-row"]').map((row) => row.attributes('title'))
    }
    const badges = (w: ReturnType<typeof mount>) => w.findAll('[data-testid="audit-statement-row-orders"]').map((row) => row.text())

    liveRoute.query = { category: 'orders', statement: 'R2', q: 'inv2' }
    const w = mount(AuditReportPage)
    await flushPromises()
    // DAR-UI-171: the groups read the morning on show, so they count what its header counts.
    expect(f.getAuditFindingsByOrder).toHaveBeenLastCalledWith({ audit: 'month-close', period: '2026-10', date: '2026-10-08' }, expect.anything())
    expect(await rows(w)).toEqual(['F-2'])
    expect(w.get('[data-testid="audit-findings-count"]').text()).toBe('1')
    expect(badges(w)).toEqual([expect.stringContaining('R2')])
    // Pages earlier tests mounted are still live; count only what the later picks ask for.
    const reads = f.getAuditFindingsByOrder.mock.calls.length

    liveRoute.query = { category: 'orders', statement: 'R3', cause: 'Backordered in NetSuite' }
    await flushPromises()
    expect(await rows(w)).toEqual(['F-9'])
    expect(badges(w).length).toBe(2)

    liveRoute.query = { category: 'orders', statement: 'R2', age: '7' }
    await flushPromises()
    expect(await rows(w)).toEqual([])
    liveRoute.query = { category: 'orders', statement: 'R3', age: '7' }
    await flushPromises()
    expect(await rows(w)).toEqual(['F-9'])
    // One read of the period serves every filter.
    expect(f.getAuditFindingsByOrder.mock.calls.length).toBe(reads)

    await w.get('[data-testid="audit-search"]').setValue('SO7330652')
    await w.get('[data-testid="audit-search"]').trigger('change')
    expect(replace).toHaveBeenLastCalledWith({ query: expect.objectContaining({ q: 'SO7330652', finding: undefined }) })
  })

  // DAR-UI-068. A pick changes only ?category, ?statement or ?finding; the report on screen is still the one to show.
  it('asks for the report once while columns are picked', async () => {
    mount(AuditReportPage)
    await flushPromises()
    // Pages earlier tests mounted are still live, so count only what the picks ask for.
    const before = f.getAuditReport.mock.calls.length
    liveRoute.query = { category: 'orders' }
    await flushPromises()
    liveRoute.query = { category: 'orders', statement: 'R3' }
    await flushPromises()
    expect(f.getAuditReport.mock.calls.length).toBe(before)
  })

  // DAR-UI-067. On an older month the list still starts at the report date's month, so the way back is there.
  it('keeps the current month on the list while an older one is on show', async () => {
    const doc = report()
    doc.report.period = '2026-08'
    f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
    const w = mount(AuditReportPage)
    await flushPromises()
    // DAR-UI-073: the toolbar's cause and age selects come first; take the period's by its test id.
    const select = w.findAllComponents({ name: 'AppSelect' }).find((c) => c.props('testId') === 'audit-period')!
    expect(select.props('options').map((o: { value: string }) => o.value)).toEqual(['2026-10', '2026-09', '2026-08'])
  })

  // DAR-UI-063. Play and the settings gear, as a lifecycle run's page carries them.
  it('carries play and the settings gear, each opening its own page for this audit', async () => {
    const w = mount(AuditReportPage)
    await flushPromises()
    // Beside the name, so a long audit cannot push them below the fold.
    expect(w.get('.audit-hero-title').find('[data-testid="audit-run-button"]').exists()).toBe(true)
    const play = w.get('[data-testid="audit-run-button"]')
    expect(play.attributes('aria-label')).toBe('Run audit')
    expect(play.attributes('aria-disabled')).toBeUndefined()
    expect(play.attributes('data-needs')).toBe('run')
    expect(JSON.parse(play.attributes('data-to') ?? '{}')).toEqual({ name: 'audit-run-start', params: { audit: 'month-close' }, query: {} })
    const gear = w.get('[data-testid="audit-settings-button"]')
    expect(gear.attributes('aria-label')).toBe('Audit settings')
    expect(JSON.parse(gear.attributes('data-to') ?? '{}')).toEqual({ name: 'audit-settings', params: { audit: 'month-close' }, query: {} })
  })

  // DAR-UI-063. A played range is said beside the period, so the findings are not read as the whole month's.
  it('says which days the checks read when a person played a range, and nothing when they read the period', async () => {
    const played = report()
    for (const category of Object.values(played.categories)) {
      for (const statement of Object.values(category.statements)) {
        statement.checks = statement.checks.map((check) => ({ ...check, window: { from: '2026-10-01', thru: '2026-10-05' } }))
      }
    }
    f.getAuditReport.mockResolvedValue({ ok: true, report: played } as never)
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.get('[data-testid="audit-window"]').text()).toBe('Oct 1 – 8 · read Oct 1 – 5')

    const morning = report()
    for (const category of Object.values(morning.categories)) {
      for (const statement of Object.values(category.statements)) {
        statement.checks = statement.checks.map((check) => ({ ...check, window: { from: '2026-10-01', thru: '2026-10-08' } }))
      }
    }
    f.getAuditReport.mockResolvedValue({ ok: true, report: morning } as never)
    const w2 = mount(AuditReportPage)
    await flushPromises()
    expect(w2.get('[data-testid="audit-window"]').text()).toBe('Oct 1 – 8')
  })

  it('hands the period and date on, so coming back shows the same morning, but not the open finding', async () => {
    liveRoute.query = { period: '2026-09', date: '2026-09-30', finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()
    const query = { period: '2026-09', date: '2026-09-30' }
    expect(JSON.parse(w.get('[data-testid="audit-run-button"]').attributes('data-to') ?? '{}').query).toEqual(query)
    expect(JSON.parse(w.get('[data-testid="audit-settings-button"]').attributes('data-to') ?? '{}').query).toEqual(query)
  })

  // DAR-BE-123. Resolve re-checks the finding in the background and reads it again until its last check moves.
  // DAR-UI-104/108: the agent is a tab on the board's deepest column, told the audit by code and the finding open.
  it('has no Agent tab unless the agent is on for the person and their grant is live', async () => {
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    for (const status of [
      { state: 'AGENT_OFF', grantState: 'LIVE', canApprove: true },
      { state: 'AGENT_UNAVAILABLE', grantState: 'LIVE', canApprove: true },
      { state: 'ON', grantState: 'NOT_GRANTED', canApprove: true },
      { state: 'ON', grantState: 'EXPIRED', canApprove: true },
    ] as const) {
      vi.mocked(agentFacade.getAgentStatus).mockResolvedValueOnce(status)
      const w = mount(AuditReportPage)
      await flushPromises()
      expect(w.find('[data-testid="audit-tab-agent"]').exists(), JSON.stringify(status)).toBe(false)
      expect(w.findComponent(AuditAgentPanel).exists()).toBe(false)
      expect(w.find('[data-testid="audit-finding-headline"]').exists()).toBe(true)
    }
    vi.mocked(agentFacade.getAgentStatus).mockRejectedValueOnce(new Error('denied'))
    const failed = mount(AuditReportPage)
    await flushPromises()
    expect(failed.find('[data-testid="audit-tab-agent"]').exists()).toBe(false)
  })

  // DAR-UI-144. An acknowledgement saved or reopened moves the row between Open and Acknowledged: the report and the open
  // finding are read again, quietly, the page staying on screen.
  it('reads the report and the finding again quietly once a row is acknowledged or reopened', async () => {
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(f.getAuditReport).toHaveBeenCalledTimes(1)
    const findingReads = f.getAuditFinding.mock.calls.length
    w.findComponent(AuditColumns).vm.$emit('acknowledged', 'F-1', 1)
    await flushPromises()
    expect(f.getAuditReport).toHaveBeenCalledTimes(2)
    expect(f.getAuditFinding.mock.calls.length).toBeGreaterThan(findingReads)
    expect(w.find('[data-testid="audit-finding-headline"]').exists()).toBe(true)
  })

  // DAR-UI-155 (Aditi: "UI changes should always be immediate.. backend can do its thing"). The row and the pills move the
  // moment the board says so, with no read; a refusal puts them back; once saved, the reload's word replaces the patch.
  it('moves an acknowledged row and the pill counts at once, and puts them back if the backend refuses', async () => {
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.get('[data-testid="audit-filter-open"]').text()).toBe('2 open')
    const ack = { note: 'Refunded', by: { id: 'U1', label: 'Sam R.' }, at: '2026-10-08T09:00:00', remindOn: null, reminded: false }
    const columns = w.findComponent(AuditColumns)
    columns.vm.$emit('acknowledging', 'F-1', ack, null, 1)
    await w.vm.$nextTick()
    expect(f.getAuditReport).toHaveBeenCalledTimes(1)
    expect(w.get('[data-testid="audit-filter-open"]').text()).toBe('1 open')
    expect(w.get('[data-testid="audit-filter-acknowledged"]').text()).toBe('1 acknowledged')
    expect(columns.props('report').categories.orders!.statements.R2!.findings[0]!.acknowledgement).toEqual(ack)

    // Refused: the row shows what the backend holds at once, the page reads again, and nothing is said twice.
    columns.vm.$emit('ackFailed', 'F-1', 'Finding F-1 is fixed', true, null, 1)
    await w.vm.$nextTick()
    expect(w.get('[data-testid="audit-filter-open"]').text()).toBe('2 open')
    await flushPromises()
    expect(f.getAuditReport).toHaveBeenCalledTimes(2)
    expect(useMascotStore().warnings).toEqual([])

    // Refused after the person moved to another finding: the mascot says it.
    columns.vm.$emit('acknowledging', 'F-1', ack, null, 2)
    columns.vm.$emit('ackFailed', 'F-1', 'Finding F-1 is fixed', false, null, 2)
    await flushPromises()
    expect(useMascotStore().warnings[0]).toMatchObject({ id: 'audit-ack-F-1', body: 'Finding F-1 is fixed' })

    // Saved: the patch stays until the reload is in, then the reload's word is the one shown.
    columns.vm.$emit('acknowledging', 'F-1', ack, null, 3)
    const saved = report()
    saved.categories.orders!.statements.R2!.findings[0]!.acknowledgement = ack
    saved.summary = { ...saved.summary, open: 1, acknowledged: 1 }
    f.getAuditReport.mockResolvedValue({ ok: true, report: saved } as never)
    columns.vm.$emit('acknowledged', 'F-1', 3)
    await flushPromises()
    // The first read, one after each refusal, and this one.
    expect(f.getAuditReport).toHaveBeenCalledTimes(4)
    expect(w.get('[data-testid="audit-filter-open"]').text()).toBe('1 open')
    expect(w.get('[data-testid="audit-filter-acknowledged"]').text()).toBe('1 acknowledged')
  })

  // DAR-UI-144 (review I2). The filters' read is cached on the morning, which an acknowledgement leaves as it was: it is read
  // again, so the narrowed row reads Acknowledged.
  it('reads the filters\' list again once a row is acknowledged, so the narrowed row says so', async () => {
    const item = (acknowledgement: unknown) => ({
      id: 'F-2', headline: 'Invoice INV2 has no Etail id', state: 'open', firstFound: '2026-10-08', ageDays: 0, difference: null, next: '',
      audit: 'month-close', period: '2026-10', statement: 'R2', category: 'orders', cause: 'No Etail id', acknowledgement,
      records: { NetSuite: { invoice: [{ id: 'INV2', internalId: null, status: null }] } } })
    f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [item(null)] } as never)
    liveRoute.query = { category: 'orders', statement: 'R2', q: 'inv2' }
    const w = mount(AuditReportPage)
    await flushPromises()
    await openCauses(w)
    expect(w.findAll('[data-testid="audit-finding-row"]').map((row) => row.attributes('title'))).toEqual(['F-2'])
    expect(w.find('[data-testid="audit-finding-ack"]').exists()).toBe(false)
    const reads = f.getAuditFindingsByOrder.mock.calls.length

    f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [item({
      note: 'Refunded', by: { id: 'U1', label: 'Sam R.' }, at: '2026-10-08T09:00:00-07:00', remindOn: '2026-10-13', reminded: false })] } as never)
    w.findComponent(AuditColumns).vm.$emit('acknowledged', 'F-1', 1)
    await flushPromises()
    await openCauses(w)
    expect(f.getAuditFindingsByOrder.mock.calls.length).toBe(reads + 1)
    expect(w.get('[data-testid="audit-finding-row"]').text()).toContain('Acknowledged')
    expect(w.get('[data-testid="audit-finding-ack"]').text()).toBe('Sam R. · Oct 8 · Refunded')
  })

  // DAR-BE-292 (Aditi's permissions sheet): only editors and tenant admins talk to the agent, so no one else gets the tab.
  it('has no Agent tab for someone who cannot approve', async () => {
    vi.mocked(agentFacade.getAgentStatus).mockResolvedValue({ state: 'ON', grantState: 'LIVE', canApprove: false })
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.find('[data-testid="audit-tab-agent"]').exists()).toBe(false)
  })

  // DAR-BE-292: a view-only member sees the report and the finding; DAR-UI-173: play, Retry and Resolve stay, disabled.
  it('keeps play, Retry and Resolve on the page, disabled, without run access', async () => {
    permissions.canRunActiveTenantReconciliation = false
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.find('[data-testid="audit-finding-headline"]').exists()).toBe(true)
    const play = w.get('[data-testid="audit-run-button"]')
    expect(play.attributes('aria-disabled')).toBe('true')
    expect(play.attributes('href')).toBeUndefined()
    expect(play.attributes('data-to')).toBeUndefined()
    expect(play.attributes('data-needs')).toBe('run')
    expect(play.attributes('aria-label')).toBe('Run audit')
    const resolve = w.get('[data-testid="audit-verify-finding"]')
    expect(resolve.attributes('disabled')).toBeDefined()
    expect(resolve.attributes('data-needs')).toBe('run')
    expect(w.getComponent(AuditColumns).props('canResolve')).toBe(false)
  })

  // DAR-UI-173: on today's morning, Retry shows whatever the role; without run access it is disabled and submits nothing.
  it('keeps Retry on today\'s check that did not run, disabled, without run access', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-08T18:00:00Z'))
    try {
      permissions.canRunActiveTenantReconciliation = false
      const doc = report()
      const r2 = doc.categories.orders!.statements.R2!
      r2.status = 'notRun'
      r2.checks = [{ ...r2.checks[0]!, status: 'notRun', reason: 'The compare failed: UNRESOLVED_COLUMN' }]
      f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
      const w = mount(AuditReportPage)
      await flushPromises()
      expect(w.getComponent(AuditColumns).props('retryable')).toBe(true)
      const retry = w.get('[data-testid="audit-retry-check-invoices-without-etail-id"]')
      expect(retry.attributes('disabled')).toBeDefined()
      expect(retry.attributes('data-needs')).toBe('run')
      await retry.trigger('click')
      await flushPromises()
      expect(f.retryAuditCheck).not.toHaveBeenCalled()
      w.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('puts the agent in a tab beside the finding, kept in the URL, with this audit, the open finding and the right to approve', async () => {
    vi.mocked(agentFacade.getAgentStatus).mockResolvedValue({ state: 'ON', grantState: 'LIVE', canApprove: true })
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()

    expect(w.get('[data-testid="audit-tab-detail"]').text()).toBe('Finding')
    expect(w.get('[data-testid="audit-tab-detail"]').attributes('aria-selected')).toBe('true')
    expect(w.find('[data-testid="audit-finding-headline"]').exists()).toBe(true)
    const panel = w.getComponent(AuditAgentPanel)
    expect(panel.props()).toMatchObject({ auditCode: 'month-close', findingId: 'F-1', tenantId: report().report.tenant.id,
      auditName: report().report.audit.name, canApprove: true })
    expect(w.get('[data-testid="audit-agent-slot"]').isVisible()).toBe(false)

    await w.get('[data-testid="audit-tab-agent"]').trigger('click')
    expect(replace).toHaveBeenLastCalledWith({ query: { category: 'orders', statement: 'R2', finding: 'F-1', tab: 'agent' } })

    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1', tab: 'agent' }
    const open = mount(AuditReportPage)
    await flushPromises()
    expect(open.get('[data-testid="audit-tab-agent"]').attributes('aria-selected')).toBe('true')
    expect(open.get('[data-testid="audit-agent-slot"]').isVisible()).toBe(true)
    expect(open.find('[data-testid="audit-finding-headline"]').exists()).toBe(false)
    // DAR-UI-145: the tab covers the finding, so the panel pins it.
    expect(open.getComponent(AuditAgentPanel).props('card')).toMatchObject({ findingId: 'F-1' })
    expect(open.find('[data-testid="agent-finding-card"]').exists()).toBe(true)
    await open.get('[data-testid="audit-tab-detail"]').trigger('click')
    expect(replace).toHaveBeenLastCalledWith({ query: { category: 'orders', statement: 'R2', finding: 'F-1', tab: undefined } })
  })

  // DAR-BE-368 (Aditi: "include the line item details, expecially the SKU", "show both shopify and HW"). DAR-BE-371: the
  // lines of the systems the check compares only (R2 compares NetSuite), so the Shopify line beside it is left out.
  it("lists an order finding's lines by SKU with each compared system's word for them, and no Lines when the records carry none", async () => {
    const withLines = { ...findingDocument, finding: { ...findingDocument.finding, records: {
      Shopify: { order: [{ id: '19007848448310', internalId: null, status: 'Unfulfilled', lines: [{ id: '71', sku: 'SKU-A', name: 'Anorak', quantity: 2, status: 'Unfulfilled' }] }] },
      NetSuite: { salesOrder: [{ id: 'SO1', internalId: null, status: 'Pending Fulfillment', lines: [{ id: '71', sku: 'SKU-A', name: null, quantity: 2, status: 'Pending Fulfillment' }] }] },
    } } }
    f.getAuditFinding.mockResolvedValue({ ok: true, finding: withLines } as never)
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()
    const lines = w.findAll('[data-testid="audit-record-line"]')
    expect(lines).toHaveLength(1)
    expect(lines[0]!.text()).toContain('SKU-A')
    expect(lines[0]!.text()).toContain('NetSuite Pending Fulfillment')
    expect(lines[0]!.text()).not.toContain('Shopify')
    expect(lines[0]!.text()).toContain('× 2')

    f.getAuditFinding.mockResolvedValue({ ok: true, finding: findingDocument } as never)
    const plain = mount(AuditReportPage)
    await flushPromises()
    expect(plain.find('[data-testid="audit-record-line"]').exists()).toBe(false)
  })

  // DAR-UI-145 (Aditi: "i like B"): a wide window keeps the finding in view with the agent in its own column beside it.
  it('on a wide window, opens the agent beside the finding: both in view, statements railed, one switch', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
    try {
      vi.mocked(agentFacade.getAgentStatus).mockResolvedValue({ state: 'ON', grantState: 'LIVE', canApprove: true })
      liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1', tab: 'agent' }
      const w = mount(AuditReportPage)
      await flushPromises()

      expect(w.find('[data-testid="audit-tab-agent"]').exists()).toBe(false)
      expect(w.get('[data-testid="audit-agent-toggle"]').attributes('aria-pressed')).toBe('true')
      expect(w.find('[data-testid="audit-finding-headline"]').exists()).toBe(true)
      expect(w.get('[data-testid="audit-agent-column"]').isVisible()).toBe(true)
      expect(w.findAllComponents(AuditAgentPanel)).toHaveLength(1)
      expect(w.getComponent(AuditAgentPanel).props('card')).toBeNull()
      expect(w.get('[data-testid="audit-columns"]').classes()).toContain('audit-columns--agent')
      const r2 = w.findAll('[data-testid="audit-statement-row-orders"]').find((row) => row.text().startsWith('R2'))
      expect(r2?.attributes('aria-label')).toMatch(/^R2, /)

      await w.get('[data-testid="audit-agent-toggle"]').trigger('click')
      expect(replace).toHaveBeenLastCalledWith({ query: { category: 'orders', statement: 'R2', finding: 'F-1', tab: undefined } })

      liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
      const shut = mount(AuditReportPage)
      await flushPromises()
      expect(shut.get('[data-testid="audit-agent-column"]').isVisible()).toBe(false)
      expect(shut.get('[data-testid="audit-columns"]').classes()).not.toContain('audit-columns--agent')
      expect(shut.find('[data-testid="audit-finding-headline"]').exists()).toBe(true)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  // DAR-UI-109: a waiting draft is marked on the board before anyone approves it.
  it('marks what waiting drafts would change: a reworded or switched statement, a new one, findings they close', async () => {
    vi.mocked(agentFacade.getAgentStatus).mockResolvedValue({ state: 'ON', grantState: 'LIVE', canApprove: true })
    liveRoute.query = { category: 'orders', statement: 'R2' }
    const w = mount(AuditReportPage)
    await flushPromises()
    await openCauses(w)
    expect(w.find('[data-testid="audit-statement-draft-R2"]').exists()).toBe(false)

    const statement = (text: string, active = true) => ({ id: 'R2', text, active })
    w.getComponent(AuditAgentPanel).vm.$emit('preview', [
      { proposalId: 'P1', kind: 'STATEMENT_EDIT', before: { statements: [statement('Every invoice carries the Etail id.')] },
        after: { statements: [statement('Every invoice carries the Etail id within a day.', false)] }, backtest: null },
      { proposalId: 'P2', kind: 'ADD_STATEMENT', before: { statements: [] },
        after: { statements: [{ id: 'R9', text: 'Every order is invoiced.', active: true }], add: { category: 'orders' } }, backtest: null },
      { proposalId: 'P3', kind: 'EXPECTED_CAUSES', before: {}, after: {}, backtest: { closed: ['F-1'] } },
    ])
    await flushPromises()
    expect(w.get('[data-testid="audit-statement-draft-R2"]').text()).toBe('reworded, off')
    expect(w.get('[data-testid="audit-statement-draft-new"]').text()).toContain('Every order is invoiced.')
    expect(w.get('[data-testid="audit-finding-closing"]').text()).toContain('a draft closes it')

    w.getComponent(AuditAgentPanel).vm.$emit('preview', [])
    await flushPromises()
    expect(w.find('[data-testid="audit-statement-draft-R2"]').exists()).toBe(false)
    expect(w.find('[data-testid="audit-statement-draft-new"]').exists()).toBe(false)
  })

  it('resolves a finding: re-checks it, waits for the check, and says it closed', async () => {
    vi.useFakeTimers()
    const heard: string[] = []
    const listener = (event: Event) => heard.push((event as CustomEvent<{ message: string }>).detail.message)
    document.addEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
    try {
      liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
      const w = mount(AuditReportPage)
      await flushPromises()
      f.verifyAuditFinding.mockResolvedValue({ ok: true, submitted: true } as never)
      const closed = { ...findingDocument, finding: { ...findingDocument.finding,
        status: { ...findingDocument.finding.status, state: 'fixed', lastChecked: '2026-10-24T13:05:00Z', closedAt: '2026-10-24T13:05:00Z' } } }
      // Keyed on the check having started, not on call order: under load the page's own first read can land after
      // this line, and a once-queue then hands it the "before" document and the first poll the closed one.
      let pollsSinceCheck = 0
      f.getAuditFinding.mockImplementation(async () => {
        if (f.verifyAuditFinding.mock.calls.length === 0) return { ok: true, finding: findingDocument } as never
        pollsSinceCheck += 1
        return { ok: true, finding: pollsSinceCheck >= 2 ? closed : findingDocument } as never
      })
      const reportCalls = f.getAuditReport.mock.calls.length

      await w.get('[data-testid="audit-verify-finding"]').trigger('click')
      expect(f.verifyAuditFinding).toHaveBeenCalledWith({ findingId: 'F-1' })
      expect(w.get('[data-testid="audit-verify-finding"]').attributes('disabled')).toBeDefined()
      await vi.advanceTimersByTimeAsync(3000)
      expect(heard).toEqual([])   // the first read is from before the check: keep waiting
      await vi.advanceTimersByTimeAsync(3000)
      await flushPromises()
      expect(heard).toEqual(['Resolved. The finding is closed.'])
      expect(w.find('[data-testid="audit-verify-finding"]').exists()).toBe(false)
      expect(f.getAuditReport.mock.calls.length).toBe(reportCalls + 1)
    } finally {
      document.removeEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
      vi.useRealTimers()
    }
  })

  // DAR-UI-116. Leaving the page mid-Resolve ends the wait: no more reads, nothing said over the next page. (A page
  // left polling read the next test's finding on a slow CI runner and handed it the closed document early.)
  it('stops waiting on a resolve once the page is left', async () => {
    vi.useFakeTimers()
    const heard: string[] = []
    const listener = (event: Event) => heard.push((event as CustomEvent<{ message: string }>).detail.message)
    document.addEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
    try {
      liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
      const w = mount(AuditReportPage)
      await flushPromises()
      f.verifyAuditFinding.mockResolvedValue({ ok: true, submitted: true } as never)
      await w.get('[data-testid="audit-verify-finding"]').trigger('click')
      const reads = f.getAuditFinding.mock.calls.length
      w.unmount()
      await vi.advanceTimersByTimeAsync(3000 * 61)
      expect(f.getAuditFinding.mock.calls.length).toBe(reads)
      expect(heard).toEqual([])
    } finally {
      document.removeEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
      vi.useRealTimers()
    }
  })

  it('says in words why a finding cannot be resolved', async () => {
    liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
    const w = mount(AuditReportPage)
    await flushPromises()
    const refusal = 'Finding F-1 cannot be re-checked: its check has no automation yet (play the audit once).'
    f.verifyAuditFinding.mockRejectedValue(new ApiCallError(refusal, 200, { result: { errors: [refusal] } }))
    const reads = f.getAuditFinding.mock.calls.length
    await w.get('[data-testid="audit-verify-finding"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="audit-finding-error"]').text()).toContain('its check has no automation yet')
    expect(f.getAuditFinding.mock.calls.length).toBe(reads)   // nothing to wait for
  })

  it('says once in the top pill that a run it started is under way', async () => {
    const heard: string[] = []
    const listener = (event: Event) => heard.push((event as CustomEvent<{ message: string }>).detail.message)
    document.addEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
    window.history.replaceState({ startedAudit: true }, '')
    mount(AuditReportPage)
    await flushPromises()
    expect(heard).toEqual(['Running. Findings arrive as each check finishes.'])
    expect((window.history.state as { startedAudit?: boolean }).startedAudit).toBeFalsy()
    mount(AuditReportPage)
    await flushPromises()
    expect(heard).toHaveLength(1)
    document.removeEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
  })

  it('says the peak-hours note instead when play started inside peak hours', async () => {
    const heard: string[] = []
    const listener = (event: Event) => heard.push((event as CustomEvent<{ message: string }>).detail.message)
    document.addEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
    window.history.replaceState({ startedAudit: true, peakNotice: 'Peak hours until 23:00.' }, '')
    mount(AuditReportPage)
    await flushPromises()
    expect(heard).toEqual(['Peak hours until 23:00.'])
    document.removeEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
  })

  it('says so in words when the audit does not exist', async () => {
    f.getAuditReport.mockResolvedValue({ ok: false, errors: ['Audit month-close was not found'] } as never)
    const w = mount(AuditReportPage)
    await flushPromises()
    expect(w.get('[data-testid="audit-page-error"]').text()).toContain('Audit month-close was not found')
    expect(w.find('[data-testid="audit-columns"]').exists()).toBe(false)
  })
  // DAR-UI-140 (DAR-BE-348). The board cut by priority as well as by record type, every level marked.
  describe('priorities', () => {
    const byLevel = (P0 = 0, P1 = 0, P2 = 0, KNOWN = 0) => ({ P0, P1, P2, KNOWN })
    const unit = (id: string, priority: 'P0' | 'P1' | 'P2' | 'KNOWN', extra: Record<string, unknown> = {}) => ({
      id, headline: `Invoice ${id} has no Etail id`, state: 'open' as const, firstFound: '2026-10-02', ageDays: 6, records: {},
      difference: null, next: '', priority, prioritySource: 'statement' as const, priorityReason: null, ...extra })
    // R2 at P1 with a Known order (its reason sets it), R3 at P2 with nothing, R11 at P0 with more than the report lists.
    function priorityReport(): AuditReport {
      const doc = report()
      const orders = doc.categories.orders!
      orders.counts = { ...counts(3), byPriority: byLevel(0, 2, 0, 1) }
      Object.assign(orders.statements.R2!, {
        priority: 'P1', counts: { ...counts(3), byPriority: byLevel(0, 2, 0, 1) },
        findings: [unit('F-1', 'P1', { cause: 'No Etail id' }), unit('F-2', 'P1', { cause: 'No Etail id' }), {
          ...unit('M9', 'KNOWN', { prioritySource: 'reason', priorityReason: 'Fraud cancel', priorityLine: 'F-9' }),
          kind: 'order', order: 'M9', headline: 'Order M9 was cancelled for fraud', cause: 'Fraud cancel', stuck: ['F-9'],
          lines: [{ ...unit('F-9', 'KNOWN'), cause: 'Fraud cancel', held: false }],
        }],
      })
      Object.assign(orders.statements.R3!, { priority: 'P2', counts: { ...counts(), byPriority: byLevel() } })
      doc.categories.returns = { label: 'Returns', counts: { ...counts(3), byPriority: byLevel(3) }, statements: {
        R11: { id: 'R11', text: 'Every return reaches NetSuite.', weight: 'firm', status: 'ran', reason: null, checks: [],
          counts: { ...counts(3), byPriority: byLevel(3) }, findings: [unit('F-11', 'P0')], findingsOmitted: 2, priority: 'P0' },
      } }
      doc.summary = { ...doc.summary, ...counts(6), byPriority: byLevel(3, 2, 0, 1) }
      return doc
    }

    beforeEach(() => {
      f.getAuditReport.mockResolvedValue({ ok: true, report: priorityReport() } as never)
      f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [] } as never)
    })

    it('starts the By switch on Record type and remembers Priority', async () => {
      const w = mount(AuditReportPage)
      await flushPromises()
      const by = w.get('[data-testid="audit-by"]')
      expect(by.attributes('role')).toBe('group')
      expect(by.attributes('aria-label')).toBe('By')
      expect(w.get('[data-testid="audit-by-type"]').text()).toBe('Record type')
      expect(w.get('[data-testid="audit-by-type"]').attributes('aria-pressed')).toBe('true')
      expect(w.get('[data-testid="audit-by-priority"]').text()).toBe('Priority')
      expect(w.get('[data-testid="audit-by-priority"]').attributes('aria-pressed')).toBe('false')
      expect(w.find('[data-testid="audit-category-P0"]').exists()).toBe(false)

      await w.get('[data-testid="audit-by-priority"]').trigger('click')
      expect(replace).toHaveBeenCalledWith({
        query: { by: 'priority', category: undefined, statement: undefined, finding: undefined, source: undefined },
      })
      expect(window.localStorage.getItem('darpan.audit.by')).toBe('priority')
      w.unmount()

      // The next visit, with nothing in the URL, opens on Priority.
      const w2 = mount(AuditReportPage)
      await flushPromises()
      expect(w2.get('[data-testid="audit-by-priority"]').attributes('aria-pressed')).toBe('true')
      expect(w2.find('[data-testid="audit-category-P0"]').exists()).toBe(true)
      w2.unmount()
    })

    it('opens a link saying ?by= on its choice without changing the reader\'s own', async () => {
      window.localStorage.setItem('darpan.audit.by', 'type')
      liveRoute.query = { by: 'priority' }
      const w = mount(AuditReportPage)
      await flushPromises()
      expect(w.get('[data-testid="audit-by-priority"]').attributes('aria-pressed')).toBe('true')
      expect(w.find('[data-testid="audit-category-P0"]').exists()).toBe(true)
      expect(w.find('[data-testid="audit-category-orders"]').exists()).toBe(false)
      expect(window.localStorage.getItem('darpan.audit.by')).toBe('type')
      w.unmount()
    })

    it('lists the levels with their counts, the statements at a level and only its findings', async () => {
      f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [unit('F-11', 'P0'), unit('F-12', 'P0'), unit('F-13', 'P0'), unit('F-14', 'P1')] } as never)
      liveRoute.query = { by: 'priority' }
      const w = mount(AuditReportPage)
      await flushPromises()
      expect(w.findAll('[data-testid^="audit-category-"]').map((row) => row.attributes('data-testid'))).toEqual([
        'audit-category-health', 'audit-category-P0', 'audit-category-P1', 'audit-category-P2', 'audit-category-KNOWN',
      ])
      expect(w.get('[data-testid="audit-category-P0"]').text()).toContain('3')
      expect(w.get('[data-testid="audit-category-P1"]').text()).toContain('2')
      expect(w.get('[data-testid="audit-category-KNOWN"]').text()).toContain('1')
      // The most urgent level with findings is picked; its statements across record types, R11 alone at P0.
      expect(w.get('[data-testid="audit-category-P0"]').attributes('aria-current')).toBe('true')
      const atP0 = w.findAll('[data-testid="audit-statement-row-P0"]')
      expect(atP0.map((row) => row.text())).toEqual([expect.stringContaining('R11')])
      expect(atP0[0]!.attributes('aria-current')).toBe('true')
      // The rest are read at the level only.
      expect(f.getAuditFindingsByOrder).toHaveBeenLastCalledWith({ audit: 'month-close', statement: 'R11', period: '2026-10', date: '2026-10-08', priority: 'P0' }, expect.anything())
      await openCauses(w)
      expect(w.findAll('[data-testid="audit-finding-row"]').map((row) => row.attributes('title'))).toEqual(['F-11', 'F-12', 'F-13'])
      expect(w.get('[data-testid="audit-findings-count"]').text()).toBe('3')

      // P1: R2, and only its P1 findings (not its Known order).
      await w.get('[data-testid="audit-category-P1"]').trigger('click')
      expect(push).toHaveBeenLastCalledWith({ query: { by: 'priority', category: 'P1', statement: undefined, finding: undefined, source: undefined } })
      liveRoute.query = { by: 'priority', category: 'P1' }
      await flushPromises()
      const rows = w.findAll('[data-testid="audit-statement-row-P1"]')
      expect(rows.map((row) => row.text())).toEqual([expect.stringContaining('R2')])
      await rows[0]!.trigger('click')
      expect(push).toHaveBeenLastCalledWith({ query: { by: 'priority', category: 'P1', statement: 'R2', finding: undefined } })
      liveRoute.query = { by: 'priority', category: 'P1', statement: 'R2' }
      await flushPromises()
      await openCauses(w)
      expect(w.findAll('[data-testid="audit-finding-row"]').map((row) => row.attributes('title'))).toEqual(['F-1', 'F-2'])
      expect(w.get('[data-testid="audit-findings-count"]').text()).toBe('2')
      expect(w.get('[data-testid="audit-statement-text"]').text()).toBe('Every invoice carries the Etail id.')

      // A statement with findings at other levels only says so at this one.
      liveRoute.query = { by: 'priority', category: 'P2', statement: 'R2' }
      await flushPromises()
      expect(w.find('[data-testid="audit-finding-row"]').exists()).toBe(false)
      expect(w.get('[data-testid="audit-statement-empty-R2"]').text()).toBe('Nothing found')
      expect(w.get('[data-testid="audit-findings-count"]').text()).toBe('0')

      // A finding open: the rail is the levels and their counts, and column 1's head keeps no switch.
      liveRoute.query = { by: 'priority', category: 'P1', statement: 'R2', finding: 'F-1' }
      await flushPromises()
      const rail = w.get('[data-testid="audit-category-P1"]')
      expect(rail.get('.audit-rail-label').text()).toBe('P1')
      expect(w.find('[data-testid="audit-by-priority"]').exists()).toBe(false)
      expect(rail.attributes('aria-label')).toContain('P1')
      expect(rail.text()).toContain('2')
      w.unmount()
    })

    it('lands on the most urgent level with findings when switched to Priority', async () => {
      const doc = priorityReport()
      doc.summary.byPriority = byLevel(0, 2, 0, 1)
      f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
      liveRoute.query = { category: 'orders', statement: 'R2' }
      const w = mount(AuditReportPage)
      await flushPromises()
      await w.get('[data-testid="audit-by-priority"]').trigger('click')
      const query = replace.mock.lastCall![0].query
      expect(query).toEqual({ by: 'priority', category: undefined, statement: undefined, finding: undefined, source: undefined })
      liveRoute.query = query
      await flushPromises()
      expect(w.get('[data-testid="audit-category-P1"]').attributes('aria-current')).toBe('true')
      expect(w.find('[data-testid="audit-finding-headline"]').exists()).toBe(false)
      expect(w.get('[data-testid="audit-columns"]').classes()).not.toContain('audit-columns--rail')

      // And back: Record type opens on its own default.
      await w.get('[data-testid="audit-by-type"]').trigger('click')
      expect(replace).toHaveBeenLastCalledWith({ query: { by: 'type', category: undefined, statement: undefined, finding: undefined, source: undefined } })
      expect(window.localStorage.getItem('darpan.audit.by')).toBe('type')
      w.unmount()
    })

    // Aditi (look follow-up): no level mark on any row; priority shows only as column 1 in the Priority view.
    it('puts no level on statement rows or reason groups in either view', async () => {
      const level = /\b(P[0-2]|Known)\b/
      liveRoute.query = { category: 'orders', statement: 'R2' }
      const w = mount(AuditReportPage)
      await flushPromises()
      const statementRows = w.findAll('[data-testid="audit-statement-row-orders"]')
      expect(statementRows).toHaveLength(2)
      for (const row of statementRows) expect(row.text()).not.toMatch(level)
      const groups = w.findAll('[data-testid="audit-findings-group"]')
      expect(groups).toHaveLength(2)
      for (const group of groups) expect(group.text()).not.toMatch(level)
      expect(groups[1]!.text()).toContain('Fraud cancel')
      // Record type's rail says how many sit at the most urgent level.
      expect(w.get('[data-testid="audit-category-orders"]').text()).toContain('2 at P1')

      liveRoute.query = { by: 'priority', category: 'P1' }
      await flushPromises()
      const rows = w.findAll('[data-testid="audit-statement-row-P1"]')
      expect(rows).toHaveLength(1)
      expect(rows[0]!.text()).not.toMatch(level)
      expect(w.get('[data-testid="audit-category-P1"]').text()).toContain('P1 this week')
      w.unmount()
    })

    it('says in the detail where a finding\'s level came from', async () => {
      liveRoute.query = { category: 'orders', statement: 'R2', finding: 'M9' }
      const w = mount(AuditReportPage)
      await flushPromises()
      expect(f.getAuditFinding).toHaveBeenLastCalledWith({ findingId: 'F-9' }, expect.anything())
      expect(w.get('[data-testid="audit-finding-eyebrow"]').text()).not.toContain('Known')
      expect(w.get('[data-testid="audit-finding-level"]').text()).toBe('Known set on "Fraud cancel"')

      liveRoute.query = { category: 'returns', statement: 'R11', finding: 'F-11' }
      await flushPromises()
      expect(w.get('[data-testid="audit-finding-eyebrow"]').text()).not.toContain('P0')
      expect(w.get('[data-testid="audit-finding-level"]').text()).toBe('P0 from R11')
      w.unmount()
    })

    it('draws a report from before priorities as today, and Priority all zeros', async () => {
      f.getAuditReport.mockResolvedValue({ ok: true, report: report() } as never)
      liveRoute.query = { category: 'orders', statement: 'R2', finding: 'F-1' }
      const w = mount(AuditReportPage)
      await flushPromises()
      expect(w.find('[data-testid="audit-finding-level"]').exists()).toBe(false)
      expect(w.get('[data-testid="audit-finding-eyebrow"]').text()).toBe('R2')
      expect(w.get('[data-testid="audit-category-orders"]').attributes('aria-label')).toBe('Orders, 2 open')

      liveRoute.query = { by: 'priority' }
      await flushPromises()
      for (const level of ['P0', 'P1', 'P2', 'KNOWN']) {
        expect(w.get(`[data-testid="audit-category-${level}"]`).text()).toContain('nothing found')
      }
      expect(w.get('[data-testid="audit-category-P0"]').attributes('aria-current')).toBe('true')
      expect(w.findAll('[data-testid="audit-statement-row-P0"]')).toHaveLength(0)
      w.unmount()
    })

    // Final review: a link that names no level opens where what it names sits.
    it('opens a statement-only link under a remembered Priority on that statement\'s most urgent level', async () => {
      window.localStorage.setItem('darpan.audit.by', 'priority')
      liveRoute.query = { period: '2026-10', date: '2026-10-08', statement: 'R2' }
      const w = mount(AuditReportPage)
      await flushPromises()
      expect(w.get('[data-testid="audit-by-priority"]').attributes('aria-pressed')).toBe('true')
      expect(w.get('[data-testid="audit-category-P1"]').attributes('aria-current')).toBe('true')
      expect(w.get('[data-testid="audit-statement-row-P1"]').attributes('aria-current')).toBe('true')
      await openCauses(w)
      expect(w.findAll('[data-testid="audit-finding-row"]').map((row) => row.attributes('title'))).toEqual(['F-1', 'F-2'])
      w.unmount()
    })

    it('opens a Run health check row clicked by priority on its statement\'s level', async () => {
      liveRoute.query = { by: 'priority', category: 'health', source: 'checks' }
      const w = mount(AuditReportPage)
      await flushPromises()
      await w.get('[data-testid="audit-check-row-invoices-without-etail-id"] .audit-check-row-main').trigger('click')
      const query = push.mock.lastCall![0].query
      expect(query).toEqual({ by: 'priority', category: undefined, statement: 'R2', finding: undefined, source: undefined })
      liveRoute.query = query
      await flushPromises()
      expect(w.get('[data-testid="audit-category-P1"]').attributes('aria-current')).toBe('true')
      expect(w.get('[data-testid="audit-statement-row-P1"]').attributes('aria-current')).toBe('true')
      w.unmount()
    })

    it('finds a linked order past the first 50 at another level, and opens on the order\'s level', async () => {
      const order = { ...unit('M77', 'P1'), kind: 'order', order: 'M77', priorityLine: 'F-77', stuck: ['F-77'],
        lines: [{ ...unit('F-77', 'P1'), cause: 'Not in NetSuite', held: false }] }
      const all = [unit('F-11', 'P0'), unit('F-12', 'P0'), unit('F-13', 'P0'), order]
      f.getAuditFindingsByOrder.mockImplementation((async (payload: { priority?: string }) =>
        ({ ok: true, findings: all.filter((item) => !payload.priority || item.priority === payload.priority) })) as never)
      liveRoute.query = { by: 'priority', statement: 'R11', finding: 'M77' }
      const w = mount(AuditReportPage)
      await flushPromises()
      expect(f.getAuditFindingsByOrder).toHaveBeenCalledWith({ audit: 'month-close', statement: 'R11', period: '2026-10', date: '2026-10-08' }, expect.anything())
      expect(w.find('[data-testid="audit-finding-error"]').exists()).toBe(false)
      expect(w.get('[data-testid="audit-category-P1"]').attributes('aria-current')).toBe('true')
      expect(f.getAuditFinding).toHaveBeenLastCalledWith({ findingId: 'F-77' }, expect.anything())
      w.unmount()
    })

    it('opens a copied record-type link on its order\'s own level, not its line\'s', async () => {
      const doc = priorityReport()
      const m9 = doc.categories.orders!.statements.R2!.findings[2]!
      m9.lines = [{ ...m9.lines![0]!, priority: 'P1' }]
      f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
      liveRoute.query = { by: 'priority', category: 'orders', statement: 'R2', finding: 'M9' }
      const w = mount(AuditReportPage)
      await flushPromises()
      expect(w.get('[data-testid="audit-category-KNOWN"]').attributes('aria-current')).toBe('true')
      expect(f.getAuditFinding).toHaveBeenLastCalledWith({ findingId: 'F-9' }, expect.anything())
      w.unmount()
    })

    it('reads an old link naming a record type with no ?by= as Record type, whatever is remembered', async () => {
      window.localStorage.setItem('darpan.audit.by', 'priority')
      liveRoute.query = { category: 'orders', statement: 'R2' }
      const w = mount(AuditReportPage)
      await flushPromises()
      expect(w.get('[data-testid="audit-by-type"]').attributes('aria-pressed')).toBe('true')
      expect(w.get('[data-testid="audit-category-orders"]').attributes('aria-current')).toBe('true')
      expect(window.localStorage.getItem('darpan.audit.by')).toBe('priority')
      w.unmount()
    })

    it('leaves the board as it is when the active choice is clicked again', async () => {
      liveRoute.query = { category: 'orders', statement: 'R2' }
      const w = mount(AuditReportPage)
      await flushPromises()
      await w.get('[data-testid="audit-by-type"]').trigger('click')
      expect(replace).not.toHaveBeenCalled()
      w.unmount()

      // Chosen by the URL: clicking it remembers it, and the board stays.
      window.localStorage.setItem('darpan.audit.by', 'type')
      liveRoute.query = { by: 'priority', category: 'P1', statement: 'R2' }
      const w2 = mount(AuditReportPage)
      await flushPromises()
      await w2.get('[data-testid="audit-by-priority"]').trigger('click')
      expect(replace).not.toHaveBeenCalled()
      expect(window.localStorage.getItem('darpan.audit.by')).toBe('priority')
      w2.unmount()
    })

    // DAR-UI-144 (review I2). An order a level lookup found past the report's 50 is cached on the morning too: read again.
    it('reads a level\'s order lookup again once a row is acknowledged', async () => {
      const order = { ...unit('M77', 'P0'), kind: 'order', order: 'M77', lines: [{ ...unit('F-77', 'P0'), cause: 'Not billed', held: false }] }
      f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [order] } as never)
      liveRoute.query = { by: 'priority', category: 'P0', statement: 'R11', finding: 'M77' }
      const w = mount(AuditReportPage)
      await flushPromises()
      expect(w.find('[data-testid="audit-finding-error"]').exists()).toBe(false)
      const reads = f.getAuditFindingsByOrder.mock.calls.length
      w.findComponent(AuditColumns).vm.$emit('acknowledged', 'F-1', 1)
      await flushPromises()
      // One more read: the lookup, in place.
      expect(f.getAuditFindingsByOrder.mock.calls.length - reads).toBe(1)
      w.unmount()
    })

    it('names the level in a level\'s export', async () => {
      const download = vi.mocked(downloadTextFile)
      download.mockReset()
      f.getAuditFindingsByOrder.mockResolvedValue({ ok: true, findings: [unit('F-11', 'P0')] } as never)
      liveRoute.query = { by: 'priority', category: 'P0', statement: 'R11' }
      const w = mount(AuditReportPage)
      await flushPromises()
      await w.get('[data-testid="audit-export-findings"]').trigger('click')
      await flushPromises()
      const [name, text] = download.mock.lastCall!
      expect(name).toBe('month-close-2026-10-R11-P0-findings.json')
      expect(JSON.parse(text)).toMatchObject({ audit: 'month-close', period: '2026-10', statement: 'R11', priority: 'P0' })
      w.unmount()
    })

    it('puts no level on a finding waiting on an order', async () => {
      const doc = priorityReport()
      const m9 = doc.categories.orders!.statements.R2!.findings[2]!
      m9.waiting = [{ statement: 'R4', id: 'F-40', headline: 'Order M9: line 2 not billed', cause: 'Not billed', item: 'SKU-2', priority: 'P0' }]
      f.getAuditReport.mockResolvedValue({ ok: true, report: doc } as never)
      liveRoute.query = { category: 'orders', statement: 'R2', finding: 'M9' }
      const w = mount(AuditReportPage)
      await flushPromises()
      const waiting = w.get('[data-testid="audit-waiting"]')
      expect(waiting.text()).toContain('SKU-2')
      expect(waiting.text()).not.toContain('P0')
      expect(w.get('[data-testid="audit-finding-eyebrow"]').text()).toMatch(/^R2/)
      w.unmount()
    })
  })

  // DAR-BE-369 / DAR-UI-147 (Aditi: "maybe we can do a button that refreshes findings?"). Re-check all: every open finding
  // of the statement (or of the audit) read again now; the page waits until each was checked, then says what closed.
  describe('re-check all', () => {
    async function listen(run: (heard: string[]) => Promise<void>): Promise<void> {
      vi.useFakeTimers()
      const heard: string[] = []
      const listener = (event: Event) => heard.push((event as CustomEvent<{ message: string }>).detail.message)
      document.addEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
      try { await run(heard) } finally {
        document.removeEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
        vi.useRealTimers()
      }
    }

    it('re-checks the open statement, waits for every finding, says what closed and reloads the report', async () => {
      await listen(async (heard) => {
        liveRoute.query = { category: 'orders', statement: 'R2' }
        const w = mount(AuditReportPage)
        await flushPromises()
        f.verifyAuditFindings.mockResolvedValue({ ok: true, findings: 2, runs: 1, skipped: 0, checkedSince: '2026-10-08T10:00:00Z' } as never)
        f.getAuditRecheckProgress
          .mockResolvedValueOnce({ ok: true, checked: 0, closed: 0 } as never)
          .mockResolvedValueOnce({ ok: true, checked: 2, closed: 1 } as never)
        const reads = f.getAuditReport.mock.calls.length
        await w.get('[data-testid="audit-recheck-statement"]').trigger('click')
        await flushPromises()
        expect(f.verifyAuditFindings).toHaveBeenCalledWith({ audit: 'month-close', period: '2026-10', statement: 'R2' })
        expect(w.get('[data-testid="audit-recheck-statement"]').attributes('disabled')).toBeDefined()
        await vi.advanceTimersByTimeAsync(3_000)
        expect(heard).toEqual([])
        await vi.advanceTimersByTimeAsync(3_000)
        await flushPromises()
        expect(f.getAuditRecheckProgress).toHaveBeenLastCalledWith({ audit: 'month-close', period: '2026-10', statement: 'R2', since: '2026-10-08T10:00:00Z' })
        expect(heard).toEqual(['Re-checked 2. 1 closed, 1 still open.'])
        expect(f.getAuditReport.mock.calls.length).toBeGreaterThan(reads)
        expect(w.get('[data-testid="audit-recheck-statement"]').attributes('disabled')).toBeUndefined()
      })
    })

    it('re-checks the whole audit from the header', async () => {
      await listen(async (heard) => {
        const w = mount(AuditReportPage)
        await flushPromises()
        f.verifyAuditFindings.mockResolvedValue({ ok: true, findings: 3, runs: 2, skipped: 0, checkedSince: 'S' } as never)
        f.getAuditRecheckProgress.mockResolvedValue({ ok: true, checked: 3, closed: 3 } as never)
        await w.get('[data-testid="audit-recheck-report"]').trigger('click')
        await flushPromises()
        expect(f.verifyAuditFindings).toHaveBeenCalledWith({ audit: 'month-close', period: '2026-10' })
        await vi.advanceTimersByTimeAsync(3_000)
        expect(f.getAuditRecheckProgress).toHaveBeenCalledWith({ audit: 'month-close', period: '2026-10', since: 'S' })
        expect(heard).toEqual(['Re-checked 3. All 3 closed.'])
      })
    })

    it('says so when nothing is open, and does not wait', async () => {
      await listen(async (heard) => {
        liveRoute.query = { category: 'orders', statement: 'R2' }
        const w = mount(AuditReportPage)
        await flushPromises()
        f.verifyAuditFindings.mockResolvedValue({ ok: true, findings: 0, runs: 0, skipped: 0, checkedSince: 'S' } as never)
        await w.get('[data-testid="audit-recheck-statement"]').trigger('click')
        await flushPromises()
        expect(heard).toEqual(['Nothing open to re-check.'])
        expect(f.getAuditRecheckProgress).not.toHaveBeenCalled()
      })
    })

    it('stops waiting after five minutes and reloads what closed so far', async () => {
      await listen(async (heard) => {
        liveRoute.query = { category: 'orders', statement: 'R2' }
        const w = mount(AuditReportPage)
        await flushPromises()
        f.verifyAuditFindings.mockResolvedValue({ ok: true, findings: 2, runs: 1, skipped: 0, checkedSince: 'S' } as never)
        f.getAuditRecheckProgress.mockResolvedValue({ ok: true, checked: 1, closed: 1 } as never)
        await w.get('[data-testid="audit-recheck-statement"]').trigger('click')
        await flushPromises()
        await vi.advanceTimersByTimeAsync(300_000)
        await flushPromises()
        expect(heard).toEqual(['1 closed so far. The rest are still being checked.'])
      })
    })

    it('shows the refusal in words', async () => {
      liveRoute.query = { category: 'orders', statement: 'R2' }
      const w = mount(AuditReportPage)
      await flushPromises()
      f.verifyAuditFindings.mockRejectedValue(new ApiCallError('Statement R2 is not part of audit month-close.'))
      await w.get('[data-testid="audit-recheck-statement"]').trigger('click')
      await flushPromises()
      expect(w.get('[data-testid="audit-recheck-error"]').text()).toContain('Statement R2 is not part of audit month-close.')
    })

    it('stays on the page, disabled, without run access (DAR-UI-173)', async () => {
      permissions.canRunActiveTenantReconciliation = false
      liveRoute.query = { category: 'orders', statement: 'R2' }
      const w = mount(AuditReportPage)
      await flushPromises()
      const recheck = w.get('[data-testid="audit-recheck-statement"]')
      expect(recheck.attributes('disabled')).toBeDefined()
      expect(recheck.attributes('data-needs')).toBe('run')
      await recheck.trigger('click')
      const all = w.get('[data-testid="audit-recheck-report"]')
      expect(all.attributes('disabled')).toBeDefined()
      expect(all.attributes('data-needs')).toBe('run')
      await all.trigger('click')
      expect(f.verifyAuditFindings).not.toHaveBeenCalled()
    })
  })
})
