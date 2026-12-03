import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { config, flushPromises, mount } from '@vue/test-utils'

const list = vi.hoisted(() => vi.fn())
const route = vi.hoisted(() => ({
  fullPath: '/schemas/library',
}))
const routerLinkStub = vi.hoisted(() => ({
  props: ['to'],
  template: '<a :data-to="typeof to === \'string\' ? to : JSON.stringify(to)"><slot /></a>',
}))
const authState = vi.hoisted(() => ({
  sessionInfo: {
    userId: 'john.doe',
    isSuperAdmin: false,
    canEditActiveTenantData: true,
    availableTenants: [] as Array<{ userGroupId: string; label?: string }>,
  },
}))

vi.mock('vue-router', () => ({
  RouterLink: routerLinkStub,
  useRoute: () => route,
}))

vi.mock('../../../lib/api/facade', () => ({
  jsonSchemaFacade: {
    list,
  },
}))

const permissionsShape = {
  get canEditTenantSettings() {
    return authState.sessionInfo.canEditActiveTenantData === true || authState.sessionInfo.isSuperAdmin === true
  },
  get canManageGlobalSettings() {
    return authState.sessionInfo.isSuperAdmin === true
  },
  get canViewTenantSettings() {
    return Boolean(authState.sessionInfo.userId)
  },
  get canRunActiveTenantReconciliation() {
    return authState.sessionInfo.canEditActiveTenantData === true || authState.sessionInfo.isSuperAdmin === true
  },
}

