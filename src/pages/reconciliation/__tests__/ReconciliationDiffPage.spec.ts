import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ApiCallError } from '../../../lib/api/client'
import { installLocalStorageStub } from '../../../test/localStorage'
import { addDays, formatDateInputValue, setDefaultDisplayTimeZone, todayInDisplayTimeZone } from '../../../lib/utils/date'

const route = vi.hoisted(() => ({
  query: {},
}))
const push = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const listSavedRuns = vi.hoisted(() => vi.fn())
const listGeneratedOutputs = vi.hoisted(() => vi.fn())
const getActiveRunResult = vi.hoisted(() => vi.fn())
const runSavedRunDiff = vi.hoisted(() => vi.fn())
const permissionState = vi.hoisted(() => ({
  canRunActiveTenantReconciliation: true,
  canEditTenantSettings: true,
  canManageGlobalSettings: false,
  canViewTenantSettings: true,
}))

vi.mock('vue-router', () => ({
  RouterLink: {
    props: ['to'],
    template: '<a :data-to="typeof to === \'string\' ? to : JSON.stringify(to)"><slot /></a>',
  },
  useRoute: () => route,
  useRouter: () => ({
    push,
  }),
}))

vi.mock('../../../lib/api/facade', () => ({
  reconciliationFacade: {
    listSavedRuns,
    listGeneratedOutputs,
    getActiveRunResult,
    runSavedRunDiff,
  },
}))

vi.mock('../../../stores/permissions', () => ({
  usePermissionsStore: () => permissionState,
}))

import ReconciliationDiffPage from '../ReconciliationDiffPage.vue'
import { useRunSubmissionsStore } from '../../../stores/runSubmissions'

/** DAR-UI-156. The submission Execute started, through the Starting page it opened. */
function startedSubmission() {
  const to = push.mock.calls.at(-1)?.[0] as { name?: string; params?: Record<string, string> } | undefined
  return to?.name === 'reconciliation-run-starting' ? useRunSubmissionsStore().get(to.params!.pendingRunId!) : null
}
import { useReconciliationDraftStore } from '../../../stores/reconciliationDraft'

const savedRunResponse = {
  ok: true,
  messages: [],
  errors: [],
  pagination: {
    pageIndex: 0,
    pageSize: 50,
    totalCount: 1,
    pageCount: 1,
  },
  savedRuns: [
    {
      savedRunId: 'RS_ORDER_CSV',
      runName: 'CSV Order Compare',
      description: 'CSV order comparison',
      runType: 'ruleset',
      ruleSetId: 'RS_ORDER_CSV',
      compareScopeId: 'CS_ORDER_CSV',
      requiresSystemSelection: false,
      defaultFile1SystemEnumId: 'OMS',
      defaultFile2SystemEnumId: 'SHOPIFY',
      systemOptions: [
        { enumId: 'OMS', label: 'OMS', fileSide: 'FILE_1', fileTypeEnumId: 'DftCsv', fileTypeLabel: 'CSV' },
        {
          enumId: 'SHOPIFY',
          label: 'SHOPIFY',
          fileSide: 'FILE_2',
          fileTypeEnumId: 'DftCsv',
          fileTypeLabel: 'CSV',
        },
      ],
    },
  ],
}

const singleSidedSavedRunResponse = {
  ok: true,
  messages: [],
  errors: [],
  pagination: { pageIndex: 0, pageSize: 50, totalCount: 1, pageCount: 1 },
  savedRuns: [
    {
      savedRunId: 'NS_ORDERS_NO_FULFILLMENT_RS',
      runName: 'Orders that never shipped',
      description: 'A line that could still ship, and no fulfilment against it',
      runType: 'ruleset',
      ruleSetId: 'NS_ORDERS_NO_FULFILLMENT_RS',
      compareScopeId: 'NS_ORDERS_NO_FULFILLMENT_SCOPE',
      scopeMode: 'EVALUATE',
      requiresSystemSelection: false,
      defaultFile1SystemEnumId: 'NETSUITE_SUITEQL',
      systemOptions: [
        {
          enumId: 'NETSUITE_SUITEQL',
          label: 'NetSuite',
          fileSide: 'FILE_1',
          sourceTypeEnumId: 'AUT_SRC_API',
          sourceConfigId: 'NS_ORDERS_NO_FULFILLMENT',
          fileTypeEnumId: 'DftJson',
          fileTypeLabel: 'JSON',
          idFieldExpression: 'internalId',
        },
      ],
    },
  ],
}

const apiSavedRunResponse = {
  ok: true,
  messages: [],
  errors: [],
  pagination: {
    pageIndex: 0,
    pageSize: 50,
    totalCount: 1,
    pageCount: 1,
  },
  savedRuns: [
    {
      savedRunId: 'RS_API_ORDER_SYNC',
      runName: 'API Order Sync',
      description: 'API order comparison',
      runType: 'ruleset',
      ruleSetId: 'RS_API_ORDER_SYNC',
      compareScopeId: 'CS_API_ORDER_SYNC',
      requiresSystemSelection: false,
      defaultFile1SystemEnumId: 'OMS',
      defaultFile2SystemEnumId: 'SHOPIFY',
      systemOptions: [
        {
          enumId: 'OMS',
          label: 'HotWax',
          fileSide: 'FILE_1',
          fileTypeEnumId: 'DftJson',
          fileTypeLabel: 'JSON',
          sourceTypeEnumId: 'AUT_SRC_API',
          systemMessageRemoteId: 'HOTWAX_ORDERS_API',
        },
        {
          enumId: 'SHOPIFY',
          label: 'Shopify',
          fileSide: 'FILE_2',
          fileTypeEnumId: 'DftJson',
          fileTypeLabel: 'JSON',
          sourceTypeEnumId: 'AUT_SRC_API',
          systemMessageRemoteId: 'SHOPIFY_REMOTE',
        },
      ],
    },
  ],
}

const mixedApiFileSavedRunResponse = {
  ok: true,
  messages: [],
  errors: [],
  pagination: {
    pageIndex: 0,
    pageSize: 50,
    totalCount: 1,
    pageCount: 1,
  },
  savedRuns: [
    {
      savedRunId: 'RS_MIXED_ORDER_SYNC',
      runName: 'Mixed Order Sync',
      description: 'API to file order comparison',
      runType: 'ruleset',
      ruleSetId: 'RS_MIXED_ORDER_SYNC',
      compareScopeId: 'CS_MIXED_ORDER_SYNC',
      requiresSystemSelection: false,
      defaultFile1SystemEnumId: 'OMS',
      defaultFile2SystemEnumId: 'SHOPIFY',
      systemOptions: [
        {
          enumId: 'OMS',
          label: 'HotWax',
          fileSide: 'FILE_1',
          fileTypeEnumId: 'DftJson',
          fileTypeLabel: 'JSON',
          sourceTypeEnumId: 'AUT_SRC_API',
          systemMessageRemoteId: 'HOTWAX_ORDERS_API',
        },
        {
          enumId: 'SHOPIFY',
          label: 'Shopify',
          fileSide: 'FILE_2',
          fileTypeEnumId: 'DftCsv',
          fileTypeLabel: 'CSV',
        },
      ],
    },
  ],
}

function expectedWindowPayloadDate(year: number, monthIndex: number, day: number): string {
  return new Date(year, monthIndex, day).toISOString()
}

