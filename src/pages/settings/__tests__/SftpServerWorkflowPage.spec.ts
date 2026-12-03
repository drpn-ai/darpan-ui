import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const route = vi.hoisted(() => ({
  params: {} as Record<string, string>,
  name: 'settings-sftp-create',
  fullPath: '/settings/sftp/create',
}))
const push = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const listSftpServers = vi.hoisted(() => vi.fn())
const saveSftpServer = vi.hoisted(() => vi.fn())
const deleteSftpServer = vi.hoisted(() => vi.fn())
const authState = vi.hoisted(() => ({
  sessionInfo: {
    userId: 'john.doe',
    activeTenantUserGroupId: 'KREWE',
    canEditActiveTenantData: true,
    isSuperAdmin: false,
  },
}))

vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({
    push,
  }),
}))

vi.mock('../../../lib/api/facade', () => ({
  settingsFacade: {
    listSftpServers,
    saveSftpServer,
    deleteSftpServer,
    // DAR-BE-420: the bin window the delete confirmation names.
    listBinnedConnections: async () => ({ ok: true, messages: [], errors: [], connections: [], windowDays: 14 }),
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

import SftpServerWorkflowPage from '../SftpServerWorkflowPage.vue'
import { declarationsFor, hasRule } from '../../../test/cssRules'

describe('SftpServerWorkflowPage', () => {
  beforeEach(() => {
    route.params = {}
    route.name = 'settings-sftp-create'
    route.fullPath = '/settings/sftp/create'
    push.mockReset()
    listSftpServers.mockReset()
    saveSftpServer.mockReset()
    deleteSftpServer.mockReset()
    authState.sessionInfo = {
      userId: 'john.doe',
      activeTenantUserGroupId: 'KREWE',
      canEditActiveTenantData: true,
      isSuperAdmin: false,
    }
  })

  it('saves a new SFTP server and returns to the standalone dashboard', async () => {
    saveSftpServer.mockResolvedValue({
      ok: true,
      messages: ['Saved SFTP server.'],
      errors: [],
    })

    const wrapper = mount(SftpServerWorkflowPage)
    await flushPromises()

    await wrapper.get('input[name="host"]').setValue('sftp.example.com')
    await wrapper.get('[data-testid="wizard-next"]').trigger('click')
    await wrapper.get('input[name="port"]').setValue('22')
    await wrapper.get('[data-testid="wizard-next"]').trigger('click')
    await wrapper.get('input[name="username"]').setValue('etl-user')
    await wrapper.get('[data-testid="wizard-next"]').trigger('click')
    await wrapper.get('[data-testid="wizard-next"]').trigger('click')
    await wrapper.get('[data-testid="wizard-next"]').trigger('click')
    await wrapper.get('[data-testid="wizard-next"]').trigger('click')
    await wrapper.get('input[name="description"]').setValue('Primary SFTP')
    await wrapper.get('[data-testid="save-sftp-server"]').trigger('click')
    await flushPromises()

    // DAR-BE-135: the server mints the id, so create sends none.
    expect(saveSftpServer).toHaveBeenCalledWith({
      description: 'Primary SFTP',
      host: 'sftp.example.com',
      port: 22,
      username: 'etl-user',
      password: '',
      privateKey: '',
      remoteAttributes: 'Y',
    })
    expect(push).toHaveBeenCalledWith('/settings/sftp')
  })

  it('asks SFTP create questions one at a time and ends on the label', async () => {
    const wrapper = mount(SftpServerWorkflowPage)
    await flushPromises()

    expect(wrapper.text()).toContain('What host should this SFTP server use?')
    expect(wrapper.find('input[name="host"]').exists()).toBe(true)
    expect(wrapper.find('input[name="username"]').exists()).toBe(false)
    expect(wrapper.find('input[name="sftpServerId"]').exists()).toBe(false)

    await wrapper.get('input[name="host"]').setValue('sftp.example.com')
    await wrapper.get('[data-testid="wizard-next"]').trigger('click')

    expect(wrapper.text()).toContain('What port should this SFTP server use?')
    expect(wrapper.find('input[name="port"]').exists()).toBe(true)
    expect(wrapper.find('input[name="host"]').exists()).toBe(false)

    await wrapper.get('input[name="port"]').setValue('22')
    await wrapper.get('[data-testid="wizard-next"]').trigger('click')
    await wrapper.get('input[name="username"]').setValue('etl-user')
    await wrapper.get('[data-testid="wizard-next"]').trigger('click')
    await wrapper.get('[data-testid="wizard-next"]').trigger('click')
    await wrapper.get('[data-testid="wizard-next"]').trigger('click')
    await wrapper.get('[data-testid="wizard-next"]').trigger('click')

    expect(wrapper.text()).toContain('What label should Darpan show for this server?')
    expect(wrapper.find('input[name="description"]').exists()).toBe(true)
    expect(wrapper.find('input[name="sftpServerId"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="save-sftp-server"]').attributes('disabled')).toBeDefined()
  })

  it('loads an existing SFTP server into the workflow for edit', async () => {
    route.params = { sftpServerId: 'sftp-primary' }
    route.name = 'settings-sftp-edit'
    route.fullPath = '/settings/sftp/edit/sftp-primary'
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
          remoteAttributes: 'N',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(SftpServerWorkflowPage)
    await flushPromises()

    expect(listSftpServers).toHaveBeenCalledWith({ pageIndex: 0, pageSize: 200 }, expect.any(AbortSignal))
    expect(wrapper.find('input[name="sftpServerId"]').exists()).toBe(false)
    expect((wrapper.get('input[name="description"]').element as HTMLInputElement).value).toBe('Primary SFTP')
    expect((wrapper.get('input[name="host"]').element as HTMLInputElement).value).toBe('sftp.example.com')
    expect((wrapper.get('input[name="username"]').element as HTMLInputElement).value).toBe('etl-user')
    expect(wrapper.get('[data-testid="sftp-remote-attributes"]').text()).toContain('No')
    expect(wrapper.get('[data-testid="sftp-remote-attributes"]').element.closest('.wizard-answer-control')).toBeNull()

    saveSftpServer.mockResolvedValue({ ok: true, messages: ['Saved SFTP server.'], errors: [] })
    await wrapper.get('[data-testid="save-sftp-server"]').trigger('click')
    await flushPromises()

    expect(saveSftpServer).toHaveBeenCalledWith(expect.objectContaining({ sftpServerId: 'sftp-primary' }))
  })

  // DAR-BE-082: the server's key is saved on first connection; the edit page shows it and can forget it.
  async function editServer(server: Record<string, unknown>) {
    route.params = { sftpServerId: 'sftp-primary' }
    route.name = 'settings-sftp-edit'
    route.fullPath = '/settings/sftp/edit/sftp-primary'
    listSftpServers.mockResolvedValue({
      ok: true, messages: [], errors: [],
      servers: [{ sftpServerId: 'sftp-primary', companyUserGroupId: 'KREWE', host: 'sftp.example.com', port: 22, username: 'etl-user', hasPassword: true, hasPrivateKey: false, ...server }],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })
    saveSftpServer.mockResolvedValue({ ok: true, messages: ['Saved SFTP server.'], errors: [] })
    const wrapper = mount(SftpServerWorkflowPage)
    await flushPromises()
    return wrapper
  }

  /** DAR-BE-420: an SFTP server can be deleted now; it moves to the bin, and the confirmation says for how long. */
  it('deletes an SFTP server into the bin after confirming, then returns to the list', async () => {
    const wrapper = await editServer({ description: 'Primary SFTP' })
    deleteSftpServer.mockResolvedValue({ ok: true, messages: [], errors: [], binned: true })
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)

    await wrapper.get('[data-testid="delete-sftp-server"]').trigger('click')
    await flushPromises()

    expect(confirmSpy).toHaveBeenCalledWith('Delete SFTP server "Primary SFTP"? Moves to the bin for 14 days.')
    expect(deleteSftpServer).toHaveBeenCalledWith({ sftpServerId: 'sftp-primary' })
    expect(push).toHaveBeenCalledWith('/settings/sftp')
    confirmSpy.mockRestore()
  })

  it('keeps the server and says why when the delete is refused', async () => {
    const wrapper = await editServer({})
    const { ApiCallError } = await import('../../../lib/api/client')
    deleteSftpServer.mockRejectedValue(new ApiCallError("SFTP server 'sftp-primary' is shared with other tenants, so it stays while they can use it."))
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)

    await wrapper.get('[data-testid="delete-sftp-server"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('is shared with other tenants, so it stays while they can use it.')
    expect(push).not.toHaveBeenCalled()
    confirmSpy.mockRestore()
  })

  it('offers no delete while creating a server, and a disabled one to a member who cannot manage connections', async () => {
    const created = mount(SftpServerWorkflowPage)
    await flushPromises()
    expect(created.find('[data-testid="delete-sftp-server"]').exists()).toBe(false)

    authState.sessionInfo = { ...authState.sessionInfo, canEditActiveTenantData: false }
    const viewer = await editServer({})
    const deleteAction = viewer.get('[data-testid="delete-sftp-server"]')
    expect(deleteAction.attributes('disabled')).toBeDefined()
    expect(deleteAction.attributes('data-needs')).toBe('run')
  })

  it('shows the saved server key, and saves without forgetting it unless asked', async () => {
    const wrapper = await editServer({ hostKeyFingerprint: 'SHA256:rYoGcYjo510rKgfEDgEQauoIa4rWkmPrCTGVak7Xyg8' })
    expect(wrapper.get('[data-testid="sftp-host-key"]').text()).toContain('SHA256:rYoGcYjo510rKgfEDgEQauoIa4rWkmPrCTGVak7Xyg8')
    await wrapper.get('[data-testid="save-sftp-server"]').trigger('click')
    await flushPromises()
    expect(saveSftpServer.mock.calls[0]![0]).not.toHaveProperty('resetHostKey')
  })

  it('forgets the saved key when asked, so the next connection saves the new one', async () => {
    const wrapper = await editServer({ hostKeyFingerprint: 'SHA256:old' })
    await wrapper.get('[data-testid="sftp-forget-host-key"]').setValue(true)
    await wrapper.get('[data-testid="save-sftp-server"]').trigger('click')
    await flushPromises()
    expect(saveSftpServer).toHaveBeenCalledWith(expect.objectContaining({ sftpServerId: 'sftp-primary', resetHostKey: true }))
  })

  it('says the key is saved on first connection when none is saved yet', async () => {
    const wrapper = await editServer({})
    expect(wrapper.get('[data-testid="sftp-host-key"]').text()).toContain('Saved on first connection')
    expect(wrapper.find('[data-testid="sftp-forget-host-key"]').exists()).toBe(false)
  })

  it('shows an X cancel action on edit and returns to the SFTP dashboard without saving', async () => {
    route.params = { sftpServerId: 'sftp-primary' }
    route.name = 'settings-sftp-edit'
    route.fullPath = '/settings/sftp/edit/sftp-primary'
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
          remoteAttributes: 'N',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(SftpServerWorkflowPage)
    await flushPromises()

    const cancelButton = wrapper.get('[data-testid="cancel-sftp-server"]')

    expect(cancelButton.attributes('aria-label')).toBe('Cancel')
    expect(cancelButton.classes()).toContain('app-icon-action')
    expect(cancelButton.classes()).toContain('app-icon-action--large')

    await cancelButton.trigger('click')

    expect(push).toHaveBeenCalledWith('/settings/sftp')
    expect(saveSftpServer).not.toHaveBeenCalled()
  })

  it('omits edit-state helper copy above the workflow question', async () => {
    route.params = { sftpServerId: 'sftp-primary' }
    route.name = 'settings-sftp-edit'
    route.fullPath = '/settings/sftp/edit/sftp-primary'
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
          remoteAttributes: 'N',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(SftpServerWorkflowPage)
    await flushPromises()

    expect(wrapper.text()).not.toContain('Editing saved server:')
  })

  it('shows the Enter helper on the stepped SFTP create workflow', async () => {
    const wrapper = mount(SftpServerWorkflowPage)
    await flushPromises()

    expect(wrapper.text()).toContain('press Enter')
  })

  it('keeps the Enter helper hidden on SFTP edit workflows', async () => {
    route.params = { sftpServerId: 'sftp-primary' }
    route.name = 'settings-sftp-edit'
    route.fullPath = '/settings/sftp/edit/sftp-primary'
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
          remoteAttributes: 'N',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(SftpServerWorkflowPage)
    await flushPromises()

    expect(wrapper.text()).not.toContain('press Enter')
  })

  it('uses the shared icon-only save action for the workflow primary submit', async () => {
    route.params = { sftpServerId: 'sftp-primary' }
    route.name = 'settings-sftp-edit'
    route.fullPath = '/settings/sftp/edit/sftp-primary'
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
          remoteAttributes: 'N',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(SftpServerWorkflowPage)
    await flushPromises()

    const saveButton = wrapper.get('[data-testid="save-sftp-server"]')
    expect(saveButton.attributes('aria-label')).toBe('Save')
    expect(saveButton.classes()).toContain('app-icon-action')
    expect(saveButton.classes()).toContain('app-icon-action--primary')
    expect(saveButton.classes()).toContain('app-icon-action--large')
  })

  it('gives the host field its own row and groups the smaller fields together', async () => {
    route.params = { sftpServerId: 'sftp-primary' }
    route.name = 'settings-sftp-edit'
    route.fullPath = '/settings/sftp/edit/sftp-primary'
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
          remoteAttributes: 'N',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(SftpServerWorkflowPage)
    await flushPromises()

    expect(wrapper.get('[data-testid="sftp-host-row"]').text()).toContain('Host')
    expect(wrapper.get('[data-testid="sftp-host-row"]').text()).not.toContain('Port')
    expect(wrapper.get('[data-testid="sftp-compact-row"]').text()).toContain('Username')
    expect(wrapper.get('[data-testid="sftp-compact-row"]').text()).toContain('Port')
    expect(wrapper.get('[data-testid="sftp-compact-row"]').text()).toContain('Remote Attributes')
  })

  it('keeps the private key field collapsed to a single visible row by default', async () => {
    route.params = { sftpServerId: 'sftp-primary' }
    route.name = 'settings-sftp-edit'
    route.fullPath = '/settings/sftp/edit/sftp-primary'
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
          remoteAttributes: 'N',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(SftpServerWorkflowPage)
    await flushPromises()

    const privateKeyField = wrapper.get('textarea[name="privateKey"]')
    const pageSource = readFileSync('src/pages/settings/SftpServerWorkflowPage.vue', 'utf8')

    expect(privateKeyField.attributes('rows')).toBe('1')
    expect(privateKeyField.classes()).toContain('workflow-form-textarea')
    expect(privateKeyField.classes()).toContain('workflow-form-textarea--single-row')
    expect(pageSource).toContain('workflow-form-textarea--single-row')
    expect(declarationsFor('src/style.css', '.workflow-form-textarea--single-row')['min-height']).toBe('2.2rem')
  })

  it('shrinks single-page edit workflows with a smaller edit-only typography contract', async () => {
    route.params = { sftpServerId: 'sftp-primary' }
    route.name = 'settings-sftp-edit'
    route.fullPath = '/settings/sftp/edit/sftp-primary'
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
          remoteAttributes: 'N',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
    })

    const wrapper = mount(SftpServerWorkflowPage)
    await flushPromises()

    const workflowForm = wrapper.get('form')
    const workflowStepForm = 'src/components/workflow/WorkflowStepForm.vue'

    expect(workflowForm.classes()).toContain('workflow-form--edit-single-page')
    // S99-225: the edit-only sizes live in WorkflowStepForm's scoped rule (the global copy lost to it and is gone).
    expect(hasRule('src/style.css', '.workflow-form--edit-single-page')).toBe(false)
    expect(declarationsFor(workflowStepForm, '.wizard-question-shell')).toMatchObject({
      '--workflow-form-question-size': 'var(--workflow-question-size)',
      '--workflow-form-question-mobile-size': 'clamp(1.35rem, 6vw, 1.75rem)',
      '--workflow-form-context-label-size': '0.78rem',
    })
    expect(declarationsFor(workflowStepForm, '.wizard-question-shell.workflow-form--edit-single-page')).toMatchObject({
      '--workflow-form-question-size': '1.85rem',
      '--workflow-form-question-mobile-size': '1.5rem',
      '--workflow-form-answer-size': 'clamp(0.89rem, 1.05vw, 1.09rem)',
      '--workflow-form-context-label-size': '0.76rem',
    })
    expect(declarationsFor(workflowStepForm, '.wizard-question')['font-size']).toBe('var(--workflow-form-question-size)')
    expect(declarationsFor(workflowStepForm, '.wizard-question', '@media (max-width: 768px)')['font-size']).toBe('var(--workflow-form-question-mobile-size)')
    expect(declarationsFor(workflowStepForm, '.wizard-question-shell :deep(.workflow-context-label)')['font-size']).toBe('var(--workflow-form-context-label-size)')
  })

})
