import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { TenantQuery } from '../../../lib/api/scriptTypes'
import { ApiCallError } from '../../../lib/api/client'
import { invalidateReadCache } from '../../../lib/api/readCache'

const listTenantQueries = vi.hoisted(() => vi.fn())
const saveTenantQueryPins = vi.hoisted(() => vi.fn())
const permissions = vi.hoisted(() => ({ canEditTenantSettings: true }))

vi.mock('../../../lib/api/facade', () => ({
  scriptFacade: { listTenantQueries, saveTenantQueryPins },
}))
vi.mock('../../../stores/permissions', () => ({
  usePermissionsStore: () => permissions,
}))
vi.mock('vue-router', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    RouterLink: defineComponent({
      props: { to: { type: [String, Object], required: true } },
      setup(props, { slots }) {
        return () => h('a', { 'data-to': JSON.stringify(props.to) }, slots.default?.())
      },
    }),
  }
})

import { RouterLink } from 'vue-router'
import InsightsPage from '../InsightsPage.vue'

const read = (source: string) => JSON.stringify({ inputs: [{ name: 'rows', source }] })

const query = (tenantQueryId: string, queryName: string, readSpecJson: string | null): TenantQuery => ({
  tenantQueryId, queryName, description: null, readSpecJson, readText: null, scriptBody: "'x'", sampleInputJson: null,
  isActive: true, ownerUserId: 'U1',
})

const QUERIES = [
  query('100', 'Open findings', read('auditFindings')),
  query('200', 'Unmatched orders', read('runResult')),
  query('300', 'Open backorders', read('dataset')),
  query('400', 'Refund total', null),
  query('500', 'Broken read', '{not json'),
  query('600', 'Late payments', read('dataset')),
]

async function mountPage() {
  // AppActionLink resolves RouterLink globally (the app registers it through the router plugin).
  const wrapper = mount(InsightsPage, { attachTo: document.body, global: { components: { RouterLink } } })
  await flushPromises()
  return wrapper
}

const tileNames = (wrapper: VueWrapper, testid: string) =>
  wrapper.find(`[data-testid="${testid}"]`).findAll('.static-page-tile').map((tile) => tile.text())

const sectionTitles = (wrapper: VueWrapper) => wrapper.findAll('.static-page-section-heading').map((title) => title.text())

async function drop(wrapper: VueWrapper, testid: string, tenantQueryId: string) {
  const dataTransfer = { getData: () => tenantQueryId }
  await wrapper.find(`[data-testid="${testid}"]`).trigger('drop', { dataTransfer })
  await flushPromises()
}

