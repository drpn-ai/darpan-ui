import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { QueryRun, TenantQuery, TenantQuerySchedule } from '../../../lib/api/scriptTypes'
import { ApiCallError } from '../../../lib/api/client'
import { invalidateReadCache } from '../../../lib/api/readCache'

const listTenantQueries = vi.hoisted(() => vi.fn())
const saveTenantQuery = vi.hoisted(() => vi.fn())
const deleteTenantQuery = vi.hoisted(() => vi.fn())
const runTenantQuery = vi.hoisted(() => vi.fn())
const listTenantQuerySchedules = vi.hoisted(() => vi.fn())
const saveTenantQuerySchedule = vi.hoisted(() => vi.fn())
const runTenantQuerySchedule = vi.hoisted(() => vi.fn())
const sendAgentQueryTurn = vi.hoisted(() => vi.fn())
const listTenantChatSpaces = vi.hoisted(() => vi.fn())
const listTenantMembers = vi.hoisted(() => vi.fn())
const getAgentStatus = vi.hoisted(() => vi.fn())
const getTenantQueryCatalog = vi.hoisted(() => vi.fn())
const listAutomations = vi.hoisted(() => vi.fn())
const push = vi.hoisted(() => vi.fn())
const replace = vi.hoisted(() => vi.fn())
const route = vi.hoisted(() => ({ name: 'settings-tenant-script', params: { tenantScriptId: '100' } as Record<string, string> }))
const permissions = vi.hoisted(() => ({ canEditTenantSettings: true, canScheduleQueries: true }))
const downloadTextFile = vi.hoisted(() => vi.fn())
const auth = vi.hoisted(() => ({ userId: 'U1' }))

vi.mock('../../../lib/api/facade', () => ({
  scriptFacade: {
    listTenantQueries, saveTenantQuery, deleteTenantQuery, runTenantQuery,
    listTenantQuerySchedules, saveTenantQuerySchedule, runTenantQuerySchedule, sendAgentQueryTurn, getTenantQueryCatalog,
  },
  settingsFacade: { listTenantChatSpaces, listTenantMembers },
  agentFacade: { getAgentStatus },
  reconciliationFacade: { listAutomations },
}))
vi.mock('../../../lib/utils/download', () => ({ downloadTextFile }))
vi.mock('../../../stores/permissions', () => ({
  usePermissionsStore: () => permissions,
}))
vi.mock('../../../stores/auth', () => ({
  useAuthStore: () => auth,
}))
vi.mock('vue-router', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    useRoute: () => route,
    useRouter: () => ({ push, replace }),
    RouterLink: defineComponent({
      props: { to: { type: [String, Object], required: true } },
      setup(props, { slots, attrs }) {
        return () => h('a', { ...attrs, 'data-to': JSON.stringify(props.to) }, slots.default?.())
      },
    }),
  }
})

import InsightPage from '../InsightPage.vue'
import { isModalOpen } from '../../../lib/dialogLayer'
import { useMascotStore } from '../../../stores/mascot'

const READ = '{"inputs":[{"name":"orders","source":"dataset","datasetId":"DS_ORDERS","fields":["id","status"]}]}'

const CATALOG = {
  audits: [
    { auditId: '100510', auditCode: 'MC', auditName: 'Month-close audit', fields: ['statement', 'recordKey', 'headline'] },
    { auditId: '100520', auditCode: 'DR', auditName: 'Daily returns', fields: ['statement'] },
  ],
  savedRuns: [],
  datasets: [{ datasetId: 'DS_ORDERS', system: 'HotWax', idField: 'id', windowField: 'orderDate', recordCount: 3,
    fields: ['id', 'status', 'qty'], wholeRecords: false }],
}

const query = (over: Partial<TenantQuery> = {}): TenantQuery => ({
  tenantQueryId: '100', queryName: 'Open backorders', description: null, readSpecJson: READ,
  readText: 'Reads dataset DS_ORDERS, 2 fields', scriptBody: "{'summary': 'x'}", sampleInputJson: null, isActive: true,
  ownerUserId: 'U1', ...over,
})

const schedule = (over: Partial<TenantQuerySchedule> = {}): TenantQuerySchedule => ({
  scheduleId: 'S100', tenantQueryId: '100', cronExpression: '0 0 7 * * ?', timeZone: 'UTC', isActive: 'Y',
  ownerUserId: 'U1', ownerName: 'Aditi Patel', emailTo: 'ops@krewe.example, cfo@krewe.example', emailCc: null, chatSpaceId: 'C1',
  recipientCount: 2, nextRunDate: null, lastRunDate: '2026-11-18T07:00:00Z', lastRunStatus: 'OK', lastRunMessage: 'Sent.',
  deliveries: [], ...over,
})

const run = (over: Partial<QueryRun> = {}): QueryRun => ({
  ok: true, summary: '3 backorders', nothing: false, invalid: null, data: null,
  files: [{ name: 'backorders.csv', columns: ['id', 'status'], rowCount: 3, rows: [['1', 'B'], ['3', 'B'], ['7', 'B']] }],
  readCounts: { orders: 3 }, units: 120, elapsedMs: 9, logs: [], error: null, readText: 'Reads dataset DS_ORDERS, 2 fields', ...over,
})

async function mountPage() {
  const wrapper = mount(InsightPage, { attachTo: document.body })
  await flushPromises()
  return wrapper
}

function text(wrapper: VueWrapper, testId: string): string {
  return wrapper.find(`[data-testid="${testId}"]`).text()
}

async function choose(wrapper: VueWrapper, selectTestId: string, value: string): Promise<void> {
  await wrapper.find(`[data-testid="${selectTestId}"]`).trigger('click')
  await wrapper.find(`[data-testid="app-select-option"][data-option-value="${value}"]`).trigger('click')
}