vi.mock('../../../stores/auth', () => ({
  useAuthStore: () => ({ ...authState, sessionInfo: authState.sessionInfo }),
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

import JsonSchemaBrowsePage from '../JsonSchemaBrowsePage.vue'

describe('JsonSchemaBrowsePage', () => {
  // AppActionLink resolves RouterLink globally (the app registers it through the router plugin).
  const previousComponents = config.global.components
  beforeAll(() => {
    config.global.components = { ...previousComponents, RouterLink: routerLinkStub }
  })
  afterAll(() => {
    config.global.components = previousComponents
  })

  beforeEach(() => {
    route.fullPath = '/schemas/library'
    list.mockReset()
    authState.sessionInfo = {
      userId: 'john.doe',
      isSuperAdmin: false,
      canEditActiveTenantData: true,
      availableTenants: [],
    }
    list.mockResolvedValue({
      schemas: Array.from({ length: 7 }, (_, index) => ({
        jsonSchemaId: `schema-${index + 1}`,
        schemaName: `Schema ${index + 1}`,
        description: `Description ${index + 1}`,
        systemEnumId: index % 2 === 0 ? 'DarSysOms' : 'DarSysShopify',
        systemLabel: index % 2 === 0 ? 'OMS' : 'SHOPIFY',
        statusId: 'Active',
        lastUpdatedStamp: '2026-04-08T10:00:00Z',
      })),
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 7, pageCount: 1 },
    })
  })

  it('renders a dashboard-style schema list with edit links and a create workflow entry', async () => {
    const wrapper = mount(JsonSchemaBrowsePage)
    await flushPromises()

    expect(wrapper.find('.static-page-frame').exists()).toBe(true)
    expect(wrapper.text()).toContain('Schema Library')
    expect(wrapper.text()).not.toContain('Review saved schemas and launch the guided flow for new schema uploads.')
    expect(wrapper.text()).not.toContain('Open an existing schema to refine its field list or start a new upload.')
    expect(wrapper.text()).toContain('Description 1')
    expect(wrapper.text()).toContain('Description 5')
    expect(wrapper.text()).not.toContain('Description 6')
    expect(wrapper.text()).not.toContain('Schema 1')
    expect(wrapper.text()).not.toContain('Active')
    expect(wrapper.text()).not.toContain('Unknown status')
    expect(wrapper.findAll('[data-testid="schema-library-tile"]')).toHaveLength(5)
    expect(wrapper.get('[data-testid="schema-library-more"]').text()).toBe('More...')
    expect(JSON.parse(wrapper.get('[data-testid="schema-library-create"]').attributes('data-to') ?? '{}')).toEqual({
      name: 'schemas-create',
    })
    expect(JSON.parse(wrapper.get('[data-testid="schema-library-tile"]').attributes('data-to') ?? '{}')).toEqual({
      name: 'schemas-editor',
      params: {
        jsonSchemaId: 'schema-1',
      },
    })

    await wrapper.get('[data-testid="schema-library-more"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Description 6')
    expect(wrapper.text()).toContain('Description 7')
    expect(wrapper.findAll('[data-testid="schema-library-tile"]')).toHaveLength(7)
  })

  // A list cut short says so: a schema past the page would otherwise be missing without a word.
  it('says so when it holds fewer schemas than the tenant has', async () => {
    list.mockResolvedValueOnce({
      schemas: [{ jsonSchemaId: 'schema-1', schemaName: 'Schema 1', description: 'Description 1', systemEnumId: 'DarSysOms',
        systemLabel: 'OMS', statusId: 'Active', lastUpdatedStamp: '2026-04-08T10:00:00Z' }],
      pagination: { pageIndex: 0, pageSize: 100, totalCount: 140, pageCount: 2 },
    })
    const wrapper = mount(JsonSchemaBrowsePage)
    await flushPromises()
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 100 }), expect.any(AbortSignal))
    expect(wrapper.get('.section-note').text()).toBe('Showing 1 of 140 schemas.')
  })

  it('stays quiet when every schema is on the page', async () => {
    const wrapper = mount(JsonSchemaBrowsePage)
    await flushPromises()
    expect(wrapper.find('.section-note').exists()).toBe(false)
  })

  it('falls back to schemaName when description is missing or blank', async () => {
    list.mockResolvedValueOnce({
      schemas: [
        {
          jsonSchemaId: 'schema-1',
          schemaName: 'Fallback Schema Name',
          description: '   ',
          systemEnumId: 'DarSysOms',
          systemLabel: 'OMS',
          statusId: 'Active',
          lastUpdatedStamp: '2026-04-08T10:00:00Z',
        },
      ],
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(JsonSchemaBrowsePage)
    await flushPromises()

    expect(wrapper.text()).toContain('Fallback Schema Name')
    expect(wrapper.text()).not.toContain('Active')
  })

  it('shows an inline create action when there are no saved schemas', async () => {
    list.mockResolvedValueOnce({
      schemas: [],
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 0, pageCount: 1 },
    })

    const wrapper = mount(JsonSchemaBrowsePage)
    await flushPromises()

    expect(wrapper.text()).toContain('No schemas saved yet')
    expect(wrapper.find('[data-testid="schema-library-create"]').exists()).toBe(false)
    expect(JSON.parse(wrapper.get('[data-testid="schema-library-empty-create"]').attributes('data-to') ?? '{}')).toEqual({
      name: 'schemas-create',
    })
    expect(wrapper.get('[data-testid="schema-library-empty-create"]').attributes('aria-disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="schema-library-empty-create"]').attributes('data-needs')).toBe('edit')
  })

  it('does not render tenant labels on schema tiles for super-admin sessions', async () => {
    authState.sessionInfo = {
      userId: 'john.doe',
      isSuperAdmin: true,
      canEditActiveTenantData: true,
      availableTenants: [{ userGroupId: 'KREWE', label: 'Krewe' }],
    }
    list.mockResolvedValueOnce({
      schemas: [
        {
          jsonSchemaId: 'schema-1',
          schemaName: 'Schema 1',
          description: 'Description 1',
          systemEnumId: 'DarSysOms',
          systemLabel: 'OMS',
          companyUserGroupId: 'KREWE',
          statusId: 'Active',
          lastUpdatedStamp: '2026-04-08T10:00:00Z',
        },
      ],
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(JsonSchemaBrowsePage)
    await flushPromises()

    expect(wrapper.get('[data-testid="schema-library-tile"]').text()).toContain('Description 1')
    expect(wrapper.get('[data-testid="schema-library-tile"]').text()).not.toContain('Krewe')
  })

  it('keeps saved schemas visible and the create action disabled, not removed, for view-only tenants', async () => {
    authState.sessionInfo = {
      userId: 'john.doe',
      isSuperAdmin: false,
      canEditActiveTenantData: false,
      availableTenants: [],
    }

    const wrapper = mount(JsonSchemaBrowsePage)
    await flushPromises()

    expect(wrapper.findAll('[data-testid="schema-library-tile"]')).toHaveLength(5)
    const create = wrapper.get('[data-testid="schema-library-create"]')
    expect(create.attributes('aria-disabled')).toBe('true')
    expect(create.attributes('href')).toBeUndefined()
    expect(create.attributes('data-to')).toBeUndefined()
    expect(create.attributes('data-needs')).toBe('edit')
    expect(create.text()).toBe('Create New Schema')
    expect(wrapper.find('[data-testid="schema-library-empty-create"]').exists()).toBe(false)
  })

  it('keeps the empty-library create action disabled, not removed, for view-only tenants', async () => {
    authState.sessionInfo = {
      userId: 'john.doe',
      isSuperAdmin: false,
      canEditActiveTenantData: false,
      availableTenants: [],
    }
    list.mockResolvedValueOnce({
      schemas: [],
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 0, pageCount: 1 },
    })

    const wrapper = mount(JsonSchemaBrowsePage)
    await flushPromises()

    const create = wrapper.get('[data-testid="schema-library-empty-create"]')
    expect(create.attributes('aria-disabled')).toBe('true')
    expect(create.attributes('href')).toBeUndefined()
    expect(create.attributes('data-to')).toBeUndefined()
    expect(create.attributes('data-needs')).toBe('edit')
    expect(wrapper.find('[data-testid="schema-library-create"]').exists()).toBe(false)
  })
})