describe('InsightsPage (/insights)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    invalidateReadCache()
    permissions.canEditTenantSettings = true
    document.body.replaceChildren()
    listTenantQueries.mockResolvedValue({ queries: QUERIES, library: [], limits: {}, pinnedQueryIds: ['600', '200'] })
    saveTenantQueryPins.mockImplementation(async ({ pinnedQueryIds }: { pinnedQueryIds: string[] }) => ({ pinnedQueryIds }))
  })

  it('shows the pins in pin order, name only', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('h1').text()).toBe('Insights')
    expect(tileNames(wrapper, 'pinned-queries')).toEqual(['Late payments', 'Unmatched orders'])
    expect(wrapper.find('[data-testid="pinned-empty-state"]').exists()).toBe(false)
  })

  it('offers the drop hint when nothing is pinned, and drops pins of deleted queries', async () => {
    listTenantQueries.mockResolvedValue({ queries: QUERIES, library: [], limits: {}, pinnedQueryIds: ['999'] })
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="pinned-empty-state"]').text()).toBe('drag and drop insights to pin')
  })

  it('groups the rest by what they read, script only last, and hides an empty group', async () => {
    const wrapper = await mountPage()
    expect(tileNames(wrapper, 'query-group-audit-findings')).toEqual(['Open findings'])
    expect(tileNames(wrapper, 'query-group-kept-records')).toEqual(['Open backorders'])
    expect(tileNames(wrapper, 'query-group-script-only')).toEqual(['Refund total', 'Broken read'])
    // Unmatched orders is the only run-result query and it is pinned.
    expect(wrapper.find('[data-testid="query-group-run-results"]').exists()).toBe(false)
    expect(sectionTitles(wrapper)).toEqual(['Pinned Insights', 'Audit insights · 1', 'Kept records · 1', 'Script only · 2'])
  })

  it("files an audit's morning report with its findings, as one audit-insights group", async () => {
    const queries = [query('100', 'Open findings', read('auditFindings')), query('700', 'NetSuite report', read('auditReport'))]
    listTenantQueries.mockResolvedValue({ queries, library: [], limits: {}, pinnedQueryIds: [] })
    const wrapper = await mountPage()
    expect(tileNames(wrapper, 'query-group-audit-findings')).toEqual(['Open findings', 'NetSuite report'])
    expect(wrapper.find('[data-testid="query-group-script-only"]').exists()).toBe(false)
    expect(sectionTitles(wrapper)).toEqual(['Pinned Insights', 'Audit insights · 2'])
  })

  it('links each tile to its query', async () => {
    const wrapper = await mountPage()
    const tile = wrapper.find('[data-query-id="100"]')
    expect(JSON.parse(tile.attributes('data-to')!)).toEqual({ name: 'settings-tenant-script', params: { tenantScriptId: '100' } })
    expect(tile.attributes('draggable')).toBe('true')
  })

  it('pins a query dropped on Pinned Insights at the end, and unpins one dropped on a group', async () => {
    const wrapper = await mountPage()
    await drop(wrapper, 'pinned-queries', '100')
    expect(saveTenantQueryPins).toHaveBeenLastCalledWith({ pinnedQueryIds: ['600', '200', '100'] })
    expect(tileNames(wrapper, 'pinned-queries')).toEqual(['Late payments', 'Unmatched orders', 'Open findings'])
    expect(wrapper.find('[data-testid="query-group-audit-findings"]').exists()).toBe(false)

    await drop(wrapper, 'query-group-kept-records', '600')
    expect(saveTenantQueryPins).toHaveBeenLastCalledWith({ pinnedQueryIds: ['200', '100'] })
    expect(tileNames(wrapper, 'query-group-kept-records')).toEqual(['Open backorders', 'Late payments'])
  })

  it('ignores a drop that is not one of the queries', async () => {
    const wrapper = await mountPage()
    await drop(wrapper, 'pinned-queries', 'saved-run:100')
    expect(saveTenantQueryPins).not.toHaveBeenCalled()
  })

  it('puts the pins back when the save fails, and says why rather than springing back without a word', async () => {
    saveTenantQueryPins.mockRejectedValue(new ApiCallError('Pins are read-only right now.'))
    const wrapper = await mountPage()
    await drop(wrapper, 'pinned-queries', '100')
    expect(saveTenantQueryPins).toHaveBeenCalledWith({ pinnedQueryIds: ['600', '200', '100'] })
    expect(tileNames(wrapper, 'pinned-queries')).toEqual(['Late payments', 'Unmatched orders'])
    expect(tileNames(wrapper, 'query-group-audit-findings')).toEqual(['Open findings'])
    expect(wrapper.text()).toContain('Pins are read-only right now.')

    saveTenantQueryPins.mockImplementation(async ({ pinnedQueryIds }: { pinnedQueryIds: string[] }) => ({ pinnedQueryIds }))
    await drop(wrapper, 'pinned-queries', '100')
    expect(wrapper.text()).not.toContain('Pins are read-only right now.')
  })

  it('offers New insight to editors; viewers see it disabled and still pin', async () => {
    const wrapper = await mountPage()
    const create = wrapper.find('[data-testid="query-new"]')
    expect(create.text()).toBe('New insight')
    expect(JSON.parse(create.attributes('data-to')!)).toEqual({ name: 'settings-tenant-script-new' })
    expect(create.attributes('aria-disabled')).toBeUndefined()
    expect(create.attributes('data-needs')).toBe('edit')

    permissions.canEditTenantSettings = false
    const viewer = await mountPage()
    const disabled = viewer.get('[data-testid="query-new"]')
    expect(disabled.text()).toBe('New insight')
    expect(disabled.attributes('aria-disabled')).toBe('true')
    expect(disabled.attributes('href')).toBeUndefined()
    expect(disabled.attributes('data-to')).toBeUndefined()
    expect(disabled.attributes('data-needs')).toBe('edit')
    await drop(viewer, 'pinned-queries', '100')
    expect(saveTenantQueryPins).toHaveBeenLastCalledWith({ pinnedQueryIds: ['600', '200', '100'] })
  })

  it('says so when there are no queries', async () => {
    listTenantQueries.mockResolvedValue({ queries: [], library: [], limits: {} })
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="queries-empty"]').text()).toBe('No insights yet.')
    expect(wrapper.find('[data-testid="pinned-queries"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="query-new"]').exists()).toBe(true)
  })

  it('draws the last visit\'s queries at once on a revisit, then the fresh answer (DAR-UI-170)', async () => {
    (await mountPage()).unmount()

    let answer: (value: unknown) => void = () => {}
    listTenantQueries.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    const revisit = mount(InsightsPage, { attachTo: document.body, global: { components: { RouterLink } } })
    await flushPromises()
    expect(revisit.find('[data-testid="page-loading"]').exists()).toBe(false)
    expect(tileNames(revisit, 'pinned-queries')).toEqual(['Late payments', 'Unmatched orders'])

    answer({ queries: QUERIES, library: [], limits: {}, pinnedQueryIds: ['100'] })
    await flushPromises()
    expect(tileNames(revisit, 'pinned-queries')).toEqual(['Open findings'])
    expect(listTenantQueries).toHaveBeenCalledTimes(2)
  })

  it('shows the load error', async () => {
    listTenantQueries.mockRejectedValue(new ApiCallError('Not allowed'))
    const wrapper = await mountPage()
    expect(wrapper.text()).toContain('Not allowed')
    expect(wrapper.find('[data-testid="pinned-queries"]').exists()).toBe(false)
  })
})