describe('InsightPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    invalidateReadCache()
    setActivePinia(createPinia())
    route.name = 'settings-tenant-script'
    permissions.canEditTenantSettings = true
    permissions.canScheduleQueries = true
    auth.userId = 'U1'
    route.params = { tenantScriptId: '100' }
    document.body.replaceChildren()
    listTenantQueries.mockResolvedValue({ queries: [query()], library: [], limits: {} })
    listTenantQuerySchedules.mockResolvedValue({ schedules: [schedule()], timeZone: 'UTC' })
    listTenantMembers.mockResolvedValue({ members: [{ name: 'Mia Member', email: 'mia@krewe.example' },
      { name: null, email: 'cfo@krewe.example' }] })
    listTenantChatSpaces.mockResolvedValue({ chatSpaces: [
      { chatSpaceId: 'C1', spaceName: '#ops-daily', chatProviderLabel: 'Slack', isActive: 'Y' },
      { chatSpaceId: 'C2', spaceName: '#finance', chatProviderLabel: 'Slack', isActive: 'Y' },
    ] })
    runTenantQuery.mockResolvedValue({ result: run() })
    getAgentStatus.mockResolvedValue({ state: 'ON', grantState: 'LIVE', canApprove: true })
    getTenantQueryCatalog.mockResolvedValue(CATALOG)
    listAutomations.mockResolvedValue({ automations: [
      { automationId: 'A1', automationName: 'Nightly OMS vs Shopify' },
      // An audit's own automation runs under the audit: "After an audit" names it, so it is not offered twice.
      { automationId: 'A2', automationName: 'Month-close checks', audit: { code: 'MC', name: 'Month-close audit' } },
    ], pageIndex: 0, pageSize: 200, totalCount: 2 })
    saveTenantQuery.mockImplementation(async (payload: Partial<TenantQuery>) => ({ query: query({ ...payload, tenantQueryId: payload.tenantQueryId ?? '900' }) }))
    saveTenantQuerySchedule.mockImplementation(async (payload: Record<string, unknown>) => ({ schedule: schedule({ ...payload } as Partial<TenantQuerySchedule>) }))
  })

  it('shows the name, the read by name, and the schedule facts with who it sends as', async () => {
    const wrapper = await mountPage()
    expect(text(wrapper, 'script-name')).toBe('Open backorders')
    expect(getTenantQueryCatalog).toHaveBeenCalledTimes(1)
    const row = wrapper.find('[data-testid="script-read-input"]')
    expect(row.find('.query-read__name').text()).toBe('orders')
    expect(row.find('[data-testid="script-read-sentence"]').text().replace(/\s+/g, ' ')).toBe('Records of HotWax DS_ORDERS. Keeps id status.')
    // DRP-239: "Keeps" and the first kept field share one no-wrap run; field chips sit inline at the text's height.
    const keep = row.find('.query-read__keep')
    expect(keep.text().replace(/\s+/g, ' ')).toBe('Keeps id')
    expect(keep.find('.query-read__part--field').exists()).toBe(true)
    expect(row.findAll('.query-read__part--field').map((chip) => chip.classes())).toEqual([
      expect.not.arrayContaining(['workflow-select-chip']), expect.not.arrayContaining(['workflow-select-chip'])])
    expect(text(wrapper, 'script-fact-schedule')).toContain('Daily at 7:00 AM')
    expect(text(wrapper, 'script-fact-sends-to')).toContain('2 addresses · #ops-daily')
    expect(text(wrapper, 'script-fact-last-run')).toMatch(/· sent$/)
    expect(text(wrapper, 'script-fact-sends-as')).toBe('Sends asAditi Patel')
    expect(listTenantQuerySchedules).toHaveBeenCalledWith({ tenantQueryId: '100' }, undefined)
  })

  it('seeds the draft once, from a copy read moments ago, with no second answer to land over typing (DAR-UI-170)', async () => {
    (await mountPage()).unmount()

    listTenantQueries.mockResolvedValue({ queries: [query({ queryName: 'Renamed elsewhere' })], library: [], limits: {} })
    const revisit = await mountPage()
    expect(text(revisit, 'script-name')).toBe('Open backorders')
    expect(listTenantQueries).toHaveBeenCalledTimes(1)
    expect(listTenantQuerySchedules).toHaveBeenCalledTimes(1)
  })

  it('draws its pickers and read names from the last copy at once, then asks again (DAR-UI-170)', async () => {
    (await mountPage()).unmount()
    expect(listTenantChatSpaces).toHaveBeenCalledTimes(1)

    let answer: (value: unknown) => void = () => {}
    getTenantQueryCatalog.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    const revisit = await mountPage()
    expect(revisit.find('[data-testid="script-read-sentence"]').text()).toContain('HotWax DS_ORDERS')
    answer(CATALOG)
    await flushPromises()
    expect(listTenantChatSpaces).toHaveBeenCalledTimes(2)
    expect(getTenantQueryCatalog).toHaveBeenCalledTimes(2)
  })

  it('reads top to bottom: facts, then 1 Data, 2 Script, 3 Result, with no tabs', async () => {
    const wrapper = await mountPage()
    const order = ['script-facts', 'script-ask', 'query-step-data', 'query-step-script', 'query-step-result']
      .map((id) => wrapper.find(`[data-testid="${id}"]`).element)
    order.slice(1).forEach((element, index) => {
      expect(order[index]!.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
    expect(wrapper.findAll('[data-testid="query-step-data"] h2 span').map((span) => span.text())).toEqual(['1', 'Data'])
    expect(wrapper.findAll('[data-testid="query-step-script"] h2 span').map((span) => span.text())).toEqual(['2', 'Script'])
    expect(wrapper.findAll('[data-testid="query-step-result"] h2 span').map((span) => span.text())).toEqual(['3', 'Result'])
    expect(wrapper.find('[role="tab"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="query-step-result"] [data-testid="script-run"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="query-step-result"] [data-testid="script-preview"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="query-step-script"] [data-testid="script-functions-link"]').exists()).toBe(true)
  })

  it('the script popup blurs the page through the dialog layer and puts away on Esc or a press outside (DAR-UI-166)', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-delete"]').trigger('click')
    expect(wrapper.get('[role="dialog"]').attributes('aria-labelledby')).toBe('script-popup-title')
    expect(isModalOpen.value).toBe(true)
    expect(wrapper.find('.static-page-frame--popup-open').exists()).toBe(false)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(isModalOpen.value).toBe(false)

    await wrapper.find('[data-testid="script-delete"]').trigger('click')
    await wrapper.get('[role="dialog"]').trigger('pointerdown')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(deleteTenantQuery).not.toHaveBeenCalled()
  })

  it('a part of the sentence opens the Data popup, and its save changes the read and marks it edited', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="script-save"]').classes('app-icon-action--dirty')).toBe(false)
    await wrapper.findAll('[data-testid="script-read-part"]')[0]!.trigger('click')
    expect(wrapper.find('[data-testid="query-data-popup"]').exists()).toBe(true)
    // The page blurs through the dialog layer (AppDialog), once: the frame keeps no class of its own for it (DAR-UI-166).
    expect(isModalOpen.value).toBe(true)
    expect(wrapper.find('.static-page-frame--popup-open').exists()).toBe(false)
    await wrapper.findAll('[data-testid="query-data-keep"]').find((chip) => chip.text() === 'qty')!.trigger('click')
    await wrapper.find('[data-testid="query-data-window"]').setValue('7')
    await wrapper.find('[data-testid="query-data-save"]').trigger('click')
    expect(wrapper.find('[data-testid="query-data-popup"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="script-save"]').classes('app-icon-action--dirty')).toBe(true)
    expect(text(wrapper, 'script-read-sentence').replace(/\s+/g, ' ')).toBe('Records of HotWax DS_ORDERS, orderDate in the last 7 days. Keeps id status qty.')

    await wrapper.find('[data-testid="script-run"]').trigger('click')
    await flushPromises()
    const sent = JSON.parse(runTenantQuery.mock.calls[0]![0].readSpecJson)
    expect(sent).toEqual({ inputs: [{ name: 'orders', source: 'dataset', datasetId: 'DS_ORDERS', fields: ['id', 'status', 'qty'],
      window: { field: 'orderDate', lastDays: 7 } }] })
  })

  it('adds an input with the plus, and removes one with its trash', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-read-add"]').trigger('click')
    await wrapper.find('[data-testid="query-data-source"]').trigger('click')
    await wrapper.find('[data-testid="app-select-option"][data-option-value="100510"]').trigger('click')
    await wrapper.find('[data-testid="query-data-save"]').trigger('click')
    expect(wrapper.findAll('[data-testid="script-read-input"]')).toHaveLength(2)
    expect(wrapper.findAll('[data-testid="script-read-sentence"]')[1]!.text()).toContain('Open findings of Month-close audit')

    await wrapper.findAll('[data-testid="script-read-remove"]')[1]!.trigger('click')
    await wrapper.findAll('[data-testid="script-read-remove"]')[0]!.trigger('click')
    expect(text(wrapper, 'script-read-empty')).toBe('Reads nothing: script only')
    await wrapper.find('[data-testid="script-save"]').trigger('click')
    await flushPromises()
    expect(saveTenantQuery).toHaveBeenCalledWith(expect.objectContaining({ readSpecJson: '' }))
  })

  it('an input the popup cannot change reads as plain words and points to the JSON', async () => {
    const grouped = '{"inputs":[{"name":"byStatus","source":"dataset","datasetId":"DS_ORDERS","groupBy":["status"],"measures":[{"fn":"count","as":"n"}]}]}'
    listTenantQueries.mockResolvedValue({ queries: [query({ readSpecJson: grouped })], library: [], limits: {} })
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="script-read-part"]').exists()).toBe(false)
    expect(text(wrapper, 'script-read-limits')).toBe('Change it in the JSON: it has groups, measures.')
  })

  it('without the catalog the read shows ids and the popup says why', async () => {
    getTenantQueryCatalog.mockRejectedValue(new ApiCallError('Catalog unavailable.'))
    const wrapper = await mountPage()
    expect(text(wrapper, 'script-read-sentence').replace(/\s+/g, ' ')).toBe('Records of DS_ORDERS. Keeps id status.')
    await wrapper.findAll('[data-testid="script-read-part"]')[0]!.trigger('click')
    expect(text(wrapper, 'query-data-catalog-error')).toContain('Catalog unavailable.')
  })

  it('a read that is not JSON says so and shows the JSON to fix', async () => {
    listTenantQueries.mockResolvedValue({ queries: [query({ readSpecJson: '{"inputs": [' })], library: [], limits: {} })
    const wrapper = await mountPage()
    expect(text(wrapper, 'script-read-invalid')).toMatch(/^The read is not valid JSON/)
    expect(wrapper.find('[data-testid="script-read"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="script-read-add"]').attributes('disabled')).toBeDefined()
  })

  it('runs the draft and shows its summary, each file as a table with a download, and what it cost', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-run"]').trigger('click')
    await flushPromises()
    expect(runTenantQuery).toHaveBeenCalledWith({ tenantQueryId: '100', readSpecJson: READ, scriptBody: "{'summary': 'x'}" })
    const cell = wrapper.find('[data-testid="script-run-cell"]')
    expect(cell.find('[data-testid="script-run-summary"]').text()).toBe('3 backorders')
    // A run cell is its summary, its tables and what it cost: no run number, clock time, file name or read counts.
    expect(cell.find('[data-testid="script-run-file"]').text()).not.toContain('backorders.csv')
    expect(cell.find('[data-testid="script-run-file"]').text()).not.toContain('3 rows')
    expect(cell.findAll('[data-testid="script-run-preview-row"]')).toHaveLength(3)
    expect(cell.find('[data-testid="script-run-download"]').attributes('aria-label')).toBe('Download backorders.csv')
    expect(cell.find('[data-testid="script-run-meta"]').text()).toBe('120 units · 9 ms')
    expect(cell.text()).not.toMatch(/Run 1|latest/)
    // The summary and the file's download share one line (Aditi 2026-12-10).
    const top = cell.find('[data-testid="script-run-top"]')
    expect(top.find('[data-testid="script-run-summary"]').exists()).toBe(true)
    expect(top.find('[data-testid="script-run-download"]').exists()).toBe(true)
  })

  it('a play the server turns away as busy is a notice the next play clears, never a run', async () => {
    runTenantQuery.mockResolvedValueOnce({ result: run({ ok: false, summary: null, files: [], error: {
      kind: 'BUSY', message: 'The server is busy (3 reconciliation runs are waiting to start), and scripts run last. Try again in a minute.',
    } }) })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-run"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="script-run-cell"]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="script-run-error-message"]').text()).toContain('The server is busy')

    await wrapper.find('[data-testid="script-run"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="script-run-cell"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="script-run-error-message"]').exists()).toBe(false)
  })

  it('a run draws every row of each file, not the first 20, with the count the backend gave (DAR-UI-188)', async () => {
    const rows = Array.from({ length: 45 }, (_, index) => [`SKU-${index + 1}`, index + 1])
    runTenantQuery.mockResolvedValue({ result: run({ files: [
      { name: 'backorders.csv', columns: ['sku', 'qty'], rowCount: 45, rows },
      { name: 'empty.csv', columns: ['sku'], rowCount: 0, rows: [] },
    ] }) })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-run"]').trigger('click')
    await flushPromises()
    const [file, empty] = wrapper.findAll('[data-testid="script-run-file"]')
    const shown = file!.findAll('[data-testid="script-run-preview-row"]')
    expect(shown).toHaveLength(45)
    expect(shown[44]!.findAll('td').map((td) => td.text())).toEqual(['SKU-45', '45'])
    expect(file!.find('[data-testid="query-file-more"]').exists()).toBe(false)
    // An empty file still downloads (its header alone).
    expect(empty!.findAll('[data-testid="script-run-preview-row"]')).toHaveLength(0)
    const emptyDownload = wrapper.findAll('[data-testid="script-run-download"]')[1]!
    expect(emptyDownload.attributes('aria-label')).toBe('Download empty.csv')
    await emptyDownload.trigger('click')
    expect(downloadTextFile).toHaveBeenCalledWith('empty.csv', '﻿sku\r\n', 'text/csv;charset=utf-8')
  })

  it('each file of a run downloads as the CSV a send attaches, from the rows on the page, with no second run (DAR-UI-188)', async () => {
    runTenantQuery.mockResolvedValue({ result: run({ files: [
      { name: 'backorders.csv', columns: ['sku', 'note', 'qty'], rowCount: 2,
        rows: [['SKU-1', '=SUM(A1)', -5], ['SKU-2', 'a, "b"', null]] },
      { name: 'locations.csv', columns: ['location'], rowCount: 1, rows: [['LOC-1']] },
    ] }) })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-run"]').trigger('click')
    await flushPromises()
    const buttons = wrapper.findAll('[data-testid="script-run-download"]')
    expect(buttons).toHaveLength(2)
    expect(buttons[0]!.classes()).toEqual(['app-icon-action'])
    expect(buttons[0]!.attributes('aria-label')).toBe('Download backorders.csv')
    expect(buttons[1]!.attributes('aria-label')).toBe('Download locations.csv')

    await buttons[0]!.trigger('click')
    expect(downloadTextFile).toHaveBeenCalledTimes(1)
    expect(downloadTextFile).toHaveBeenCalledWith('backorders.csv',
      '﻿sku,note,qty\r\nSKU-1,\'=SUM(A1),-5\r\nSKU-2,"a, ""b""",\r\n', 'text/csv;charset=utf-8')
    await buttons[1]!.trigger('click')
    expect(downloadTextFile).toHaveBeenLastCalledWith('locations.csv', '﻿location\r\nLOC-1\r\n', 'text/csv;charset=utf-8')
    expect(runTenantQuery).toHaveBeenCalledTimes(1)
  })

  it('an older run keeps its own download after a newer run lands (DAR-UI-188)', async () => {
    runTenantQuery
      .mockResolvedValueOnce({ result: run({ files: [{ name: 'out.csv', columns: ['n'], rowCount: 1, rows: [[1]] }] }) })
      .mockResolvedValueOnce({ result: run({ files: [{ name: 'out.csv', columns: ['n'], rowCount: 1, rows: [[2]] }] }) })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-run"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="script-run"]').trigger('click')
    await flushPromises()
    const cells = wrapper.findAll('[data-testid="script-run-cell"]')
    await cells[1]!.find('[data-testid="script-run-download"]').trigger('click')
    expect(downloadTextFile).toHaveBeenLastCalledWith('out.csv', '﻿n\r\n1\r\n', 'text/csv;charset=utf-8')
    await cells[0]!.find('[data-testid="script-run-download"]').trigger('click')
    expect(downloadTextFile).toHaveBeenLastCalledWith('out.csv', '﻿n\r\n2\r\n', 'text/csv;charset=utf-8')
  })

  it('the send preview has no download: it is not a run (DAR-UI-188)', async () => {
    runTenantQuerySchedule.mockResolvedValue({ outcome: { status: 'PREVIEW', message: 'Preview only.', result: { summary: 'x',
      files: [{ name: 'out.csv', columns: ['n'], rowCount: 1, previewRows: [[1]] }] } } })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-preview"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="script-preview-file"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="script-run-download"]').exists()).toBe(false)
  })

  it('names the field when the read fails', async () => {
    runTenantQuery.mockResolvedValue({ result: run({ ok: false, files: [], summary: null,
      error: { kind: 'READ_ERROR', message: 'qty is no longer kept for dataset DS_ORDERS: no audit reads it now.' } }) })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-run"]').trigger('click')
    await flushPromises()
    expect(text(wrapper, 'script-run-error')).toBe('Read failed: qty is no longer kept for dataset DS_ORDERS: no audit reads it now.')
  })

  it('a script error marks its line', async () => {
    runTenantQuery.mockResolvedValue({ result: run({ ok: false, files: [], summary: null, error: { kind: 'SCRIPT_ERROR', message: 'Unknown name x', line: 1 } }) })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-run"]').trigger('click')
    await flushPromises()
    expect(text(wrapper, 'script-run-error')).toBe('Line 1: Unknown name x')
    expect(wrapper.find('.script-code__line--error').text()).toBe('1')
  })

  it('the code icon shows the read as JSON, and typing there changes the sentence', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="script-read"]').exists()).toBe(false)
    const toggle = wrapper.find('[data-testid="script-read-json-toggle"]')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-pressed')).toBe('true')
    const json = wrapper.find('[data-testid="script-read"]')
    expect((json.element as HTMLTextAreaElement).value).toBe(READ)
    await json.setValue(READ.replace('"status"', '"qty"'))
    expect(text(wrapper, 'script-read-sentence').replace(/\s+/g, ' ')).toBe('Records of HotWax DS_ORDERS. Keeps id qty.')
    expect(wrapper.find('[data-testid="script-save"]').classes('app-icon-action--dirty')).toBe(true)
    await toggle.trigger('click')
    expect(wrapper.find('[data-testid="script-read"]').exists()).toBe(false)
  })

  it('asks the agent, and its proposal fills the read and script and shows how it ran', async () => {
    sendAgentQueryTurn.mockResolvedValue({ conversationId: 'CV1', outcome: 'DONE', reply: 'It lists open backorders.',
      question: null, masked: [],
      queryProposal: { proposal: { queryName: 'Backorders', description: null, readSpecJson: READ, scriptBody: "{'summary': 'new'}",
        readText: 'Reads dataset DS_ORDERS, 2 fields' }, preview: run({ summary: 'from the agent' }) } })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-ask"]').setValue('Which orders are backordered?')
    await wrapper.find('[data-testid="script-ask-send"]').trigger('click')
    await flushPromises()
    expect(sendAgentQueryTurn).toHaveBeenCalledWith({ text: 'Which orders are backordered?', readSpecJson: READ, scriptBody: "{'summary': 'x'}" })
    expect(text(wrapper, 'script-ask-reply')).toBe('It lists open backorders.')
    expect((wrapper.find('[data-testid="script-body"]').element as HTMLTextAreaElement).value).toBe("{'summary': 'new'}")
    expect(text(wrapper, 'script-run-summary')).toBe('from the agent')
    expect(wrapper.find('[data-testid="script-save"]').classes('app-icon-action--dirty')).toBe(true)
    expect(saveTenantQuery).not.toHaveBeenCalled()

    await wrapper.find('[data-testid="script-ask-undo"]').trigger('click')
    expect((wrapper.find('[data-testid="script-body"]').element as HTMLTextAreaElement).value).toBe("{'summary': 'x'}")
  })

  it('hides the ask box when the agent is off or the person has no AI access', async () => {
    getAgentStatus.mockResolvedValue({ state: 'ON', grantState: 'NOT_GRANTED', canApprove: false })
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="script-ask"]').exists()).toBe(false)
  })

  it('says how many addresses the schedule sends to, without listing them', async () => {
    permissions.canScheduleQueries = false
    const wrapper = await mountPage()
    expect(text(wrapper, 'script-fact-sends-to')).toBe('Sends to2 addresses · #ops-daily')
  })

  it('the schedule popup keeps email recipients and a chat space, and Save sends them', async () => {
    listTenantQuerySchedules.mockResolvedValue({ schedules: [], timeZone: 'UTC' })
    const wrapper = await mountPage()
    expect(text(wrapper, 'script-fact-schedule')).toContain('Not scheduled')
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    await wrapper.find('[data-testid="script-schedule-email-to"]').setValue('ops@krewe.example; cfo@krewe.example')
    await choose(wrapper, 'script-schedule-space', 'C2')
    await wrapper.find('[data-testid="script-schedule-save"]').trigger('click')
    expect(text(wrapper, 'script-fact-sends-to')).toContain('2 addresses · #finance')
    await wrapper.find('[data-testid="script-save"]').trigger('click')
    await flushPromises()
    expect(saveTenantQuerySchedule).toHaveBeenCalledWith(expect.objectContaining({ tenantQueryId: '100', dailyAt: '09:00',
      emailTo: 'ops@krewe.example, cfo@krewe.example', chatSpaceId: 'C2', isActive: false }))
  })

  it('refuses an address that is not one', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    await wrapper.find('[data-testid="script-schedule-email-to"]').setValue('ops')
    await wrapper.find('[data-testid="script-schedule-save"]').trigger('click')
    expect(text(wrapper, 'script-schedule-error')).toBe('ops is not an email address.')
  })

  // DAR-UI-181. Email to and Cc: each address a pill; the tenant's people offered under the box, any address typed in.
  const pills = (wrapper: Awaited<ReturnType<typeof mountPage>>, testId: string) =>
    wrapper.get(`[data-testid="${testId}"]`).element.closest('.workflow-chip-text')!
      .querySelectorAll('[data-testid="workflow-chip-text-chip"]')
  const pillTexts = (wrapper: Awaited<ReturnType<typeof mountPage>>, testId: string) =>
    [...pills(wrapper, testId)].map((pill) => pill.textContent?.trim())

  it('opens the saved recipients as pills and offers the tenant’s people under Email to and Cc', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    await flushPromises()
    expect(listTenantMembers).toHaveBeenCalledTimes(1)
    expect(pillTexts(wrapper, 'script-schedule-email-to')).toEqual(['ops@krewe.example', 'cfo@krewe.example'])

    const cc = wrapper.get('[data-testid="script-schedule-email-cc"]')
    await cc.trigger('focus')
    const offered = wrapper.findAll('[data-testid="workflow-chip-text-option"]').map((option) => option.text())
    expect(offered, 'To and Cc pick apart').toEqual(['Mia Membermia@krewe.example', 'cfo@krewe.example'])
    await wrapper.findAll('[data-testid="workflow-chip-text-option"]')[0]!.trigger('mousedown')
    expect(pillTexts(wrapper, 'script-schedule-email-cc')).toEqual(['mia@krewe.example'])

    await wrapper.find('[data-testid="script-schedule-save"]').trigger('click')
    await wrapper.find('[data-testid="script-save"]').trigger('click')
    await flushPromises()
    expect(saveTenantQuerySchedule).toHaveBeenCalledWith(expect.objectContaining({ emailTo: 'ops@krewe.example, cfo@krewe.example',
      emailCc: 'mia@krewe.example' }))
  })

  it('reads no people for someone who cannot schedule', async () => {
    permissions.canScheduleQueries = false
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    await flushPromises()
    expect(listTenantMembers).not.toHaveBeenCalled()
  })

  // DAR-BE-452. A schedule runs at a time, after an audit or after a run automation; the popup sends exactly one.
  function sentTrigger(): Record<string, unknown> {
    const payload = saveTenantQuerySchedule.mock.calls.at(-1)![0] as Record<string, unknown>
    return Object.fromEntries(['dailyAt', 'cronExpression', 'afterAuditId', 'afterAutomationId']
      .filter((key) => payload[key] !== undefined).map((key) => [key, payload[key]]))
  }

  it('a schedule after an audit opens on that audit, needs no time, and a Save that changes the email sends only the audit (DAR-BE-452)', async () => {
    listTenantQuerySchedules.mockResolvedValue({ schedules: [schedule({ cronExpression: null, afterAuditId: '100520',
      afterAuditName: 'Daily returns' })], timeZone: 'UTC' })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    expect(text(wrapper, 'script-schedule-when')).toBe('After an audit')
    expect(text(wrapper, 'script-schedule-audit')).toBe('Daily returns')
    expect(wrapper.find('[data-testid="script-schedule-time"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="script-schedule-save"]').attributes('disabled')).toBeUndefined()

    // The email changes by taking the cfo pill off (DAR-UI-181: each address a pill).
    await wrapper.get('[aria-label="Remove cfo@krewe.example"]').trigger('click')
    await wrapper.find('[data-testid="script-schedule-save"]').trigger('click')
    expect(wrapper.find('[data-testid="script-schedule-error"]').exists()).toBe(false)
    await wrapper.find('[data-testid="script-save"]').trigger('click')
    await flushPromises()
    expect(saveTenantQuerySchedule).toHaveBeenCalledWith(expect.objectContaining({ scheduleId: 'S100', emailTo: 'ops@krewe.example' }))
    expect(sentTrigger()).toEqual({ afterAuditId: '100520' })
  })

  it('After a routine offers the routines, and Save sends only the routine (DAR-BE-452)', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    expect(text(wrapper, 'script-schedule-when')).toBe('At a time')
    await choose(wrapper, 'script-schedule-when', 'automation')
    expect(wrapper.find('[data-testid="script-schedule-time"]').exists()).toBe(false)
    await wrapper.find('[data-testid="script-schedule-automation"]').trigger('click')
    const offered = wrapper.findAll('[data-testid="app-select-option"]').map((option) => option.attributes('data-option-value'))
    expect(offered).toEqual(['A1'])
    await wrapper.find('[data-testid="app-select-option"][data-option-value="A1"]').trigger('click')
    await wrapper.find('[data-testid="script-schedule-save"]').trigger('click')
    expect(text(wrapper, 'script-fact-schedule')).toContain('After Nightly OMS vs Shopify')
    await wrapper.find('[data-testid="script-save"]').trigger('click')
    await flushPromises()
    expect(sentTrigger()).toEqual({ afterAutomationId: 'A1' })
  })

  // DAR-BE-463. Any schedule may be held to some weekdays; none picked is every day. DAR-UI-187: a square per weekday.
  async function pickDays(wrapper: VueWrapper, days: string[]): Promise<void> {
    for (const day of days) await wrapper.find(`[data-testid="script-schedule-day-${day}"]`).trigger('click')
  }
  function chips(wrapper: VueWrapper): string[] {
    return wrapper.findAll('[data-testid^="script-schedule-day-"][aria-pressed="true"]').map((day) => day.attributes('aria-label')!)
  }

  it('a schedule after an audit can be held to several days: the fact names them and Save sends them in week order (DAR-BE-463)', async () => {
    listTenantQuerySchedules.mockResolvedValue({ schedules: [schedule({ cronExpression: null, afterAuditId: '100520',
      afterAuditName: 'Daily returns' })], timeZone: 'UTC' })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    expect(chips(wrapper)).toEqual([])
    await pickDays(wrapper, ['SAT', 'MON'])
    expect(chips(wrapper)).toEqual(['Monday', 'Saturday'])
    await wrapper.find('[data-testid="script-schedule-save"]').trigger('click')
    expect(text(wrapper, 'script-fact-schedule')).toContain('Mondays and Saturdays after Daily returns')
    await wrapper.find('[data-testid="script-save"]').trigger('click')
    await flushPromises()
    expect(saveTenantQuerySchedule).toHaveBeenCalledWith(expect.objectContaining({ afterAuditId: '100520', afterRunDay: 'MON,SAT' }))
  })

  it('saved days open pressed, and taking the last one off sends the audit alone, every day (DAR-BE-463)', async () => {
    listTenantQuerySchedules.mockResolvedValue({ schedules: [schedule({ cronExpression: null, afterAuditId: '100520',
      afterAuditName: 'Daily returns', afterRunDay: 'SAT' })], timeZone: 'UTC' })
    const wrapper = await mountPage()
    expect(text(wrapper, 'script-fact-schedule')).toContain('Saturdays after Daily returns')
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    expect(chips(wrapper)).toEqual(['Saturday'])
    await pickDays(wrapper, ['SAT'])
    expect(chips(wrapper)).toEqual([])
    await wrapper.find('[data-testid="script-schedule-save"]').trigger('click')
    await wrapper.find('[data-testid="script-save"]').trigger('click')
    await flushPromises()
    expect(sentTrigger()).toEqual({ afterAuditId: '100520' })
    expect((saveTenantQuerySchedule.mock.calls.at(-1)![0] as Record<string, unknown>).afterRunDay).toBeUndefined()
  })

  it('At a time takes days too: Save sends the weekly cron and the fact reads Saturdays at (DAR-BE-463)', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    expect(text(wrapper, 'script-schedule-when')).toBe('At a time')
    await pickDays(wrapper, ['SAT'])
    await wrapper.find('[data-testid="script-schedule-save"]').trigger('click')
    expect(text(wrapper, 'script-fact-schedule')).toContain('Saturdays at 7:00 AM')
    await wrapper.find('[data-testid="script-save"]').trigger('click')
    await flushPromises()
    expect(sentTrigger()).toEqual({ cronExpression: '0 0 7 ? * SAT' })
  })

  it('a saved time on several days opens on them (DAR-BE-463)', async () => {
    listTenantQuerySchedules.mockResolvedValue({ schedules: [schedule({ cronExpression: '0 30 7 ? * MON,WED,FRI' })], timeZone: 'UTC' })
    const wrapper = await mountPage()
    expect(text(wrapper, 'script-fact-schedule')).toContain('Mondays, Wednesdays and Fridays at 7:30 AM')
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    expect(text(wrapper, 'script-schedule-when')).toBe('At a time')
    expect(chips(wrapper)).toEqual(['Monday', 'Wednesday', 'Friday'])
  })

  it('After a routine needs a routine picked', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    await choose(wrapper, 'script-schedule-when', 'automation')
    expect(wrapper.find('[data-testid="script-schedule-save"]').attributes('disabled')).toBeDefined()
  })

  it('switching an after-audit schedule back to At a time sends only the time (DAR-BE-452)', async () => {
    listTenantQuerySchedules.mockResolvedValue({ schedules: [schedule({ cronExpression: null, afterAuditId: '100520',
      afterAuditName: 'Daily returns' })], timeZone: 'UTC' })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    await choose(wrapper, 'script-schedule-when', 'time')
    expect(wrapper.find('[data-testid="script-schedule-audit"]').exists()).toBe(false)
    expect(wrapper.find('.script-schedule-eyebrow').text()).toContain('When · UTC')
    await wrapper.find('[data-testid="script-schedule-time-hour"]').trigger('click')
    await wrapper.find('[data-testid="workflow-select-option"][data-option-value="10"]').trigger('click')
    await wrapper.find('[data-testid="script-schedule-save"]').trigger('click')
    expect(text(wrapper, 'script-fact-schedule')).toContain('Daily at 10:00 AM')
    await wrapper.find('[data-testid="script-save"]').trigger('click')
    await flushPromises()
    expect(sentTrigger()).toEqual({ dailyAt: '10:00' })
  })

  it('the Schedule fact reads After <audit>, by its stored name when the audit is not in the list (DAR-BE-452)', async () => {
    listTenantQuerySchedules.mockResolvedValue({ schedules: [schedule({ cronExpression: null, afterAuditId: '100000',
      afterAuditName: 'Month close' })], timeZone: 'UTC' })
    const wrapper = await mountPage()
    expect(text(wrapper, 'script-fact-schedule')).toContain('After Month close')
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    expect(text(wrapper, 'script-schedule-audit')).toBe('Month close')
    expect(wrapper.find('.script-popup-pair').text()).not.toContain('Time ·')
  })

  it('a schedule after a routine reads After <routine> and opens on it (DAR-BE-452)', async () => {
    listTenantQuerySchedules.mockResolvedValue({ schedules: [schedule({ cronExpression: null, afterAutomationId: 'A9',
      afterAutomationName: 'Weekly NetSuite sync' })], timeZone: 'UTC' })
    const wrapper = await mountPage()
    expect(text(wrapper, 'script-fact-schedule')).toContain('After Weekly NetSuite sync')
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    expect(text(wrapper, 'script-schedule-when')).toBe('After a routine')
    expect(text(wrapper, 'script-schedule-automation')).toBe('Weekly NetSuite sync')
  })

  it('the schedule popup carries its on/off in the header; a day pressed twice is off again (DAR-UI-187)', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    expect(wrapper.find('.workflow-panel-header [data-testid="script-schedule-active"]').exists()).toBe(true)
    expect(wrapper.find('.script-popup-toggle').exists()).toBe(false)
    await pickDays(wrapper, ['FRI', 'FRI', 'TUE'])
    expect(chips(wrapper)).toEqual(['Tuesday'])
  })

  it('without tenant admin the toggle is off-limits and says why', async () => {
    permissions.canScheduleQueries = false
    const wrapper = await mountPage()
    const toggle = wrapper.find('[data-testid="script-on-schedule"]')
    expect(toggle.attributes('disabled')).toBeDefined()
    expect(toggle.attributes('aria-label')).toBe('On schedule: scheduling needs tenant admin')
    expect(wrapper.find('[data-testid="script-fact-schedule"]').element.tagName).not.toBe('BUTTON')
    const preview = wrapper.get('[data-testid="script-preview"]')
    expect(preview.attributes('disabled')).toBeDefined()
    expect(preview.attributes('data-needs')).toBe('tenant-admin')
    expect(wrapper.get('[data-testid="script-save"]').attributes('disabled')).toBeUndefined()
  })

  it('without edit access every action stays on the page, disabled, saying it needs edit', async () => {
    permissions.canEditTenantSettings = false
    permissions.canScheduleQueries = false
    const wrapper = await mountPage()
    const needsEdit = ['script-ask', 'script-ask-send', 'script-read-add', 'script-read-remove', 'script-body', 'script-run',
      'script-save', 'script-delete']
    for (const testid of needsEdit) {
      const control = wrapper.get(`[data-testid="${testid}"]`)
      expect(control.attributes('disabled'), testid).toBeDefined()
      expect(control.attributes('data-needs'), testid).toBe('edit')
    }
    await wrapper.get('[data-testid="script-delete"]').trigger('click')
    await wrapper.get('[data-testid="script-read-add"]').trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="query-data-popup"]').exists()).toBe(false)
    // The read's sentence parts are an inline editor, like the fact cells: plain words without edit access.
    expect(wrapper.find('[data-testid="script-read-part"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="script-read-sentence"]').text()).not.toBe('')
  })

  it('with edit access the same actions are live', async () => {
    const wrapper = await mountPage()
    for (const testid of ['script-ask', 'script-read-add', 'script-read-part', 'script-read-remove', 'script-body', 'script-run',
      'script-save', 'script-delete', 'script-preview']) {
      expect(wrapper.get(`[data-testid="${testid}"]`).attributes('disabled'), testid).toBeUndefined()
    }
  })

  it('only the owner can send now', async () => {
    runTenantQuerySchedule.mockResolvedValue({ outcome: { status: 'PREVIEW', message: 'Would email 2 addresses.', result: { summary: '3 backorders' } } })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-preview"]').trigger('click')
    await flushPromises()
    expect(runTenantQuerySchedule).toHaveBeenCalledWith({ scheduleId: 'S100', send: false })
    expect(text(wrapper, 'script-preview-message')).toContain('Would email 2 addresses.')
    expect(wrapper.find('[data-testid="script-send-now"]').exists()).toBe(true)
    wrapper.unmount()

    auth.userId = 'U2'
    const other = await mountPage()
    await other.find('[data-testid="script-preview"]').trigger('click')
    await flushPromises()
    expect(other.find('[data-testid="script-send-now"]').exists()).toBe(false)
    expect(text(other, 'script-preview-owner-note')).toBe('Only Aditi Patel can send it now.')
  })

  it('the send preview shows each file\'s header and its first 5 rows, then how many more (DRP-188)', async () => {
    const rows = Array.from({ length: 20 }, (_, index) => [`SKU-${index + 1}`, `LOC-${index + 1}`, index + 1])
    runTenantQuerySchedule.mockResolvedValue({ outcome: { status: 'PREVIEW', message: 'Preview only: nothing was sent.',
      result: { summary: '25 backordered SKUs at 18 locations', files: [
        { name: 'backorders.csv', columns: ['sku', 'location', 'qty'], rowCount: 25, previewRows: rows },
        { name: 'locations.csv', columns: ['location'], rowCount: 2, previewRows: [['LOC-1'], ['LOC-2']] },
      ] } } })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-preview"]').trigger('click')
    await flushPromises()

    expect(text(wrapper, 'script-preview-text')).toBe('25 backordered SKUs at 18 locations')
    const files = wrapper.findAll('[data-testid="script-preview-file"]')
    expect(files).toHaveLength(2)
    expect(files[0]!.text()).toContain('backorders.csv · 25 rows')
    expect(files[0]!.findAll('th').map((th) => th.text())).toEqual(['sku', 'location', 'qty'])
    const shown = files[0]!.findAll('[data-testid="script-preview-row"]')
    expect(shown).toHaveLength(5)
    expect(shown[0]!.findAll('td').map((td) => td.text())).toEqual(['SKU-1', 'LOC-1', '1'])
    expect(shown[4]!.findAll('td').map((td) => td.text())).toEqual(['SKU-5', 'LOC-5', '5'])
    expect(files[0]!.find('[data-testid="query-file-more"]').text()).toBe('… 20 more rows')
    expect(files[1]!.findAll('[data-testid="script-preview-row"]')).toHaveLength(2)
    expect(files[1]!.find('[data-testid="query-file-more"]').exists()).toBe(false)
  })

  it('after Send now the popup still previews the files the send returned, rows and all (DRP-188)', async () => {
    runTenantQuerySchedule
      .mockResolvedValueOnce({ outcome: { status: 'PREVIEW', message: 'Preview only.', result: { summary: '7 rows', files: [] } } })
      .mockResolvedValueOnce({ outcome: { status: 'OK', message: 'Sent.', result: { summary: '7 rows',
        files: [{ name: 'out.csv', columns: ['n'], rows: [[1], [2], [3], [4], [5], [6], [7]] }] } } })
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="script-preview"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="script-send-now"]').trigger('click')
    await flushPromises()
    const file = wrapper.find('[data-testid="script-preview-file"]')
    expect(file.text()).toContain('out.csv · 7 rows')
    expect(file.findAll('[data-testid="script-preview-row"]')).toHaveLength(5)
    expect(file.find('[data-testid="query-file-more"]').text()).toBe('… 2 more rows')
  })

  it('the preview and run icons are the same shared icon action, one size (DRP-188)', async () => {
    const wrapper = await mountPage()
    const previewIcon = wrapper.get('[data-testid="script-preview"]')
    const runIcon = wrapper.get('[data-testid="script-run"]')
    expect(previewIcon.classes()).toEqual(['app-icon-action'])
    expect(runIcon.classes()).toEqual(previewIcon.classes())
  })

  it('a new query with a schedule saves both before it moves to its own page', async () => {
    route.params = {}
    listTenantQuerySchedules.mockResolvedValue({ schedules: [], timeZone: 'UTC' })
    const order: string[] = []
    saveTenantQuerySchedule.mockImplementation(async (payload: Record<string, unknown>) => {
      order.push('schedule')
      return { schedule: schedule({ ...payload } as Partial<TenantQuerySchedule>) }
    })
    replace.mockImplementation(() => { order.push('move') })
    const wrapper = await mountPage()
    const title = wrapper.find('[data-testid="script-name"]')
    title.element.textContent = 'Daily findings'
    await title.trigger('input')
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    await wrapper.find('[data-testid="script-schedule-email-to"]').setValue('ops@krewe.example')
    await wrapper.find('[data-testid="script-schedule-save"]').trigger('click')
    await wrapper.find('[data-testid="script-save"]').trigger('click')
    await flushPromises()
    expect(order).toEqual(['schedule', 'move'])
  })

  it('a new query whose schedule is refused stays on /new, says so, keeps the schedule, and a retry updates rather than creates', async () => {
    // The move to /:id remounts the page (the RouterView key is the full path), so moving after a refused schedule
    // dropped both the refusal and the staged schedule without a word.
    route.params = {}
    listTenantQuerySchedules.mockResolvedValue({ schedules: [], timeZone: 'UTC' })
    saveTenantQuerySchedule.mockRejectedValueOnce(new ApiCallError('Chat space C1 is switched off.'))
    const wrapper = await mountPage()
    const title = wrapper.find('[data-testid="script-name"]')
    title.element.textContent = 'Daily findings'
    await title.trigger('input')
    await wrapper.find('[data-testid="script-fact-schedule"]').trigger('click')
    await wrapper.find('[data-testid="script-schedule-email-to"]').setValue('ops@krewe.example')
    await wrapper.find('[data-testid="script-schedule-save"]').trigger('click')
    await wrapper.find('[data-testid="script-save"]').trigger('click')
    await flushPromises()

    expect(replace).not.toHaveBeenCalled()
    expect(text(wrapper, 'script-page-error')).toBe('The insight is saved, but its schedule step failed: Chat space C1 is switched off.')
    expect(text(wrapper, 'script-fact-sends-to')).toContain('1 address')
    expect(wrapper.find('[data-testid="script-save"]').classes('app-icon-action--dirty')).toBe(true)

    await wrapper.find('[data-testid="script-save"]').trigger('click')
    await flushPromises()
    expect(saveTenantQuery).toHaveBeenLastCalledWith(expect.objectContaining({ tenantQueryId: '900' }))
    expect(saveTenantQuerySchedule).toHaveBeenCalledTimes(2)
    expect(replace).toHaveBeenCalledWith({ name: 'settings-tenant-script', params: { tenantScriptId: '900' } })
  })

  it('a new query runs as it opens: its read starts on the first audit, not a blank one, and is not marked edited', async () => {
    route.params = {}
    listTenantQuerySchedules.mockResolvedValue({ schedules: [], timeZone: 'UTC' })
    // The catalog lands after the draft is built: the untouched starter still picks up the audit.
    let landCatalog: (value: typeof CATALOG) => void = () => {}
    getTenantQueryCatalog.mockReturnValue(new Promise((resolve) => { landCatalog = resolve }))
    const wrapper = await mountPage()
    landCatalog(CATALOG)
    await flushPromises()
    expect(wrapper.find('[data-testid="script-save"]').classes('app-icon-action--dirty')).toBe(false)
    await wrapper.find('[data-testid="script-run"]').trigger('click')
    await flushPromises()
    const sent = runTenantQuery.mock.calls[0]?.[0] as { readSpecJson: string; scriptBody: string }
    expect(JSON.parse(sent.readSpecJson).inputs[0]).toMatchObject({ source: 'auditFindings', auditId: '100510' })
    expect(sent.scriptBody).toContain('input.findings')
  })

  it('a new query opened after the catalog loads also starts on the first audit', async () => {
    route.params = {}
    let landSchedules: (value: unknown) => void = () => {}
    listTenantQuerySchedules.mockReturnValue(new Promise((resolve) => { landSchedules = resolve }))
    const wrapper = await mountPage()
    landSchedules({ schedules: [], timeZone: 'UTC' })
    await flushPromises()
    await wrapper.find('[data-testid="script-run"]').trigger('click')
    await flushPromises()
    const sent = runTenantQuery.mock.calls[0]?.[0] as { readSpecJson: string }
    expect(JSON.parse(sent.readSpecJson).inputs[0].auditId).toBe('100510')
  })

  it('a new insight starts nameless; Save without a name has the mascot say so, then a named one saves and moves', async () => {
    route.name = 'settings-tenant-script-new'
    route.params = {}
    listTenantQuerySchedules.mockResolvedValue({ schedules: [], timeZone: 'UTC' })
    const wrapper = await mountPage()
    const title = wrapper.find('[data-testid="script-name"]')
    // Blank, with "New insight" only as the muted placeholder: it reads as something still to fill in.
    expect(title.text()).toBe('')
    expect(title.attributes('data-placeholder')).toBe('New insight')
    expect(title.classes()).toContain('static-page-inline-edit-title--empty')

    const save = wrapper.find('[data-testid="script-save"]')
    expect(save.attributes('disabled')).toBeUndefined()
    await save.trigger('click')
    await flushPromises()
    expect(saveTenantQuery).not.toHaveBeenCalled()
    expect(useMascotStore().nudgeText).toBe('An insight needs a name before it saves. Type one in the title at the top.')
    expect(document.activeElement).toBe(title.element)

    title.element.textContent = 'Open findings'
    await title.trigger('input')
    expect(title.classes()).not.toContain('static-page-inline-edit-title--empty')
    expect(wrapper.find('[data-testid="script-save-blocked"]').exists()).toBe(false)
    await save.trigger('click')
    await flushPromises()
    expect(saveTenantQuery).toHaveBeenCalledWith(expect.objectContaining({ queryName: 'Open findings' }))
    expect(replace).toHaveBeenCalledWith({ name: 'settings-tenant-script', params: { tenantScriptId: '900' } })
    expect(saveTenantQuerySchedule).not.toHaveBeenCalled()
  })
})
