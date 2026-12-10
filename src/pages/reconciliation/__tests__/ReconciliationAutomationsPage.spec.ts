import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { config, flushPromises, mount } from '@vue/test-utils'

const route = vi.hoisted(() => ({
  fullPath: '/routines',
}))
const listAutomations = vi.hoisted(() => vi.fn())
const permissions = vi.hoisted(() => ({
  canEditTenantSettings: true,
}))
const routerLinkStub = vi.hoisted(() => ({
  props: ['to'],
  template: '<a :data-to="typeof to === \'string\' ? to : JSON.stringify(to)" v-bind="$attrs"><slot /></a>',
}))

vi.mock('vue-router', () => ({
  RouterLink: routerLinkStub,
  useRoute: () => route,
}))

vi.mock('../../../lib/api/facade', () => ({
  reconciliationFacade: {
    listAutomations,
  },
}))

vi.mock('../../../stores/auth', () => ({
  buildAuthRedirect: (redirect: unknown) => ({ name: 'login', query: { redirect } }),
  useAuthStore: () => ({ sessionInfo: null }),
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

import ReconciliationAutomationsPage from '../ReconciliationAutomationsPage.vue'

function mockAutomationRows() {
  return [
    {
      automationId: 'AUT_ACTIVE_API',
      automationName: 'Daily API orders',
      savedRunId: 'RS_API',
      savedRunName: 'API Orders',
      inputModeLabel: 'API date-range extraction',
      sourceSummary: 'API: OMS via NS_ORDERS -> Shopify via SHOPIFY_ORDERS',
      scheduleSummary: 'Cron: 0 0 6 * * ?',
      active: true,
    },
    {
      automationId: 'AUT_PAUSED_SFTP',
      automationName: 'SFTP inventory',
      savedRunId: 'RS_SFTP',
      savedRunName: 'Inventory SFTP',
      inputModeLabel: 'SFTP file inputs',
      sourceSummary: 'SFTP: OMS via SFTP_OMS -> Shopify via SFTP_SHOPIFY',
      scheduleSummary: 'Cron: 0 0/10 * * * ?',
      active: false,
    },
  ]
}

describe('ReconciliationAutomationsPage', () => {
  // AppActionLink resolves RouterLink globally (the app registers it through the router plugin).
  const previousComponents = config.global.components
  beforeAll(() => {
    config.global.components = { ...previousComponents, RouterLink: routerLinkStub }
  })
  afterAll(() => {
    config.global.components = previousComponents
  })

  beforeEach(() => {
    route.fullPath = '/routines'
    permissions.canEditTenantSettings = true
    listAutomations.mockReset()
    listAutomations.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      automations: mockAutomationRows(),
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 2, pageCount: 1 },
    })
  })

  it('renders routines as main-content tiles that open the selected routine dashboard', async () => {
    const wrapper = mount(ReconciliationAutomationsPage)
    await flushPromises()

    expect(wrapper.find('.static-page-frame').exists()).toBe(true)
    expect(wrapper.text()).toContain('Routines')
    expect(wrapper.text()).toContain('Routine Runs')
    expect(wrapper.findAll('[data-testid="automation-create-action"]')).toHaveLength(1)
    const createAction = wrapper.get('[data-testid="automation-create-action"]')
    expect(createAction.text()).toBe('Create Routine')
    expect(createAction.attributes('aria-disabled')).toBeUndefined()
    expect(JSON.parse(createAction.attributes('data-to') ?? '{}')).toEqual({ name: 'reconciliation-automation-create' })
    expect(createAction.attributes('data-needs')).toBe('edit')
    expect(wrapper.findAll('[data-testid="automation-tile"]')).toHaveLength(2)

    const firstTile = wrapper.get('[data-testid="automation-tile"]')
    expect(firstTile.text()).toBe('Daily API orders')
    expect(JSON.parse(firstTile.attributes('data-to') ?? '{}')).toEqual({
      name: 'reconciliation-automation-dashboard',
      params: { automationId: 'AUT_ACTIVE_API' }
    })
    expect(wrapper.get('[data-testid="saved-automations"]').classes()).toContain('static-page-record-grid--fixed')
    expect(wrapper.text()).not.toContain('Based on API Orders')
    expect(wrapper.text()).not.toContain('API date-range extraction')
    expect(wrapper.text()).not.toContain('Cron: 0 0 6')
    expect(wrapper.find('[data-testid="automation-run-now-AUT_ACTIVE_API"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="automation-delete-AUT_ACTIVE_API"]').exists()).toBe(false)
  })

  it('allows view-only users to open routine dashboards and shows Create Routine disabled (DAR-UI-173)', async () => {
    permissions.canEditTenantSettings = false

    const wrapper = mount(ReconciliationAutomationsPage)
    await flushPromises()

    expect(wrapper.findAll('[data-testid="automation-tile"]')).toHaveLength(2)
    const createActions = wrapper.findAll('[data-testid="automation-create-action"]')
    expect(createActions).toHaveLength(1)
    const createAction = createActions[0]!
    expect(createAction.attributes('aria-disabled')).toBe('true')
    expect(createAction.attributes('href')).toBeUndefined()
    expect(createAction.attributes('data-to')).toBeUndefined()
    expect(createAction.attributes('data-needs')).toBe('edit')
    expect(createAction.text()).toBe('Create Routine')
  })

  it('shows the empty-state Create Routine disabled for view-only users (DAR-UI-173)', async () => {
    permissions.canEditTenantSettings = false
    listAutomations.mockResolvedValueOnce({
      ok: true,
      messages: [],
      errors: [],
      automations: [],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 0, pageCount: 1 },
    })

    const wrapper = mount(ReconciliationAutomationsPage)
    await flushPromises()

    const createAction = wrapper.get('[data-testid="automation-create-action"]')
    expect(createAction.attributes('aria-disabled')).toBe('true')
    expect(createAction.attributes('href')).toBeUndefined()
    expect(createAction.attributes('data-needs')).toBe('edit')
  })

  it('shows the last visit\'s routines at once on a revisit, before the network answers (DAR-UI-051)', async () => {
    mount(ReconciliationAutomationsPage).unmount()
    await flushPromises()

    listAutomations.mockReturnValue(new Promise(() => {}))
    const revisit = mount(ReconciliationAutomationsPage)
    await flushPromises()

    expect(revisit.findAll('[data-testid="automation-tile"]')).toHaveLength(2)
    expect(revisit.find('[data-testid="page-loading"]').exists()).toBe(false)
  })

  it('handles empty and error states', async () => {
    listAutomations.mockResolvedValueOnce({
      ok: true,
      messages: [],
      errors: [],
      automations: [],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 0, pageCount: 1 },
    })
    const emptyWrapper = mount(ReconciliationAutomationsPage)
    await flushPromises()

    expect(emptyWrapper.text()).toContain('No routines')
    expect(emptyWrapper.find('[data-testid="automation-create-action"]').exists()).toBe(true)

    listAutomations.mockRejectedValueOnce(new Error('Unavailable'))
    const errorWrapper = mount(ReconciliationAutomationsPage)
    await flushPromises()

    expect(errorWrapper.text()).toContain('The routines are on autopilot. Somewhere else.')
  })
})
