import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { config, flushPromises, mount } from '@vue/test-utils'
import { RouterLink } from 'vue-router'

const route = vi.hoisted(() => ({
  params: { omsRestSourceConfigId: 'krewe-oms' } as Record<string, string>,
  fullPath: '/settings/hotwax/auth/krewe-oms',
}))

const listOmsRestSourceConfigs = vi.hoisted(() => vi.fn())
const deleteOmsRestSourceConfig = vi.hoisted(() => vi.fn())
const testSourceConnection = vi.hoisted(() => vi.fn())
const listSourceConfigEndpoints = vi.hoisted(() => vi.fn())
const push = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const authState = vi.hoisted(() => ({
  sessionInfo: {
    userId: 'john.doe',
    isSuperAdmin: false,
    canEditActiveTenantData: true,
    activeTenantUserGroupId: 'KREWE',
  },
}))

vi.mock('vue-router', () => ({
  RouterLink: {
    props: ['to'],
    template: '<a :data-to="typeof to === \'string\' ? to : JSON.stringify(to)" v-bind="$attrs"><slot /></a>',
  },
  useRoute: () => route,
  useRouter: () => ({
    push,
  }),
}))

vi.mock('../../../lib/api/facade', () => ({
  settingsFacade: {
    listOmsRestSourceConfigs,
    deleteOmsRestSourceConfig,
    listBinnedConnections: async () => ({ ok: true, messages: [], errors: [], connections: [], windowDays: 14 }),
    testSourceConnection,
    listSourceConfigEndpoints,
  },
}))

