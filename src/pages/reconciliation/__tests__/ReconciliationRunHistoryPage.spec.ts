import { readFileSync } from 'node:fs'
import { formatDateTime } from '../../../lib/utils/date'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { config, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { RouterLink } from 'vue-router'
import { ApiCallError } from '../../../lib/api/client'
import { installLocalStorageStub } from '../../../test/localStorage'

const route = vi.hoisted(() => ({
  params: {
    savedRunId: 'RS_ORDER_CSV',
  },
  query: {
    runName: 'CSV Order Compare',
    file1SystemLabel: 'OMS',
    file2SystemLabel: 'SHOPIFY',
  },
  fullPath: '/reconciliation/run-history/RS_ORDER_CSV?runName=CSV%20Order%20Compare&file1SystemLabel=OMS&file2SystemLabel=SHOPIFY',
}))
const listGeneratedOutputs = vi.hoisted(() => vi.fn())
const listSavedRuns = vi.hoisted(() => vi.fn())
const saveSavedRunName = vi.hoisted(() => vi.fn())
const getReconciliationRunStatus = vi.hoisted(() => vi.fn())
const routerPush = vi.hoisted(() => vi.fn())
const authState = vi.hoisted(() => ({
  sessionInfo: {
    userId: 'editor',
    canRunActiveTenantReconciliation: true,
    canEditActiveTenantData: true,
    isSuperAdmin: false,
  },
}))

vi.mock('vue-router', () => ({
  RouterLink: {
    props: ['to'],
    template: '<a :data-to="typeof to === \'string\' ? to : JSON.stringify(to)"><slot /></a>',
  },
  useRoute: () => route,
  useRouter: () => ({
    push: routerPush,
  }),
}))

vi.mock('../../../lib/api/facade', () => ({
  reconciliationFacade: {
    listGeneratedOutputs,
    listSavedRuns,
    saveSavedRunName,
    getReconciliationRunStatus,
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

import ReconciliationRunHistoryPage from '../ReconciliationRunHistoryPage.vue'
import { useRunResultsStore } from '../../../stores/runResults'
import { declarationsFor } from '../../../test/cssRules'

// AppActionLink resolves RouterLink globally (the app registers it through the router plugin); here it is the mock above.
const globalComponentsBefore = config.global.components
config.global.components = { ...globalComponentsBefore, RouterLink }
afterAll(() => { config.global.components = globalComponentsBefore })

// Calls the production formatter rather than re-implementing it. The previous version duplicated
// the Intl options inline, so it asserted the tile matched a SECOND copy of the format instead of
// the real one -- and went red the moment formatDateTime started carrying the timezone code, which
// is a change it should never have noticed.
function formatCreatedDateForExpectation(createdDate: string): string {
  return formatDateTime(createdDate)
}

function buildGeneratedOutput(day: number) {
  const createdDate = `2026-03-${String(day).padStart(2, '0')}T09:00:00.000Z`
  const differenceSeed = 32 - day

  return {
    fileName: `CSV-Order-Compare-diff-202603${String(day).padStart(2, '0')}-090000.json`,
    sourceFormat: 'json',
    availableFormats: ['json', 'csv'],
    preferredDownloadFormat: 'csv',
    savedRunId: 'RS_ORDER_CSV',
    savedRunName: 'CSV Order Compare',
    savedRunType: 'ruleset',
    ruleSetId: 'RS_ORDER_CSV',
    compareScopeId: 'CS_ORDER_CSV',
    file1Label: 'OMS',
    file2Label: 'SHOPIFY',
    totalDifferences: differenceSeed + 2,
    onlyInFile1Count: differenceSeed,
    onlyInFile2Count: differenceSeed + 1,
    createdDate,
  }
}

function buildRunningGeneratedOutput() {
  return {
    fileName: '',
    reconciliationRunResultId: 'RUN_RESULT_ACTIVE',
    sourceFormat: '',
    availableFormats: [],
    savedRunId: 'RS_ORDER_CSV',
    savedRunName: 'CSV Order Compare',
    savedRunType: 'ruleset',
    ruleSetId: 'RS_ORDER_CSV',
    compareScopeId: 'CS_ORDER_CSV',
    statusEnumId: 'AUT_STAT_RUNNING',
    statusLabel: 'Running',
    resultAvailable: false,
    createdDate: '2026-03-31T09:05:00.000Z',
  }
}

// The finished form of buildRunningGeneratedOutput(): same run (RUN_RESULT_ACTIVE), now carrying a
// fileName and a terminal status. This is the row the backend returns once the run completes.
function buildCompletedActiveRunOutput() {
  return {
    ...buildGeneratedOutput(31),
    fileName: 'CSV-Order-Compare-diff-20260331-090500.json',
    reconciliationRunResultId: 'RUN_RESULT_ACTIVE',
    statusEnumId: 'AUT_STAT_SUCCESS',
    statusLabel: 'Completed',
    resultAvailable: true,
    createdDate: '2026-03-31T09:05:00.000Z',
  }
}

function buildFailedGeneratedOutput() {
  return {
    fileName: '',
    reconciliationRunResultId: 'RUN_RESULT_FAILED',
    sourceFormat: '',
    availableFormats: [],
    savedRunId: 'RS_ORDER_CSV',
    savedRunName: 'CSV Order Compare',
    savedRunType: 'ruleset',
    ruleSetId: 'RS_ORDER_CSV',
    compareScopeId: 'CS_ORDER_CSV',
    statusEnumId: 'AUT_STAT_FAILED',
    statusLabel: 'Failed',
    currentStage: 'EXTRACT_FILE2',
    resultAvailable: false,
    createdDate: '2026-03-31T09:06:00.000Z',
  }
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

describe('ReconciliationRunHistoryPage', () => {
  // Running and failed tiles start 5s status polls on the real clock (only Date is faked); the page
  // stops them on unmount, so every mounted page must unmount or its polls call the shared mocks
  // for the rest of the file.
  enableAutoUnmount(afterEach)

  beforeEach(() => {
    installLocalStorageStub()
    window.localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-03-31T09:10:00.000Z'))
    route.params.savedRunId = 'RS_ORDER_CSV'
    route.query.runName = 'CSV Order Compare'
    route.query.file1SystemLabel = 'OMS'
    route.query.file2SystemLabel = 'SHOPIFY'
    route.fullPath =
      '/reconciliation/run-history/RS_ORDER_CSV?runName=CSV%20Order%20Compare&file1SystemLabel=OMS&file2SystemLabel=SHOPIFY'

    listGeneratedOutputs.mockReset()
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: {
        pageIndex: 0,
        pageSize: 6,
        totalCount: 7,
        pageCount: 2,
      },
      generatedOutputs: [
        buildGeneratedOutput(31),
        buildGeneratedOutput(30),
        buildGeneratedOutput(29),
        buildGeneratedOutput(28),
        buildGeneratedOutput(27),
        buildGeneratedOutput(26),
      ],
    })
    getReconciliationRunStatus.mockReset()
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_RUNNING' })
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
    authState.sessionInfo = {
      userId: 'editor',
      canRunActiveTenantReconciliation: true,
      canEditActiveTenantData: true,
      isSuperAdmin: false,
    }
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

  afterEach(() => {
    vi.useRealTimers()
  })

  function mockSingleOutputWithLabels(file1Label: string, file2Label: string) {
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 1, pageCount: 1 },
      generatedOutputs: [{ ...buildGeneratedOutput(31), file1Label, file2Label }],
    })
  }

  function mockFailuresStarvingTheFirstPage() {
    // Reproduces API Order Sync: five 504 failures at one minute, one older completed
    // result, and a page size of six. The failures take five of the six slots, Most Recent
    // consumes the only completed row left, and Previous Results is handed nothing.
    listGeneratedOutputs.mockReset()
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 12, pageCount: 2 },
      generatedOutputs: [
        ...[1, 2, 3, 4, 5].map((n) => ({
          ...buildFailedGeneratedOutput(),
          reconciliationRunResultId: `RUN_RESULT_FAILED_${n}`,
        })),
        buildGeneratedOutput(26),
      ],
    })
  }

  it('keeps a way to older results when failures fill the whole first page', async () => {
    mockFailuresStarvingTheFirstPage()

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    expect(wrapper.findAll('[data-testid="run-history-failed-tile"]')).toHaveLength(5)
    expect(wrapper.find('[data-testid="run-history-featured-tile"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="run-history-result-tile"]').exists()).toBe(false)
    // The only control that fetches an older page must not vanish with the empty list.
    expect(wrapper.find('[data-testid="run-history-more"]').exists()).toBe(true)
  })

  it('reaches the older results through that button', async () => {
    mockFailuresStarvingTheFirstPage()
    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    listGeneratedOutputs.mockResolvedValueOnce({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 1, pageSize: 6, totalCount: 12, pageCount: 2 },
      generatedOutputs: [buildGeneratedOutput(25), buildGeneratedOutput(24)],
    })
    await wrapper.get('[data-testid="run-history-more"]').trigger('click')
    await flushPromises()

    // DAR-OPS-029 S99-227: the older page's two results, not 'any'.
    expect(wrapper.findAll('[data-testid="run-history-result-tile"]').length).toBe(2)
  })

  // Prod's Returns run compares two endpoint-level sources, so the labels stamped into its output
  // are endpoint descriptions. These tiles count records per SYSTEM, so they name the system.
  it('names the system rather than the endpoint on the difference-count tiles', async () => {
    mockSingleOutputWithLabels('Shopify Order Return References', 'HotWax Returns (Reconciliation API)')

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const featuredTile = wrapper.get('[data-testid="run-history-featured-tile"]')
    expect(featuredTile.text()).toContain('Missing from Shopify')
    expect(featuredTile.text()).toContain('Missing from HotWax')
    expect(featuredTile.text()).not.toContain('Return References')
    expect(featuredTile.text()).not.toContain('Reconciliation API')
  })

  // Both sides of one system would print "Missing from HotWax" twice and leave the two counts
  // indistinguishable, so that pairing keeps the endpoint names.
  it('keeps endpoint names when both sides are endpoints of the same system', async () => {
    mockSingleOutputWithLabels('HotWax Returns (Reconciliation API)', 'HotWax Transfer Orders')

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const featuredTile = wrapper.get('[data-testid="run-history-featured-tile"]')
    expect(featuredTile.text()).toContain('Missing from HotWax Returns (Reconciliation API)')
    expect(featuredTile.text()).toContain('Missing from HotWax Transfer Orders')
  })

  // DAR-UI-157: a result whose run is known opens at the run's short address, with what the page needs handed over.
  it('opens a result whose run is known at the run\'s short address', async () => {
    listGeneratedOutputs.mockResolvedValue({
      ok: true, messages: [], errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 1, pageCount: 1 },
      generatedOutputs: [{ ...buildGeneratedOutput(31), reconciliationRunResultId: 'RR_31' }],
    })
    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()
    expect(JSON.parse(wrapper.get('[data-testid="run-history-featured-tile"]').attributes('data-to') ?? '{}')).toEqual({
      name: 'reconciliation-run-live',
      params: { savedRunId: 'RS_ORDER_CSV', runResultId: 'RR_31' },
      state: { runName: 'CSV Order Compare', file1SystemLabel: 'OMS', file2SystemLabel: 'SHOPIFY', resultFileName: 'CSV-Order-Compare-diff-20260331-090000.json' },
    })
  })

  // DRP-178: Back from a result, or a pasted link, lands here with no name in the address. The saved run names it.
  it('names a run reached without a name in its address from the saved run', async () => {
    route.query = {} as typeof route.query
    route.fullPath = '/reconciliation/run-history/RS_ORDER_CSV'
    listSavedRuns.mockResolvedValue({
      ok: true, messages: [], errors: [],
      pagination: { pageIndex: 0, pageSize: 100, totalCount: 1, pageCount: 1 },
      savedRuns: [{ ...buildSavedRunSummary(), runName: 'Gorjana Daily Orders' }],
    })
    listGeneratedOutputs.mockResolvedValue({
      ok: true, messages: [], errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 1, pageCount: 1 },
      generatedOutputs: [{ ...buildGeneratedOutput(31), reconciliationRunResultId: 'RR_31' }],
    })
    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="run-history-title"]').text()).toBe('Gorjana Daily Orders')
    expect(JSON.parse(wrapper.get('[data-testid="run-history-featured-tile"]').attributes('data-to') ?? '{}').state)
      .toMatchObject({ runName: 'Gorjana Daily Orders', file1SystemLabel: 'OMS', file2SystemLabel: 'SHOPIFY' })
  })

  // DRP-178: a run the saved-run list cannot find keeps the placeholder title, but never hands it on as the run's name.
  it('never hands the placeholder title on to a result as the run name', async () => {
    route.query = {} as typeof route.query
    route.fullPath = '/reconciliation/run-history/RS_ORDER_CSV'
    listSavedRuns.mockResolvedValue({
      ok: true, messages: [], errors: [],
      pagination: { pageIndex: 0, pageSize: 100, totalCount: 0, pageCount: 1 },
      savedRuns: [],
    })
    listGeneratedOutputs.mockResolvedValue({
      ok: true, messages: [], errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 1, pageCount: 1 },
      generatedOutputs: [{ ...buildGeneratedOutput(31), reconciliationRunResultId: 'RR_31' }],
    })
    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="run-history-title"]').text()).toBe('Selected Run')
    expect(JSON.parse(wrapper.get('[data-testid="run-history-featured-tile"]').attributes('data-to') ?? '{}').state.runName)
      .toBe('')
  })

  it('loads saved-run scoped results and features the most recent output above the previous results list', async () => {
    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    expect(listGeneratedOutputs).toHaveBeenCalledWith({
      savedRunId: 'RS_ORDER_CSV',
      pageIndex: 0,
      pageSize: 6,
      query: '',
    }, expect.any(AbortSignal))
    expect(wrapper.find('.static-page-frame').exists()).toBe(true)
    expect(wrapper.text()).toContain('CSV Order Compare')
    const editableTitle = wrapper.get('[data-testid="run-history-title"]')
    expect(editableTitle.element.tagName).toBe('H1')
    expect(editableTitle.attributes('contenteditable')).toBe('plaintext-only')
    expect(editableTitle.attributes('aria-label')).toBe('Run name')
    expect(editableTitle.classes()).toContain('static-page-inline-edit-title')
    expect(wrapper.findAll('.static-page-section-heading').map((node) => node.text())).toEqual(['Most Recent', 'Previous Results'])
    expect(wrapper.get('[data-testid="run-history-featured-tile"]').text()).toContain(
      formatCreatedDateForExpectation('2026-03-31T09:00:00.000Z'),
    )
    expect(wrapper.findAll('[data-testid="run-history-result-tile"]')).toHaveLength(5)
    expect(wrapper.findAll('.static-page-tile-title').map((node) => node.text())).toEqual([
      formatCreatedDateForExpectation('2026-03-31T09:00:00.000Z'),
      formatCreatedDateForExpectation('2026-03-30T09:00:00.000Z'),
      formatCreatedDateForExpectation('2026-03-29T09:00:00.000Z'),
      formatCreatedDateForExpectation('2026-03-28T09:00:00.000Z'),
      formatCreatedDateForExpectation('2026-03-27T09:00:00.000Z'),
      formatCreatedDateForExpectation('2026-03-26T09:00:00.000Z'),
    ])
    expect(wrapper.get('[data-testid="run-history-more"]').text()).toContain('More...')
    expect(JSON.parse(wrapper.get('[data-testid="run-history-featured-tile"]').attributes('data-to') ?? '{}')).toEqual({
      name: 'reconciliation-run-result',
      params: {
        savedRunId: 'RS_ORDER_CSV',
        outputFileName: 'CSV-Order-Compare-diff-20260331-090000.json',
      },
      query: {
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
      },
    })
    expect(JSON.parse(wrapper.findAll('[data-testid="run-history-result-tile"]')[0]!.attributes('data-to') ?? '{}')).toEqual({
      name: 'reconciliation-run-result',
      params: {
        savedRunId: 'RS_ORDER_CSV',
        outputFileName: 'CSV-Order-Compare-diff-20260330-090000.json',
      },
      query: {
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
      },
    })
    expect(wrapper.find('.static-page-board [data-testid="run-history-open-workflow"]').exists()).toBe(false)
    const openWorkflowAction = wrapper.get('.static-page-actions [data-testid="run-history-open-workflow"]')
    expect(openWorkflowAction.classes()).toContain('app-icon-action')
    expect(openWorkflowAction.classes()).toContain('app-icon-action--large')
    expect(openWorkflowAction.attributes('aria-label')).toBe('Open run')
    expect(openWorkflowAction.find('svg').exists()).toBe(true)
    expect(openWorkflowAction.text()).not.toContain('Open Run')
    expect(openWorkflowAction.attributes('aria-disabled')).toBeUndefined()
    expect(openWorkflowAction.attributes('data-needs')).toBe('run')
    expect(JSON.parse(openWorkflowAction.attributes('data-to') ?? '{}')).toEqual({
      name: 'reconciliation-diff',
      query: {
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
      }
    })
    expect(wrapper.find('.static-page-board [data-testid="run-history-open-settings"]').exists()).toBe(false)
    const openSettingsAction = wrapper.get('.static-page-actions [data-testid="run-history-open-settings"]')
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
    expect(openSettingsAction.attributes('disabled')).toBeUndefined()
    expect(openSettingsAction.attributes('data-needs')).toBe('edit')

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

  it('keeps Open run and Run settings in the footer, disabled, for a role that can neither run nor edit', async () => {
    authState.sessionInfo = {
      userId: 'viewer',
      canRunActiveTenantReconciliation: false,
      canEditActiveTenantData: false,
      isSuperAdmin: false,
    }
    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    // DAR-UI-173. Disabled, never removed: the open link is an anchor with nothing to follow, the settings button disabled.
    const openWorkflowAction = wrapper.get('.static-page-actions [data-testid="run-history-open-workflow"]')
    expect(openWorkflowAction.element.tagName).toBe('A')
    expect(openWorkflowAction.attributes('aria-disabled')).toBe('true')
    expect(openWorkflowAction.attributes('href')).toBeUndefined()
    expect(openWorkflowAction.attributes('data-to')).toBeUndefined()
    expect(openWorkflowAction.attributes('data-needs')).toBe('run')
    const openSettingsAction = wrapper.get('.static-page-actions [data-testid="run-history-open-settings"]')
    expect(openSettingsAction.attributes('disabled')).toBeDefined()
    expect(openSettingsAction.attributes('data-needs')).toBe('edit')

    await openSettingsAction.trigger('click')
    await flushPromises()
    expect(listSavedRuns).not.toHaveBeenCalled()
    expect(routerPush).not.toHaveBeenCalled()
  })

  it('keeps a single previous result on the shared one-third tile grid', async () => {
    listGeneratedOutputs.mockResolvedValueOnce({
      ok: true,
      messages: [],
      errors: [],
      pagination: {
        pageIndex: 0,
        pageSize: 6,
        totalCount: 2,
        pageCount: 1,
      },
      generatedOutputs: [
        buildGeneratedOutput(31),
        buildGeneratedOutput(30),
      ],
    })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const resultsGrid = wrapper.get('[data-testid="run-history-results"]')
    expect(resultsGrid.classes()).toEqual(expect.arrayContaining(['static-page-tile-grid', 'run-history-grid']))
    expect(wrapper.findAll('[data-testid="run-history-result-tile"]')).toHaveLength(1)

    const pageSource = readFileSync('src/pages/reconciliation/ReconciliationRunHistoryPage.vue', 'utf8')
    expect(pageSource).not.toMatch(/\.run-history-grid\s*\{[^}]*auto-fit/s)
    expect(declarationsFor('src/style.css', '.static-page-tile-grid')['grid-template-columns']).toBe('repeat(3, minmax(0, 1fr))')
  })

  it('shows locally submitted unfinished runs as Running in run history', async () => {
    window.localStorage.setItem('darpan.pendingReconciliationRuns', JSON.stringify([
      {
        pendingRunId: 'pending-RS_ORDER_CSV',
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
        submittedAt: '2026-03-31T09:05:00.000Z',
      },
    ]))

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const runningTile = wrapper.get('[data-testid="run-history-running-tile"]')
    expect(wrapper.findAll('.static-page-section-heading').map((node) => node.text())).toEqual(['In Progress', 'Most Recent', 'Previous Results'])
    expect(runningTile.text()).toContain('Running')
    expect(runningTile.text()).toContain(formatCreatedDateForExpectation('2026-03-31T09:05:00.000Z'))
  })

  it('shows backend persisted running runs without making them the featured result', async () => {
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: {
        pageIndex: 0,
        pageSize: 6,
        totalCount: 7,
        pageCount: 2,
      },
      generatedOutputs: [
        buildRunningGeneratedOutput(),
        buildGeneratedOutput(31),
        buildGeneratedOutput(30),
        buildGeneratedOutput(29),
        buildGeneratedOutput(28),
        buildGeneratedOutput(27),
        buildGeneratedOutput(26),
      ],
    })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const runningTile = wrapper.get('[data-testid="run-history-running-tile"]')
    expect(wrapper.findAll('.static-page-section-heading').map((node) => node.text())).toEqual(['In Progress', 'Most Recent', 'Previous Results'])
    expect(runningTile.text()).toContain('Running')
    expect(runningTile.text()).toContain(formatCreatedDateForExpectation('2026-03-31T09:05:00.000Z'))
    expect(JSON.parse(wrapper.get('[data-testid="run-history-featured-tile"]').attributes('data-to') ?? '{}')).toEqual({
      name: 'reconciliation-run-result',
      params: {
        savedRunId: 'RS_ORDER_CSV',
        outputFileName: 'CSV-Order-Compare-diff-20260331-090000.json',
      },
      query: {
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
      },
    })
    expect(wrapper.findAll('[data-testid="run-history-result-tile"]')).toHaveLength(5)
  })

  it('older cache-hydrated rows never displace the newest result from the featured tile', async () => {
    // Live bug (2026-07-31, gorjana): the page's scoped fetch renders newest-first, then the
    // store's GLOBAL hydration completes a beat later carrying OLDER rows the page has not seen
    // (beyond page 1). The surface-fresh watch treated "unseen" as "newer" and prepended them,
    // putting a superseded run (the 37-diff artifact) in the Most Recent tile.
    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()
    const featuredBefore = wrapper.get('[data-testid="run-history-featured-tile"]').text()

    const olderHydratedOutput = {
      ...buildGeneratedOutput(20),   // Mar 20 — older than every fetched row (Mar 26-31)
      fileName: 'CSV-Order-Compare-diff-20260320-090000.json',
      totalDifferences: 37,
    }
    useRunResultsStore().upsertOutput(olderHydratedOutput as never)
    await flushPromises()

    const featuredAfter = wrapper.get('[data-testid="run-history-featured-tile"]').text()
    expect(featuredAfter).toBe(featuredBefore)
    expect(featuredAfter).not.toContain('37')
    // The older row lands in its chronological slot at the tail (behind "More..."), so the
    // visible previous-results batch is also unchanged — newest five, in order.
    const previousDates = wrapper.findAll('[data-testid="run-history-result-tile"]').map((tile) => tile.text())
    expect(previousDates[0]).toContain(formatCreatedDateForExpectation('2026-03-30T09:00:00.000Z'))
    expect(previousDates.join()).not.toContain(formatCreatedDateForExpectation('2026-03-20T09:00:00.000Z'))
  })

  it('surfaces a newly completed run without a page reload', async () => {
    // Page loads via direct server fetch (cache empty), then a run completes in the background:
    // the status-poll completion refresh upserts the finished output into the run-results cache,
    // and the page must show it without a remount or manual reload.
    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()
    // DAR-OPS-029 S99-227: the fixture's five results before the run completes, not 'any'.
    expect(wrapper.findAll('[data-testid="run-history-result-tile"]').length).toBe(5)
    const freshOutput = {
      ...buildGeneratedOutput(31),
      fileName: 'CSV-Order-Compare-diff-20260331-091500.json',
      createdDate: '2026-03-31T09:15:00.000Z',
      totalDifferences: 99,
    }

    useRunResultsStore().upsertOutput(freshOutput as never)
    await flushPromises()

    const featured = wrapper.get('[data-testid="run-history-featured-tile"]')
    expect(featured.text()).toContain('99')
  })

  it('running tile shows live stage and progress from the status poll', async () => {
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 2, pageCount: 1 },
      generatedOutputs: [
        { ...buildRunningGeneratedOutput(), reconciliationRunResultId: 'RUN_RESULT_LIVE_A', currentStage: 'EXTRACT_FILE2', progressPercent: 45 },
        buildGeneratedOutput(31),
      ],
    })
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_RUNNING',
      currentStage: 'COMPARE',
      progressPercent: 62,
    })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    expect(getReconciliationRunStatus).toHaveBeenCalledWith({ reconciliationRunResultId: 'RUN_RESULT_LIVE_A' })
    const progress = wrapper.get('[data-testid="run-history-running-progress"]')
    // The live poll status wins over the (older) descriptor snapshot.
    expect(progress.text()).toContain('Comparing records')
    expect(progress.text()).toContain('62%')
  })

  it('links a backend running tile to the live run view and leaves local markers unlinked', async () => {
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 2, pageCount: 1 },
      generatedOutputs: [
        { ...buildRunningGeneratedOutput(), reconciliationRunResultId: 'RUN_RESULT_OPENABLE' },
        buildGeneratedOutput(31),
      ],
    })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const runningTile = wrapper.get('[data-testid="run-history-running-tile"]')
    expect(JSON.parse(runningTile.attributes('data-to') as string)).toEqual({
      name: 'reconciliation-run-live',
      params: { savedRunId: 'RS_ORDER_CSV', runResultId: 'RUN_RESULT_OPENABLE' },
      state: { runName: 'CSV Order Compare', file1SystemLabel: 'OMS', file2SystemLabel: 'SHOPIFY' },
    })

    // A local pending marker has no backend run id yet, so its tile has nothing to open.
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 0, pageCount: 0 },
      generatedOutputs: [],
    })
    window.localStorage.setItem('darpan.pendingReconciliationRuns', JSON.stringify([
      {
        pendingRunId: 'pending-RS_ORDER_CSV',
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
        submittedAt: new Date().toISOString(),
      },
    ]))
    const localWrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const localTile = localWrapper.get('[data-testid="run-history-running-tile"]')
    expect(localTile.element.tagName).toBe('ARTICLE')
    expect(localTile.attributes('data-to')).toBeUndefined()
  })

  it('running tile falls back to the descriptor stage before live status carries one', async () => {
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 2, pageCount: 1 },
      generatedOutputs: [
        { ...buildRunningGeneratedOutput(), reconciliationRunResultId: 'RUN_RESULT_LIVE_B', currentStage: 'EXTRACT_FILE2', progressPercent: 45 },
        buildGeneratedOutput(31),
      ],
    })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const progress = wrapper.get('[data-testid="run-history-running-progress"]')
    expect(progress.text()).toContain('Extracting Shopify')
    expect(progress.text()).toContain('45%')
  })

  it('prunes an abandoned pending marker when the backend shows no running run', async () => {
    // A run that failed server-side leaves no RUNNING row in the history list — and no newer
    // completed result to trigger the existing clearing — so the local pending marker would
    // ghost an "In Progress" tile forever. Markers past the grace window with no backend
    // running row are abandoned and must be dropped.
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 0, pageCount: 1 },
      generatedOutputs: [],
    })
    window.localStorage.setItem('darpan.pendingReconciliationRuns', JSON.stringify([
      {
        pendingRunId: 'pending-RS_ORDER_CSV-stale',
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
        submittedAt: '2026-03-31T08:40:00.000Z',
      },
    ]))

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    expect(wrapper.find('[data-testid="run-history-running-tile"]').exists()).toBe(false)
    expect(window.localStorage.getItem('darpan.pendingReconciliationRuns')).toBeNull()
  })

  it('clears a pending history marker after a newer saved result is available', async () => {
    window.localStorage.setItem('darpan.pendingReconciliationRuns', JSON.stringify([
      {
        pendingRunId: 'pending-RS_ORDER_CSV',
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
        submittedAt: '2026-03-30T09:05:00.000Z',
      },
    ]))

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    expect(wrapper.find('[data-testid="run-history-running-tile"]').exists()).toBe(false)
    expect(window.localStorage.getItem('darpan.pendingReconciliationRuns')).toBeNull()
  })

  it('shows a failed run as a Needs Attention tile with the live error message', async () => {
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 2, pageCount: 1 },
      generatedOutputs: [buildFailedGeneratedOutput(), buildGeneratedOutput(31)],
    })
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_FAILED',
      currentStage: 'EXTRACT_FILE2',
      errorMessage: 'HotWax: OMS REST request failed: Read timed out',
    })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    expect(getReconciliationRunStatus).toHaveBeenCalledWith({ reconciliationRunResultId: 'RUN_RESULT_FAILED' })
    expect(wrapper.findAll('.static-page-section-heading').map((node) => node.text()))
      .toContain('Needs Attention')
    const failedTile = wrapper.get('[data-testid="run-history-failed-tile"]')
    expect(failedTile.text()).toContain('Failed')
    expect(failedTile.text()).toContain('HotWax: OMS REST request failed: Read timed out')
    expect(failedTile.text()).toContain(formatCreatedDateForExpectation('2026-03-31T09:06:00.000Z'))
    // A failed run must never masquerade as the featured result.
    expect(wrapper.get('[data-testid="run-history-featured-tile"]').text()).not.toContain('Failed')
  })

  // DRP-158: the server sends dates as epoch numbers (Moqui WRITE_DATES_AS_TIMESTAMPS). Every failed and running tile
  // showed the page's load time (here the faked 09:10) instead of the run's own time.
  it('shows a failed run\'s own time when the server sends its dates as numbers', async () => {
    const failedAt = Date.parse('2026-03-29T04:22:00.000Z')
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 2, pageCount: 1 },
      generatedOutputs: [
        { ...buildFailedGeneratedOutput(), createdDate: Date.parse('2026-03-29T04:20:00.000Z'), completedDate: failedAt },
        { ...buildGeneratedOutput(28), createdDate: Date.parse('2026-03-28T09:00:00.000Z') },
      ],
    })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const failedTile = wrapper.get('[data-testid="run-history-failed-tile"]')
    expect(failedTile.text()).toContain(formatDateTime(failedAt))
    expect(failedTile.text()).not.toContain(formatDateTime(Date.parse('2026-03-31T09:10:00.000Z')))
  })

  it('shows a dash, never the load time, for a failed run that carries no date', async () => {
    const undated: Record<string, unknown> = { ...buildFailedGeneratedOutput() }
    delete undated.createdDate
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 1, pageCount: 1 },
      generatedOutputs: [undated],
    })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const failedTile = wrapper.get('[data-testid="run-history-failed-tile"]')
    expect(failedTile.text()).not.toContain(formatDateTime(Date.parse('2026-03-31T09:10:00.000Z')))
    expect(failedTile.get('.static-page-tile-title').text()).toBe('-')
  })

  it('shows a running run\'s start time when the server sends its dates as numbers', async () => {
    const startedAt = Date.parse('2026-03-31T08:41:00.000Z')
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 2, pageCount: 1 },
      generatedOutputs: [
        { ...buildRunningGeneratedOutput(), createdDate: startedAt, startedDate: startedAt },
        buildGeneratedOutput(31),
      ],
    })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const runningTile = wrapper.get('[data-testid="run-history-running-tile"]')
    expect(runningTile.text()).toContain(formatDateTime(startedAt))
    expect(runningTile.text()).not.toContain(formatDateTime(Date.parse('2026-03-31T09:10:00.000Z')))
  })

  it('failed tile falls back to the failing stage when no error message is available', async () => {
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 1, pageCount: 1 },
      generatedOutputs: [buildFailedGeneratedOutput()],
    })
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_FAILED' })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const failedTile = wrapper.get('[data-testid="run-history-failed-tile"]')
    expect(failedTile.text()).toContain('Failed during Extracting Shopify')
  })

  it('links a failed tile to the live run view and leaves id-less failures unlinked', async () => {
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 1, pageCount: 1 },
      generatedOutputs: [buildFailedGeneratedOutput()],
    })
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_FAILED',
      currentStage: 'EXTRACT_FILE2',
      errorMessage: 'HotWax: OMS REST request failed with status 504.',
    })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    // The tile shows the 255-char-truncated errorMessage; the run view it opens shows the full
    // errorDetail and the failing step, so the failure tile must be a way in to that page.
    const failedTile = wrapper.get('[data-testid="run-history-failed-tile"]')
    expect(JSON.parse(failedTile.attributes('data-to') as string)).toEqual({
      name: 'reconciliation-run-live',
      params: { savedRunId: 'RS_ORDER_CSV', runResultId: 'RUN_RESULT_FAILED' },
      state: { runName: 'CSV Order Compare', file1SystemLabel: 'OMS', file2SystemLabel: 'SHOPIFY' },
    })

    // A failure with no backend run id has no run view to open, exactly like a local pending marker.
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 1, pageCount: 1 },
      generatedOutputs: [{ ...buildFailedGeneratedOutput(), reconciliationRunResultId: '' }],
    })
    const unlinkedWrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const unlinkedTile = unlinkedWrapper.get('[data-testid="run-history-failed-tile"]')
    expect(unlinkedTile.element.tagName).toBe('ARTICLE')
    expect(unlinkedTile.attributes('data-to')).toBeUndefined()
  })

  it('clears the local pending marker when the backend run failed', async () => {
    // Ghost-card bug (2026-07-31): the pending marker only reconciled against completed outputs,
    // so a failed run left a "Running" card ghosting until the abandonment prune deleted it.
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 1, pageCount: 1 },
      generatedOutputs: [buildFailedGeneratedOutput()],
    })
    getReconciliationRunStatus.mockResolvedValue({
      ok: true,
      statusEnumId: 'AUT_STAT_FAILED',
      errorMessage: 'HotWax: OMS REST request failed: Read timed out',
    })
    window.localStorage.setItem('darpan.pendingReconciliationRuns', JSON.stringify([
      {
        pendingRunId: 'pending-RS_ORDER_CSV',
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
        submittedAt: '2026-03-31T09:05:00.000Z',
      },
    ]))

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    expect(wrapper.find('[data-testid="run-history-running-tile"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="run-history-failed-tile"]').exists()).toBe(true)
    expect(window.localStorage.getItem('darpan.pendingReconciliationRuns')).toBeNull()
  })

  it('shows a run that failed after writing its result as Failed, still linked to that result (D2)', async () => {
    // A rule-failed run ends FAILED with a result file (DAR-OPS-029 D2). Its counts are not a clean
    // answer, so the tile says Failed; it still opens the result, which carries the failure banner.
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 2, pageCount: 1 },
      generatedOutputs: [
        { ...buildGeneratedOutput(31), reconciliationRunResultId: 'RUN_RULE_FAILED', statusEnumId: 'AUT_STAT_FAILED', resultAvailable: true },
        buildGeneratedOutput(30),
      ],
    })
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_FAILED' })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    const featured = wrapper.get('[data-testid="run-history-featured-tile"]')
    expect(featured.get('.status-badge').text()).toBe('Failed')
    expect(JSON.parse(featured.attributes('data-to') as string)).toMatchObject({
      name: 'reconciliation-run-live',
      params: { savedRunId: 'RS_ORDER_CSV', runResultId: 'RUN_RULE_FAILED' },
    })
    // Shown once, where its result is: not again as a Needs Attention tile.
    expect(wrapper.find('[data-testid="run-history-failed-tile"]').exists()).toBe(false)
    // The clean run below it carries no badge.
    expect(wrapper.get('[data-testid="run-history-result-tile"]').find('.status-badge').exists()).toBe(false)
  })

  it('keeps an id-less failure in Needs Attention when the newest result is itself a failed one', async () => {
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 3, pageCount: 1 },
      generatedOutputs: [
        { ...buildGeneratedOutput(31), createdDate: '2026-03-31T09:08:00.000Z', statusEnumId: 'AUT_STAT_FAILED' },
        buildFailedGeneratedOutput(),
        buildGeneratedOutput(30),
      ],
    })
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_FAILED' })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    // Only a newer SUCCESSFUL result retires a failure to history.
    expect(wrapper.findAll('[data-testid="run-history-failed-tile"]')).toHaveLength(1)
  })

  it('clears the local pending marker when the backend run was cancelled before it wrote a result', async () => {
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 1, pageCount: 1 },
      generatedOutputs: [{ ...buildFailedGeneratedOutput(), statusEnumId: 'AUT_STAT_CANCELLED', statusLabel: 'Cancelled' }],
    })
    getReconciliationRunStatus.mockResolvedValue({ ok: true, statusEnumId: 'AUT_STAT_CANCELLED' })
    window.localStorage.setItem('darpan.pendingReconciliationRuns', JSON.stringify([
      {
        pendingRunId: 'pending-RS_ORDER_CSV',
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
        submittedAt: '2026-03-31T09:05:00.000Z',
      },
    ]))

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    // A cancelled run is finished: it must not ghost as Running for the 15-minute abandonment grace.
    expect(wrapper.find('[data-testid="run-history-running-tile"]').exists()).toBe(false)
    expect(window.localStorage.getItem('darpan.pendingReconciliationRuns')).toBeNull()
  })

  it('moves a run out of In Progress when it completes in the background, without a manual refresh', async () => {
    // 2026-07-31: a run that finished while the page was open stayed in the In Progress block until
    // the user manually refreshed. The background cache watch merged the finished row into the list
    // (so the backend running row went away) but never re-resolved the LOCAL pending marker, and
    // runningRuns falls back to those markers whenever there is no backend running row — so the tile
    // simply switched from being backend-backed to marker-backed and never disappeared.
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 2, pageCount: 1 },
      generatedOutputs: [buildRunningGeneratedOutput(), buildGeneratedOutput(30)],
    })
    // submittedAt is newer than every completed row above, so the marker legitimately survives the
    // initial load — this is a genuinely in-flight run, not a stale marker.
    window.localStorage.setItem('darpan.pendingReconciliationRuns', JSON.stringify([
      {
        pendingRunId: 'pending-RS_ORDER_CSV',
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
        submittedAt: '2026-03-31T09:05:00.000Z',
      },
    ]))

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()
    expect(wrapper.find('[data-testid="run-history-running-tile"]').exists()).toBe(true)

    // The run finishes. This is exactly what production does on the live→terminal transition:
    // runResults.ts:192 calls refresh() so the finished result replaces the running tile.
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 2, pageCount: 1 },
      generatedOutputs: [buildCompletedActiveRunOutput(), buildGeneratedOutput(30)],
    })
    await useRunResultsStore().refresh()
    await flushPromises()

    expect(wrapper.find('[data-testid="run-history-running-tile"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="run-history-featured-tile"]').text())
      .toContain(formatCreatedDateForExpectation('2026-03-31T09:05:00.000Z'))
    expect(window.localStorage.getItem('darpan.pendingReconciliationRuns')).toBeNull()
  })

  it('reveals more previous results in five-at-a-time batches', async () => {
    listGeneratedOutputs
      .mockResolvedValueOnce({
        ok: true,
        messages: [],
        errors: [],
        pagination: {
          pageIndex: 0,
          pageSize: 6,
          totalCount: 7,
          pageCount: 2,
        },
        generatedOutputs: [
          buildGeneratedOutput(31),
          buildGeneratedOutput(30),
          buildGeneratedOutput(29),
          buildGeneratedOutput(28),
          buildGeneratedOutput(27),
          buildGeneratedOutput(26),
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        messages: [],
        errors: [],
        pagination: {
          pageIndex: 1,
          pageSize: 6,
          totalCount: 7,
          pageCount: 2,
        },
        generatedOutputs: [buildGeneratedOutput(25)],
      })

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    await wrapper.get('[data-testid="run-history-more"]').trigger('click')
    await flushPromises()

    expect(listGeneratedOutputs).toHaveBeenNthCalledWith(2, {
      savedRunId: 'RS_ORDER_CSV',
      pageIndex: 1,
      pageSize: 6,
      query: '',
    }, expect.any(AbortSignal))
    expect(wrapper.findAll('[data-testid="run-history-result-tile"]')).toHaveLength(6)
    expect(wrapper.text()).toContain(formatCreatedDateForExpectation('2026-03-25T09:00:00.000Z'))
    expect(wrapper.find('[data-testid="run-history-more"]').exists()).toBe(false)
  })

  it('renders from the run-results cache without a server fetch, and reaches older results via More', async () => {
    // Prime the warm cache (as login hydration / a completed run would), so the
    // page should render immediately without an on-demand listGeneratedOutputs call.
    useRunResultsStore().upsertOutputs([
      buildGeneratedOutput(31),
      buildGeneratedOutput(30),
    ])

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    expect(listGeneratedOutputs).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="run-history-featured-tile"]').text()).toContain(
      formatCreatedDateForExpectation('2026-03-31T09:00:00.000Z'),
    )
    expect(wrapper.findAll('[data-testid="run-history-result-tile"]')).toHaveLength(1)
    // Cached data only covers recent results; "More" must still fall through to
    // the server to reach older history.
    const moreButton = wrapper.get('[data-testid="run-history-more"]')

    await moreButton.trigger('click')
    await flushPromises()

    expect(listGeneratedOutputs).toHaveBeenCalledTimes(1)
    expect(listGeneratedOutputs.mock.calls[0]?.[0]).toEqual({
      savedRunId: 'RS_ORDER_CSV',
      pageIndex: 0,
      pageSize: 6,
      query: '',
    })
  })

  it('a revisit draws the last visit\'s older results before the network answers (DAR-UI-051)', async () => {
    // Older than the run-results store's 2-day window: its 30s refresh drops them, so on a revisit only
    // the read cache can draw them.
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 6, totalCount: 2, pageCount: 1 },
      generatedOutputs: [buildGeneratedOutput(20), buildGeneratedOutput(19)],
    })
    mount(ReconciliationRunHistoryPage).unmount()
    await flushPromises()
    useRunResultsStore().reset()

    listGeneratedOutputs.mockReturnValue(new Promise(() => {}))
    const revisit = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    expect(revisit.get('[data-testid="run-history-featured-tile"]').text()).toContain(
      formatCreatedDateForExpectation('2026-03-20T09:00:00.000Z'),
    )
    expect(revisit.findAll('[data-testid="run-history-result-tile"]')).toHaveLength(1)
    expect(revisit.text()).not.toContain('Loading')
  })

  it('shows an inline error when the saved-result lookup fails', async () => {
    listGeneratedOutputs.mockRejectedValue(new ApiCallError('The saved results are playing hide and seek. They are winning.', 503))

    const wrapper = mount(ReconciliationRunHistoryPage)
    await flushPromises()

    expect(wrapper.text()).toContain('The saved results are playing hide and seek. They are winning.')
  })
})