function stubFileReader(): void {
  class MockFileReader {
    result: string | ArrayBuffer | null = null
    onload: null | (() => void) = null
    onerror: null | (() => void) = null

    readAsText(file: File): void {
      this.result = file.name === 'oms-orders.csv' ? 'order_id\n1001\n1002\n' : 'order_id\n1002\n1003\n'
      this.onload?.()
    }
  }

  vi.stubGlobal('FileReader', MockFileReader as unknown as typeof FileReader)
}

async function chooseWorkflowOption(
  wrapper: ReturnType<typeof mount>,
  testId: string,
  value: string,
): Promise<void> {
  await wrapper.get(`[data-testid="${testId}"]`).trigger('click')
  await wrapper.get(`[data-testid="workflow-select-option"][data-option-value="${value}"]`).trigger('click')
}

describe('ReconciliationDiffPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    installLocalStorageStub()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 4, 17, 12, 0, 0))
    window.localStorage.clear()
    route.query = {}
    push.mockClear()
    listSavedRuns.mockReset()
    listGeneratedOutputs.mockReset()
    getActiveRunResult.mockReset()
    getActiveRunResult.mockResolvedValue({ ok: true, messages: [], errors: [] })
    runSavedRunDiff.mockReset()
    permissionState.canEditTenantSettings = true
    listSavedRuns.mockResolvedValue(savedRunResponse)
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: {
        pageIndex: 0,
        pageSize: 1,
        totalCount: 0,
        pageCount: 1,
      },
      generatedOutputs: [],
    })
  })

  // Unmount every page after its test: a page left mounted keeps polling for its submitted run on real timers
  // and answers the next test's getActiveRunResult mock (DAR-UI-110).
  enableAutoUnmount(afterEach)

  afterEach(() => {
    // DAR-UI-156: the look for a submitted run now lives in the store and outlives the page; end it here too.
    useRunSubmissionsStore().reset()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    setDefaultDisplayTimeZone(undefined)
  })

  it('loads saved runs and keeps the summary hidden before selection', async () => {
    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    expect(listSavedRuns).toHaveBeenCalledWith(
      {
        pageIndex: 0,
        pageSize: 50,
        query: '',
      },
      expect.any(AbortSignal),
    )
    expect(wrapper.find('.workflow-page').exists()).toBe(true)
    expect(wrapper.find('.wizard-progress-track').exists()).toBe(true)
    expect(wrapper.find('.workflow-shell--center-stage').exists()).toBe(true)
    expect(wrapper.find('.reconciliation-diff-layout').exists()).toBe(true)
    expect(wrapper.find('.reconciliation-diff-main').exists()).toBe(true)
    expect(wrapper.find('.workflow-step-shell').exists()).toBe(true)
    expect(wrapper.text()).toContain('Select a Run')
    expect(wrapper.text()).toContain('Next')
    expect(wrapper.find('[data-testid="saved-run-select"]').exists()).toBe(true)
    await wrapper.get('[data-testid="saved-run-select"]').trigger('click')
    expect(wrapper.get('[data-testid="workflow-select-option"][data-option-value="RS_ORDER_CSV"]').text()).toBe(
      'CSV Order Compare',
    )
    expect(wrapper.find('[data-testid="file1-input"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="file2-input"]').exists()).toBe(false)
    expect(wrapper.find('.reconciliation-run-history-board').exists()).toBe(false)
  })

  // A single-sided run has one source. The wizard asked for a System 2 file anyway and left Execute
  // disabled, so the run could never be started from the UI (DAR-BE-049).
  it('never asks for a second file on a single-sided run', async () => {
    listSavedRuns.mockResolvedValue(singleSidedSavedRunResponse)
    runSavedRunDiff.mockResolvedValue({
      ok: true,
      messages: ['Generated orders-that-never-shipped-20260929.json.'],
      errors: [],
      runResult: {
        savedRunId: 'NS_ORDERS_NO_FULFILLMENT_RS',
        runName: 'Orders that never shipped',
        runType: 'ruleset',
        ruleSetId: 'NS_ORDERS_NO_FULFILLMENT_RS',
      },
    })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    await wrapper.get('[data-testid="saved-run-select"]').trigger('click')
    await wrapper.get('[data-testid="workflow-select-option"][data-option-value="NS_ORDERS_NO_FULFILLMENT_RS"]').trigger('click')
    await flushPromises()

    // Walk to the LAST card rather than stopping at the first one. Asserting "no file2 input" while
    // still on the window card passes whether or not the step exists, which is how a test like this
    // goes permanently green against a broken wizard.
    const seen: string[] = []
    for (let click = 0; click < 6; click += 1) {
      seen.push(wrapper.text())
      expect(wrapper.find('[data-testid="file2-input"]').exists()).toBe(false)
      if (wrapper.get('[data-testid="reconciliation-step-primary"]').text() !== 'Next') break
      await wrapper.get('[data-testid="reconciliation-step-primary"]').trigger('click')
      await flushPromises()
    }

    // The final card offers the run action, not another upload.
    expect(wrapper.get('[data-testid="reconciliation-step-primary"]').text()).toBe('Execute')
    expect(wrapper.find('[data-testid="file2-input"]').exists()).toBe(false)
    expect(seen.join(' ')).not.toContain('System 2')
    // The window card is still in the sequence - it asks about dates, not about sides.
    expect(seen.join(' ')).toContain('time period')

    // Pick a window, the way an operator must.
    await wrapper.get('[data-testid="api-window-preset-previous-day"]').trigger('click')
    await flushPromises()

    // PRESS Execute. Reaching an enabled Execute is not the same as running: runDiff carried its own
    // "upload the System 2 file" precondition AND a "choose two different systems" one, so the
    // wizard looked fixed and still refused. Only clicking through reaches those guards.
    await wrapper.get('[data-testid="reconciliation-step-primary"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).not.toContain('before running the diff')
    expect(runSavedRunDiff).toHaveBeenCalled()
    const submitted = runSavedRunDiff.mock.calls.at(-1)?.[0] ?? {}
    expect(submitted).not.toHaveProperty('file2Name')
    expect(submitted).not.toHaveProperty('file2Text')
    // run#SavedRunDiff requires the two system ids together or not at all; a single-sided run
    // overrides nothing, so it must send neither.
    expect(submitted).not.toHaveProperty('file1SystemEnumId')
    expect(submitted).not.toHaveProperty('file2SystemEnumId')
  })

  it('still asks for both files on a two-sided run', async () => {
    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    await wrapper.get('[data-testid="saved-run-select"]').trigger('click')
    await wrapper.get('[data-testid="workflow-select-option"][data-option-value="RS_ORDER_CSV"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="reconciliation-step-primary"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="file1-input"]').exists()).toBe(true)
  })

  it('shows the API error when saved-run lookup fails', async () => {
    listSavedRuns.mockRejectedValue(new ApiCallError('The saved runs went out for snacks and never came back.', 503))

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    expect(wrapper.text()).toContain('The saved runs went out for snacks and never came back.')
    expect(wrapper.find('.reconciliation-diff-layout').exists()).toBe(false)
    expect(wrapper.find('[data-testid="saved-run-select"]').exists()).toBe(false)
  })

  it('offers a create-run CTA in the empty state when there are no saved runs', async () => {
    listSavedRuns.mockResolvedValue({ ...savedRunResponse, savedRuns: [] })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    expect(wrapper.find('.empty-state').exists()).toBe(true)
    expect(wrapper.text()).toContain('No runs available')
    const cta = wrapper.findAll('.empty-state__action').find((link) => link.text().includes('Create a run'))
    expect(cta).toBeTruthy()
    expect(cta!.attributes('data-to')).toContain('reconciliation-create')
    expect(wrapper.find('.reconciliation-diff-layout').exists()).toBe(false)
  })

  it('keeps the create-run CTA on the page, disabled, when the user cannot edit tenant settings (DAR-UI-173)', async () => {
    permissionState.canEditTenantSettings = false
    listSavedRuns.mockResolvedValue({ ...savedRunResponse, savedRuns: [] })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    expect(wrapper.find('.empty-state').exists()).toBe(true)
    expect(wrapper.text()).toContain('No runs available')
    const action = wrapper.get('.empty-state__action')
    expect(action.text()).toBe('Create a run')
    expect(action.attributes('aria-disabled')).toBe('true')
    expect(action.attributes('href')).toBeUndefined()
    expect(action.attributes('data-needs')).toBe('edit')
  })

  it('loads the latest saved result card with a static-result link and a separate history link', async () => {
    route.query = {
      savedRunId: 'RS_ORDER_CSV',
      runName: 'CSV Order Compare',
      file1SystemLabel: 'OMS',
      file2SystemLabel: 'SHOPIFY',
    }
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: {
        pageIndex: 0,
        pageSize: 1,
        totalCount: 2,
        pageCount: 2,
      },
      generatedOutputs: [
        {
          fileName: 'CSV-Order-Compare-diff-20260330-150000.json',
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
          totalDifferences: 4,
          onlyInFile1Count: 1,
          onlyInFile2Count: 3,
          createdDate: '2026-03-30T15:00:00.000Z',
        },
      ],
    })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    expect(listGeneratedOutputs).toHaveBeenCalledWith(
      {
        savedRunId: 'RS_ORDER_CSV',
        pageIndex: 0,
        pageSize: 1,
        query: '',
      },
      expect.any(AbortSignal),
    )
    expect(wrapper.text()).toContain('Upload the OMS CSV file')
    expect(wrapper.find('.reconciliation-run-history-board').exists()).toBe(true)
    expect(wrapper.get('[data-testid="latest-run-result"]').text()).toContain('Mar')
    expect(wrapper.get('[data-testid="latest-run-result"]').text()).toContain('Total differences')
    expect(JSON.parse(wrapper.get('[data-testid="latest-run-result"]').attributes('data-to') ?? '{}')).toEqual({
      name: 'reconciliation-run-result',
      params: {
        savedRunId: 'RS_ORDER_CSV',
        outputFileName: 'CSV-Order-Compare-diff-20260330-150000.json',
      },
      query: {
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
      },
    })
    const history = wrapper.get('[data-testid="view-all-run-results"]')
    expect(history.attributes('aria-label')).toBe('View previous runs')
    expect(history.text()).toBe('')
    expect(wrapper.text()).not.toContain('View all previous runs')
    expect(history.element.closest('.reconciliation-run-actions')).not.toBeNull()
    expect(JSON.parse(history.attributes('data-to') ?? '{}')).toEqual({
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
  })

  function mockLatestOutput(overrides: Record<string, unknown>) {
    route.query = { savedRunId: 'RS_ORDER_CSV', runName: 'CSV Order Compare', file1SystemLabel: 'OMS', file2SystemLabel: 'SHOPIFY' }
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 1, totalCount: 1, pageCount: 1 },
      generatedOutputs: [{
        fileName: 'CSV-Order-Compare-diff-20260330-150000.json',
        sourceFormat: 'json',
        availableFormats: ['json'],
        savedRunId: 'RS_ORDER_CSV',
        file1Label: 'OMS',
        file2Label: 'SHOPIFY',
        totalDifferences: 4,
        onlyInFile1Count: 1,
        onlyInFile2Count: 3,
        createdDate: '2026-03-30T15:00:00.000Z',
        ...overrides,
      }],
    })
  }

  it('badges a latest result whose run failed after writing it, rather than showing a clean card (D2)', async () => {
    mockLatestOutput({ statusEnumId: 'AUT_STAT_FAILED', reconciliationRunResultId: 'RUN_RULE_FAILED' })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    const card = wrapper.get('[data-testid="latest-run-result"]')
    expect(card.get('.status-badge').text()).toBe('Failed')
    expect(JSON.parse(card.attributes('data-to') ?? '{}')).toMatchObject({ params: { runResultId: 'RUN_RULE_FAILED' } })
  })

  it('shows one Findings figure on a single-sided latest result, not two zero Missing counts', async () => {
    mockLatestOutput({ totalDifferences: 7, onlyInFile1Count: undefined, onlyInFile2Count: undefined })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    const card = wrapper.get('[data-testid="latest-run-result"]')
    expect(card.text()).toContain('Findings')
    expect(card.text()).toContain('7')
    expect(card.text()).not.toContain('Missing from')
    expect(card.find('.status-badge').exists()).toBe(false)
  })

  it('opens run settings for the selected run from the action bar', async () => {
    route.query = { savedRunId: 'RS_ORDER_CSV' }

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    const settings = wrapper.get('[data-testid="run-workflow-open-settings"]')
    expect(settings.attributes('aria-label')).toBe('Run settings')
    expect(settings.attributes('disabled')).toBeUndefined()
    expect(settings.attributes('data-needs')).toBe('edit')
    expect(settings.element.closest('.reconciliation-run-actions')).not.toBeNull()

    await settings.trigger('click')
    await flushPromises()

    const draftStore = useReconciliationDraftStore()
    // The fixture's system options carry no primary-id expression, so no ruleset draft can be
    // built and the editor route falls back to the run's own settings page.
    expect(draftStore.ruleSetDraftState).toBeNull()
    expect(draftStore.workflowOrigin?.label).toBe('Run')
    expect(push).toHaveBeenCalledWith({
      name: 'settings-runs-edit',
      params: { reconciliationMappingId: 'RS_ORDER_CSV' },
    })
  })

  it('shows run settings disabled when the user cannot edit tenant settings (DAR-UI-173)', async () => {
    permissionState.canEditTenantSettings = false
    route.query = { savedRunId: 'RS_ORDER_CSV' }

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    const settings = wrapper.get('[data-testid="run-workflow-open-settings"]')
    expect(settings.attributes('disabled')).toBeDefined()
    expect(settings.attributes('data-needs')).toBe('edit')
    expect(settings.attributes('aria-label')).toBe('Run settings')

    await settings.trigger('click')
    await flushPromises()
    expect(push).not.toHaveBeenCalledWith(expect.objectContaining({ name: 'settings-runs-edit' }))
  })

  it('pins the run action bar to the mascot midline and centres it on the page', () => {
    const source = readFileSync('src/pages/reconciliation/ReconciliationDiffPage.vue', 'utf8')

    expect(source).toMatch(
      /\.reconciliation-run-actions\s*\{[^}]*position: fixed;[^}]*bottom: var\(--floating-actions-bottom-offset\);[^}]*height: var\(--floating-mascot-size\);[^}]*align-items: center;[^}]*justify-content: center;/s,
    )
  })

  it('uses the two-step upload workflow and navigates to the static result page after a successful run', async () => {
    stubFileReader()
    route.query = {
      savedRunId: 'RS_ORDER_CSV',
      runName: 'CSV Order Compare',
      file1SystemLabel: 'OMS',
      file2SystemLabel: 'SHOPIFY',
    }
    runSavedRunDiff.mockResolvedValue({
      ok: true,
      messages: ['Generated CSV-Order-Compare-diff-20260331-063304.json.'],
      errors: [],
      runResult: {
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        runType: 'ruleset',
        ruleSetId: 'RS_ORDER_CSV',
        compareScopeId: 'CS_ORDER_CSV',
        file1SystemEnumId: 'OMS',
        file2SystemEnumId: 'SHOPIFY',
        validationErrors: [],
        processingWarnings: [],
        generatedOutput: {
          fileName: 'CSV-Order-Compare-diff-20260331-063304.json',
          savedRunId: 'RS_ORDER_CSV',
          savedRunType: 'ruleset',
          totalDifferences: 2,
          onlyInFile1Count: 1,
          onlyInFile2Count: 1,
        },
      },
    })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Upload the OMS CSV file')
    expect(wrapper.find('[data-testid="saved-run-select"]').exists()).toBe(false)

    const file1Input = wrapper.get('[data-testid="file1-input"]')
    Object.defineProperty(file1Input.element, 'files', {
      value: [new File(['order_id\n1001\n1002\n'], 'oms-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file1Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    expect(wrapper.text()).toContain('Upload the SHOPIFY CSV file')
    expect(wrapper.text()).toContain('Choose the SHOPIFY CSV file to upload...')

    const file2Input = wrapper.get('[data-testid="file2-input"]')
    Object.defineProperty(file2Input.element, 'files', {
      value: [new File(['order_id\n1002\n1003\n'], 'shopify-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file2Input.trigger('change')
    expect(wrapper.get('[data-testid="reconciliation-step-primary"]').text()).toBe('Execute')

    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    expect(runSavedRunDiff).toHaveBeenCalledWith(
      {
        savedRunId: 'RS_ORDER_CSV',
        file1Name: 'oms-orders.csv',
        file1Text: 'order_id\n1001\n1002\n',
        file2Name: 'shopify-orders.csv',
        file2Text: 'order_id\n1002\n1003\n',
        file1SystemEnumId: 'OMS',
        file2SystemEnumId: 'SHOPIFY',
        hasHeader: true,
      },
      undefined,
    )
    // DAR-UI-156: the Starting page opened on Execute; the run that finished first leads it to the saved result.
    expect(push).toHaveBeenCalledTimes(1)
    expect(push.mock.calls[0]?.[0]).toMatchObject({ name: 'reconciliation-run-starting', params: { savedRunId: 'RS_ORDER_CSV' } })
    expect(startedSubmission()?.state).toEqual({
      phase: 'done',
      route: {
        name: 'reconciliation-run-result',
        params: {
          savedRunId: 'RS_ORDER_CSV',
          outputFileName: 'CSV-Order-Compare-diff-20260331-063304.json',
        },
        query: {
          runName: 'CSV Order Compare',
          file1SystemLabel: 'OMS',
          file2SystemLabel: 'SHOPIFY',
        },
      },
    })
  })

  // DAR-UI-156: the come-back-later words moved to the Starting page, which opens on Execute.
  it('opens the Starting page on Execute and records the run as pending while execution is in progress', async () => {
    stubFileReader()
    route.query = {
      savedRunId: 'RS_ORDER_CSV',
      runName: 'CSV Order Compare',
      file1SystemLabel: 'OMS',
      file2SystemLabel: 'SHOPIFY',
    }

    let resolveRun: (value: unknown) => void = () => {}
    runSavedRunDiff.mockReturnValue(new Promise((resolve) => {
      resolveRun = resolve
    }))

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    const file1Input = wrapper.get('[data-testid="file1-input"]')
    Object.defineProperty(file1Input.element, 'files', {
      value: [new File(['order_id\n1001\n1002\n'], 'oms-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file1Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    const file2Input = wrapper.get('[data-testid="file2-input"]')
    Object.defineProperty(file2Input.element, 'files', {
      value: [new File(['order_id\n1002\n1003\n'], 'shopify-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file2Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    expect(push.mock.calls[0]?.[0]).toEqual({
      name: 'reconciliation-run-starting',
      params: { savedRunId: 'RS_ORDER_CSV', pendingRunId: expect.any(String) },
      query: { runName: 'CSV Order Compare', file1SystemLabel: 'OMS', file2SystemLabel: 'SHOPIFY' },
    })
    expect(startedSubmission()?.state).toEqual({ phase: 'starting' })
    expect(startedSubmission()?.input.backRoute).toMatchObject({ name: 'reconciliation-diff', query: { savedRunId: 'RS_ORDER_CSV' } })
    expect(JSON.parse(window.localStorage.getItem('darpan.pendingReconciliationRuns') ?? '[]')).toEqual([
      expect.objectContaining({
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        file1SystemLabel: 'OMS',
        file2SystemLabel: 'SHOPIFY',
        submittedAt: new Date(2026, 4, 17, 12, 0, 0).toISOString(),
      }),
    ])

    resolveRun({
      ok: true,
      messages: ['Generated CSV-Order-Compare-diff-20260331-063304.json.'],
      errors: [],
      runResult: {
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        runType: 'ruleset',
        ruleSetId: 'RS_ORDER_CSV',
        compareScopeId: 'CS_ORDER_CSV',
        file1SystemEnumId: 'OMS',
        file2SystemEnumId: 'SHOPIFY',
        validationErrors: [],
        processingWarnings: [],
        generatedOutput: {
          fileName: 'CSV-Order-Compare-diff-20260331-063304.json',
          savedRunId: 'RS_ORDER_CSV',
          savedRunType: 'ruleset',
          totalDifferences: 2,
          onlyInFile1Count: 1,
          onlyInFile2Count: 1,
        },
      },
    })
    await flushPromises()

    expect(window.localStorage.getItem('darpan.pendingReconciliationRuns')).toBeNull()
  })

  it('redirects to the live run view as soon as the submitted run registers', async () => {
    // setTimeout must be faked too so the registration poll can be advanced without real waiting.
    // Reconfiguring requires tearing the beforeEach Date-only fakes down first.
    vi.useRealTimers()
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(2026, 4, 17, 12, 0, 0))
    stubFileReader()
    route.query = {
      savedRunId: 'RS_ORDER_CSV',
      runName: 'CSV Order Compare',
      file1SystemLabel: 'OMS',
      file2SystemLabel: 'SHOPIFY',
    }

    // A run long enough to still be executing: the request never settles during this test.
    runSavedRunDiff.mockReturnValue(new Promise(() => {}))
    // DAR-BE-146: the first look comes at once and misses (the row is not committed yet); the next,
    // a quarter second later, finds it.
    getActiveRunResult
      .mockResolvedValueOnce({ ok: true, messages: [], errors: [] })
      .mockResolvedValue({ ok: true, messages: [], errors: [], reconciliationRunResultId: 'RR_SUBMITTED' })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    const file1Input = wrapper.get('[data-testid="file1-input"]')
    Object.defineProperty(file1Input.element, 'files', {
      value: [new File(['order_id\n1001\n1002\n'], 'oms-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file1Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    const file2Input = wrapper.get('[data-testid="file2-input"]')
    Object.defineProperty(file2Input.element, 'files', {
      value: [new File(['order_id\n1002\n1003\n'], 'shopify-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file2Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    // DAR-UI-156: the Starting page is already open; the run is found a look later.
    expect(push).toHaveBeenCalledTimes(1)
    expect(startedSubmission()?.state).toEqual({ phase: 'starting' })
    expect(getActiveRunResult).toHaveBeenCalledTimes(1)
    expect(getActiveRunResult).toHaveBeenCalledWith({ savedRunId: 'RS_ORDER_CSV' }, expect.any(AbortSignal))
    const listCallsBeforeLookup = listGeneratedOutputs.mock.calls.length

    await vi.advanceTimersByTimeAsync(250)
    await flushPromises()

    // The lookup never pages the generated-outputs list, which reads result documents.
    expect(listGeneratedOutputs).toHaveBeenCalledTimes(listCallsBeforeLookup)

    expect(startedSubmission()?.state).toEqual({ phase: 'live', runResultId: 'RR_SUBMITTED' })
    // The marker stays until the run itself ends — the live view is now what reports progress.
    expect(JSON.parse(window.localStorage.getItem('darpan.pendingReconciliationRuns') ?? '[]')).toHaveLength(1)
  })

  it('submits once when Execute is pressed again while the uploads are still being read', async () => {
    // A large CSV takes a while to read; until the request goes out the store is not "running" yet.
    let finishReads: Array<() => void> = []
    class SlowFileReader {
      result: string | ArrayBuffer | null = null
      onload: null | (() => void) = null
      onerror: null | (() => void) = null
      readAsText(file: File): void {
        finishReads.push(() => {
          this.result = file.name === 'oms-orders.csv' ? 'order_id\n1001\n' : 'order_id\n1002\n'
          this.onload?.()
        })
      }
    }
    vi.stubGlobal('FileReader', SlowFileReader as unknown as typeof FileReader)
    route.query = {
      savedRunId: 'RS_ORDER_CSV',
      runName: 'CSV Order Compare',
      file1SystemLabel: 'OMS',
      file2SystemLabel: 'SHOPIFY',
    }
    runSavedRunDiff.mockReturnValue(new Promise(() => {}))

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()
    for (const [testId, name] of [['file1-input', 'oms-orders.csv'], ['file2-input', 'shopify-orders.csv']] as const) {
      const input = wrapper.get(`[data-testid="${testId}"]`)
      Object.defineProperty(input.element, 'files', {
        value: [new File(['order_id\n'], name, { type: 'text/csv' })],
        configurable: true,
      })
      await input.trigger('change')
      await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
      await flushPromises()
    }

    // Execute again before the reads finish, by Enter and by the button.
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await wrapper.get('[data-testid="reconciliation-step-primary"]').trigger('click')
    expect(wrapper.get('[data-testid="reconciliation-step-primary"]').attributes('disabled')).toBeDefined()

    const reads = finishReads
    finishReads = []
    reads.forEach((finish) => finish())
    await flushPromises()

    expect(reads).toHaveLength(2)
    expect(runSavedRunDiff).toHaveBeenCalledTimes(1)
    expect(getActiveRunResult).toHaveBeenCalledTimes(1)
  })

  it('keeps the pending run marker when the submitted request is interrupted after starting', async () => {
    stubFileReader()
    route.query = {
      savedRunId: 'RS_ORDER_CSV',
      runName: 'CSV Order Compare',
      file1SystemLabel: 'OMS',
      file2SystemLabel: 'SHOPIFY',
    }
    runSavedRunDiff.mockRejectedValue(
      new ApiCallError('Darpan stepped out for chai. Try again in a moment.', 503, {
        failures: [{ url: 'http://localhost:8080/rpc/json', error: new TypeError('Failed to fetch') }],
      }),
    )

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    const file1Input = wrapper.get('[data-testid="file1-input"]')
    Object.defineProperty(file1Input.element, 'files', {
      value: [new File(['order_id\n1001\n1002\n'], 'oms-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file1Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    const file2Input = wrapper.get('[data-testid="file2-input"]')
    Object.defineProperty(file2Input.element, 'files', {
      value: [new File(['order_id\n1002\n1003\n'], 'shopify-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file2Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    // DAR-UI-156: the run may be going, so the Starting page keeps looking for it rather than offering a Retry.
    expect(startedSubmission()?.state).toEqual({ phase: 'starting' })
    expect(JSON.parse(window.localStorage.getItem('darpan.pendingReconciliationRuns') ?? '[]')).toEqual([
      expect.objectContaining({
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        submittedAt: new Date(2026, 4, 17, 12, 0, 0).toISOString(),
      }),
    ])
  })

  it('surfaces a synchronous run failure and clears the pending marker instead of ghosting', async () => {
    // Ghost-card bug (2026-07-31): a JSON-RPC error envelope resolves (not throws) with errors and
    // no generatedOutput. The old code returned silently when a pendingRun existed, leaving a
    // localStorage marker that rendered as "Running" forever while showing no error at all.
    stubFileReader()
    route.query = {
      savedRunId: 'RS_ORDER_CSV',
      runName: 'CSV Order Compare',
      file1SystemLabel: 'OMS',
      file2SystemLabel: 'SHOPIFY',
    }
    runSavedRunDiff.mockResolvedValue({
      ok: false,
      messages: [],
      errors: ['HotWax: OMS REST request failed: Read timed out'],
      runResult: null,
    })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    const file1Input = wrapper.get('[data-testid="file1-input"]')
    Object.defineProperty(file1Input.element, 'files', {
      value: [new File(['order_id\n1001\n1002\n'], 'oms-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file1Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    const file2Input = wrapper.get('[data-testid="file2-input"]')
    Object.defineProperty(file2Input.element, 'files', {
      value: [new File(['order_id\n1002\n1003\n'], 'shopify-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file2Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    expect(startedSubmission()?.state).toEqual({ phase: 'failed', error: 'HotWax: OMS REST request failed: Read timed out', details: [], retryable: true })
    expect(window.localStorage.getItem('darpan.pendingReconciliationRuns')).toBeNull()
  })

  async function executeHeaderOnlyUploads(reply: unknown) {
    stubFileReader()
    route.query = {
      savedRunId: 'RS_ORDER_CSV',
      runName: 'CSV Order Compare',
      file1SystemLabel: 'OMS',
      file2SystemLabel: 'SHOPIFY',
    }
    runSavedRunDiff.mockResolvedValue(reply)

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()
    for (const [testId, name] of [['file1-input', 'oms-orders.csv'], ['file2-input', 'shopify-orders.csv']]) {
      const input = wrapper.get(`[data-testid="${testId}"]`)
      Object.defineProperty(input.element, 'files', {
        value: [new File(['order_id\n'], name as string, { type: 'text/csv' })],
        configurable: true,
      })
      await input.trigger('change')
      await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
      await flushPromises()
    }
    return wrapper
  }

  // DRP-153: a run that closed NO_DATA (OC19; uploads since DAR-BE-400b) writes no result file but names its run. It
  // finished: open its page, which tells its own status, never "Did not start." with a Retry.
  it('opens the run page when the run closed with no data and wrote no result file', async () => {
    await executeHeaderOnlyUploads({
      ok: true,
      messages: [],
      errors: [],
      runResult: {
        savedRunId: 'RS_ORDER_CSV',
        runName: 'CSV Order Compare',
        reconciliationRunResultId: 'RR_NO_DATA_1',
        file1Name: 'oms-orders.csv',
        file2Name: 'shopify-orders.csv',
        validationErrors: [],
        processingWarnings: [],
      },
    })

    expect(runSavedRunDiff).toHaveBeenCalledTimes(1)
    expect(startedSubmission()?.state).toEqual({
      phase: 'done',
      route: {
        name: 'reconciliation-run-live',
        params: { savedRunId: 'RS_ORDER_CSV', runResultId: 'RR_NO_DATA_1' },
        state: { runName: 'CSV Order Compare', file1SystemLabel: 'OMS', file2SystemLabel: 'SHOPIFY' },
      },
    })
    expect(window.localStorage.getItem('darpan.pendingReconciliationRuns')).toBeNull()
  })

  it('still fails a reply that names neither a result file nor a run', async () => {
    await executeHeaderOnlyUploads({
      ok: true,
      messages: [],
      errors: [],
      runResult: { savedRunId: 'RS_ORDER_CSV', validationErrors: [], processingWarnings: [] },
    })

    expect(startedSubmission()?.state).toEqual({ phase: 'failed', error: 'Diff did not return a saved result.', details: [], retryable: true })
  })

  it('keeps a refusal that names a run as a refusal', async () => {
    await executeHeaderOnlyUploads({
      ok: false,
      messages: [],
      errors: ['The rule set has no compare scope.'],
      runResult: { savedRunId: 'RS_ORDER_CSV', reconciliationRunResultId: 'RR_REFUSED_1', validationErrors: [], processingWarnings: [] },
    })

    expect(startedSubmission()?.state).toEqual({ phase: 'failed', error: 'The rule set has no compare scope.', details: [], retryable: true })
  })

  it('asks for one API time period instead of file uploads when both saved-run sources are API-backed', async () => {
    route.query = {
      savedRunId: 'RS_API_ORDER_SYNC',
      runName: 'API Order Sync',
      file1SystemLabel: 'HotWax',
      file2SystemLabel: 'SHOPIFY',
    }
    listSavedRuns.mockResolvedValue(apiSavedRunResponse)
    runSavedRunDiff.mockResolvedValue({
      ok: true,
      messages: ['Generated API-Order-Sync-result.json.'],
      errors: [],
      runResult: {
        savedRunId: 'RS_API_ORDER_SYNC',
        runName: 'API Order Sync',
        runType: 'ruleset',
        ruleSetId: 'RS_API_ORDER_SYNC',
        compareScopeId: 'CS_API_ORDER_SYNC',
        file1SystemEnumId: 'OMS',
        file2SystemEnumId: 'SHOPIFY',
        validationErrors: [],
        processingWarnings: [],
        generatedOutput: {
          fileName: 'API-Order-Sync-result.json',
          savedRunId: 'RS_API_ORDER_SYNC',
          savedRunType: 'ruleset',
          totalDifferences: 0,
          onlyInFile1Count: 0,
          onlyInFile2Count: 0,
        },
      },
    })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Which time period should we use?')
    expect(wrapper.find('[data-testid="api-window-range-field"]').exists()).toBe(false)
    expect(wrapper.findAll('.workflow-shortcut-choice-card')).toHaveLength(4)
    expect(wrapper.get('[data-testid="api-window-preset-previous-day"]').text()).toContain('Previous Day, May 16, 2026')
    expect(wrapper.get('[data-testid="api-window-preset-previous-week"]').text()).toContain(
      'Previous Week, May 10, 2026 to May 16, 2026',
    )
    expect(wrapper.get('[data-testid="api-window-preset-month-to-date"]').text()).toContain(
      'Month to Date, May 1, 2026 to May 16, 2026',
    )
    expect(wrapper.get('[data-testid="api-window-preset-custom"]').text()).toContain(
      'Custom Dates, select start and end dates',
    )
    expect(wrapper.find('.workflow-shortcut-choice-card__description').exists()).toBe(false)
    expect(wrapper.find('[data-testid="file1-input"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="file2-input"]').exists()).toBe(false)
    await wrapper.get('[data-testid="api-window-preset-previous-week"]').trigger('click')
    expect(wrapper.get('[data-testid="api-window-preset-previous-week"]').classes()).toContain(
      'workflow-shortcut-choice-card--active',
    )
    await wrapper.get('[data-testid="reconciliation-step-primary"]').trigger('click')
    await flushPromises()

    const payload = runSavedRunDiff.mock.calls[0]?.[0]
    expect(payload).toEqual({
      savedRunId: 'RS_API_ORDER_SYNC',
      file1SystemEnumId: 'OMS',
      file2SystemEnumId: 'SHOPIFY',
      windowStartDate: expectedWindowPayloadDate(2026, 4, 10),
      windowEndDate: expectedWindowPayloadDate(2026, 4, 17),
      windowStartLocalDate: '2026-05-10',
      windowEndLocalDate: '2026-05-17',
      hasHeader: true,
    })
  })

  // DRP-154: a database side reads a date window like an API side; it asked for an upload and then failed at Preparing
  // with "windowStartDate and windowEndDate are required".
  it('asks for a time period, not an upload, when a saved-run side reads a database', async () => {
    route.query = { savedRunId: 'RS_API_ORDER_SYNC', runName: 'API Order Sync', file1SystemLabel: 'Database', file2SystemLabel: 'SHOPIFY' }
    const dbRun = {
      ...apiSavedRunResponse.savedRuns[0]!,
      defaultFile1SystemEnumId: 'DATABASE',
      systemOptions: [
        { enumId: 'DATABASE', label: 'Database', fileSide: 'FILE_1', fileTypeEnumId: 'DftJson', fileTypeLabel: 'JSON', sourceTypeEnumId: 'AUT_SRC_DB', sourceConfigId: 'DSQ_ORDERS', sourceConfigType: 'DATABASE_QUERY' },
        apiSavedRunResponse.savedRuns[0]!.systemOptions[1]!,
      ],
    }
    listSavedRuns.mockResolvedValue({ ...apiSavedRunResponse, savedRuns: [dbRun] })
    runSavedRunDiff.mockResolvedValue({ ok: true, messages: [], errors: [], runResult: { savedRunId: 'RS_API_ORDER_SYNC', validationErrors: [], processingWarnings: [] } })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Which time period should we use?')
    expect(wrapper.find('[data-testid="file1-input"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="file2-input"]').exists()).toBe(false)
    await wrapper.get('[data-testid="api-window-preset-previous-week"]').trigger('click')
    await wrapper.get('[data-testid="reconciliation-step-primary"]').trigger('click')
    await flushPromises()

    const payload = runSavedRunDiff.mock.calls[0]?.[0]
    expect(payload).toMatchObject({
      savedRunId: 'RS_API_ORDER_SYNC',
      file1SystemEnumId: 'DATABASE',
      windowStartLocalDate: '2026-05-10',
      windowEndLocalDate: '2026-05-17',
    })
    expect(payload).not.toHaveProperty('file1Text')
  })

  it('anchors the API window payload at display-timezone midnight when a preferred timezone is set', async () => {
    setDefaultDisplayTimeZone('America/Los_Angeles')
    route.query = {
      savedRunId: 'RS_API_ORDER_SYNC',
      runName: 'API Order Sync',
      file1SystemLabel: 'HotWax',
      file2SystemLabel: 'SHOPIFY',
    }
    listSavedRuns.mockResolvedValue(apiSavedRunResponse)
    runSavedRunDiff.mockResolvedValue({
      ok: true,
      messages: ['Generated API-Order-Sync-result.json.'],
      errors: [],
      runResult: {
        savedRunId: 'RS_API_ORDER_SYNC',
        runName: 'API Order Sync',
        runType: 'ruleset',
        ruleSetId: 'RS_API_ORDER_SYNC',
        compareScopeId: 'CS_API_ORDER_SYNC',
        file1SystemEnumId: 'OMS',
        file2SystemEnumId: 'SHOPIFY',
        validationErrors: [],
        processingWarnings: [],
        generatedOutput: {
          fileName: 'API-Order-Sync-result.json',
          savedRunId: 'RS_API_ORDER_SYNC',
          savedRunType: 'ruleset',
          totalDifferences: 0,
          onlyInFile1Count: 0,
          onlyInFile2Count: 0,
        },
      },
    })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    await wrapper.get('[data-testid="api-window-preset-previous-day"]').trigger('click')
    await wrapper.get('[data-testid="reconciliation-step-primary"]').trigger('click')
    await flushPromises()

    const submittedPayload = runSavedRunDiff.mock.calls[0]?.[0]
    const startInstant = new Date(submittedPayload.windowStartDate)
    // Midnight America/Los_Angeles == 07:00Z (PDT) or 08:00Z (PST) — never runner-local midnight drift.
    expect(startInstant.toISOString()).toMatch(/T0[78]:00:00\.000Z$/)
    // The local-date fields carry the picked calendar day in the display timezone.
    expect(submittedPayload.windowStartLocalDate).toBe(
      formatDateInputValue(addDays(todayInDisplayTimeZone('America/Los_Angeles'), -1)),
    )
  })

  it('runs the month so far, the 1st through yesterday, for the API month-to-date preset', async () => {
    vi.setSystemTime(new Date(2026, 4, 2, 12, 0, 0))
    route.query = {
      savedRunId: 'RS_API_ORDER_SYNC',
      runName: 'API Order Sync',
      file1SystemLabel: 'HotWax',
      file2SystemLabel: 'SHOPIFY',
    }
    listSavedRuns.mockResolvedValue(apiSavedRunResponse)
    runSavedRunDiff.mockResolvedValue({
      ok: true,
      messages: ['Generated API-Order-Sync-result.json.'],
      errors: [],
      runResult: {
        savedRunId: 'RS_API_ORDER_SYNC',
        runName: 'API Order Sync',
        runType: 'ruleset',
        ruleSetId: 'RS_API_ORDER_SYNC',
        compareScopeId: 'CS_API_ORDER_SYNC',
        file1SystemEnumId: 'OMS',
        file2SystemEnumId: 'SHOPIFY',
        validationErrors: [],
        processingWarnings: [],
        generatedOutput: {
          fileName: 'API-Order-Sync-result.json',
          savedRunId: 'RS_API_ORDER_SYNC',
          savedRunType: 'ruleset',
          totalDifferences: 0,
          onlyInFile1Count: 0,
          onlyInFile2Count: 0,
        },
      },
    })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="api-window-preset-month-to-date"]').text()).toContain(
      'Month to Date, May 1, 2026',
    )
    await wrapper.get('[data-testid="api-window-preset-month-to-date"]').trigger('click')
    await wrapper.get('[data-testid="reconciliation-step-primary"]').trigger('click')
    await flushPromises()

    expect(runSavedRunDiff.mock.calls[0]?.[0]).toMatchObject({
      windowStartDate: expectedWindowPayloadDate(2026, 4, 1),
      windowEndDate: expectedWindowPayloadDate(2026, 4, 2),
      windowStartLocalDate: '2026-05-01',
      windowEndLocalDate: '2026-05-02',
    })
  })

  it('asks for an API time period and only uploads the file-backed side for mixed saved runs', async () => {
    stubFileReader()
    route.query = {
      savedRunId: 'RS_MIXED_ORDER_SYNC',
      runName: 'Mixed Order Sync',
      file1SystemLabel: 'HotWax',
      file2SystemLabel: 'SHOPIFY',
    }
    listSavedRuns.mockResolvedValue(mixedApiFileSavedRunResponse)
    runSavedRunDiff.mockResolvedValue({
      ok: true,
      messages: ['Generated Mixed-Order-Sync-result.json.'],
      errors: [],
      runResult: {
        savedRunId: 'RS_MIXED_ORDER_SYNC',
        runName: 'Mixed Order Sync',
        runType: 'ruleset',
        ruleSetId: 'RS_MIXED_ORDER_SYNC',
        compareScopeId: 'CS_MIXED_ORDER_SYNC',
        file1SystemEnumId: 'OMS',
        file2SystemEnumId: 'SHOPIFY',
        validationErrors: [],
        processingWarnings: [],
        generatedOutput: {
          fileName: 'Mixed-Order-Sync-result.json',
          savedRunId: 'RS_MIXED_ORDER_SYNC',
          savedRunType: 'ruleset',
          totalDifferences: 1,
          onlyInFile1Count: 1,
          onlyInFile2Count: 0,
        },
      },
    })

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Which time period should we use?')
    expect(wrapper.find('[data-testid="file1-input"]').exists()).toBe(false)
    await wrapper.get('[data-testid="api-window-preset-custom"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Select custom dates')
    expect(wrapper.find('[data-testid="api-window-custom-range-field"]').exists()).toBe(false)
    expect(wrapper.find('input[type="date"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="api-window-custom-start"]').text()).toContain('mm/dd/yyyy')
    expect(wrapper.get('[data-testid="api-window-custom-end"]').text()).toContain('mm/dd/yyyy')
    expect(wrapper.text()).toContain('April 2026')
    expect(wrapper.text()).toContain('May 2026')
    expect(wrapper.text()).not.toContain('June 2026')
    expect(wrapper.find('[data-testid="api-window-custom-next-month"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="api-window-custom-day-2026-05-18"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="api-window-custom-day-2026-05-18"]').trigger('click')
    expect(wrapper.get('[data-testid="api-window-custom-start"]').text()).toContain('mm/dd/yyyy')
    expect(wrapper.get('[data-testid="api-window-custom-day-2026-05-01"] .wizard-api-calendar-day__label').text()).toBe('1')
    await wrapper.get('[data-testid="api-window-custom-day-2026-05-01"]').trigger('click')
    expect(wrapper.get('[data-testid="api-window-custom-start"]').text()).toContain('05/01/2026')
    await wrapper.get('[data-testid="api-window-custom-day-2026-05-02"]').trigger('click')
    expect(wrapper.get('[data-testid="api-window-custom-end"]').text()).toContain('05/02/2026')
    await wrapper.get('[data-testid="reconciliation-step-primary"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Upload the Shopify CSV file')
    expect(wrapper.find('[data-testid="file1-input"]').exists()).toBe(false)

    const file2Input = wrapper.get('[data-testid="file2-input"]')
    Object.defineProperty(file2Input.element, 'files', {
      value: [new File(['order_id\n1002\n1003\n'], 'shopify-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file2Input.trigger('change')
    await wrapper.get('[data-testid="reconciliation-step-primary"]').trigger('click')
    await flushPromises()

    const payload = runSavedRunDiff.mock.calls[0]?.[0]
    expect(payload).toEqual({
      savedRunId: 'RS_MIXED_ORDER_SYNC',
      file2Name: 'shopify-orders.csv',
      file2Text: 'order_id\n1002\n1003\n',
      file1SystemEnumId: 'OMS',
      file2SystemEnumId: 'SHOPIFY',
      windowStartDate: expectedWindowPayloadDate(2026, 4, 1),
      windowEndDate: expectedWindowPayloadDate(2026, 4, 3),
      windowStartLocalDate: '2026-05-01',
      windowEndLocalDate: '2026-05-03',
      hasHeader: true,
    })
  })

  it('keeps the custom API calendar constrained to the workflow column', () => {
    const source = readFileSync('src/pages/reconciliation/ReconciliationDiffPage.vue', 'utf8')
    // DAR-UI-060: the calendar's styles moved with it into the shared component.
    const calendarSource = readFileSync('src/components/workflow/WorkflowDateRangeCalendar.vue', 'utf8')

    expect(source).toMatch(/\.reconciliation-diff-layout\s*\{[^}]*min-width: 0;/s)
    expect(calendarSource).toMatch(/\.wizard-api-calendar-grid\s*\{[^}]*width: 100%;[^}]*min-width: 0;[^}]*max-width: 100%;/s)
    expect(calendarSource).toMatch(/\.wizard-api-calendar-weekdays,\n\.wizard-api-calendar-days\s*\{[^}]*grid-template-columns: repeat\(7, minmax\(0, 1fr\)\);/s)
    expect(calendarSource).toMatch(/\.wizard-api-calendar-day__label\s*\{[^}]*inline-size: min\(1\.95rem, 100%\);[^}]*min-width: 0;/s)
  })

  it('does not allow outside-month calendar cells to be selected or highlighted', async () => {
    route.query = {
      savedRunId: 'RS_MIXED_ORDER_SYNC',
      runName: 'Mixed Order Sync',
      file1SystemLabel: 'HotWax',
      file2SystemLabel: 'SHOPIFY',
    }
    listSavedRuns.mockResolvedValue(mixedApiFileSavedRunResponse)

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    await wrapper.get('[data-testid="api-window-preset-custom"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="api-window-custom-day-2026-04-01"]').trigger('click')
    await wrapper.get('[data-testid="api-window-custom-day-2026-04-29"]').trigger('click')

    const mayMonth = wrapper.findAll('.wizard-api-calendar-month')[1]!
    const mayMonthDays = mayMonth.findAll('.wizard-api-calendar-day')
    const outsideApril29InMay = mayMonthDays[3]!
    const outsideApril30InMay = mayMonthDays[4]!

    expect(outsideApril29InMay.text()).toBe('29')
    expect(outsideApril29InMay.attributes('disabled')).toBeDefined()
    expect(outsideApril29InMay.classes()).toContain('wizard-api-calendar-day--outside')
    expect(outsideApril29InMay.classes()).toContain('wizard-api-calendar-day--disabled')
    expect(outsideApril29InMay.classes()).not.toContain('wizard-api-calendar-day--range-end')
    expect(outsideApril29InMay.classes()).not.toContain('wizard-api-calendar-day--in-range')

    await outsideApril30InMay.trigger('click')
    expect(wrapper.get('[data-testid="api-window-custom-end"]').text()).toContain('04/29/2026')
  })

  it('keeps the latest saved result board in the normal workflow layout', () => {
    const source = readFileSync('src/pages/reconciliation/ReconciliationDiffPage.vue', 'utf8')
    const layoutBlock = source.match(/\.reconciliation-diff-layout\s*\{(?<body>[^}]*)\}/s)?.groups?.body ?? ''
    const boardBlock = source.match(/\.reconciliation-run-history-board\s*\{(?<body>[^}]*)\}/s)?.groups?.body ?? ''

    expect(layoutBlock).toContain('gap: var(--space-5);')
    expect(boardBlock).not.toContain('position: fixed;')
    expect(boardBlock).toContain('width: min(var(--workflow-question-width), 100%);')
    expect(boardBlock).toContain('justify-self: center;')
  })

  it('surfaces validation feedback when the backend blocks an invalid saved-run diff', async () => {
    stubFileReader()
    route.query = {
      savedRunId: 'RS_ORDER_CSV',
      runName: 'CSV Order Compare',
      file1SystemLabel: 'OMS',
      file2SystemLabel: 'SHOPIFY',
    }
    runSavedRunDiff.mockRejectedValue(
      new ApiCallError('Schema validation failed. OMS: missing required property order_id', 400, {
        // The lists ride inside runResult: run#SavedRunDiff declares them nowhere else.
        result: {
          ok: false,
          errors: ['Schema validation failed. OMS: missing required property order_id'],
          runResult: { savedRunId: 'RS_ORDER_CSV', validationErrors: ['OMS: missing required property order_id'], processingWarnings: [] },
        },
      }),
    )

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    const file1Input = wrapper.get('[data-testid="file1-input"]')
    Object.defineProperty(file1Input.element, 'files', {
      value: [new File(['order_id\n1001\n1002\n'], 'oms-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file1Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    const file2Input = wrapper.get('[data-testid="file2-input"]')
    Object.defineProperty(file2Input.element, 'files', {
      value: [new File(['order_id\n1002\n1003\n'], 'shopify-orders.csv', { type: 'text/csv' })],
      configurable: true,
    })
    await file2Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    // DAR-UI-156: the refusal and its details show on the Starting page, which has Retry and Back to setup.
    expect(startedSubmission()?.state).toEqual({
      phase: 'failed',
      error: 'Schema validation failed. OMS: missing required property order_id',
      details: ['OMS: missing required property order_id'],
      retryable: true,
    })
  })

  it('blocks schema json uploads before calling the saved-run diff API', async () => {
    class SchemaFileReader {
      result: string | ArrayBuffer | null = null
      onload: null | (() => void) = null
      onerror: null | (() => void) = null

      readAsText(): void {
        this.result = JSON.stringify({
          $schema: 'http://json-schema.org/draft-07/schema#',
          type: 'array',
          items: {
            type: 'object',
            properties: {
              orderId: { type: 'string' },
            },
          },
        })
        this.onload?.()
      }
    }

    vi.stubGlobal('FileReader', SchemaFileReader as unknown as typeof FileReader)
    route.query = {
      savedRunId: 'RS_ORDER_CSV',
      runName: 'CSV Order Compare',
      file1SystemLabel: 'OMS',
      file2SystemLabel: 'SHOPIFY',
    }

    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    const file1Input = wrapper.get('[data-testid="file1-input"]')
    Object.defineProperty(file1Input.element, 'files', {
      value: [new File(['{}'], 'Gorjana-OMS-Order.json', { type: 'application/json' })],
      configurable: true,
    })
    await file1Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    const file2Input = wrapper.get('[data-testid="file2-input"]')
    Object.defineProperty(file2Input.element, 'files', {
      value: [new File(['{}'], 'Gorjana-Shopify-Orders.json', { type: 'application/json' })],
      configurable: true,
    })
    await file2Input.trigger('change')
    await wrapper.get('.workflow-step-shell').trigger('keydown.enter')
    await flushPromises()

    expect(wrapper.text()).toContain('OMS expects CSV data for this saved run.')
    expect(wrapper.text()).toContain('Gorjana-OMS-Order.json looks like a JSON Schema file.')
    expect(runSavedRunDiff).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it('allows selecting a saved run from the workflow dropdown before upload', async () => {
    const wrapper = mount(ReconciliationDiffPage)
    await flushPromises()

    await chooseWorkflowOption(wrapper, 'saved-run-select', 'RS_ORDER_CSV')
    await wrapper.get('[data-testid="reconciliation-step-primary"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Upload the OMS CSV file')
    expect(listGeneratedOutputs).toHaveBeenCalledWith(
      {
        savedRunId: 'RS_ORDER_CSV',
        pageIndex: 0,
        pageSize: 1,
        query: '',
      },
      expect.any(AbortSignal),
    )
  })
})
