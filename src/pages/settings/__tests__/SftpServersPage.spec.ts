import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { config, flushPromises, mount } from '@vue/test-utils'

const route = vi.hoisted(() => ({
  fullPath: '/settings/sftp',
}))

const listSftpServers = vi.hoisted(() => vi.fn())
const restoreSftpServer = vi.hoisted(() => vi.fn())
const authState = vi.hoisted(() => ({
  sessionInfo: {
    userId: 'john.doe',
    isSuperAdmin: false,
    canEditActiveTenantData: true,
    activeTenantUserGroupId: 'KREWE',
    availableTenants: [] as Array<{ userGroupId: string; label?: string }>,
  },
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
  settingsFacade: {
    listSftpServers,
    restoreSftpServer,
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

import SftpServersPage from '../SftpServersPage.vue'
import { declarationsFor, rootTokens } from '../../../test/cssRules'

const STYLE = 'src/style.css'

describe('SftpServersPage', () => {
  // AppActionLink (DAR-UI-173) renders RouterLink as a global component, so the stub is registered globally too.
  const previousComponents = config.global.components
  beforeAll(() => {
    config.global.components = { ...previousComponents, RouterLink: routerLinkStub }
  })
  afterAll(() => {
    config.global.components = previousComponents
  })

  beforeEach(() => {
    route.fullPath = '/settings/sftp'
    listSftpServers.mockReset()
    restoreSftpServer.mockReset()
    authState.sessionInfo = {
      userId: 'john.doe',
      isSuperAdmin: false,
      canEditActiveTenantData: true,
      activeTenantUserGroupId: 'KREWE',
      availableTenants: [],
    }
  })

  /** DAR-BE-420: Show archived lists the binned servers too; one opens no page and offers Restore. */
  it('shows binned servers under Show archived and restores one', async () => {
    const server = (id: string, archived = false) => ({
      sftpServerId: id, description: id, companyUserGroupId: 'KREWE', host: 'h', port: 22, username: 'u',
      hasPassword: true, hasPrivateKey: false, ...(archived ? { isArchived: 'Y' } : {}),
    })
    listSftpServers.mockImplementation(async (request: { includeArchived?: boolean }) => ({
      ok: true, messages: [], errors: [],
      servers: request.includeArchived ? [server('live-one'), server('binned-one', true)] : [server('live-one')],
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 1, pageCount: 1 },
    }))
    restoreSftpServer.mockResolvedValue({ ok: true, messages: [], errors: [], restored: true })

    const wrapper = mount(SftpServersPage)
    await flushPromises()
    expect(listSftpServers.mock.calls[0]?.[0]).not.toHaveProperty('includeArchived')
    expect(wrapper.find('[data-testid="settings-archived-tile"]').exists()).toBe(false)

    await wrapper.get('[data-testid="settings-show-archived"]').trigger('click')
    await flushPromises()
    expect(listSftpServers.mock.lastCall?.[0]).toEqual(expect.objectContaining({ includeArchived: true }))
    const binned = wrapper.get('[data-testid="settings-archived-tile"]')
    expect(binned.text()).toContain('binned-one')
    expect(binned.find('a').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="sftp-server-tile"]')).toHaveLength(1)

    const calls = listSftpServers.mock.calls.length
    const restore = binned.get('[data-testid="settings-restore-action"]')
    expect(restore.attributes('disabled')).toBeUndefined()
    expect(restore.attributes('data-needs')).toBe('run')
    await restore.trigger('click')
    await flushPromises()
    expect(restoreSftpServer).toHaveBeenCalledWith({ sftpServerId: 'binned-one' })
    expect(listSftpServers.mock.calls.length).toBeGreaterThan(calls)
  })

  // DAR-UI-173: Restore stays on the binned tile for a member who cannot manage connections, disabled.
  it('shows Restore disabled to a member who cannot manage connections', async () => {
    authState.sessionInfo = { ...authState.sessionInfo, canEditActiveTenantData: false }
    listSftpServers.mockResolvedValue({
      ok: true, messages: [], errors: [],
      servers: [{ sftpServerId: 'binned-one', description: 'binned-one', companyUserGroupId: 'KREWE', host: 'h', port: 22, username: 'u',
        hasPassword: true, hasPrivateKey: false, isArchived: 'Y' }],
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 1, pageCount: 1 },
    })
    const wrapper = mount(SftpServersPage)
    await flushPromises()
    await wrapper.get('[data-testid="settings-show-archived"]').trigger('click')
    await flushPromises()
    const restore = wrapper.get('[data-testid="settings-archived-tile"]').get('[data-testid="settings-restore-action"]')
    expect(restore.attributes('disabled')).toBeDefined()
    expect(restore.attributes('data-needs')).toBe('run')
    await restore.trigger('click')
    await flushPromises()
    expect(restoreSftpServer).not.toHaveBeenCalled()
  })

  it('renders saved SFTP records as dashboard tiles and links the primary action to the workflow', async () => {
    listSftpServers.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      servers: [
        {
          sftpServerId: 'sftp-primary',
          description: 'Primary SFTP',
          companyUserGroupId: 'KREWE',
          host: 'sftp.example.com',
          port: 22,
          username: 'etl-user',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(SftpServersPage)
    await flushPromises()

    expect(wrapper.find('.static-page-frame').exists()).toBe(true)
    expect(wrapper.find('.row-between').exists()).toBe(false)
    expect(wrapper.find('.static-page-pager').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="sftp-server-tile"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="saved-sftp-servers"]').classes()).toContain('static-page-record-grid')
    expect(wrapper.get('[data-testid="saved-sftp-servers"]').classes()).toContain('static-page-record-grid--fixed')
    expect(wrapper.get('[data-testid="sftp-server-tile"]').classes()).toContain('static-page-record-tile')
    expect(wrapper.find('[data-testid="saved-sftp-servers"] [data-testid="sftp-create-action"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="sftp-create-action"]').classes()).toContain('static-page-action-tile')
    expect(wrapper.get('[data-testid="sftp-create-action"]').classes()).toContain('static-page-create-action')
    expect(wrapper.get('[data-testid="sftp-server-tile"]').classes()).toContain('static-page-tile')
    expect(wrapper.get('[data-testid="sftp-server-tile"]').text()).toBe('Primary SFTP')
    expect(wrapper.get('[data-testid="sftp-server-tile"]').text()).not.toContain('sftp.example.com')
    expect(wrapper.get('[data-testid="sftp-server-tile"]').text()).not.toContain('etl-user')
    expect(JSON.parse(wrapper.get('[data-testid="sftp-server-tile"]').attributes('data-to') ?? '{}')).toEqual({
      name: 'settings-sftp-edit',
      params: { sftpServerId: 'sftp-primary' },
    })
    expect(JSON.parse(wrapper.get('[data-testid="sftp-create-action"]').attributes('data-to') ?? '{}')).toEqual({
      path: '/settings/sftp/create',
    })
  })

  it('filters out saved tiles from other tenants without rendering tenant labels', async () => {
    authState.sessionInfo = {
      userId: 'john.doe',
      isSuperAdmin: true,
      canEditActiveTenantData: true,
      activeTenantUserGroupId: 'KREWE',
      availableTenants: [
        { userGroupId: 'KREWE', label: 'Krewe' },
        { userGroupId: 'GORJANA', label: 'Gorjana' },
      ],
    }
    listSftpServers.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      servers: [
        {
          sftpServerId: 'sftp-krewe',
          description: 'Primary SFTP',
          companyUserGroupId: 'KREWE',
          host: 'sftp.example.com',
          port: 22,
          username: 'etl-user',
          hasPassword: true,
          hasPrivateKey: false,
        },
        {
          sftpServerId: 'sftp-gorjana',
          description: 'Gorjana SFTP',
          companyUserGroupId: 'GORJANA',
          host: 'gorjana.example.com',
          port: 22,
          username: 'gorjana-user',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 2, pageCount: 1 },
    })

    const wrapper = mount(SftpServersPage)
    await flushPromises()

    expect(wrapper.findAll('[data-testid="sftp-server-tile"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="sftp-server-tile"]').text()).toBe('Primary SFTP')
    expect(wrapper.text()).not.toContain('Gorjana SFTP')
    expect(wrapper.text()).not.toContain('Krewe')
  })

  it('shows an empty-state create action when no SFTP servers exist', async () => {
    listSftpServers.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      servers: [],
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 0, pageCount: 1 },
    })

    const wrapper = mount(SftpServersPage)
    await flushPromises()

    expect(wrapper.text()).toContain('No SFTP servers')
    expect(wrapper.find('[data-testid="sftp-create-action"]').exists()).toBe(false)
    expect(JSON.parse(wrapper.get('[data-testid="sftp-empty-create-action"]').attributes('data-to') ?? '{}')).toEqual({
      path: '/settings/sftp/create',
    })
  })

  it('renders saved records with the create action disabled for a view-only active tenant', async () => {
    authState.sessionInfo = {
      userId: 'john.doe',
      isSuperAdmin: false,
      canEditActiveTenantData: false,
      activeTenantUserGroupId: 'KREWE',
      availableTenants: [],
    }
    listSftpServers.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      servers: [
        {
          sftpServerId: 'sftp-primary',
          description: 'Primary SFTP',
          companyUserGroupId: 'KREWE',
          host: 'sftp.example.com',
          port: 22,
          username: 'etl-user',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(SftpServersPage)
    await flushPromises()

    expect(wrapper.findAll('[data-testid="sftp-server-tile"]')).toHaveLength(1)
    const create = wrapper.get('[data-testid="sftp-create-action"]')
    expect(create.attributes('aria-disabled')).toBe('true')
    expect(create.attributes('data-to')).toBeUndefined()
    expect(create.attributes('data-needs')).toBe('run')
    expect(wrapper.find('[data-testid="sftp-empty-create-action"]').exists()).toBe(false)
  })

  it('omits descriptive helper copy from the dashboard chrome', async () => {
    listSftpServers.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      servers: [],
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 0, pageCount: 1 },
    })

    const wrapper = mount(SftpServersPage)
    await flushPromises()

    expect(wrapper.text()).not.toContain('Review saved transfer remotes and launch the dedicated workflow for new or updated server setup.')
    expect(wrapper.text()).not.toContain('Open an existing SFTP server to revise its connection details or start a new setup workflow.')
    expect(wrapper.text()).not.toContain('Saved records stay on the static dashboard until you need to reopen one for edit.')
  })

  it('keeps the SFTP saved-server grid on a fixed three-column tile layout with responsive step-downs', () => {
    const pageSource = readFileSync('src/pages/settings/SftpServersPage.vue', 'utf8')
    const listPageSource = readFileSync('src/pages/settings/ConnectionListPage.vue', 'utf8')
    const recordListSource = readFileSync('src/pages/settings/SettingsRecordListSection.vue', 'utf8')

    expect(pageSource).toContain('<ConnectionListPage')
    expect(listPageSource).toContain('<StaticPageFrame>')
    expect(listPageSource).not.toContain('static-page-frame--records')
    expect(listPageSource).toContain('<SettingsRecordListSection')
    expect(recordListSource).toContain('<AppListPager')
    expect(pageSource).toContain("pagerAriaLabel: 'SFTP server pages'")
    expect(listPageSource).toContain('@update:page-index="goToPage"')
    expect(recordListSource).toContain('static-page-record-grid static-page-record-grid--fixed')
    expect(pageSource).toContain("title: 'Saved Servers'")
    expect(listPageSource).not.toContain('settings-record-section')
    expect(recordListSource).toContain('class="static-page-tile static-page-record-tile"')
    expect(recordListSource).toContain('class="static-page-action-tile static-page-create-action"')
    expect(pageSource).not.toContain('<style scoped>')
    expect(listPageSource).not.toContain('<style scoped>')
    expect(rootTokens()['--static-board-min-height']).toBe('0')
    expect(declarationsFor(STYLE, '.static-page-record-tile')).toMatchObject({ width: '100%', 'min-height': 'var(--static-tile-min-height)' })
    expect(declarationsFor(STYLE, '.static-page-create-action').height).toBe('var(--static-tile-min-height)')
    expect(declarationsFor(STYLE, '.static-page-action-tile').width).toBe('calc((100% - (var(--static-tile-gap) * 2)) / 3)')
    // Three across, two under 1020px, one under 768px.
    expect(declarationsFor(STYLE, '.static-page-record-grid--fixed')['grid-template-columns']).toBe('repeat(3, minmax(0, 1fr))')
    expect(declarationsFor(STYLE, '.static-page-record-grid--fixed', '@media (max-width: 1020px)')['grid-template-columns']).toBe('repeat(2, minmax(0, 1fr))')
    expect(declarationsFor(STYLE, '.static-page-record-grid--fixed', '@media (max-width: 768px)')['grid-template-columns']).toBe('1fr')
  })

  it('shows the last visit\'s list at once on a revisit, before the network answers (DAR-UI-051)', async () => {
    listSftpServers.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      servers: [{ sftpServerId: 'sftp-primary', description: 'Primary SFTP', companyUserGroupId: 'KREWE' }],
      pagination: { pageIndex: 0, pageSize: 12, totalCount: 1, pageCount: 1 },
    })
    mount(SftpServersPage).unmount()
    await flushPromises()

    listSftpServers.mockReturnValue(new Promise(() => {}))
    const revisit = mount(SftpServersPage)
    await flushPromises()

    expect(revisit.get('[data-testid="sftp-server-tile"]').text()).toBe('Primary SFTP')
    expect(revisit.text()).not.toContain('Loading servers')
  })
})