const permissionsShape = {
    get canEditTenantSettings() {
      return authState.sessionInfo.canEditActiveTenantData === true || authState.sessionInfo.isSuperAdmin === true
    },
    get canManageConnections() {
      const s = authState.sessionInfo as Record<string, unknown>
      return s.canEditActiveTenantData === true || s.canRunActiveTenantReconciliation === true || s.isSuperAdmin === true
    },
    get canManageGlobalSettings() {
      return authState.sessionInfo.isSuperAdmin === true
    },
    get canViewTenantSettings() {
      return Boolean(authState.sessionInfo.userId)
    },
  
  get canRunActiveTenantReconciliation() {
    return ((authState.sessionInfo as Record<string, unknown>)?.canEditActiveTenantData === true ||
      (authState.sessionInfo as Record<string, unknown>)?.isSuperAdmin === true ||
      (authState.sessionInfo as Record<string, unknown>)?.canRunActiveTenantReconciliation === true)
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

import { ApiCallError } from '../../../lib/api/client'
import OmsRestSourceDashboardPage from '../OmsRestSourceDashboardPage.vue'
import { isModalOpen } from '../../../lib/dialogLayer'
import { resolveExplainTarget } from '../../../lib/mascotTargets'

function dashboardListResponse() {
  return {
    ok: true,
    messages: [],
    errors: [],
    omsRestSourceConfigs: [
      {
        omsRestSourceConfigId: 'krewe-oms',
        description: 'Krewe HotWax',
        companyUserGroupId: 'KREWE',
        baseUrl: 'https://oms.example.com',
        authType: 'BEARER',
        timeZone: 'America/Chicago',
        hasUsername: false,
        hasPassword: false,
        hasApiToken: true,
        customHeaderNames: ['X-Tenant'],
        connectTimeoutSeconds: 30,
        readTimeoutSeconds: 60,
        isActive: 'Y',
      },
    ],
    pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
  }
}

describe('OmsRestSourceDashboardPage', () => {
  // AppActionLink resolves RouterLink globally (the app registers it through the router plugin).
  const previousComponents = config.global.components
  beforeAll(() => {
    config.global.components = { ...previousComponents, RouterLink }
  })
  afterAll(() => {
    config.global.components = previousComponents
  })

  beforeEach(() => {
    route.params = { omsRestSourceConfigId: 'krewe-oms' }
    route.fullPath = '/settings/hotwax/auth/krewe-oms'
    listOmsRestSourceConfigs.mockReset()
    deleteOmsRestSourceConfig.mockReset()
    testSourceConnection.mockReset()
    listSourceConfigEndpoints.mockReset()
    // Safety-net default so tests unrelated to the Endpoints section don't have to stub this call;
    // tests that assert on endpoint tiles override it explicitly.
    listSourceConfigEndpoints.mockResolvedValue({ ok: true, messages: [], errors: [], endpoints: [] })
    push.mockReset()
    authState.sessionInfo = {
      userId: 'john.doe',
      isSuperAdmin: false,
      canEditActiveTenantData: true,
      activeTenantUserGroupId: 'KREWE',
    }
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('opens a HotWax auth dashboard with endpoint management and an edit icon', async () => {
    listOmsRestSourceConfigs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      omsRestSourceConfigs: [
        {
          omsRestSourceConfigId: 'krewe-oms',
          description: 'Krewe HotWax',
          companyUserGroupId: 'KREWE',
          baseUrl: 'https://oms.example.com',
          authType: 'BEARER',
          timeZone: 'America/Chicago',
          hasUsername: false,
          hasPassword: false,
          hasApiToken: true,
          customHeaderNames: ['X-Tenant'],
          connectTimeoutSeconds: 30,
          readTimeoutSeconds: 60,
          isActive: 'Y',
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })
    listSourceConfigEndpoints.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      endpoints: [{ systemEnumId: 'OMS_ORDERS', endpointLabel: 'Orders API', isEnabled: true }],
    })

    const wrapper = mount(OmsRestSourceDashboardPage)
    await flushPromises()

    expect(listOmsRestSourceConfigs).toHaveBeenCalledWith({ pageIndex: 0, pageSize: 200 }, expect.any(AbortSignal))
    expect(listSourceConfigEndpoints).toHaveBeenCalledWith(
      { configTypeEnumId: 'SCFG_HOTWAX_OMS', configId: 'krewe-oms' },
      expect.any(AbortSignal),
    )
    // S99-130: the record page shape, the name then the facts strip (no Auth heading).
    expect(wrapper.get('.static-record-title h1').text()).toBe('Krewe HotWax')
    expect(wrapper.text()).toContain('Endpoints')
    expect(wrapper.text()).toContain('https://oms.example.com')
    expect(wrapper.text()).toContain('Timezone')
    expect(wrapper.text()).toContain('America/Chicago')

    // Every label on the rendered page has a mascot answer (the markup sweep in mascotTargets.page.spec cannot see
    // labels the shared ConnectionDashboard draws from data). Active and Username carry their own v-explain.
    const labels = wrapper.findAll('.static-page-summary-label, .static-page-section-heading')
      .map((label) => [label.element, label.text().trim()] as const)
    expect(labels.length).toBeGreaterThan(4)
    const unanswered = labels
      .filter(([element, text]) => !['Active', 'Username'].includes(text) && !resolveExplainTarget(element))
      .map(([, text]) => text)
    expect(unanswered).toEqual([])
    const summaryCards = wrapper.findAll('.static-fact')
    expect(summaryCards.map((card) => card.find('.static-page-summary-label').text())).toEqual([
      'Config ID',
      'Base URL',
      'Active',
      'Timezone',
    ])
    const timezoneCard = summaryCards.find((card) => card.text().includes('Timezone'))
    expect(timezoneCard?.classes()).toContain('static-fact--wide')
    expect(wrapper.text()).not.toContain('Auth Type')
    expect(wrapper.text()).not.toContain('BEARER')
    // The registry only supplies a label (no method/path/response-schema) -- the tile shows
    // exactly that, not a fabricated meta line built from data the registry doesn't provide.
    expect(wrapper.get('[data-testid="oms-endpoint-tile"]').text()).toBe('Orders API')

    const editAction = wrapper.get('[data-testid="oms-auth-edit-action"]')
    expect(editAction.classes()).toContain('app-icon-action')
    expect(editAction.attributes('aria-label')).toBe('Edit HotWax Auth')
    expect(editAction.attributes('data-to')).toContain('"name":"settings-oms-edit"')
    expect(editAction.attributes('data-to')).toContain('"omsRestSourceConfigId":"krewe-oms"')

    const footerActions = wrapper.get('.static-page-actions')
    const deleteAction = wrapper.get('[data-testid="delete-oms-rest-source"]')
    const backAction = wrapper.get('[data-testid="back-oms-rest-source"]')

    expect(deleteAction.attributes('aria-label')).toBe('Delete HotWax source')
    expect(deleteAction.classes()).toContain('app-icon-action')
    expect(deleteAction.classes()).toContain('app-icon-action--large')
    expect(deleteAction.classes()).toContain('app-icon-action--danger')
    expect(deleteAction.element.closest('.static-page-actions')).toBe(footerActions.element)
    expect(deleteAction.element.closest('.static-page-board')).toBeNull()
    expect(backAction.attributes('aria-label')).toBe('Back to HotWax Settings')
    expect(backAction.classes()).toContain('app-icon-action')
    expect(backAction.classes()).toContain('app-icon-action--large')
    expect(backAction.attributes('data-to')).toBe('/settings/hotwax')
    expect(backAction.element.closest('.static-page-actions')).toBe(footerActions.element)
    expect(backAction.element.closest('.static-page-board')).toBeNull()
    const footerActionRow = wrapper.get('.settings-dashboard-footer-row')
    expect([...footerActionRow.element.children].map((child) => child.getAttribute('data-testid'))).toEqual([
      'back-oms-rest-source',
      'diagnose-oms-rest-source',
      'delete-oms-rest-source',
    ])
  })

  it('deletes a HotWax source from the bottom trash action after confirmation', async () => {
    listOmsRestSourceConfigs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      omsRestSourceConfigs: [
        {
          omsRestSourceConfigId: 'krewe-oms',
          description: 'Krewe HotWax',
          companyUserGroupId: 'KREWE',
          baseUrl: 'https://oms.example.com',
          authType: 'BEARER',
          isActive: 'Y',
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })
    deleteOmsRestSourceConfig.mockResolvedValue({
      ok: true,
      messages: ['Deleted HotWax source krewe-oms.'],
      errors: [],
      deleted: true,
      deletedOmsRestSourceConfigId: 'krewe-oms',
    })
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)

    const wrapper = mount(OmsRestSourceDashboardPage)
    await flushPromises()

    await wrapper.get('[data-testid="delete-oms-rest-source"]').trigger('click')
    await flushPromises()

    expect(confirmSpy).toHaveBeenCalledWith('Delete HotWax source "Krewe HotWax"? Moves to the bin for 14 days.')
    expect(deleteOmsRestSourceConfig).toHaveBeenCalledWith({ omsRestSourceConfigId: 'krewe-oms' })
    expect(push).toHaveBeenCalledWith('/settings/hotwax')
  })

  it('shows no endpoint tiles when no HotWax endpoints are enabled', async () => {
    // Gating now comes entirely from the registry's per-endpoint isEnabled flag, not the legacy
    // canReadOrders column -- a disabled registry row is what drives the empty state.
    listOmsRestSourceConfigs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      omsRestSourceConfigs: [
        {
          omsRestSourceConfigId: 'krewe-oms',
          description: 'Krewe HotWax',
          companyUserGroupId: 'KREWE',
          baseUrl: 'https://oms.example.com',
          authType: 'BEARER',
          isActive: 'Y',
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })
    listSourceConfigEndpoints.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      endpoints: [{ systemEnumId: 'OMS_ORDERS', endpointLabel: 'Orders API', isEnabled: false }],
    })

    const wrapper = mount(OmsRestSourceDashboardPage)
    await flushPromises()

    expect(wrapper.find('[data-testid="oms-endpoint-tile"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="oms-endpoint-configs"]').text()).toContain('No available endpoints')
  })

  it('shows a loading note for endpoints while the registry fetch is in flight, not an empty state', async () => {
    // A read-only surface that shows "No available endpoints" before the fetch has even resolved
    // would tell an operator the config can do nothing -- a confident wrong answer. It must show
    // nothing-yet instead.
    listOmsRestSourceConfigs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      omsRestSourceConfigs: [
        {
          omsRestSourceConfigId: 'krewe-oms',
          description: 'Krewe HotWax',
          companyUserGroupId: 'KREWE',
          baseUrl: 'https://oms.example.com',
          authType: 'BEARER',
          isActive: 'Y',
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })
    let resolveEndpoints: ((value: unknown) => void) | undefined
    listSourceConfigEndpoints.mockReturnValue(new Promise((resolve) => { resolveEndpoints = resolve }))

    const wrapper = mount(OmsRestSourceDashboardPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Loading endpoints')
    expect(wrapper.find('[data-testid="oms-endpoint-tile"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="oms-endpoint-configs"]').exists()).toBe(false)

    resolveEndpoints?.({
      ok: true,
      messages: [],
      errors: [],
      endpoints: [{ systemEnumId: 'OMS_ORDERS', endpointLabel: 'Orders API', isEnabled: true }],
    })
    await flushPromises()

    expect(wrapper.text()).not.toContain('Loading endpoints')
    expect(wrapper.get('[data-testid="oms-endpoint-tile"]').text()).toBe('Orders API')
  })

  it('shows an error instead of a false empty state when the endpoint registry fetch fails', async () => {
    listOmsRestSourceConfigs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      omsRestSourceConfigs: [
        {
          omsRestSourceConfigId: 'krewe-oms',
          description: 'Krewe HotWax',
          companyUserGroupId: 'KREWE',
          baseUrl: 'https://oms.example.com',
          authType: 'BEARER',
          isActive: 'Y',
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })
    listSourceConfigEndpoints.mockRejectedValue(new ApiCallError('Unable to reach the endpoint registry.', 500))

    const wrapper = mount(OmsRestSourceDashboardPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Unable to reach the endpoint registry.')
    expect(wrapper.find('[data-testid="oms-endpoint-tile"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="oms-endpoint-configs"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('No available endpoints')
  })

  it('keeps the dashboard readable with the edit and delete icons disabled for view-only users', async () => {
    authState.sessionInfo = {
      userId: 'john.doe',
      isSuperAdmin: false,
      canEditActiveTenantData: false,
      activeTenantUserGroupId: 'KREWE',
    }
    listOmsRestSourceConfigs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      omsRestSourceConfigs: [
        {
          omsRestSourceConfigId: 'krewe-oms',
          description: 'Krewe HotWax',
          companyUserGroupId: 'KREWE',
          baseUrl: 'https://oms.example.com',
          authType: 'NONE',
          isActive: 'Y',
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(OmsRestSourceDashboardPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Krewe HotWax')
    const editAction = wrapper.get('[data-testid="oms-auth-edit-action"]')
    expect(editAction.attributes('aria-disabled')).toBe('true')
    expect(editAction.attributes('href')).toBeUndefined()
    expect(editAction.attributes('data-needs')).toBe('run')
    const deleteAction = wrapper.get('[data-testid="delete-oms-rest-source"]')
    expect(deleteAction.attributes('disabled')).toBeDefined()
    expect(deleteAction.attributes('data-needs')).toBe('run')
    expect(wrapper.find('[data-testid="back-oms-rest-source"]').exists()).toBe(true)
    // No separate list action: back already returns to /settings/hotwax, and the Shopify
    // dashboard has no such button — the two detail pages carry the same footer.
    expect(wrapper.find('[data-testid="list-oms-rest-sources"]').exists()).toBe(false)
  })
  it('runs connection diagnostics from the footer against the OMS connector', async () => {
    listOmsRestSourceConfigs.mockResolvedValue(dashboardListResponse())
    testSourceConnection.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      available: true,
      connectionOk: true,
      nextStage: null,
      checks: [
        { key: 'credential', label: 'Credential readable', status: 'PASS' },
        { key: 'reachable', label: 'Base URL reachable', status: 'PASS', durationMillis: 63 },
        { key: 'auth', label: 'Credentials accepted', status: 'PASS' },
        { key: 'ordersRead', label: 'Orders readable', status: 'PASS', detail: '1 order returned' },
      ],
    })

    const wrapper = mount(OmsRestSourceDashboardPage)
    await flushPromises()

    await wrapper.get('[data-testid="diagnose-oms-rest-source"]').trigger('click')
    await flushPromises()

    // Staged run: the first call opts in, and this response ends the walk (nextStage null).
    // OMS_GQL, not OMS: the backend resolves this id in the SourceSystemConnector registry, and DAR-BE-052
    // deleted the REST 'OMS' row, so a fresh install answered "not available" (DAR-UI-100).
    expect(testSourceConnection).toHaveBeenCalledWith(
      { systemEnumId: 'OMS_GQL', configId: 'krewe-oms', staged: true },
      expect.any(AbortSignal),
    )
    expect(wrapper.findAll('[data-testid="connection-diagnostics-check"]')).toHaveLength(4)
    expect(wrapper.get('[data-testid="connection-diagnostics-verdict"]').text()).toBe('Connection is valid.')
  })

  it('reports an undecryptable stored credential as a credential fault', async () => {
    // The live production failure: the apiToken cannot be decrypted, so nothing downstream ran.
    listOmsRestSourceConfigs.mockResolvedValue(dashboardListResponse())
    testSourceConnection.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      available: true,
      connectionOk: false,
      nextStage: null,
      checks: [
        { key: 'credential', label: 'Credential readable', status: 'FAIL', detail: 'The stored credentials could not be decrypted.' },
        { key: 'reachable', label: 'Base URL reachable', status: 'SKIP', detail: 'Not attempted.' },
        { key: 'auth', label: 'Credentials accepted', status: 'SKIP', detail: 'Not attempted.' },
        { key: 'ordersRead', label: 'Orders readable', status: 'SKIP', detail: 'Not attempted.' },
      ],
    })

    const wrapper = mount(OmsRestSourceDashboardPage)
    await flushPromises()
    await wrapper.get('[data-testid="diagnose-oms-rest-source"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('The stored credentials could not be decrypted.')
    expect(wrapper.get('[data-testid="connection-diagnostics-verdict"]').text()).toBe('Connection is not usable.')
    expect(wrapper.get('[data-check-key="credential"]').attributes('data-check-status')).toBe('FAIL')
    // The network rows are untested, not broken.
    expect(wrapper.get('[data-check-key="reachable"]').attributes('data-check-status')).toBe('SKIP')
  })

  it('disables the diagnostics action for a read-only tenant', async () => {
    authState.sessionInfo = {
      userId: 'john.doe',
      isSuperAdmin: false,
      canEditActiveTenantData: false,
      activeTenantUserGroupId: 'KREWE',
    }
    listOmsRestSourceConfigs.mockResolvedValue(dashboardListResponse())

    const wrapper = mount(OmsRestSourceDashboardPage)
    await flushPromises()

    const diagnose = wrapper.get('[data-testid="diagnose-oms-rest-source"]')
    expect(diagnose.attributes('disabled')).toBeDefined()
    expect(diagnose.attributes('data-needs')).toBe('run')
  })
  it('blurs the page behind the popup, matching every other popup in the app', async () => {
    // The app never dims behind a popup: it blurs and fades the page itself. The popup is an AppDialog, which puts a
    // modal on the dialog layer, and the app shell takes *--popup-open from it (DAR-UI-166).
    listOmsRestSourceConfigs.mockResolvedValue(dashboardListResponse())
    testSourceConnection.mockResolvedValue({
      ok: true, messages: [], errors: [], available: true, connectionOk: true, nextStage: null,
      checks: [{ key: 'credential', label: 'Credential readable', status: 'PASS' }],
    })

    const wrapper = mount(OmsRestSourceDashboardPage)
    await flushPromises()
    expect(isModalOpen.value).toBe(false)

    await wrapper.get('[data-testid="diagnose-oms-rest-source"]').trigger('click')
    await flushPromises()
    expect(isModalOpen.value).toBe(true)

    wrapper.unmount()
    expect(isModalOpen.value).toBe(false)
  })
  it('carries the same footer actions as the Shopify detail page', async () => {
    // The two connector detail pages are the same surface and should feel the same. HotWax used
    // to carry an extra list action that pointed at /settings/hotwax — the destination the back
    // action beside it already had.
    listOmsRestSourceConfigs.mockResolvedValue(dashboardListResponse())

    const wrapper = mount(OmsRestSourceDashboardPage)
    await flushPromises()

    const footer = wrapper.get('.settings-dashboard-footer-row')
    const actions = [...footer.element.children].map((child) => child.getAttribute('data-testid'))
    expect(actions).toEqual([
      'back-oms-rest-source',
      'diagnose-oms-rest-source',
      'delete-oms-rest-source',
    ])
    // Same shape as ShopifyAuthDashboardPage: back, diagnose, delete — nothing else.
    expect(actions).toHaveLength(3)
  })

  it('shows the last visit\'s config and endpoints at once on a revisit, before the network answers (DAR-UI-051)', async () => {
    listOmsRestSourceConfigs.mockResolvedValue(dashboardListResponse())
    listSourceConfigEndpoints.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      endpoints: [{ systemEnumId: 'OMS_ORDERS', endpointLabel: 'Orders API', isEnabled: true }],
    })
    mount(OmsRestSourceDashboardPage).unmount()
    await flushPromises()

    listOmsRestSourceConfigs.mockReturnValue(new Promise(() => {}))
    listSourceConfigEndpoints.mockReturnValue(new Promise(() => {}))
    const revisit = mount(OmsRestSourceDashboardPage)
    await flushPromises()

    expect(revisit.text()).toContain('Krewe HotWax')
    expect(revisit.text()).toContain('https://oms.example.com')
    expect(revisit.get('[data-testid="oms-endpoint-tile"]').text()).toBe('Orders API')
    expect(revisit.text()).not.toContain('Loading HotWax auth config')
    expect(revisit.text()).not.toContain('Loading endpoints')
  })
})
