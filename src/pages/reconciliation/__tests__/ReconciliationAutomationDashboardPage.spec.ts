import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { config, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { RouterLink } from 'vue-router'
import { ApiCallError } from '../../../lib/api/client'
import { setDefaultDisplayTimeZone } from '../../../lib/utils/date'
import { WORKFLOW_HINT_REQUEST_EVENT } from '../../../lib/uiEvents'
import { useRunSubmissionsStore } from '../../../stores/runSubmissions'

const route = vi.hoisted(() => ({
  params: { automationId: 'AUT_ACTIVE_API' } as Record<string, string>,
  fullPath: '/reconciliation/automations/AUT_ACTIVE_API',
}))
const getAutomation = vi.hoisted(() => vi.fn())
const listAutomationExecutions = vi.hoisted(() => vi.fn())
const runAutomationNow = vi.hoisted(() => vi.fn())
const archiveAutomation = vi.hoisted(() => vi.fn())
const pauseAutomation = vi.hoisted(() => vi.fn())
const resumeAutomation = vi.hoisted(() => vi.fn())
const setAutomationRunEmail = vi.hoisted(() => vi.fn())
const push = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const permissions = vi.hoisted(() => ({
  canEditTenantSettings: true,
  canRunActiveTenantReconciliation: true,
}))
const authState = vi.hoisted(() => ({
  sessionInfo: {
    userId: 'tenant-user',
    timeZone: 'America/Los_Angeles',
  } as { userId: string; timeZone: string; tenantTimeZone?: string },
}))

vi.mock('vue-router', () => ({
  RouterLink: {
    props: ['to'],
    template: '<a :data-to="typeof to === \'string\' ? to : JSON.stringify(to)" v-bind="$attrs"><slot /></a>',
  },
  useRoute: () => route,
  useRouter: () => ({ push }),
}))

vi.mock('../../../lib/api/facade', () => ({
  reconciliationFacade: {
    getAutomation,
    listAutomationExecutions,
    runAutomationNow,
    archiveAutomation,
    pauseAutomation,
    resumeAutomation,
    setAutomationRunEmail,
  },
}))

vi.mock('../../../stores/auth', () => ({
  buildAuthRedirect: (redirect: unknown) => ({ name: 'login', query: { redirect } }),
  useAuthStore: () => ({
    ...authState,
    sessionInfo: authState.sessionInfo,
  }),
}))

vi.mock('../../../stores/permissions', () => ({
  usePermissionsStore: () => permissions,
}))

vi.mock('../../../stores/reconciliationDraft', () => ({
  useReconciliationDraftStore: () => ({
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

import ReconciliationAutomationDashboardPage from '../ReconciliationAutomationDashboardPage.vue'

// AppActionLink resolves RouterLink globally (the app registers it through the router plugin); here it is the mock above.
const globalComponentsBefore = config.global.components
config.global.components = { ...globalComponentsBefore, RouterLink }
afterAll(() => { config.global.components = globalComponentsBefore })

/** DAR-UI-156. The submission the last Run now started, through the Starting page it opened. */
function startedSubmission() {
  const to = push.mock.calls.at(-1)?.[0] as { name?: string; params?: Record<string, string> } | undefined
  return to?.name === 'reconciliation-run-starting' ? useRunSubmissionsStore().get(to.params!.pendingRunId!) : null
}

function mockAutomation(active = true) {
  return {
    automationId: 'AUT_ACTIVE_API',
    automationName: 'Daily API orders',
    savedRunId: 'RS_API',
    savedRunName: 'API Orders',
    savedRunType: 'ruleset',
    savedRun: {
      savedRunId: 'RS_API',
      runName: 'API Orders',
      runType: 'ruleset',
      ruleSetId: 'RS_API',
      compareScopeId: 'CS_API',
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
          sourceTypeEnumId: 'AUT_SRC_API',
          systemMessageRemoteId: 'HOTWAX_ORDERS_API',
          systemMessageRemoteLabel: 'Orders API',
          sourceConfigId: 'HOTWAX_ORDERS',
        },
        {
          fileSide: 'FILE_2',
          enumId: 'SHOPIFY',
          label: 'SHOPIFY',
          fileTypeEnumId: 'DftCsv',
          idFieldExpression: 'id',
          sourceTypeEnumId: 'AUT_SRC_API',
          systemMessageRemoteId: 'SHOPIFY_ORDERS_API',
          systemMessageRemoteLabel: 'Shopify Orders Endpoint',
          sourceConfigId: 'SHOPIFY_ORDERS',
        },
      ],
    },
    inputModeEnumId: 'AUT_IN_API_RANGE',
    inputModeCode: 'API_DATE_RANGE',
    sourceSummary: 'API: OMS via NS_ORDERS -> Shopify via SHOPIFY_ORDERS',
    scheduleSummary: 'Cron: 0 49 * * * ?',
    scheduleExpr: '0 49 * * * ?',
    timezone: 'America/New_York',
    relativeWindowTypeEnumId: 'AUT_WIN_LAST_DAYS',
    relativeWindowLabel: 'LAST_N_DAYS',
    relativeWindowCount: 1,
    active,
    nextScheduledFireTime: 1777740540000,
    lastScheduledFireTime: '2026-05-02T06:00:00Z',
    lastExecution: {
      automationExecutionId: 'EXEC_2',
      statusEnumId: 'AUT_STAT_SUCCESS',
      statusLabel: 'Succeeded',
      scheduledDate: '2026-05-02T06:00:00Z',
      completedDate: '2026-05-02T06:03:00Z',
    },
    permissions: {
      canViewHistory: true,
      canEdit: true,
      canDelete: true,
      canPause: active,
      canResume: !active,
      canRunNow: true,
    },
  }
}

function mockExecutions() {
  return [
    {
      automationExecutionId: 'EXEC_OLD',
      statusEnumId: 'AUT_STAT_FAILED',
      statusLabel: 'Failed',
      scheduledDate: '2026-05-01T06:00:00Z',
      completedDate: '2026-05-01T06:03:00Z',
      differenceCount: 4,
      errorMessage: 'Missing file',
    },
    {
      automationExecutionId: 'EXEC_NEW',
      statusEnumId: 'AUT_STAT_SUCCESS',
      statusLabel: 'Succeeded',
      scheduledDate: '2026-05-02T06:00:00Z',
      completedDate: '2026-05-02T06:03:00Z',
      differenceCount: 1,
      resultDataManagerPath: 'reconciliation-runs/AUT_ACTIVE_API/20260502/orders_result.json',
    },
  ]
}

describe('ReconciliationAutomationDashboardPage', () => {
  // The page polls executions on a 5s setInterval that only onUnmounted clears. 31 tests here mount
  // the page and 2 unmounted it, so 29 live components kept calling listAutomationExecutions on
  // REAL wall-clock time for the rest of the file — and the call-count assertions in the timer
  // tests below then saw those phantom calls on top of their own.
  //
  // That made the failure a function of how long the SUITE takes rather than of anything the page
  // does: green when this file runs alone, red in a full run, and red on a different test each
  // time. Adding 16 tests elsewhere in the repo was enough to tip it (2026-09-29).
  enableAutoUnmount(afterEach)

  beforeEach(() => {
    setDefaultDisplayTimeZone('America/Los_Angeles')
    route.params = { automationId: 'AUT_ACTIVE_API' }
    route.fullPath = '/reconciliation/automations/AUT_ACTIVE_API'
    permissions.canEditTenantSettings = true
    permissions.canRunActiveTenantReconciliation = true
    authState.sessionInfo.timeZone = 'America/Los_Angeles'
    push.mockReset()
    getAutomation.mockReset()
    listAutomationExecutions.mockReset()
    runAutomationNow.mockReset()
    archiveAutomation.mockReset()
    pauseAutomation.mockReset()
    resumeAutomation.mockReset()
    setAutomationRunEmail.mockReset()
    vi.restoreAllMocks()
    getAutomation.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      automation: mockAutomation(),
    })
    listAutomationExecutions.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      executions: mockExecutions(),
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 2, pageCount: 1 },
    })
    runAutomationNow.mockResolvedValue({ ok: true, messages: [], errors: [], automation: mockAutomation() })
    archiveAutomation.mockResolvedValue({ ok: true, messages: [], errors: [], automationId: 'AUT_ACTIVE_API', isArchived: true })
    pauseAutomation.mockResolvedValue({ ok: true, messages: [], errors: [], automation: mockAutomation(false) })
    resumeAutomation.mockResolvedValue({ ok: true, messages: [], errors: [], automation: mockAutomation(true) })
  })

  afterEach(() => {
    // DAR-UI-156: a run's look outlives its page; end it so it never answers a later test's mocks.
    useRunSubmissionsStore().reset()
    setDefaultDisplayTimeZone(undefined)
  })

  it('renders setup details and previous runs on the selected automation dashboard', async () => {
    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    expect(getAutomation).toHaveBeenCalledWith({ automationId: 'AUT_ACTIVE_API' }, expect.any(AbortSignal))
    expect(listAutomationExecutions).toHaveBeenCalledWith({ automationId: 'AUT_ACTIVE_API', pageIndex: 0, pageSize: 200 }, expect.any(AbortSignal))
    expect(wrapper.text()).toContain('Daily API orders')
    expect(wrapper.text()).toContain('Setup')
    expect(wrapper.text()).toContain('Previous Runs')
    expect(wrapper.find('[data-testid="automation-setup-summary"]').exists()).toBe(true)
    expect(wrapper.findAll('.static-page-summary-card')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('Input')
    expect(wrapper.text()).not.toContain('API extraction')
    expect(wrapper.text()).not.toContain('Sources')
    expect(wrapper.text()).not.toContain('API: OMS via NS_ORDERS -> Shopify via SHOPIFY_ORDERS')
    expect(wrapper.text()).toContain('Hourly at :49')
    expect(wrapper.text()).not.toContain('Cron:')
    expect(wrapper.text()).toContain('Last 1 day')
    expect(wrapper.text()).not.toContain('LAST_N_DAYS')
    expect(wrapper.text()).not.toContain('Timezone')
    expect(wrapper.text()).not.toContain('America/New_York')

    const previousRunField = wrapper.get('[data-testid="automation-previous-run"]').element.closest('.automation-dashboard-detail-item')
    const nextRunField = wrapper.get('[data-testid="automation-next-run"]').element.closest('.automation-dashboard-detail-item')
    expect(previousRunField?.classList.contains('automation-dashboard-detail-item--date')).toBe(true)
    expect(nextRunField?.classList.contains('automation-dashboard-detail-item--date')).toBe(true)
    expect(wrapper.get('[data-testid="automation-previous-run"]').text()).toBe('May 1, 2026, 11:00 PM')
    expect(wrapper.get('[data-testid="automation-next-run"]').text()).toBe('May 2, 2026, 9:49 AM')

    // "Based On" must carry the shared micro-label role, like the dt elements in the detail grid.
    // A v2.4.0 regression left a dangling `.automation-dashboard-label,` selector before a comment,
    // which merged it into the run-link rule and rendered the label at display size instead.
    const basedOnLabel = wrapper.findAll('span').find((s) => s.text() === 'Based On')
    expect(basedOnLabel).toBeDefined()
    expect(basedOnLabel?.classes()).toContain('micro-label')
    expect(basedOnLabel?.classes()).not.toContain('automation-dashboard-run-link')

    const savedRunLink = wrapper.get('[data-testid="automation-saved-run-link"]')
    expect(savedRunLink.element.tagName).toBe('A')
    expect(savedRunLink.classes()).toContain('automation-dashboard-run-link')
    expect(savedRunLink.classes()).not.toContain('automation-dashboard-link')
    expect(JSON.parse(savedRunLink.attributes('data-to') ?? '{}')).toEqual({
      name: 'reconciliation-ruleset-manager',
    })

    const rows = wrapper.findAll('[data-testid="automation-execution-row"]')
    expect(rows).toHaveLength(2)
    expect(wrapper.findAll('th').map((column) => column.text())).toEqual(['Status', 'Scheduled', 'Completed', 'Differences'])
    expect(wrapper.findAll('col').map((column) => column.attributes('style'))).toEqual([
      'width: 16%;',
      'width: 34%;',
      'width: 34%;',
      'width: 16%;',
    ])
    expect(wrapper.findAll('.automation-dashboard-date-text').map((node) => node.text())).toEqual([
      'May 1, 2026, 11:00 PM',
      'May 1, 2026, 11:03 PM',
      'Apr 30, 2026, 11:00 PM',
      'Apr 30, 2026, 11:03 PM',
    ])
    expect(rows.at(0)?.text()).toContain('Succeeded')
    expect(rows.at(0)?.text()).toContain('May 1, 2026, 11:00 PM')
    expect(rows.at(0)?.text()).toContain('May 1, 2026, 11:03 PM')
    expect(rows.at(0)?.text()).not.toContain('orders_result.json')
    expect(rows.at(0)?.attributes('aria-label')).toBe('Open result orders_result.json')
    expect(rows.at(1)?.text()).toContain('Failed')
    expect(rows.at(1)?.text()).not.toContain('Missing file')

    await rows.at(0)?.trigger('click')
    const resultRoute = push.mock.calls[0]?.[0]
    expect(resultRoute).toEqual({
      name: 'reconciliation-run-result',
      params: {
        savedRunId: 'RS_API',
        outputFileName: 'reconciliation-runs/AUT_ACTIVE_API/20260502/orders_result.json',
      },
      query: {
        runName: 'API Orders',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
      },
    })

    expect(push).toHaveBeenCalledWith(resultRoute)

    await rows.at(1)?.trigger('click')
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('links a failed execution that wrote its result, and keeps its Failed badge (D2)', async () => {
    // A rule-failed run ends FAILED with a result file (DAR-OPS-029 D2): the row opens that result,
    // whose page carries the failure banner, instead of sitting dead beside a Failed badge.
    listAutomationExecutions.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      executions: [{
        automationExecutionId: 'EXEC_RULE_FAILED',
        statusEnumId: 'AUT_STAT_FAILED',
        statusLabel: 'Failed',
        scheduledDate: '2026-05-02T06:00:00Z',
        completedDate: '2026-05-02T06:03:00Z',
        reconciliationRunResultId: 'RUN_RULE_FAILED',
        resultDataManagerPath: 'reconciliation-runs/AUT_ACTIVE_API/20260502/orders_result.json',
      }],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    const row = wrapper.get('[data-testid="automation-execution-row"]')
    expect(row.get('.status-badge').classes()).toContain('danger')
    expect(row.attributes('aria-label')).toBe('Open result orders_result.json')
    await row.trigger('click')
    expect(push).toHaveBeenCalledWith(expect.objectContaining({
      name: 'reconciliation-run-live',
      params: { savedRunId: 'RS_API', runResultId: 'RUN_RULE_FAILED' },
    }))
  })

  it('colours each status by name: a dead letter reads as failed, a step that never ran does not read as running', async () => {
    const execution = (id: string, statusEnumId: string) => ({
      automationExecutionId: id,
      statusEnumId,
      statusLabel: statusEnumId,
      scheduledDate: `2026-05-0${id.length}T06:00:00Z`,
    })
    listAutomationExecutions.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      executions: [execution('A', 'AUT_STAT_DEAD_LETTER'), execution('BB', 'AUT_STAT_NOT_RUN'), execution('CCC', 'AUT_STAT_SKIP_DUP')],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 3, pageCount: 1 },
    })

    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    const toneOf = (statusEnumId: string) => wrapper.findAll('[data-testid="automation-execution-row"]')
      .find((row) => row.text().includes(statusEnumId))!.get('.status-badge').classes()
    expect(toneOf('AUT_STAT_DEAD_LETTER')).toContain('danger')
    expect(toneOf('AUT_STAT_NOT_RUN')).toContain('neutral')
    expect(toneOf('AUT_STAT_SKIP_DUP')).toContain('neutral')
  })

  it('shows the last visit\'s automation and runs at once on a revisit, before the network answers (DAR-UI-051)', async () => {
    mount(ReconciliationAutomationDashboardPage).unmount()
    await flushPromises()

    getAutomation.mockReturnValue(new Promise(() => {}))
    listAutomationExecutions.mockReturnValue(new Promise(() => {}))
    const revisit = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    expect(revisit.text()).toContain('Daily API orders')
    expect(revisit.findAll('[data-testid="automation-execution-row"]')).toHaveLength(2)
    expect(revisit.find('[data-testid="page-loading"]').exists()).toBe(false)
  })

  it('states no next run while the automation is paused', async () => {
    // The backend keeps reporting nextScheduledFireTime for a paused automation — it is derived
    // from the schedule expression, not from `active` — so this page has to be the one that stops
    // promising a run the scheduler will never fire.
    getAutomation.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      automation: { ...mockAutomation(false), nextScheduledFireTime: 1777740540000 },
    })

    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="automation-active-toggle"]').attributes('aria-checked')).toBe('false')
    expect(wrapper.get('[data-testid="automation-next-run"]').text()).toBe('-')
    // Previous Run is history and stays true whether or not the schedule is running.
    expect(wrapper.get('[data-testid="automation-previous-run"]').text()).toBe('May 1, 2026, 11:00 PM')
  })

  describe('active toggle', () => {
    it('replaces the status pill with an ARIA switch reflecting the automation state', async () => {
      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      const toggle = wrapper.get('[data-testid="automation-active-toggle"]')
      expect(toggle.attributes('role')).toBe('switch')
      expect(toggle.attributes('aria-checked')).toBe('true')
      expect(toggle.attributes('aria-label')).toBe('Automation is running')
    })

    it('names the off state in the accessible label so the switch is not glyph-only to a screen reader', async () => {
      getAutomation.mockResolvedValue({ ok: true, messages: [], errors: [], automation: mockAutomation(false) })

      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      expect(wrapper.get('[data-testid="automation-active-toggle"]').attributes('aria-label')).toBe('Automation is paused')
    })

    it('pauses through pause#Automation and adopts the returned row, not save#Automation', async () => {
      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      await wrapper.get('[data-testid="automation-active-toggle"]').trigger('click')
      await flushPromises()

      expect(pauseAutomation).toHaveBeenCalledWith({ automationId: 'AUT_ACTIVE_API' })
      expect(resumeAutomation).not.toHaveBeenCalled()
      expect(wrapper.get('[data-testid="automation-active-toggle"]').attributes('aria-checked')).toBe('false')
      // The response row is authoritative, so the derived Next Run cell moves with it.
      expect(wrapper.get('[data-testid="automation-next-run"]').text()).toBe('-')
    })

    it('resumes through resume#Automation when the automation is paused', async () => {
      getAutomation.mockResolvedValue({ ok: true, messages: [], errors: [], automation: mockAutomation(false) })

      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      await wrapper.get('[data-testid="automation-active-toggle"]').trigger('click')
      await flushPromises()

      expect(resumeAutomation).toHaveBeenCalledWith({ automationId: 'AUT_ACTIVE_API' })
      expect(pauseAutomation).not.toHaveBeenCalled()
      expect(wrapper.get('[data-testid="automation-active-toggle"]').attributes('aria-checked')).toBe('true')
    })

    it('flips optimistically and blocks a second click while the call is in flight', async () => {
      let releasePause: (value: unknown) => void = () => {}
      pauseAutomation.mockReturnValue(new Promise((resolve) => { releasePause = resolve }))

      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      await wrapper.get('[data-testid="automation-active-toggle"]').trigger('click')

      // Optimistic: the switch reads its new state before the backend has answered, so a
      // pause never looks like a dead click on a slow connection.
      const toggle = wrapper.get('[data-testid="automation-active-toggle"]')
      expect(toggle.attributes('aria-checked')).toBe('false')
      expect(toggle.attributes('aria-busy')).toBe('true')
      expect(toggle.attributes('disabled')).toBeDefined()

      await toggle.trigger('click')
      expect(pauseAutomation).toHaveBeenCalledTimes(1)

      releasePause({ ok: true, messages: [], errors: [], automation: mockAutomation(false) })
      await flushPromises()
      expect(wrapper.get('[data-testid="automation-active-toggle"]').attributes('aria-busy')).toBeUndefined()
    })

    it('reverts the optimistic flip and surfaces the error when the call fails', async () => {
      pauseAutomation.mockRejectedValue(new ApiCallError('Your active tenant only has view access for automation changes.'))

      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      await wrapper.get('[data-testid="automation-active-toggle"]').trigger('click')
      await flushPromises()

      // Leaving the switch off after a failed pause would claim a scheduler state that is not real.
      expect(wrapper.get('[data-testid="automation-active-toggle"]').attributes('aria-checked')).toBe('true')
      expect(wrapper.text()).toContain('Your active tenant only has view access for automation changes.')
    })

    it('falls back to a generic message when the failure is not an ApiCallError', async () => {
      pauseAutomation.mockRejectedValue(new Error('socket hang up'))

      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      await wrapper.get('[data-testid="automation-active-toggle"]').trigger('click')
      await flushPromises()

      expect(wrapper.text()).toContain('The automation would not pause. It has a mind of its own.')
      expect(wrapper.get('[data-testid="automation-active-toggle"]').attributes('aria-checked')).toBe('true')
    })

    it('disables the switch when the backend withholds the pause permission', async () => {
      getAutomation.mockResolvedValue({
        ok: true,
        messages: [],
        errors: [],
        automation: { ...mockAutomation(true), permissions: { ...mockAutomation(true).permissions, canPause: false } },
      })

      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      const toggle = wrapper.get('[data-testid="automation-active-toggle"]')
      expect(toggle.attributes('disabled')).toBeDefined()
      // Still rendered, not hidden: the switch is this card's only statement of run state.
      expect(toggle.attributes('aria-checked')).toBe('true')

      await toggle.trigger('click')
      expect(pauseAutomation).not.toHaveBeenCalled()
    })

    it('leaves an audit check\'s schedule to its audit: switch off, schedule links to the audit settings (DAR-BE-199)', async () => {
      const row = mockAutomation(true)
      getAutomation.mockResolvedValue({
        ok: true,
        messages: [],
        errors: [],
        automation: {
          ...row,
          audit: { code: 'month-close', name: 'Month close' },
          permissions: { ...row.permissions, canPause: false, canResume: false },
        },
      })

      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      expect(wrapper.get('[data-testid="automation-active-toggle"]').attributes('disabled')).toBeDefined()
      const link = wrapper.get('[data-testid="automation-audit-schedule"]')
      expect(link.attributes('data-to')).toBe('/audits/month-close/settings')
      expect(link.text()).toBe('Set by audit Month close')
    })

    it('shows no audit link for an automation of its own', async () => {
      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      expect(wrapper.find('[data-testid="automation-audit-schedule"]').exists()).toBe(false)
    })

    it('disables the switch for a view-only tenant', async () => {
      permissions.canEditTenantSettings = false

      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      expect(wrapper.get('[data-testid="automation-active-toggle"]').attributes('disabled')).toBeDefined()
    })

    // With no saved run to name a run page by, Run now runs in place (DAR-UI-156 opens the Starting page otherwise).
    it('disables the switch while an in-place run-now is in flight', async () => {
      getAutomation.mockResolvedValue({ ok: true, messages: [], errors: [], automation: { ...mockAutomation(), savedRun: undefined, savedRunId: undefined, ruleSetId: undefined, reconciliationMappingId: undefined } })
      runAutomationNow.mockReturnValue(new Promise(() => {}))

      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')
      await flushPromises()

      expect(push).not.toHaveBeenCalled()
      expect(wrapper.get('[data-testid="automation-active-toggle"]').attributes('disabled')).toBeDefined()
      wrapper.unmount()
    })
  })

  // Leaving the page mid run-now stops the run-registration poll; it used to keep listing executions for
  // its 12 tries (about 11 s), and in this file it ran on into later tests and broke their call counts.
  // DAR-UI-156. The look for the run outlives this page on purpose (the Starting page waits on it), but it is bounded:
  // its 12 tries end, and it never runs past them into later work.
  it('keeps looking for the run after the page is left, and stops after its tries', async () => {
    vi.useFakeTimers()
    try {
      runAutomationNow.mockReturnValue(new Promise(() => {}))
      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()
      await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')
      wrapper.unmount()
      const callsAtUnmount = listAutomationExecutions.mock.calls.length

      await vi.advanceTimersByTimeAsync(2000)
      expect(listAutomationExecutions.mock.calls.length).toBeGreaterThan(callsAtUnmount)
      await vi.advanceTimersByTimeAsync(20000)
      const afterTries = listAutomationExecutions.mock.calls.length
      expect(afterTries - callsAtUnmount).toBe(12)
      await vi.advanceTimersByTimeAsync(20000)
      expect(listAutomationExecutions.mock.calls.length).toBe(afterTries)
    } finally {
      vi.useRealTimers()
    }
  })

  // DAR-UI-156 (Aditi: "the transition from submission to the run detail page is 1-3 seconds, when it should be immediate").
  it('opens the Starting page on the click, before the run is found or the call answers', async () => {
    runAutomationNow.mockReturnValue(new Promise(() => {}))
    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()
    await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')

    expect(runAutomationNow).toHaveBeenCalledWith({ automationId: 'AUT_ACTIVE_API' })
    const to = push.mock.calls[0]?.[0] as { name: string; params: Record<string, string> }
    expect(to).toMatchObject({ name: 'reconciliation-run-starting', params: { savedRunId: 'RS_API' } })
    const submission = useRunSubmissionsStore().get(to.params.pendingRunId!)
    expect(submission?.state).toEqual({ phase: 'starting' })
    expect(submission?.input.backRoute).toBe('/reconciliation/automations/AUT_ACTIVE_API')
    expect(submission?.input.backLabel).toBe('Back to the automation')
  })
  it('formats timestamps using the app display timezone instead of sessionInfo.timeZone', async () => {
    setDefaultDisplayTimeZone('America/New_York')
    // sessionInfo.timeZone stays at 'America/Los_Angeles' (set in beforeEach)
    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    // The same UTC time 2026-05-02T06:00:00Z should render in NY time (EDT, UTC-4) as 2:00 AM, not LA time (PDT, UTC-7) as 11:00 PM
    expect(wrapper.get('[data-testid="automation-previous-run"]').text()).toBe('May 2, 2026, 2:00 AM')
  })

  it('renders the schedule in the viewer zone so it agrees with Next Run', async () => {
    // The cron fires at a wall-clock time in the AUTOMATION's zone, but every other timestamp on
    // this card renders in the VIEWER's zone. Unconverted, the card read "Daily at 6:00 AM" above
    // rows that all said 1:00 PM. 6:00 AM UTC is 1:00 PM in Indian/Christmas (UTC+7, no DST).
    setDefaultDisplayTimeZone('Indian/Christmas')
    getAutomation.mockResolvedValueOnce({
      ok: true,
      messages: [],
      errors: [],
      automation: {
        ...mockAutomation(),
        scheduleExpr: '0 0 6 * * ?',
        scheduleSummary: 'Cron: 0 0 6 * * ?',
        timezone: 'UTC',
      },
    })

    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Daily at 1:00 PM')
    expect(wrapper.text()).not.toContain('Daily at 6:00 AM')
    // The card is converted but no longer annotated. The code was appended everywhere for a
    // day and read as noise on a page where every time already shares one zone; it is now
    // asked for instead, by resting on the Schedule label or on any timestamp. What must
    // still hold is the conversion: the automation's own 'UTC' never reaches the screen,
    // because 1:00 PM is not in UTC.
    expect(wrapper.text()).not.toContain('UTC')
  })

  it('leaves the schedule untouched when the automation and viewer share a zone', async () => {
    setDefaultDisplayTimeZone('UTC')
    getAutomation.mockResolvedValueOnce({
      ok: true,
      messages: [],
      errors: [],
      automation: {
        ...mockAutomation(),
        scheduleExpr: '0 0 6 * * ?',
        scheduleSummary: 'Cron: 0 0 6 * * ?',
        timezone: 'UTC',
      },
    })

    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Daily at 6:00 AM')
  })

  it('formats the schedule summary time as AM/PM, matching every other timestamp on the page', async () => {
    // Pin the viewer zone to the automation's own so these scenarios exercise ONLY the AM/PM
    // formatting; the cross-zone conversion has its own tests above.
    setDefaultDisplayTimeZone('America/New_York')
    const scenarios: Array<{ scheduleExpr: string; expected: string; unexpected: string[] }> = [
      { scheduleExpr: '0 0 9 * * ?', expected: 'Daily at 9:00 AM', unexpected: ['09:00', '9:00 PM'] },
      { scheduleExpr: '0 30 14 * * ?', expected: 'Daily at 2:30 PM', unexpected: ['14:30', '2:30 AM'] },
      { scheduleExpr: '0 0 0 * * ?', expected: 'Daily at 12:00 AM', unexpected: ['00:00', '0:00 AM', '12:00 PM'] },
      { scheduleExpr: '0 0 12 * * ?', expected: 'Daily at 12:00 PM', unexpected: ['12:00 AM'] },
      { scheduleExpr: '0 30 14 ? * MON', expected: 'Weekly on Monday at 2:30 PM', unexpected: ['14:30'] },
      { scheduleExpr: '0 0 12 15 * ?', expected: 'Monthly on day 15 at 12:00 PM', unexpected: ['12:00 AM'] },
    ]

    for (const scenario of scenarios) {
      getAutomation.mockResolvedValueOnce({
        ok: true,
        messages: [],
        errors: [],
        automation: {
          ...mockAutomation(),
          scheduleExpr: scenario.scheduleExpr,
          scheduleSummary: `Cron: ${scenario.scheduleExpr}`,
        },
      })

      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      expect(wrapper.text()).toContain(scenario.expected)
      scenario.unexpected.forEach((text) => expect(wrapper.text()).not.toContain(text))

      wrapper.unmount()
    }
  })

  it('keeps setup row divider spacing compact', () => {
    const source = readFileSync('src/pages/reconciliation/ReconciliationAutomationDashboardPage.vue', 'utf8')

    expect(source).toMatch(/\.automation-dashboard-setup\s*\{[^}]*gap: 0\.5rem;/)
    expect(source).toMatch(/\.automation-dashboard-setup-head\s*\{[^}]*padding-bottom: 0\.5rem;/)
    expect(source).toMatch(/\.automation-dashboard-detail-item\s*\{[^}]*padding: 0\.45rem 1rem 0\.45rem 0;/)
  })

  it('keeps setup field values regular weight', () => {
    const source = readFileSync('src/pages/reconciliation/ReconciliationAutomationDashboardPage.vue', 'utf8')

    expect(source).toMatch(/\.automation-dashboard-run-link\s*\{[^}]*font-weight: 400;/)
    expect(source).toMatch(/\.automation-dashboard-detail-item dd\s*\{[^}]*font-weight: 400;/)
    expect(source).not.toContain('font-weight: 500;')
  })

  it('opens an in-flight execution on the live run view instead of leaving the row dead', async () => {
    listAutomationExecutions.mockResolvedValueOnce({
      ok: true,
      messages: [],
      errors: [],
      executions: [
        {
          automationExecutionId: 'EXEC_RUNNING',
          statusEnumId: 'AUT_STAT_RUNNING',
          statusLabel: 'Running',
          scheduledDate: '2026-05-03T06:00:00Z',
          reconciliationRunResultId: 'RR_IN_FLIGHT',
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    const row = wrapper.get('[data-testid="automation-execution-row"]')
    expect(row.attributes('aria-label')).toBe('Open run progress')

    await row.trigger('click')
    expect(push.mock.calls[0]?.[0]).toMatchObject({
      name: 'reconciliation-run-live',
      params: { runResultId: 'RR_IN_FLIGHT' },
    })
  })

  // DAR-UI-157: a finished execution whose run is known opens at the run's short address.
  it('opens a finished execution whose run is known at the run\'s short address', async () => {
    listAutomationExecutions.mockResolvedValueOnce({
      ok: true,
      messages: [],
      errors: [],
      executions: [
        {
          automationExecutionId: 'EXEC_DONE',
          statusEnumId: 'AUT_STAT_SUCCESS',
          statusLabel: 'Succeeded',
          scheduledDate: '2026-05-03T06:00:00Z',
          completedDate: '2026-05-03T06:03:00Z',
          reconciliationRunResultId: 'RR_DONE',
          resultDataManagerPath: 'reconciliation-runs/RS_API/20260503/orders_result.json',
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()
    await wrapper.get('[data-testid="automation-execution-row"]').trigger('click')
    expect(push.mock.calls[0]?.[0]).toMatchObject({
      name: 'reconciliation-run-live',
      params: { runResultId: 'RR_DONE' },
      state: { resultFileName: 'reconciliation-runs/RS_API/20260503/orders_result.json' },
    })
  })

  it('does not render an unlinked open-result label when no route target is available', async () => {
    listAutomationExecutions.mockResolvedValueOnce({
      ok: true,
      messages: [],
      errors: [],
      executions: [
        {
          automationExecutionId: 'EXEC_NO_RESULT',
          statusEnumId: 'AUT_STAT_SUCCESS',
          statusLabel: 'Succeeded',
          scheduledDate: '2026-05-03T06:00:00Z',
          completedDate: '2026-05-03T06:03:00Z',
          differenceCount: 4,
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    const row = wrapper.get('[data-testid="automation-execution-row"]')
    expect(row.text()).toContain('Succeeded')
    expect(row.text()).not.toContain('Open result')

    await row.trigger('click')
    expect(push).not.toHaveBeenCalled()
  })

  it('paginates previous runs through the shared list pager', async () => {
    const executions = Array.from({ length: 6 }, (_, index) => ({
      automationExecutionId: `EXEC_${index}`,
      statusEnumId: 'AUT_STAT_SUCCESS',
      statusLabel: 'Succeeded',
      scheduledDate: `2026-05-0${index + 1}T06:00:00Z`,
      completedDate: `2026-05-0${index + 1}T06:03:00Z`,
      differenceCount: index,
      resultFileName: `result_${index}.json`,
    }))
    listAutomationExecutions.mockResolvedValueOnce({
      ok: true,
      messages: [],
      errors: [],
      executions,
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 6, pageCount: 1 },
    })

    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    expect(wrapper.find('[data-testid="automation-executions-page-previous"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Page 1 of 2')
    expect(wrapper.findAll('[data-testid="automation-execution-row"]')).toHaveLength(5)
    expect(wrapper.findAll('[data-testid="automation-execution-row"]').at(0)?.attributes('aria-label')).toBe('Open result result_5.json')
    expect(wrapper.text()).not.toContain('result_5.json')
    expect(wrapper.text()).not.toContain('result_0.json')

    await wrapper.get('[data-testid="automation-executions-page-next"]').trigger('click')

    expect(wrapper.text()).toContain('Page 2 of 2')
    expect(wrapper.findAll('[data-testid="automation-execution-row"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="automation-execution-row"]').at(0)?.attributes('aria-label')).toBe('Open result result_0.json')
    expect(wrapper.text()).not.toContain('result_0.json')
  })

  it('keeps edit, run, delete, and back actions on the dashboard without pause controls', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="automation-edit-action"]').attributes('data-to')).toContain('"name":"reconciliation-automation-edit"')
    expect(wrapper.get('[data-testid="back-automations"]').attributes('data-to')).toBe('/reconciliation/automations')
    expect(wrapper.find('[data-testid="automation-run-now-action"]').exists()).toBe(true)
    // DAR-UI-173. Enabled for a role that can edit and run, each naming the access it asks for.
    expect(wrapper.get('[data-testid="automation-edit-action"]').attributes('aria-disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="automation-edit-action"]').attributes('data-needs')).toBe('edit')
    expect(wrapper.get('[data-testid="automation-run-now-action"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="automation-run-now-action"]').attributes('data-needs')).toBe('run')
    expect(wrapper.get('[data-testid="automation-delete-action"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="automation-delete-action"]').attributes('data-needs')).toBe('edit')

    // DAR-BE-061. The bin reads as a delete and behaves as one — confirm, gone from the page —
    // but it ARCHIVES (there is no hard delete: deleteAutomation is gone from the facade). The assertions that matter
    // are that it archives exactly once and that the operator still ends up back on the list.
    await wrapper.get('[data-testid="automation-delete-action"]').trigger('click')
    await flushPromises()

    expect(confirmSpy).toHaveBeenCalledWith('Delete automation "Daily API orders"?')
    expect(archiveAutomation).toHaveBeenCalledWith({ automationId: 'AUT_ACTIVE_API' })
    expect(archiveAutomation).toHaveBeenCalledTimes(1)
    expect(push).toHaveBeenCalledWith('/reconciliation/automations')
  })

  /** Pause and archive are different switches, and both have to be reachable. */
  it('keeps the pause toggle alongside the bin', async () => {
    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    expect(wrapper.find('[data-testid="automation-active-toggle"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="automation-delete-action"]').exists()).toBe(true)
  })

  it('does not show the run-now status line while the active toggle is in flight', async () => {
    // The status line keys off runNowInFlight, not the shared actionInFlight that the toggle and
    // the bin also set: once it keyed off the shared flag and pressing Delete read "Starting run...".
    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    let resolveToggle: (value: unknown) => void = () => {}
    pauseAutomation.mockReturnValueOnce(new Promise((resolve) => { resolveToggle = resolve }))

    await wrapper.get('[data-testid="automation-active-toggle"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="automation-run-now-status"]').exists()).toBe(false)

    resolveToggle({ ok: true, messages: [], errors: [], automation: mockAutomation(false) })
    await flushPromises()
  })

  // DAR-BE-328. The next run shows where it will really start; the sub names the period behind a move.
  it('shows the peak-moved next run with the period behind it, and the stored one when nothing moved it', async () => {
    getAutomation.mockResolvedValueOnce({
      ok: true, messages: [], errors: [],
      automation: { ...mockAutomation(), effectiveNextStart: '2026-05-02T13:00:00Z', peakPeriodName: 'Black Friday sale' },
    })
    const moved = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()
    expect(moved.get('[data-testid="automation-next-run"]').text()).toContain('May 2, 2026, 6:00 AM')
    expect(moved.get('[data-testid="automation-next-run-sub"]').text()).toBe('moved for Black Friday sale')

    getAutomation.mockResolvedValueOnce({
      ok: true, messages: [], errors: [],
      automation: { ...mockAutomation(), effectiveNextStart: mockAutomation().nextScheduledFireTime },
    })
    const same = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()
    expect(same.get('[data-testid="automation-next-run"]').text()).toBe('May 2, 2026, 9:49 AM')
    expect(same.find('[data-testid="automation-next-run-sub"]').exists()).toBe(false)
  })

  it('notes peak hours when play is pressed inside them, and still starts the run', async () => {
    const heard: Array<{ message: string }> = []
    const listener = (event: Event) => heard.push((event as CustomEvent<{ message: string }>).detail)
    document.addEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
    try {
      // Peak hours are set on the tenant's clock: a viewer in New York still reads the tenant's 23:00.
      setDefaultDisplayTimeZone('America/New_York')
      authState.sessionInfo.tenantTimeZone = 'America/Los_Angeles'
      getAutomation.mockResolvedValue({
        ok: true, messages: [], errors: [],
        automation: { ...mockAutomation(), peakHoursUntil: '2026-05-02T06:00:00Z' },
      })
      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()
      await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')
      await flushPromises()
      expect(heard.map((hint) => hint.message)).toEqual(['Peak hours until 23:00.'])
      expect(runAutomationNow).toHaveBeenCalledWith({ automationId: 'AUT_ACTIVE_API' })
    } finally {
      document.removeEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
      delete authState.sessionInfo.tenantTimeZone
      setDefaultDisplayTimeZone(undefined)
    }
  })

  it('names the zone of the peak-hours note when the tenant zone is unknown', async () => {
    const heard: string[] = []
    const listener = (event: Event) => heard.push((event as CustomEvent<{ message: string }>).detail.message)
    document.addEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
    try {
      setDefaultDisplayTimeZone('America/New_York')
      getAutomation.mockResolvedValue({
        ok: true, messages: [], errors: [],
        automation: { ...mockAutomation(), peakHoursUntil: '2026-05-02T06:00:00Z' },
      })
      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()
      await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')
      await flushPromises()
      expect(heard).toEqual(['Peak hours until 02:00 EDT.'])
    } finally {
      document.removeEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
      setDefaultDisplayTimeZone(undefined)
    }
  })

  it('says nothing about peak hours when play is pressed outside them', async () => {
    const heard: string[] = []
    const listener = (event: Event) => heard.push((event as CustomEvent<{ message: string }>).detail.message)
    document.addEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
    try {
      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()
      await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')
      await flushPromises()
      expect(heard).toEqual([])
      expect(runAutomationNow).toHaveBeenCalled()
    } finally {
      document.removeEventListener(WORKFLOW_HINT_REQUEST_EVENT, listener)
    }
  })

  // Back from the Starting page, then Run now again while the first is still starting: one run, the same Starting page.
  it('opens the run still starting instead of sending a second one', async () => {
    runAutomationNow.mockReturnValue(new Promise(() => {}))
    const first = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()
    await first.get('[data-testid="automation-run-now-action"]').trigger('click')
    const firstTo = push.mock.calls[0]?.[0]
    first.unmount()

    const again = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()
    await again.get('[data-testid="automation-run-now-action"]').trigger('click')
    expect(runAutomationNow).toHaveBeenCalledTimes(1)
    expect(push.mock.calls[1]?.[0]).toEqual(firstTo)
  })

  // A run that finished before its row was seen leads back here, where the page reads the automation fresh.
  it('leads a run-now that finished before it was found back to the automation', async () => {
    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()
    runAutomationNow.mockResolvedValueOnce({ ok: true, messages: [], errors: [], automation: mockAutomation() })

    await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')
    await flushPromises()

    expect(startedSubmission()?.state).toEqual({ phase: 'done', route: '/reconciliation/automations/AUT_ACTIVE_API' })
  })
  it('polls while an execution is active and stops once it turns terminal', async () => {
    vi.useFakeTimers()
    try {
      getAutomation.mockResolvedValueOnce({ ok: true, messages: [], errors: [], automation: mockAutomation() })
      listAutomationExecutions.mockResolvedValueOnce({
        ok: true,
        messages: [],
        errors: [],
        executions: [
          {
            automationExecutionId: 'EXEC_ACTIVE',
            statusEnumId: 'AUT_STAT_RUNNING',
            statusLabel: 'Running',
            scheduledDate: '2026-05-03T06:00:00Z',
          },
        ],
        pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
      })

      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      expect(getAutomation).toHaveBeenCalledTimes(1)
      expect(listAutomationExecutions).toHaveBeenCalledTimes(1)
      expect(wrapper.text()).toContain('Running')

      getAutomation.mockResolvedValueOnce({ ok: true, messages: [], errors: [], automation: mockAutomation() })
      listAutomationExecutions.mockResolvedValueOnce({
        ok: true,
        messages: [],
        errors: [],
        executions: [
          {
            automationExecutionId: 'EXEC_ACTIVE',
            statusEnumId: 'AUT_STAT_SUCCESS',
            statusLabel: 'Succeeded',
            scheduledDate: '2026-05-03T06:00:00Z',
            completedDate: '2026-05-03T06:03:00Z',
          },
        ],
        pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
      })

      await vi.advanceTimersByTimeAsync(5000)

      expect(getAutomation).toHaveBeenCalledTimes(2)
      expect(listAutomationExecutions).toHaveBeenCalledTimes(2)
      expect(wrapper.text()).toContain('Succeeded')
      expect(wrapper.text()).not.toContain('Running')

      // Terminal now -- polling must have stopped itself, so later ticks fetch nothing more.
      await vi.advanceTimersByTimeAsync(20000)
      expect(getAutomation).toHaveBeenCalledTimes(2)
      expect(listAutomationExecutions).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('holds a run-now refusal in words for the Starting page', async () => {
    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    // callService throws on ok:false envelopes -- it never resolves with one -- so a faithful mock rejects.
    runAutomationNow.mockRejectedValueOnce(new ApiCallError('Automation is already running.', 409))

    await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')
    await flushPromises()

    expect(startedSubmission()?.state).toEqual({ phase: 'failed', error: 'Automation is already running.', details: [], retryable: true })
  })
  it('clears the executions poll timer on unmount', async () => {
    vi.useFakeTimers()
    try {
      getAutomation.mockResolvedValueOnce({ ok: true, messages: [], errors: [], automation: mockAutomation() })
      listAutomationExecutions.mockResolvedValueOnce({
        ok: true,
        messages: [],
        errors: [],
        executions: [
          {
            automationExecutionId: 'EXEC_ACTIVE',
            statusEnumId: 'AUT_STAT_RUNNING',
            statusLabel: 'Running',
            scheduledDate: '2026-05-03T06:00:00Z',
          },
        ],
        pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
      })

      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()
      expect(getAutomation).toHaveBeenCalledTimes(1)

      wrapper.unmount()

      await vi.advanceTimersByTimeAsync(20000)

      expect(getAutomation).toHaveBeenCalledTimes(1)
      expect(listAutomationExecutions).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('redirects to the live progress view as soon as the run registers, without waiting for the submission', async () => {
    // setTimeout must be faked too so the registration poll can be advanced without real
    // waiting. Fix round 1 (review finding A): the poll's first attempt lands at 900ms and
    // vi.waitFor's default budget is 1000ms with ~100ms of slack -- on a loaded CI box running
    // the whole suite in parallel that drifts past the budget and fails a passing feature, so
    // this test drives the poll deterministically with fake timers instead (mirrors
    // ReconciliationDiffPage.spec.ts's 'redirects to the live run view...' test).
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    try {
      vi.setSystemTime(new Date(2026, 4, 17, 12, 0, 0))
      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      // The submission stays pending for the whole test — this is the 60s-run case that used to
      // leave the user staring at an unchanged screen until the gateway severed the connection.
      let resolveSubmission: (value: unknown) => void = () => {}
      runAutomationNow.mockReturnValueOnce(new Promise((resolve) => { resolveSubmission = resolve }))

      // The detached backend commits the row while the submission is still in flight.
      listAutomationExecutions.mockResolvedValue({
        ok: true,
        messages: [],
        errors: [],
        executions: [
          {
            automationExecutionId: 'EXEC_LIVE',
            statusEnumId: 'AUT_STAT_RUNNING',
            statusLabel: 'Running',
            reconciliationRunResultId: 'RUNRES_LIVE',
            startedDate: new Date(2026, 4, 17, 12, 0, 0).toISOString(),
          },
          ...mockExecutions(),
        ],
        pagination: { pageIndex: 0, pageSize: 200, totalCount: 3, pageCount: 1 },
      })

      await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')

      // The Starting page is already open; the run is not found until the registration poll's first look lands.
      expect(startedSubmission()?.state).toEqual({ phase: 'starting' })

      await vi.advanceTimersByTimeAsync(1000)
      await flushPromises()

      expect(runAutomationNow).toHaveBeenCalledWith({ automationId: 'AUT_ACTIVE_API' })
      expect(startedSubmission()?.state).toEqual({ phase: 'live', runResultId: 'RUNRES_LIVE' })

      resolveSubmission({ ok: true, messages: [], errors: [], automation: mockAutomation() })
      await flushPromises()
    } finally {
      vi.useRealTimers()
    }
  })

  it('redirects to the run this click started, not an older run of the same automation that is still active', async () => {
    // Fix round 1 (review finding B): the match predicate used to be symmetric (±2 minutes),
    // so a scheduled run that was already active before this click could win the redirect —
    // the user would land on someone else's run believing it was theirs. It is now one-sided:
    // only a row that started at (or a small clock-skew allowance before) this click's own
    // submission time may match.
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    try {
      vi.setSystemTime(new Date(2026, 4, 17, 12, 0, 30))
      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      let resolveSubmission: (value: unknown) => void = () => {}
      runAutomationNow.mockReturnValueOnce(new Promise((resolve) => { resolveSubmission = resolve }))

      // A scheduled run of the same automation started 30s before this click and is still
      // active — under the old symmetric ±2-minute window this alone would have won the
      // redirect on the very first poll attempt.
      listAutomationExecutions.mockResolvedValueOnce({
        ok: true,
        messages: [],
        errors: [],
        executions: [
          {
            automationExecutionId: 'EXEC_OLDER_ACTIVE',
            statusEnumId: 'AUT_STAT_RUNNING',
            statusLabel: 'Running',
            reconciliationRunResultId: 'RUNRES_OLDER',
            startedDate: new Date(2026, 4, 17, 12, 0, 0).toISOString(),
          },
          ...mockExecutions(),
        ],
        pagination: { pageIndex: 0, pageSize: 200, totalCount: 3, pageCount: 1 },
      })

      await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')

      // First poll attempt: only the older, already-active run is visible. It must not win.
      await vi.advanceTimersByTimeAsync(1000)
      await flushPromises()
      expect(startedSubmission()?.state).toEqual({ phase: 'starting' })

      // This click's own row has now registered, alongside the still-active older one.
      listAutomationExecutions.mockResolvedValue({
        ok: true,
        messages: [],
        errors: [],
        executions: [
          {
            automationExecutionId: 'EXEC_THIS_CLICK',
            statusEnumId: 'AUT_STAT_RUNNING',
            statusLabel: 'Running',
            reconciliationRunResultId: 'RUNRES_THIS_CLICK',
            startedDate: new Date(2026, 4, 17, 12, 0, 30).toISOString(),
          },
          {
            automationExecutionId: 'EXEC_OLDER_ACTIVE',
            statusEnumId: 'AUT_STAT_RUNNING',
            statusLabel: 'Running',
            reconciliationRunResultId: 'RUNRES_OLDER',
            startedDate: new Date(2026, 4, 17, 12, 0, 0).toISOString(),
          },
          ...mockExecutions(),
        ],
        pagination: { pageIndex: 0, pageSize: 200, totalCount: 4, pageCount: 1 },
      })

      await vi.advanceTimersByTimeAsync(1000)
      await flushPromises()

      // This click's run, never the older one, at any point in the poll.
      expect(startedSubmission()?.state).toEqual({ phase: 'live', runResultId: 'RUNRES_THIS_CLICK' })

      resolveSubmission({ ok: true, messages: [], errors: [], automation: mockAutomation() })
      await flushPromises()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not redirect to an active run whose start time cannot be read', async () => {
    // Fix round 2 (review finding: Important B's second door). !Number.isFinite(startedMs) used
    // to ACCEPT the row when its timestamp was unreadable -- the same wrong-run redirect as the
    // symmetric window, just through a different door. An active row with a run-result id but no
    // readable startedDate/createdDate must now be rejected, same as an older row: the poll keeps
    // looking rather than gambling on a row it cannot place in time.
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    try {
      vi.setSystemTime(new Date(2026, 4, 17, 12, 0, 30))
      const wrapper = mount(ReconciliationAutomationDashboardPage)
      await flushPromises()

      let resolveSubmission: (value: unknown) => void = () => {}
      runAutomationNow.mockReturnValueOnce(new Promise((resolve) => { resolveSubmission = resolve }))

      // Clears the only two gates ahead of the startedMs check (active status + a run-result
      // id) but carries neither startedDate nor createdDate -- nothing to compare against
      // submittedAtMs at all.
      listAutomationExecutions.mockResolvedValue({
        ok: true,
        messages: [],
        errors: [],
        executions: [
          {
            automationExecutionId: 'EXEC_UNREADABLE',
            statusEnumId: 'AUT_STAT_RUNNING',
            statusLabel: 'Running',
            reconciliationRunResultId: 'RUNRES_UNREADABLE',
          },
          ...mockExecutions(),
        ],
        pagination: { pageIndex: 0, pageSize: 200, totalCount: 3, pageCount: 1 },
      })

      await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')

      // First poll attempt sees only the unreadable-timestamp row. It must not win.
      await vi.advanceTimersByTimeAsync(1000)
      await flushPromises()
      expect(startedSubmission()?.state).toEqual({ phase: 'starting' })

      resolveSubmission({ ok: true, messages: [], errors: [], automation: mockAutomation() })
      await flushPromises()

      // Leads back to the automation, same as a run that never registers.
      expect(startedSubmission()?.state).toEqual({ phase: 'done', route: '/reconciliation/automations/AUT_ACTIVE_API' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('runs in place and reads the automation again when it names no saved run', async () => {
    getAutomation.mockResolvedValue({ ok: true, messages: [], errors: [], automation: { ...mockAutomation(), savedRun: undefined, savedRunId: undefined, ruleSetId: undefined, reconciliationMappingId: undefined } })
    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()
    runAutomationNow.mockResolvedValueOnce({ ok: true, messages: [], errors: [], automation: mockAutomation() })

    await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')
    await flushPromises()

    expect(push).not.toHaveBeenCalled()
    expect(getAutomation).toHaveBeenCalledTimes(2)
    // DAR-OPS-029 S99-227: exactly the page's first read and the one after the run, not 'at least two'.
    expect(listAutomationExecutions).toHaveBeenCalledTimes(2)
  })

  it('shows an in-place run-now refusal on the page', async () => {
    getAutomation.mockResolvedValue({ ok: true, messages: [], errors: [], automation: { ...mockAutomation(), savedRun: undefined, savedRunId: undefined, ruleSetId: undefined, reconciliationMappingId: undefined } })
    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()
    runAutomationNow.mockRejectedValueOnce(new ApiCallError('Automation is already running.', 409))

    await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Automation is already running.')
    expect(getAutomation).toHaveBeenCalledTimes(1)
  })
  it('shows an in-flight state while an in-place run is being submitted', async () => {
    getAutomation.mockResolvedValue({ ok: true, messages: [], errors: [], automation: { ...mockAutomation(), savedRun: undefined, savedRunId: undefined, ruleSetId: undefined, reconciliationMappingId: undefined } })
    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    let resolveSubmission: (value: unknown) => void = () => {}
    runAutomationNow.mockReturnValueOnce(new Promise((resolve) => { resolveSubmission = resolve }))

    await wrapper.get('[data-testid="automation-run-now-action"]').trigger('click')
    await flushPromises()

    const status = wrapper.get('[data-testid="automation-run-now-status"]')
    expect(status.text()).toContain('Starting run')
    // A screen-reader user must hear this too — the whole premise of this task is that a run
    // used to give no feedback at all. Fix round 1 (review finding, minor 2).
    expect(status.attributes('role')).toBe('status')
    expect(status.attributes('aria-live')).toBe('polite')

    resolveSubmission({ ok: true, messages: [], errors: [], automation: mockAutomation() })
    await flushPromises()
  })

  it('disables (never hides) mutation actions for view-only users while keeping setup and run history readable', async () => {
    permissions.canEditTenantSettings = false
    permissions.canRunActiveTenantReconciliation = false
    getAutomation.mockResolvedValueOnce({
      ok: true,
      messages: [],
      errors: [],
      automation: {
        ...mockAutomation(),
        permissions: {
          canViewHistory: true,
          canEdit: false,
          canDelete: false,
          canPause: false,
          canResume: false,
          canRunNow: false,
        },
      },
    })

    const wrapper = mount(ReconciliationAutomationDashboardPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Daily API orders')
    // DAR-UI-173. The actions stay on the page, disabled, each naming the access it asks for.
    const edit = wrapper.get('[data-testid="automation-edit-action"]')
    expect(edit.element.tagName).toBe('A')
    expect(edit.attributes('aria-disabled')).toBe('true')
    expect(edit.attributes('href')).toBeUndefined()
    expect(edit.attributes('data-to')).toBeUndefined()
    expect(edit.attributes('data-needs')).toBe('edit')
    const runNow = wrapper.get('[data-testid="automation-run-now-action"]')
    expect(runNow.attributes('disabled')).toBeDefined()
    expect(runNow.attributes('data-needs')).toBe('run')
    const remove = wrapper.get('[data-testid="automation-delete-action"]')
    expect(remove.attributes('disabled')).toBeDefined()
    expect(remove.attributes('data-needs')).toBe('edit')
    await runNow.trigger('click')
    await remove.trigger('click')
    expect(runAutomationNow).not.toHaveBeenCalled()
    expect(archiveAutomation).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="back-automations"]').exists()).toBe(true)
  })

  // DAR-BE-451. Who each finished run is emailed to: on the automation, set by a tenant admin only.
  describe('run email', () => {
    function withRunEmail(to: string[], canEdit = true) {
      getAutomation.mockResolvedValue({ ok: true, messages: [], errors: [], automation: { ...mockAutomation(), runEmail: { to, canEdit } } })
    }
    async function mountAttached() {
      const wrapper = mount(ReconciliationAutomationDashboardPage, { attachTo: document.body })
      await flushPromises()
      return wrapper
    }
    const cell = (wrapper: ReturnType<typeof mount>) => wrapper.get('[data-testid="automation-run-email"]')
    const address = (wrapper: ReturnType<typeof mount>) => wrapper.get('[data-testid="workflow-chip-text-input"]')

    it('says Off with nobody on it, the one address, or the first and how many more', async () => {
      withRunEmail([])
      let wrapper = await mountAttached()
      expect(cell(wrapper).text()).toBe('Off')
      wrapper.unmount()
      withRunEmail(['ops@malbon.example'])
      wrapper = await mountAttached()
      expect(cell(wrapper).text()).toBe('ops@malbon.example')
      wrapper.unmount()
      withRunEmail(['ops@malbon.example', 'finance@malbon.example', 'cfo@malbon.example'])
      wrapper = await mountAttached()
      expect(cell(wrapper).text()).toBe('ops@malbon.example + 2 more')
    })

    it('draws nothing when the backend does not say who gets it', async () => {
      const wrapper = await mountAttached()
      expect(wrapper.find('[data-testid="automation-run-email"]').exists()).toBe(false)
    })

    it('lets a tenant admin add an address by Enter and one still typed at Save, and shows what was stored', async () => {
      withRunEmail(['ops@malbon.example'])
      setAutomationRunEmail.mockResolvedValue({ ok: true, messages: [], errors: [],
        runEmail: { to: ['ops@malbon.example', 'finance@malbon.example', 'cfo@malbon.example'], canEdit: true } })
      const wrapper = await mountAttached()
      await cell(wrapper).trigger('click')
      await flushPromises()
      expect(wrapper.get('#automation-run-email-title').text()).toBe('Run email')
      expect(wrapper.findAll('[data-testid="workflow-chip-text-chip"]').map((chip) => chip.text())).toEqual(['ops@malbon.example'])
      await address(wrapper).setValue('finance@malbon.example')
      await address(wrapper).trigger('keydown', { key: 'Enter' })
      await address(wrapper).setValue('cfo@malbon.example')
      await wrapper.get('[data-testid="automation-run-email-save"]').trigger('click')
      await flushPromises()
      expect(setAutomationRunEmail).toHaveBeenCalledWith({
        automationId: 'AUT_ACTIVE_API',
        to: ['ops@malbon.example', 'finance@malbon.example', 'cfo@malbon.example'],
      })
      expect(wrapper.find('.popup-workflow-modal').exists()).toBe(false)
      expect(cell(wrapper).text()).toBe('ops@malbon.example + 2 more')
    })

    it('refuses a malformed address and Save does not write', async () => {
      withRunEmail([])
      const wrapper = await mountAttached()
      await cell(wrapper).trigger('click')
      await flushPromises()
      await address(wrapper).setValue('finance@malbon')
      await address(wrapper).trigger('keydown', { key: 'Enter' })
      expect(wrapper.get('[data-testid="automation-run-email-address-error"]').text()).toBe('finance@malbon is not an email address.')
      await wrapper.get('[data-testid="automation-run-email-save"]').trigger('click')
      await flushPromises()
      expect(setAutomationRunEmail).not.toHaveBeenCalled()
      expect(wrapper.find('.popup-workflow-modal').exists()).toBe(true)
    })

    it('keeps the popup open with the refusal in words when the save is refused', async () => {
      withRunEmail(['ops@malbon.example'])
      setAutomationRunEmail.mockRejectedValue(new ApiCallError("Only a tenant admin can change who gets Daily API orders's run email."))
      const wrapper = await mountAttached()
      await cell(wrapper).trigger('click')
      await flushPromises()
      await wrapper.get('[data-testid="workflow-chip-text-chip-remove"]').trigger('click')
      await wrapper.get('[data-testid="automation-run-email-save"]').trigger('click')
      await flushPromises()
      expect(setAutomationRunEmail).toHaveBeenCalledWith({ automationId: 'AUT_ACTIVE_API', to: [] })
      expect(wrapper.get('[data-testid="automation-run-email-error"]').text()).toBe("Only a tenant admin can change who gets Daily API orders's run email.")
      expect(wrapper.find('.popup-workflow-modal').exists()).toBe(true)
      expect(cell(wrapper).text()).toBe('ops@malbon.example')
    })

    it('saves nothing when nothing changed', async () => {
      withRunEmail(['ops@malbon.example'])
      const wrapper = await mountAttached()
      await cell(wrapper).trigger('click')
      await flushPromises()
      await wrapper.get('[data-testid="automation-run-email-save"]').trigger('click')
      await flushPromises()
      expect(setAutomationRunEmail).not.toHaveBeenCalled()
      expect(wrapper.find('.popup-workflow-modal').exists()).toBe(false)
    })

    // Aditi 2026-12-03: an audit's automation is emailed by its audit, once per audit run, never per check run.
    it("leaves an audit's automation to its audit: no button, a link to the audit's settings", async () => {
      getAutomation.mockResolvedValue({ ok: true, messages: [], errors: [], automation: {
        ...mockAutomation(), audit: { code: 'daily-close', name: 'Daily close' }, runEmail: { to: [], canEdit: true } } })
      const wrapper = await mountAttached()
      expect(wrapper.find('[data-testid="automation-run-email"]').exists()).toBe(false)
      const link = wrapper.get('[data-testid="automation-audit-run-email"]')
      expect(link.text()).toBe('Set by audit Daily close')
      expect(link.attributes('data-to')).toBe('/audits/daily-close/settings')
    })

    it('shows the recipients to anyone else, disabled, naming the tenant-admin access it needs (DAR-UI-173)', async () => {
      withRunEmail(['ops@malbon.example'], false)
      const wrapper = await mountAttached()
      expect(cell(wrapper).text()).toBe('ops@malbon.example')
      expect(cell(wrapper).attributes('disabled')).toBeDefined()
      expect(cell(wrapper).attributes('data-needs')).toBe('tenant-admin')
      await cell(wrapper).trigger('click')
      await flushPromises()
      expect(wrapper.find('.popup-workflow-modal').exists()).toBe(false)
    })
  })
})
