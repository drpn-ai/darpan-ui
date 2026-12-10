import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { useMascotStore } from '../stores/mascot'
import { installLocalStorageStub } from '../test/localStorage'
import { declarationsFor, hasRule, rootTokens } from '../test/cssRules'
import { COMMAND_PALETTE_OPEN_REQUEST_EVENT, DISMISS_INLINE_MENUS_EVENT, WORKFLOW_CANCEL_REQUEST_EVENT, WORKFLOW_HINT_REQUEST_EVENT } from '../lib/uiEvents'
import { openDialog } from '../lib/dialogLayer'
import { rankCommandActions } from '../lib/commandSearch'
import type { CommandAction } from '../lib/types/ux'

const ensureAuthenticated = vi.hoisted(() => vi.fn().mockResolvedValue(true))
const logoutSession = vi.hoisted(() => vi.fn().mockResolvedValue(true))
const switchActiveTenant = vi.hoisted(() => vi.fn().mockResolvedValue('switched'))
const clearDeepLinkTenantSwitch = vi.hoisted(() => vi.fn())
const listSftpServers = vi.hoisted(() => vi.fn())
const listGeneratedOutputs = vi.hoisted(() => vi.fn())
const replace = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const push = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const resolve = vi.hoisted(() =>
  vi.fn((target: unknown) => {
    const path = typeof target === 'string'
      ? target
      : target && typeof target === 'object' && 'path' in target && typeof target.path === 'string'
        ? target.path
        : ''
    const workflowPrefixes = [
      '/reconciliation/create',
      '/reconciliation/diff',
      '/reconciliation/ruleset-manager/rules',
      '/settings/runs/edit/',
      '/settings/sftp/create',
      '/settings/sftp/edit/',
      '/settings/netsuite/auth/create',
      '/settings/netsuite/auth/edit/',
      '/settings/shopify/create',
      '/settings/shopify/edit/',
      '/settings/hotwax/create',
      '/settings/hotwax/edit/',
      '/schemas/create',
    ]

    return {
      meta: {
        surfaceMode: workflowPrefixes.some((prefix) => path.startsWith(prefix)) ? 'workflow' : 'static',
      },
    }
  }),
)
const toggleTheme = vi.hoisted(() => vi.fn())
const setTheme = vi.hoisted(() => vi.fn())
type AuthSessionInfo = {
  userId: string
  username?: string
  activeTenantUserGroupId?: string
  activeTenantLabel?: string
  availableTenants?: Array<{ userGroupId: string; label?: string }>
  canRunActiveTenantReconciliation?: boolean
  canEditActiveTenantData?: boolean
  canManageDarpanCore?: boolean
  isSuperAdmin?: boolean
}
const authState = vi.hoisted(() => ({
  checked: true,
  error: null as string | null,
  deepLinkTenantSwitch: null as string | null,
  status: 'authenticated' as 'authenticated' | 'unauthenticated' | 'verification-failed',
  sessionInfo: {
    userId: '100000',
    username: 'test.customer',
    canRunActiveTenantReconciliation: true,
    canEditActiveTenantData: true,
    canManageDarpanCore: true,
    isSuperAdmin: true,
  } as AuthSessionInfo | null,
  get authenticated() {
    return this.status === 'authenticated'
  },
  get userId() {
    return this.sessionInfo?.userId ?? null
  },
  get username() {
    return this.sessionInfo?.username ?? this.sessionInfo?.userId ?? null
  },
}))
const authRequiredHandlerRef = vi.hoisted(() => ({ current: null as ((detail: unknown) => void) | null }))
const setAuthRequiredHandler = vi.hoisted(() =>
  vi.fn((handler: ((detail: unknown) => void) | null) => {
    authRequiredHandlerRef.current = handler
  }),
)
const route = vi.hoisted(() => ({
  name: 'hub',
  path: '/',
  fullPath: '/',
  hash: '',
  query: {} as Record<string, unknown>,
  meta: {} as Record<string, unknown>,
}))
const mountedWrappers: Array<{ unmount: () => void }> = []

vi.mock('vue-router', () => ({
  RouterLink: {
    template: '<a><slot /></a>',
  },
  RouterView: {
    template: '<div />',
  },
  useRoute: () => route,
  useRouter: () => ({
    push,
    replace,
    resolve,
  }),
}))

vi.mock('../components/shell/CommandPalette.vue', () => ({
  default: {
    name: 'CommandPalette',
    emits: ['execute', 'runSlash'],
    props: {
      open: Boolean,
      slashContext: {
        type: Object,
        default: null,
      },
      actions: {
        type: Array,
        default: () => [],
      },
      recentCommandIds: {
        type: Array,
        default: () => [],
      },
      dataSearchLoading: Boolean,
      initialQuery: {
        type: String,
        default: '',
      },
    },
    template: `
      <div data-testid="command-palette-stub">
        <span v-if="dataSearchLoading">Searching records...</span>
        <button
          v-for="action in actions"
          :key="action.id"
          type="button"
          :data-testid="'command-action-' + action.id"
          @click="$emit('execute', action)"
        >
          {{ action.label }}
        </button>
      </div>
    `,
  },
}))

const buildAuthRedirectMock = vi.hoisted(() => vi.fn((redirect: unknown) =>
  redirect === '/' || redirect === '/login' || redirect === '/login?redirect=/login'
    ? { name: 'login' }
    : {
        name: 'login',
        query: { redirect },
      },
))

const draftStoreState = vi.hoisted(() => ({
  workflowOrigin: null as { label: string, path: string } | null,
  ruleSetDraftState: null,
  automationDraftState: null,
  setWorkflowOrigin: vi.fn(function (this: { workflowOrigin: { label: string, path: string } | null }, label: string, path: string) {
    this.workflowOrigin = { label, path }
  }),
  setRuleSetDraft: vi.fn(),
  clearRuleSetDraft: vi.fn(),
  setAutomationDraft: vi.fn(),
  clearAutomationDraft: vi.fn(),
}))

vi.mock('../stores/auth', () => ({
  buildAuthRedirect: buildAuthRedirectMock,
  useAuthStore: () => ({
    ...authState,
    ensureAuthenticated,
    logoutSession,
    switchActiveTenant,
    clearDeepLinkTenantSwitch,
  }),
}))

vi.mock('../stores/permissions', () => ({
  usePermissionsStore: () => ({
    get canRunActiveTenantReconciliation() {
      return authState.sessionInfo?.canRunActiveTenantReconciliation === true ||
        authState.sessionInfo?.canEditActiveTenantData === true ||
        authState.sessionInfo?.isSuperAdmin === true
    },
    get canEditTenantSettings() {
      return authState.sessionInfo?.canEditActiveTenantData === true || authState.sessionInfo?.isSuperAdmin === true
    },
    // Same flag as running (stores/auth.ts): run access may save a connection or SFTP server (DAR-BE-292).
    get canManageConnections() {
      return authState.sessionInfo?.canRunActiveTenantReconciliation === true ||
        authState.sessionInfo?.canEditActiveTenantData === true ||
        authState.sessionInfo?.isSuperAdmin === true
    },
    get canManageGlobalSettings() {
      return authState.sessionInfo?.canManageDarpanCore === true
    },
    get canViewTenantSettings() {
      return Boolean(authState.sessionInfo?.userId)
    },
  }),
}))

vi.mock('../stores/reconciliationDraft', () => ({
  useReconciliationDraftStore: () => draftStoreState,
}))

vi.mock('../lib/api/client', () => ({
  setAuthRequiredHandler,
}))

vi.mock('../lib/api/facade', () => ({
  settingsFacade: {
    listSftpServers,
  },
  reconciliationFacade: {
    listGeneratedOutputs,
  },
  // DAR-UI-182: the New Year welcome reads the person's seen flag
  preferenceFacade: {
    getMyPreference: vi.fn().mockResolvedValue('seen'),
    storeMyPreference: vi.fn().mockResolvedValue(undefined),
  },
}))

vi.mock('../composables/useTheme', () => ({
  useTheme: () => ({
    theme: { value: 'light' },
    toggleTheme,
    setTheme,
  }),
  initTheme: vi.fn(),
}))

import App from '../App.vue'

// S99-225: style checks read the parsed rule for one selector, never the stylesheet as text (a whole-file toContain
// passed on any rule that had the words).
const STYLE = 'src/style.css'
const rule = (selector: string) => declarationsFor(STYLE, selector)

function mountApp() {
  const wrapper = mount(App, { attachTo: document.body })
  mountedWrappers.push(wrapper)
  return wrapper
}

describe('App shell logout', () => {
  beforeEach(() => {
    installLocalStorageStub()
    ensureAuthenticated.mockClear()
    logoutSession.mockClear()
    switchActiveTenant.mockClear()
    switchActiveTenant.mockResolvedValue('switched')
    listSftpServers.mockReset()
    listGeneratedOutputs.mockReset()
    listSftpServers.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 0, pageCount: 1 },
      servers: [],
    })
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 80, totalCount: 0, pageCount: 1 },
      generatedOutputs: [],
    })
    replace.mockClear()
    push.mockClear()
    resolve.mockClear()
    toggleTheme.mockClear()
    setTheme.mockClear()
    route.name = 'hub'
    route.path = '/'
    route.fullPath = '/'
    route.query = {}
    route.meta = {}
    document.body.classList.remove('surface-mode-static', 'surface-mode-workflow')
    window.history.replaceState({}, '', '/')
    authState.checked = true
    authState.error = null
    authState.status = 'authenticated'
    authState.sessionInfo = {
      userId: '100000',
      username: 'test.customer',
      canEditActiveTenantData: true,
      isSuperAdmin: true,
    }
    localStorage.removeItem('darpan-ui-display-name:100000')
    draftStoreState.workflowOrigin = null
    draftStoreState.ruleSetDraftState = null
    draftStoreState.automationDraftState = null
    draftStoreState.setWorkflowOrigin.mockClear()
    draftStoreState.setRuleSetDraft.mockClear()
    draftStoreState.setAutomationDraft.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
    mountedWrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  })


/**
 * Home, account, theme and sign out no longer have buttons of their own — the mascot is
 * the only thing in the corner, and it opens the launcher that carries them. These read
 * the launcher's own action list rather than poking at chrome that no longer exists.
 */
async function openLauncher(wrapper: ReturnType<typeof mountApp>) {
  await wrapper.get('.mascot-fab').trigger('click')
  await flushPromises()
  return wrapper.findComponent({ name: 'CommandPalette' })
}

interface LauncherAction { id: string, label: string, description: string, to?: string }

function launcherAction(palette: { props: (name: string) => unknown }, id: string): LauncherAction | undefined {
  return (palette.props('actions') as LauncherAction[]).find((action) => action.id === id)
}

  it('leaves signing out to /logout instead of also listing it as a searchable action', async () => {
    const wrapper = mountApp()
    await flushPromises()

    const palette = await openLauncher(wrapper)

    // Sign out is a command now, not a search result. The identity row is the only account
    // entry left in the list, and it still routes rather than running.
    expect(launcherAction(palette, 'action-sign-out')).toBeUndefined()
    expect(launcherAction(palette, 'action-identity')?.to).toBe('/settings/user')
  })

  // DAR-UI-179. The season is read once at setup, so each case sets the date before mounting.
  it('draws the winter village behind ordinary pages from 15 December', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0))
    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.find('[data-winter-village]').exists()).toBe(true)
  })

  it('leaves the winter village out before 15 December, on wizards and on sign-in', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 14, 23, 59))
    const early = mountApp()
    await flushPromises()
    expect(early.find('[data-winter-village]').exists()).toBe(false)
    early.unmount()

    vi.setSystemTime(new Date(2027, 0, 10, 9, 0))
    route.meta = { surfaceMode: 'workflow' }
    const wizard = mountApp()
    await flushPromises()
    expect(wizard.find('[data-winter-village]').exists()).toBe(false)
    wizard.unmount()

    route.meta = {}
    route.name = 'login'
    const signIn = mountApp()
    await flushPromises()
    expect(signIn.find('[data-winter-village]').exists()).toBe(false)
  })

  it('shows the winter village out of season only behind the preview switch', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 7, 9, 0))
    localStorage.setItem('darpan.preview.winterVillage', '1')
    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.find('[data-winter-village]').exists()).toBe(true)
    localStorage.removeItem('darpan.preview.winterVillage')
  })

  // DAR-UI-182. The day's scene plays in the village; previewing a scene occasion brings the village up with it.
  it('lights the New Year fireworks in the village on 1 January', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 0, 1, 9, 0))
    const wrapper = mountApp()
    await flushPromises()
    expect(wrapper.find('[data-village-fireworks]').exists()).toBe(true)
  })

  // DAR-UI-182. The New Year welcome is mounted only for a signed-in person, only from 1 to 15 January.
  it('mounts the New Year welcome for a signed-in person between 1 and 15 January', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 0, 2, 9, 0))
    const wrapper = mountApp()
    await flushPromises()
    expect(wrapper.findComponent({ name: 'NewYearWelcome' }).exists()).toBe(true)
  })

  it('tells the New Year welcome while the top-centre notice is open', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 0, 2, 9, 0))
    const wrapper = mountApp()
    await flushPromises()
    expect(wrapper.findComponent({ name: 'NewYearWelcome' }).props('noticeOpen')).toBe(false)
    document.dispatchEvent(new CustomEvent(WORKFLOW_HINT_REQUEST_EVENT, { detail: { message: 'Saved.' } }))
    await flushPromises()
    expect(wrapper.findComponent({ name: 'NewYearWelcome' }).props('noticeOpen')).toBe(true)
  })

  it('leaves the New Year welcome out on 16 January and for a signed-out visitor', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 0, 16, 9, 0))
    const late = mountApp()
    await flushPromises()
    expect(late.findComponent({ name: 'NewYearWelcome' }).exists()).toBe(false)
    late.unmount()

    vi.setSystemTime(new Date(2027, 0, 2, 9, 0))
    authState.status = 'unauthenticated'
    try {
      const signedOut = mountApp()
      await flushPromises()
      expect(signedOut.findComponent({ name: 'NewYearWelcome' }).exists()).toBe(false)
    } finally {
      authState.status = 'authenticated'
    }
  })

  it('brings the village up out of season when a scene occasion is previewed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 6, 1, 9, 0))
    localStorage.setItem('darpan.preview.occasion', 'new-year')
    const wrapper = mountApp()
    await flushPromises()
    expect(wrapper.find('[data-winter-village]').exists()).toBe(true)
    expect(wrapper.find('[data-village-fireworks]').exists()).toBe(true)
    localStorage.removeItem('darpan.preview.occasion')
  })

  it('gives the winter village its own ink, snow and page-colour tokens in both themes', () => {
    const dark = rootTokens()
    const light = declarationsFor(STYLE, ":root[data-theme='light']")
    for (const token of ['--village-ink', '--village-soft', '--village-flake']) {
      expect(dark[token], token).toMatch(/^#[0-9a-f]{6}$/)
      expect(light[token], token).toMatch(/^#[0-9a-f]{6}$/)
      expect(light[token], token).not.toBe(dark[token])
    }
    expect(dark['--village-mask']).toBe('var(--bg)')
  })

  it('leaves exactly one object in the floating corner', async () => {
    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.find('.utility-header').exists()).toBe(false)
    expect(wrapper.find('.floating-actions').exists()).toBe(true)
    // The launcher is the mascot now, so its name lives on the accessible label
    // rather than in visible text — the face carries the identity on screen.
    expect(wrapper.find('.mascot-fab').attributes('aria-label')).toMatch(/^Tara: .*Ask Darpan/)
    // Home and account are results inside the launcher rather than standing chrome.
    expect(wrapper.find('.home-fab').exists()).toBe(false)
    expect(wrapper.find('.user-fab').exists()).toBe(false)
    expect(wrapper.find('.app-shell').classes()).toContain('app-shell--static')
    expect(document.body.classList.contains('surface-mode-static')).toBe(true)
  })

  it('gives Ask Darpan the companies this account can switch between', async () => {
    authState.sessionInfo = {
      ...authState.sessionInfo!,
      activeTenantUserGroupId: 'GORJANA',
      availableTenants: [
        { userGroupId: 'GORJANA', label: 'Gorjana' },
        { userGroupId: 'ACME_RETAIL', label: 'Acme Retail' },
      ],
    }

    const wrapper = mountApp()
    await flushPromises()
    await wrapper.get('.mascot-fab').trigger('click')
    await flushPromises()

    expect(wrapper.findComponent({ name: 'CommandPalette' }).props('slashContext')).toEqual({
      availableTenants: [
        { userGroupId: 'GORJANA', label: 'Gorjana' },
        { userGroupId: 'ACME_RETAIL', label: 'Acme Retail' },
      ],
      activeTenantUserGroupId: 'GORJANA',
    })
  })

  // DAR-UI-121: User Settings' Switch asks for the same palette the bow opens, already at /switch-tenant.
  it('opens Ask Darpan at the query a page asks for', async () => {
    const wrapper = mountApp()
    await flushPromises()
    expect(wrapper.findComponent({ name: 'CommandPalette' }).exists()).toBe(false)

    document.dispatchEvent(new CustomEvent(COMMAND_PALETTE_OPEN_REQUEST_EVENT, { detail: { initialQuery: '/switch-tenant ' } }))
    await flushPromises()

    expect(wrapper.findComponent({ name: 'CommandPalette' }).props('initialQuery')).toBe('/switch-tenant ')
  })

  it('switches the active company when /switch-tenant runs, and says so', async () => {
    const wrapper = mountApp()
    await flushPromises()
    await wrapper.get('.mascot-fab').trigger('click')
    await flushPromises()

    wrapper.findComponent({ name: 'CommandPalette' }).vm.$emit('runSlash', {
      id: 'slash-switch-tenant-ACME_RETAIL',
      label: 'Acme Retail',
      description: 'ACME_RETAIL',
      kind: 'option',
      commandName: 'switch-tenant',
      value: 'ACME_RETAIL',
    })
    await flushPromises()

    expect(switchActiveTenant).toHaveBeenCalledWith('ACME_RETAIL')
    expect(wrapper.find('[data-testid="command-palette-stub"]').exists()).toBe(false)
    // The top-centre hint pill is the product's one transient-notice surface; a tenant switch does
    // not get a second one. It still owes the cross-tab warning, which is the surprising part.
    const hint = wrapper.get('.workflow-escape-hint')
    expect(hint.text()).toContain('Now on Acme Retail. Other tabs too.')
    expect(hint.classes()).not.toContain('workflow-escape-hint--warning')
    expect(wrapper.find('.tenant-switch-banner').exists()).toBe(false)
  })

  // DRP-234. A deep link's ?tenantId names the tenant the person just left; kept, the page's next
  // query click (or a reload) carries it into the router guard, which switches them straight back.
  it('drops a deep link tenantId from the address after a switch, keeping the rest of the query', async () => {
    route.path = '/audits/MONTH_CLOSE'
    route.query = { tenantId: 'GORJANA', period: '2026-11' }
    try {
      const wrapper = mountApp()
      await flushPromises()
      await wrapper.get('.mascot-fab').trigger('click')
      await flushPromises()
      replace.mockClear()

      wrapper.findComponent({ name: 'CommandPalette' }).vm.$emit('runSlash', {
        id: 'slash-switch-tenant-ACME_RETAIL',
        label: 'Acme Retail',
        description: 'ACME_RETAIL',
        kind: 'option',
        commandName: 'switch-tenant',
        value: 'ACME_RETAIL',
      })
      await flushPromises()

      expect(replace).toHaveBeenCalledWith({ query: { period: '2026-11', tenantId: undefined }, hash: '' })
    } finally {
      route.path = '/'
      route.query = {}
    }
  })

  it('leaves the address alone when the switch is refused or the link carries no tenant', async () => {
    route.query = { tenantId: 'GORJANA' }
    switchActiveTenant.mockResolvedValue('refused')
    try {
      const wrapper = mountApp()
      await flushPromises()
      await wrapper.get('.mascot-fab').trigger('click')
      await flushPromises()
      replace.mockClear()
      const row = {
        id: 'slash-switch-tenant-ACME_RETAIL',
        label: 'Acme Retail',
        description: 'ACME_RETAIL',
        kind: 'option',
        commandName: 'switch-tenant',
        value: 'ACME_RETAIL',
      }

      wrapper.findComponent({ name: 'CommandPalette' }).vm.$emit('runSlash', row)
      await flushPromises()
      expect(switchActiveTenant).toHaveBeenCalledTimes(1)
      expect(replace).not.toHaveBeenCalled()

      route.query = { period: '2026-11' }
      switchActiveTenant.mockResolvedValue('switched')
      await wrapper.get('.mascot-fab').trigger('click')
      await flushPromises()
      wrapper.findComponent({ name: 'CommandPalette' }).vm.$emit('runSlash', row)
      await flushPromises()
      expect(switchActiveTenant).toHaveBeenCalledTimes(2)
      expect(replace).not.toHaveBeenCalled()
    } finally {
      route.query = {}
    }
  })

  it('reports a refused company switch instead of closing on a silent no-op', async () => {
    switchActiveTenant.mockResolvedValue('refused')

    const wrapper = mountApp()
    await flushPromises()
    await wrapper.get('.mascot-fab').trigger('click')
    await flushPromises()

    wrapper.findComponent({ name: 'CommandPalette' }).vm.$emit('runSlash', {
      id: 'slash-switch-tenant-ACME_RETAIL',
      label: 'Acme Retail',
      description: 'ACME_RETAIL',
      kind: 'option',
      commandName: 'switch-tenant',
      value: 'ACME_RETAIL',
    })
    await flushPromises()

    const hint = wrapper.get('.workflow-escape-hint')
    expect(hint.text()).toContain('Acme Retail')
    expect(hint.classes()).toContain('workflow-escape-hint--warning')
  })

  /**
   * The three commands that replace the floating user menu. They arrive as run rows — the command
   * name is the whole instruction, so there is no value to carry.
   */
  async function runSlashAction(wrapper: ReturnType<typeof mountApp>, commandName: string) {
    await wrapper.get('.mascot-fab').trigger('click')
    await flushPromises()

    wrapper.findComponent({ name: 'CommandPalette' }).vm.$emit('runSlash', {
      id: `slash-command-${commandName}`,
      label: `/${commandName}`,
      description: '',
      kind: 'run',
      commandName,
      value: null,
    })
    await flushPromises()
  }

  it('sets light mode when /light runs, rather than toggling to whatever is next', async () => {
    const wrapper = mountApp()
    await flushPromises()

    await runSlashAction(wrapper, 'light')

    expect(setTheme).toHaveBeenCalledWith('light')
    expect(toggleTheme).not.toHaveBeenCalled()
  })

  it('sets dark mode when /dark runs', async () => {
    const wrapper = mountApp()
    await flushPromises()

    await runSlashAction(wrapper, 'dark')

    expect(setTheme).toHaveBeenCalledWith('dark')
  })

  it('closes the launcher after a theme command, since it has nowhere to navigate', async () => {
    const wrapper = mountApp()
    await flushPromises()

    await runSlashAction(wrapper, 'dark')

    expect(wrapper.find('[data-testid="command-palette-stub"]').exists()).toBe(false)
  })

  it('signs out when /logout runs, the same way the launcher action does', async () => {
    const wrapper = mountApp()
    await flushPromises()

    await runSlashAction(wrapper, 'logout')

    expect(logoutSession).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith({ name: 'login' })
  })

  async function raiseHint(
    wrapper: { vm: { $nextTick: () => Promise<void> } },
    message = 'Now on Acme Retail. Other tabs too.',
  ): Promise<void> {
    document.dispatchEvent(new CustomEvent(WORKFLOW_HINT_REQUEST_EVENT, { detail: { message } }))
    await wrapper.vm.$nextTick()
  }

  it('marks the notice pill as static-surface so it sits in the reserved lane', async () => {
    route.meta = { surfaceMode: 'static' }
    const wrapper = mountApp()
    await flushPromises()

    await raiseHint(wrapper)

    expect(wrapper.get('.workflow-escape-hint').classes()).toContain('workflow-escape-hint--static')
  })

  // DAR-UI-074. A page that needs the whole screen (the audit board) lifts the static shell's width cap; the rest keep it.
  it('lifts the static shell\'s width cap only for a page marked wide', async () => {
    route.meta = { surfaceMode: 'static', wide: true }
    const wide = mountApp()
    await flushPromises()
    expect(wide.get('.app-shell').classes()).toContain('app-shell--wide')

    route.meta = { surfaceMode: 'static' }
    const plain = mountApp()
    await flushPromises()
    expect(plain.get('.app-shell').classes()).not.toContain('app-shell--wide')
  })

  it('reserves no lane at rest, so a static page does not open on an empty band', async () => {
    route.meta = { surfaceMode: 'static' }
    const wrapper = mountApp()
    await flushPromises()

    // A standing reserve was ~119px of empty top padding on every page for a pill that is almost
    // never on screen. The lane is taken only when something is in it.
    expect(wrapper.get('.app-shell').classes()).not.toContain('app-shell--notice-open')
  })

  it('reserves the lane while a notice is up so the pill never covers page content', async () => {
    route.meta = { surfaceMode: 'static' }
    const wrapper = mountApp()
    await flushPromises()

    await raiseHint(wrapper)

    expect(wrapper.get('.app-shell').classes()).toContain('app-shell--notice-open')
  })

  it('releases the lane when the notice expires', async () => {
    vi.useFakeTimers()
    route.meta = { surfaceMode: 'static' }
    const wrapper = mountApp()
    await flushPromises()

    await raiseHint(wrapper)
    expect(wrapper.get('.app-shell').classes()).toContain('app-shell--notice-open')

    vi.advanceTimersByTime(5000)
    await flushPromises()

    expect(wrapper.get('.app-shell').classes()).not.toContain('app-shell--notice-open')
    vi.useRealTimers()
  })

  it('never reserves the lane on a workflow surface, which pads to zero', async () => {
    route.meta = { surfaceMode: 'workflow' }
    const wrapper = mountApp()
    await flushPromises()

    await raiseHint(wrapper)

    // .app-shell--workflow sets padding: 0; adding the reserve here would fight it, and the
    // workflow pill sits at its own lower offset anyway.
    expect(wrapper.get('.app-shell').classes()).not.toContain('app-shell--notice-open')
  })

  it('leaves the notice pill clear of the workflow progress bar on workflow surfaces', async () => {
    route.meta = { surfaceMode: 'workflow' }
    const wrapper = mountApp()
    await flushPromises()

    await raiseHint(wrapper)

    // The workflow surface pins its progress hairline near the top of the viewport. Moving the pill
    // up into a static-page lane would land it on that hairline, so workflow keeps the lower offset.
    expect(wrapper.get('.workflow-escape-hint').classes()).not.toContain('workflow-escape-hint--static')
  })

  it('reserves the lane only while a notice is up, and never lets it cover content', () => {
    // The lane the shell reserves and the pill's own ceiling come from the same tokens, so the two
    // cannot drift apart into an overlap.
    const tokens = rootTokens()
    expect(tokens['--notice-pill-max-height']).toBeTruthy()
    expect(tokens['--notice-lane-height']).toMatch(/^calc\(var\(--notice-lane-top\) \+ var\(--notice-pill-max-height\)/)
    // The reserve hangs off the notice-open modifier, never off .app-shell itself: a standing
    // reserve is an empty band on every page, which is what this replaced.
    expect(rule('.app-shell--notice-open:not(.app-shell--workflow)')['padding-top']).toBe('var(--notice-lane-height)')
    expect(rule('.app-shell').padding).not.toMatch(/--notice-lane-height/)
    // Twice: once at desktop, once restated inside the <=1020px block, whose padding shorthand
    // resets padding-top and wins on order. Drop the second and the reserve dies on narrow screens.
    expect(declarationsFor(STYLE, '.app-shell--notice-open:not(.app-shell--workflow)', '@media (max-width: 1020px)')['padding-top'])
      .toBe('var(--notice-lane-height)')
    // Never bare: .app-shell--workflow zeroes padding and this rule sits after it, so an unguarded
    // selector would un-zero a workflow surface the moment the class leaked onto one.
    expect(hasRule(STYLE, '.app-shell--notice-open')).toBe(false)
    expect(rule('.workflow-escape-hint')['max-height']).toBe('var(--notice-pill-max-height)')
    expect(rule('.workflow-escape-hint--static').top).toBe('var(--notice-lane-top)')
  })

  it('dismisses open inline menus before opening Ask Darpan', async () => {
    const wrapper = mountApp()
    await flushPromises()

    const handleDismiss = vi.fn()
    document.addEventListener(DISMISS_INLINE_MENUS_EVENT, handleDismiss)

    await wrapper.get('.mascot-fab').trigger('click')

    document.removeEventListener(DISMISS_INLINE_MENUS_EVENT, handleDismiss)
    expect(handleDismiss).toHaveBeenCalledTimes(1)
  })

  it('loads data-backed command actions for SFTP edit targets and run results', async () => {
    listSftpServers.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
      servers: [
        {
          sftpServerId: 'warehouse',
          description: 'Warehouse Dropship',
          host: 'sftp.example.com',
          port: 22,
          username: 'orders',
          remoteAttributes: 'Y',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
    })
    // The command palette now reads run results from the runResultsStore
    // cache (populated at login by the global hydrate fan-out) instead of
    // making an on-demand DB call. Seed it directly here to exercise the
    // palette's render path.
    const { useRunResultsStore } = await import('../stores/runResults')
    useRunResultsStore().upsertOutput({
      fileName: 'Order-Match-diff-20260424.json',
      sourceFormat: 'json',
      availableFormats: ['json'],
      savedRunId: 'RS_ORDER_MATCH',
      savedRunName: 'Order Match',
      file1Label: 'OMS',
      file2Label: 'Shopify',
      totalDifferences: 12,
    })

    const wrapper = mountApp()
    await flushPromises()

    await wrapper.get('.mascot-fab').trigger('click')
    await flushPromises()

    expect(listSftpServers).toHaveBeenCalledWith({ pageIndex: 0, pageSize: 200 }, expect.any(AbortSignal))
    expect(listGeneratedOutputs).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Edit SFTP: Warehouse Dropship')
    expect(wrapper.text()).toContain('Open Result: Order Match')
  })

  it('preserves workflow origin state for data-backed workflow command routes', async () => {
    route.name = 'settings-sftp'
    route.path = '/settings/sftp'
    route.fullPath = '/settings/sftp'
    route.meta = { surfaceMode: 'static', staticPageLabel: 'SFTP Servers' }
    listSftpServers.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
      servers: [
        {
          sftpServerId: 'warehouse',
          description: 'Warehouse Dropship',
          host: 'sftp.example.com',
          port: 22,
          username: 'orders',
          remoteAttributes: 'Y',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
    })

    const wrapper = mountApp()
    await flushPromises()

    await wrapper.get('.mascot-fab').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="command-action-data-sftp-server-warehouse"]').trigger('click')
    await flushPromises()

    expect(draftStoreState.setWorkflowOrigin).toHaveBeenCalledWith('SFTP Servers', '/settings/sftp')
    expect(push).toHaveBeenCalledWith('/settings/sftp/edit/warehouse')
  })

  // DAR-UI-173: a role without access still sees these entries, disabled, never filtered out.
  it('lists run, create and SFTP entries disabled for a view-only role, naming the access each needs', async () => {
    authState.sessionInfo = {
      userId: '100000',
      username: 'test.viewer',
      canRunActiveTenantReconciliation: false,
      canEditActiveTenantData: false,
      canManageDarpanCore: false,
      isSuperAdmin: false,
    }
    listSftpServers.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
      servers: [
        {
          sftpServerId: 'warehouse',
          description: 'Warehouse Dropship',
          host: 'sftp.example.com',
          port: 22,
          username: 'orders',
          remoteAttributes: 'Y',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
    })

    const wrapper = mountApp()
    await flushPromises()
    await wrapper.get('.mascot-fab').trigger('click')
    await flushPromises()

    const listed = wrapper.findComponent({ name: 'CommandPalette' }).props('actions') as Array<{
      id: string
      disabled?: boolean
      needs?: string
    }>
    const byId = (id: string) => listed.find((action) => action.id === id)
    expect(byId('navigate-run-reconciliation')).toMatchObject({ disabled: true, needs: 'run' })
    expect(byId('navigate-schema-infer')).toMatchObject({ disabled: true, needs: 'edit' })
    expect(byId('navigate-create-reconciliation')).toMatchObject({ disabled: true, needs: 'edit' })
    expect(byId('navigate-create-run-flowchart')).toMatchObject({ disabled: true, needs: 'edit' })
    expect(byId('data-sftp-server-warehouse')).toMatchObject({ disabled: true, needs: 'run' })
    expect(byId('navigate-hub')?.disabled).toBeUndefined()

    await wrapper.get('[data-testid="command-action-navigate-run-reconciliation"]').trigger('click')
    await wrapper.get('[data-testid="command-action-data-sftp-server-warehouse"]').trigger('click')
    await flushPromises()
    expect(push).not.toHaveBeenCalled()
  })

  it('enables Edit SFTP on run access alone, while create entries still need edit', async () => {
    authState.sessionInfo = {
      userId: '100000',
      username: 'test.runner',
      canRunActiveTenantReconciliation: true,
      canEditActiveTenantData: false,
      canManageDarpanCore: false,
      isSuperAdmin: false,
    }
    listSftpServers.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 1, pageCount: 1 },
      servers: [
        {
          sftpServerId: 'warehouse',
          description: 'Warehouse Dropship',
          host: 'sftp.example.com',
          port: 22,
          username: 'orders',
          remoteAttributes: 'Y',
          hasPassword: true,
          hasPrivateKey: false,
        },
      ],
    })

    const wrapper = mountApp()
    await flushPromises()
    await wrapper.get('.mascot-fab').trigger('click')
    await flushPromises()

    const listed = wrapper.findComponent({ name: 'CommandPalette' }).props('actions') as Array<{
      id: string
      disabled?: boolean
      needs?: string
    }>
    const byId = (id: string) => listed.find((action) => action.id === id)
    expect(byId('navigate-run-reconciliation')).toMatchObject({ disabled: false, needs: 'run' })
    expect(byId('navigate-schema-infer')).toMatchObject({ disabled: true, needs: 'edit' })
    expect(byId('data-sftp-server-warehouse')).toMatchObject({ disabled: false, needs: 'run' })

    await wrapper.get('[data-testid="command-action-data-sftp-server-warehouse"]').trigger('click')
    await flushPromises()
    expect(push).toHaveBeenCalledWith('/settings/sftp/edit/warehouse')
  })

  it('keeps Ask Darpan schema navigation limited to valid schema entry points', () => {
    const source = readFileSync('src/App.vue', 'utf8')

    expect(source).toContain("id: 'navigate-schema-library'")
    expect(source).toContain("label: 'Open Schema Library'")
    expect(source).toContain("id: 'navigate-schema-infer'")
    expect(source).toContain("label: 'Create Schema'")
  })

  it('adds tenant integration settings to Ask Darpan navigation', async () => {
    const wrapper = mountApp()
    await flushPromises()

    await wrapper.get('.mascot-fab').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="command-action-navigate-tenant-settings"]').text()).toBe('Open Tenant Settings')
    expect(wrapper.find('[data-testid="command-action-navigate-notifications"]').text()).toBe('Configure Notifications')
    expect(wrapper.find('[data-testid="command-action-navigate-shopify"]').text()).toBe('Open Shopify Settings')
    expect(wrapper.find('[data-testid="command-action-navigate-oms"]').text()).toBe('Open HotWax Settings')
  })

  // DAR-UI-138, DAR-UI-184. Insights are a top-level page; Cmd+K finds them by their old names (queries, scripts) too.
  it('lists Insights in Ask Darpan, found by insights, queries or scripts, and opens /insights', async () => {
    const wrapper = mountApp()
    await flushPromises()

    const palette = await openLauncher(wrapper)
    const queries = launcherAction(palette, 'navigate-queries') as LauncherAction & { aliases?: string[] }
    expect(queries?.label).toBe('Insights')
    expect(queries?.aliases).toEqual(expect.arrayContaining(['insights', 'insight', 'queries', 'query', 'scripts']))

    palette.vm.$emit('execute', queries)
    await flushPromises()
    expect(push).toHaveBeenCalledWith('/insights')
  })

  // DAR-UI-184. Cmd+K names what each action starts: the Sync create, and a saved run's run page; the old words still find them.
  it('names the Sync create and the run page plainly', async () => {
    const wrapper = mountApp()
    await flushPromises()

    const palette = await openLauncher(wrapper)
    const actions = palette.props('actions') as CommandAction[]
    expect(launcherAction(palette, 'navigate-create-reconciliation')?.label).toBe('Create Sync Run')
    expect(launcherAction(palette, 'navigate-run-reconciliation')?.label).toBe('Start a Run')
    expect(rankCommandActions(actions, 'reconciliation').map((action) => action.label)).toEqual(expect.arrayContaining(['Create Sync Run', 'Start a Run']))
  })

  // DAR-UI-184. The old feature words still find the renamed pages.
  it('typing an old feature word still finds the renamed page', async () => {
    const wrapper = mountApp()
    await flushPromises()

    const palette = await openLauncher(wrapper)
    const actions = palette.props('actions') as CommandAction[]
    const cases: Array<[string, string]> = [['automation', 'Open Routines'], ['automations', 'Open Routines'], ['routine', 'Open Routines'], ['queries', 'Insights'], ['query', 'Insights']]
    for (const [typed, label] of cases) {
      expect(rankCommandActions(actions, typed).map((action) => action.label), typed).toContain(label)
    }
  })

  it('uses a reduced gap between the floating quick actions and Ask Darpan bubble', () => {
    expect(rootTokens()['--floating-actions-gap']).toBe('calc(var(--space-4) / 2)')
  })

  it('keeps dashboard tile copy centered through the shared static-page tile contract', () => {
    const homeSource = readFileSync('src/pages/HomePage.vue', 'utf8')
    const runHistorySource = readFileSync('src/pages/reconciliation/ReconciliationRunHistoryPage.vue', 'utf8')

    expect(rule('.static-page-tile')).toMatchObject({ 'align-items': 'center', 'justify-content': 'center', 'text-align': 'center' })
    expect(rule('.static-page-tile-title')['max-width']).toBe('100%')
    expect(homeSource).not.toContain('.static-page-tile {')
    expect(homeSource).not.toContain('.static-page-tile-title {')
    // The run-history tile's left-aligned override moved into the shared stylesheet (DAR-UI-050).
    expect(runHistorySource).toContain('run-history-tile')
    expect(rule('.run-history-tile')).toMatchObject({ 'align-items': 'flex-start', 'text-align': 'left' })
  })

  it('anchors static-page board content to the top so single-section dashboards do not stretch internal spacing', () => {
    expect(rule('.static-page-frame')).toMatchObject({ 'justify-items': 'center', 'align-items': 'start' })
    expect(rule('.static-page-board')).toMatchObject({ 'align-content': 'start', 'min-height': 'var(--static-board-min-height)' })
  })

  it('does not apply an accent focus highlight to editable form controls in the shared design system', () => {
    const textFieldFocusSelector =
      "input:not([type='checkbox']):not([type='radio']):not([type='range']):not([type='file']):not([type='button']):not([type='submit']):not([type='reset']):not([type='color']):focus"
    const quiet = { outline: 'none', 'box-shadow': 'none', 'border-color': 'var(--border)' }

    for (const selector of [textFieldFocusSelector, 'select:focus', 'select:focus-visible', 'textarea:focus-visible']) {
      expect(rule(selector), selector).toMatchObject(quiet)
    }
    expect(hasRule(STYLE, 'select option:checked')).toBe(true)
    // No accent ring on a field: only buttons carry one.
    expect(hasRule(STYLE, 'input:focus-visible')).toBe(false)
  })

  it('keeps shared checkbox and radio controls on grayscale accent tokens', () => {
    expect(rule("input[type='checkbox']")['accent-color']).toBe('var(--text-soft)')
    expect(rule("input[type='radio']")['accent-color']).toBe('var(--text-soft)')
  })

  it('uses a shared chevron-style select arrow inset away from the right border', () => {
    const select = rule('select:not([multiple]):not([size])')
    expect(select.appearance).toBe('none')
    expect(select['background-image']).toContain('transparent 43%')
    expect(select['background-position']).toContain('calc(100% - 1.03rem)')
    expect(select['padding-right']).toBe('2.2rem')
    expect(rule('.app-table td select')['padding-right']).toBe('2rem')
  })

  it('routes current editable dropdown surfaces through app-controlled select components instead of native select menus', () => {
    const sharedSelectSource = readFileSync('src/components/ui/AppSelect.vue', 'utf8')
    const runsWorkflowSource = readFileSync('src/pages/settings/RunsSettingsWorkflowPage.vue', 'utf8')
    const sftpWorkflowSource = readFileSync('src/pages/settings/SftpServerWorkflowPage.vue', 'utf8')
    const timezonePopupSource = readFileSync('src/components/settings/TimezonePopup.vue', 'utf8')
    const authSource = readFileSync('src/pages/settings/NetSuiteAuthWorkflowPage.vue', 'utf8')
    const shopifySource = readFileSync('src/pages/settings/ShopifyAuthWorkflowPage.vue', 'utf8')
    const omsSource = readFileSync('src/pages/settings/OmsRestSourceWorkflowPage.vue', 'utf8')
    const schemaEditorSource = readFileSync('src/pages/jsonschema/JsonSchemaEditorPage.vue', 'utf8')

    expect(sharedSelectSource).toContain('app-select-option--selected')
    expect(sharedSelectSource).not.toContain('var(--accent)')
    expect(runsWorkflowSource).toContain('<AppSelect')
    expect(runsWorkflowSource).not.toContain('<select')
    expect(sftpWorkflowSource).toContain('<WorkflowSelect')
    expect(sftpWorkflowSource).not.toContain('<select')
    expect(timezonePopupSource).toContain('<AppSelect')
    expect(timezonePopupSource).not.toContain('<select')
    expect(authSource).toContain('<AppSelect')
    expect(authSource).not.toContain('<select')
    expect(shopifySource).toContain('<AppSelect')
    // S99-107: Active is a Yes/No select on both connection forms, as on NetSuite's (it was a checkbox here).
    expect(shopifySource).toMatch(/<AppSelect\s+v-model="form\.isActive"/)
    expect(shopifySource).not.toContain('<select')
    expect(omsSource).toContain('<AppSelect')
    expect(omsSource).toMatch(/<AppSelect\s+v-model="form\.isActive"/)
    expect(omsSource).toContain('<WorkflowShortcutChoiceCards')
    expect(omsSource).not.toContain('<select')
    expect(schemaEditorSource).toContain('<AppSelect')
    expect(schemaEditorSource).not.toContain('<select')
  })

  it('routes current save actions through the shared icon-only save control', () => {
    const saveActionSource = readFileSync('src/components/ui/AppSaveAction.vue', 'utf8')
    const workflowStepFormSource = readFileSync('src/components/workflow/WorkflowStepForm.vue', 'utf8')
    const runsWorkflowSource = readFileSync('src/pages/settings/RunsSettingsWorkflowPage.vue', 'utf8')
    const timezonePopupSource = readFileSync('src/components/settings/TimezonePopup.vue', 'utf8')
    const authSource = readFileSync('src/pages/settings/NetSuiteAuthWorkflowPage.vue', 'utf8')
    const shopifySource = readFileSync('src/pages/settings/ShopifyAuthWorkflowPage.vue', 'utf8')
    const omsSource = readFileSync('src/pages/settings/OmsRestSourceWorkflowPage.vue', 'utf8')
    const schemaEditorSource = readFileSync('src/pages/jsonschema/JsonSchemaEditorPage.vue', 'utf8')
    const stepMachineSource = readFileSync('src/composables/useWorkflowStepMachine.ts', 'utf8')

    expect(saveActionSource).toContain('app-icon-action app-icon-action--large app-icon-action--primary')
    expect(saveActionSource).toContain('aria-label')
    expect(workflowStepFormSource).toContain('<AppSaveAction')
    expect(workflowStepFormSource).toContain("primaryActionVariant === 'save'")
    expect(stepMachineSource).toContain("? 'Save'")
    expect(runsWorkflowSource).toContain('<WorkflowStepForm')
    expect(runsWorkflowSource).toContain('primary-action-variant="save"')
    expect(timezonePopupSource).toContain('<WorkflowStepForm')
    expect(timezonePopupSource).toContain('primary-action-variant="save"')
    // The connection wizards bind one shared form contract (useConnectionWorkflow, DAR-OPS-029 U11).
    for (const source of [authSource, shopifySource, omsSource]) {
      expect(source).toContain('<WorkflowStepForm')
      expect(source).toContain('v-bind="formBindings"')
      expect(source).toContain('useConnectionWorkflow')
    }
    const connectionWorkflowSource = readFileSync('src/pages/settings/useConnectionWorkflow.ts', 'utf8')
    expect(connectionWorkflowSource).toContain('useWorkflowStepMachine')
    expect(connectionWorkflowSource).toContain('primaryLabel: machine.primaryLabel.value')
    expect(connectionWorkflowSource).toContain('primaryActionVariant: machine.primaryActionVariant.value')
    expect(schemaEditorSource).toContain('<AppSaveAction')
  })

  it('routes edit-workflow cancel actions through the shared icon-only X control', () => {
    const cancelActionSource = readFileSync('src/components/ui/AppCancelAction.vue', 'utf8')
    const workflowStepFormSource = readFileSync('src/components/workflow/WorkflowStepForm.vue', 'utf8')
    const runsWorkflowSource = readFileSync('src/pages/settings/RunsSettingsWorkflowPage.vue', 'utf8')
    const sftpWorkflowSource = readFileSync('src/pages/settings/SftpServerWorkflowPage.vue', 'utf8')
    const authSource = readFileSync('src/pages/settings/NetSuiteAuthWorkflowPage.vue', 'utf8')
    const shopifySource = readFileSync('src/pages/settings/ShopifyAuthWorkflowPage.vue', 'utf8')
    const omsSource = readFileSync('src/pages/settings/OmsRestSourceWorkflowPage.vue', 'utf8')

    expect(cancelActionSource).toContain('class="app-icon-action app-icon-action--large"')
    expect(cancelActionSource).toContain('<AppIcon name="cancel" />')
    expect(workflowStepFormSource).toContain('<AppCancelAction')
    expect(workflowStepFormSource).toContain("showCancelAction: false")
    expect(runsWorkflowSource).toContain(':show-cancel-action="true"')
    for (const source of [sftpWorkflowSource, authSource, shopifySource, omsSource]) {
      expect(source).toContain('v-bind="formBindings"')
    }
    expect(readFileSync('src/pages/settings/useConnectionWorkflow.ts', 'utf8')).toContain('showCancelAction: isEditing.value')
  })

  it('provides shared settings-dashboard layout utilities while static pages inherit dynamic board height globally', () => {
    const staticFrameSource = readFileSync('src/components/ui/StaticPageFrame.vue', 'utf8')
    const sftpPageSource = readFileSync('src/pages/settings/SftpServersPage.vue', 'utf8')
    const netsuiteSource = readFileSync('src/pages/settings/NetSuiteSettingsPage.vue', 'utf8')
    const recordListSource = readFileSync('src/pages/settings/SettingsRecordListSection.vue', 'utf8')

    expect(rootTokens()['--static-board-min-height']).toBe('0')
    expect(staticFrameSource).toContain('<div v-if="$slots.actions" class="static-page-actions">')
    expect(rule('.static-page-actions')).toMatchObject({ width: 'min(var(--static-frame-width), 100%)', 'justify-content': 'center' })
    expect(hasRule(STYLE, '.static-page-record-grid')).toBe(true)
    expect(hasRule(STYLE, '.static-page-record-grid--fixed')).toBe(true)
    expect(rule('.static-page-record-tile')['min-height']).toBe('var(--static-tile-min-height)')
    expect(hasRule(STYLE, '.static-page-create-action')).toBe(true)
    expect(rule('.static-page-action-tile').width).toBe('calc((100% - (var(--static-tile-gap) * 2)) / 3)')
    expect(sftpPageSource).not.toContain('static-page-frame--records')
    expect(sftpPageSource).not.toContain('<style scoped>')
    expect(netsuiteSource).toContain('<ConnectionListPage')
    expect(recordListSource).toContain('static-page-record-grid')
    expect(recordListSource).toContain('static-page-record-tile')
  })

  it('provides a shared compact workflow-form contract for multi-input settings workflows', () => {
    const workflowForm = 'src/components/workflow/WorkflowStepForm.vue'
    const runsWorkflowSource = readFileSync('src/pages/settings/RunsSettingsWorkflowPage.vue', 'utf8')
    const sftpWorkflowSource = readFileSync('src/pages/settings/SftpServerWorkflowPage.vue', 'utf8')
    const timezonePopupSource = readFileSync('src/components/settings/TimezonePopup.vue', 'utf8')
    const authWorkflowSource = readFileSync('src/pages/settings/NetSuiteAuthWorkflowPage.vue', 'utf8')
    const shopifyWorkflowSource = readFileSync('src/pages/settings/ShopifyAuthWorkflowPage.vue', 'utf8')
    const omsWorkflowSource = readFileSync('src/pages/settings/OmsRestSourceWorkflowPage.vue', 'utf8')

    for (const selector of ['.workflow-form-grid', '.workflow-form-grid--two', '.workflow-form-grid--compact', '.workflow-form-grid--shopify-compact', '.workflow-form-textarea']) {
      expect(hasRule(STYLE, selector), selector).toBe(true)
    }
    expect(rule('.workflow-form-grid--shopify-compact .wizard-input-shell')['grid-template-rows']).toBe('auto 2.2rem')
    expect(declarationsFor(workflowForm, '.wizard-question-shell')).toMatchObject({
      '--workflow-form-answer-size': 'var(--workflow-answer-size)',
      '--workflow-form-select-size': 'var(--workflow-select-size)',
    })
    expect(declarationsFor(workflowForm, '.wizard-question-shell :deep(.wizard-answer-control)')['font-size']).toBe('var(--workflow-form-answer-size)')
    expect(declarationsFor(workflowForm, '.wizard-question-shell :deep(select.wizard-answer-control)')['font-size']).toBe('var(--workflow-form-select-size)')
    expect(runsWorkflowSource).toContain("'workflow-form--edit-single-page'")
    expect(runsWorkflowSource).toContain('edit-surface')
    expect(runsWorkflowSource).toContain(':show-enter-hint="false"')
    expect(timezonePopupSource).toContain('workflow-form--edit-single-page')
    for (const source of [sftpWorkflowSource, authWorkflowSource, shopifyWorkflowSource, omsWorkflowSource]) {
      expect(source).toContain('<WorkflowPage v-bind="pageBindings"')
      expect(source).toContain('v-bind="formBindings"')
    }
    const connectionWorkflow = readFileSync('src/pages/settings/useConnectionWorkflow.ts', 'utf8')
    expect(connectionWorkflow).toContain("'workflow-form--edit-single-page': isEditing.value")
    expect(connectionWorkflow).toContain('editSurface: isEditing.value')
    expect(connectionWorkflow).toContain('showEnterHint: !isEditing.value')
    expect(omsWorkflowSource).toContain(':show-enter-hint="!isEditing && !isCreateChoiceStep"')
    expect(omsWorkflowSource).toContain('<WorkflowShortcutChoiceCards')
    expect(sftpWorkflowSource).not.toContain('settings-workflow-form')
  })

  it('left-aligns checkbox-only table controls in the shared table system', () => {
    const schemaEditorSource = readFileSync('src/pages/jsonschema/JsonSchemaEditorPage.vue', 'utf8')

    expect(rule('.checkbox-inline--control-only')['justify-content']).toBe('flex-start')
    expect(hasRule(STYLE, '.checkbox-inline input:not(.app-table__checkbox)')).toBe(true)
    expect(rule('.app-table__checkbox')).toMatchObject({
      appearance: 'none', width: '2.2rem', height: '2.2rem', padding: '0', 'border-radius': 'var(--icon-container-radius)',
    })
    expect(hasRule(STYLE, '.app-table__checkbox::after')).toBe(true)
    expect(schemaEditorSource).toContain('class="app-table__checkbox"')
  })

  it('vertically centers shared table action cells for icon-only row actions', () => {
    expect(rule('.app-table td.app-table__action-cell')).toMatchObject({ 'vertical-align': 'middle', 'line-height': '0' })
  })

  it('provides a shared control-cell contract for vertically centering boxed controls within table rows', () => {
    const schemaEditorSource = readFileSync('src/pages/jsonschema/JsonSchemaEditorPage.vue', 'utf8')

    expect(rule('.app-table td.app-table__control-cell')['vertical-align']).toBe('middle')
    expect(rule('.app-table__control-wrap')).toMatchObject({ 'align-items': 'center', 'min-height': '2.2rem', 'line-height': '0' })
    expect(rule('.app-table__control-wrap--start')['justify-content']).toBe('flex-start')
    expect(rule('.app-table__control-wrap--end')['justify-content']).toBe('flex-end')
    expect(schemaEditorSource).toContain("cellClass: 'app-table__control-cell'")
    expect(schemaEditorSource).toContain('app-table__control-wrap app-table__control-wrap--start')
    expect(schemaEditorSource).toContain('app-table__control-wrap app-table__control-wrap--end')
    expect(schemaEditorSource).not.toContain('transform: translateY(2px);')
  })

  it('provides shared static-page list, module, summary, and pager contracts for future settings migrations', () => {
    const sftpPageSource = readFileSync('src/pages/settings/SftpServersPage.vue', 'utf8')
    const netsuiteSource = readFileSync('src/pages/settings/NetSuiteSettingsPage.vue', 'utf8')
    const recordListSource = readFileSync('src/pages/settings/SettingsRecordListSection.vue', 'utf8')
    const browseSource = readFileSync('src/pages/jsonschema/JsonSchemaBrowsePage.vue', 'utf8')
    const editorSource = readFileSync('src/pages/jsonschema/JsonSchemaEditorPage.vue', 'utf8')

    for (const selector of ['.static-page-pager', '.static-page-list-tile', '.static-page-list-tile__meta', '.static-page-summary-card', '.static-page-summary-label']) {
      expect(hasRule(STYLE, selector), selector).toBe(true)
    }
    expect(rule('.static-page-summary-grid')['align-items']).toBe('start')
    expect(recordListSource).toContain('<AppListPager')
    expect(sftpPageSource).toContain("pagerAriaLabel: 'SFTP server pages'")
    expect(netsuiteSource).toContain("pagerAriaLabel: 'NetSuite auth pages'")
    expect(recordListSource).toContain('static-page-record-grid--fixed')
    expect(netsuiteSource).not.toContain('class="static-page-list-toolbar"')
    expect(browseSource).toContain('static-page-list-tile')
    expect(browseSource).not.toContain('<style scoped>')
    expect(editorSource).toContain('static-page-summary-grid')
    expect(editorSource).toContain('static-page-summary-card')
    expect(editorSource).toContain('static-page-summary-label')
  })

  it('centers shared append-row actions inside the table frame', () => {
    expect(rule('.app-table__append-action')['justify-content']).toBe('center')
  })

  it('uses a shared rectangular radius token for shared icon containers without changing floating FABs', () => {
    const iconContainer = { 'border-radius': 'var(--icon-container-radius)', color: 'color-mix(in oklab, var(--danger) 82%, var(--text))' }
    expect(rootTokens()['--icon-container-radius']).toBe('var(--radius-sm)')
    for (const selector of ['.app-table__header-action', '.app-icon-action', '.app-table__icon-action']) {
      expect(rule(selector), selector).toMatchObject(iconContainer)
    }
    expect(rootTokens()['--radius-pill']).toBe('999px')
  })

  it('keeps the semantic primary save-action class without dedicated icon-action overrides', () => {
    const saveActionSource = readFileSync('src/components/ui/AppSaveAction.vue', 'utf8')

    expect(saveActionSource).toContain('app-icon-action--primary')
    for (const selector of ['.app-icon-action--primary', '.app-icon-action--primary:hover', '.app-icon-action--primary:disabled']) {
      expect(hasRule(STYLE, selector), selector).toBe(false)
    }
  })

  it('provides a shared large icon action variant for oversized footer controls', () => {
    expect(rule('.app-icon-action--large')).toMatchObject({ width: '2.8rem', 'min-height': '2.8rem' })
    expect(rule('.app-icon-action--large svg')).toMatchObject({ width: '1.35rem', height: '1.35rem' })
  })

  it('provides a shared danger icon action variant for destructive icon-only controls', () => {
    for (const selector of ['.app-icon-action--danger', '.app-table__icon-action--danger']) {
      expect(rule(selector).color, selector).toBe('color-mix(in oklab, var(--danger) 82%, var(--text))')
    }
  })

  it('keeps the shared theme palette strictly grayscale in both light and dark modes', () => {
    const source = readFileSync('src/style.css', 'utf8')
    const grayscaleTokens = [
      '--bg',
      '--surface',
      '--surface-2',
      '--surface-3',
      '--border',
      '--border-soft',
      '--text',
      '--text-soft',
      '--text-muted',
      '--text-dim',
      '--accent',
      '--accent-ink',
      '--success',
      '--warning',
      '--danger',
    ]
    const themeBlocks = [rootTokens(), rule(":root[data-theme='light']")]

    themeBlocks.forEach((block) => {
      grayscaleTokens.forEach((token) => {
        const value = block[token] ?? ''
        const channels = value.match(/^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/)

        expect(channels).toBeTruthy()
        expect(channels?.[1]).toBe(channels?.[2])
        expect(channels?.[2]).toBe(channels?.[3])
      })
    })

    expect(source).not.toContain('#d7a7a7')
    expect(source).not.toContain('#8d4a4a')
    expect(source).not.toContain('#c6ced8')
    expect(source).not.toContain('#dbe1e8')
    expect(source).not.toContain('#5f6b79')
  })

  it('leaves the theme to /light and /dark instead of listing a toggle action', async () => {
    const wrapper = mountApp()
    await flushPromises()

    const palette = await openLauncher(wrapper)

    // The toggle had to name the theme it switched TO, which meant a label that changed
    // under the reader. Two absolute commands say it once and never move.
    expect(launcherAction(palette, 'action-toggle-theme')).toBeUndefined()
  })

  it('shows the active tenant below the user name in the user menu', async () => {
    authState.sessionInfo = {
      ...authState.sessionInfo!,
      activeTenantUserGroupId: 'GORJANA',
      activeTenantLabel: 'Gorjana',
      availableTenants: [{ userGroupId: 'GORJANA', label: 'Gorjana' }],
    }

    const wrapper = mountApp()
    await flushPromises()

    const palette = await openLauncher(wrapper)

    // Who you are and which tenant you are in was the menu's job. It is load-bearing in
    // a multi-tenant app, so it moved with the rest rather than being dropped.
    expect(launcherAction(palette, 'action-identity')?.label).toBe('test.customer · Gorjana')
  })

  it('does not render authenticated action errors inside the user menu', async () => {
    authState.error = 'The name [metaClass] is not a valid field name or relationship name for entity moqui.security.UserAccount'

    const wrapper = mountApp()
    await flushPromises()

    const palette = await openLauncher(wrapper)
    const identity = launcherAction(palette, 'action-identity')

    expect(identity?.label).toBe('test.customer')
    expect(identity?.description).not.toContain('metaClass')
  })

  it('routes to user settings from the identity row', async () => {
    const wrapper = mountApp()
    await flushPromises()

    const palette = await openLauncher(wrapper)
    palette.vm.$emit('execute', launcherAction(palette, 'action-identity'))
    await flushPromises()

    expect(push).toHaveBeenCalledWith('/settings/user')
  })

  it('dims the page for the launcher and lets it go again', async () => {
    const wrapper = mountApp()
    await flushPromises()

    await openLauncher(wrapper)
    expect(wrapper.find('.app-shell').classes()).toContain('app-shell--popup-open')

    wrapper.findComponent({ name: 'CommandPalette' }).vm.$emit('close')
    await flushPromises()

    expect(wrapper.find('.app-shell').classes()).not.toContain('app-shell--popup-open')
  })

  it('dims the page for a warning popup too, not only for the launcher', async () => {
    // A warning popup is a popup: same wash, same blurred page behind it. Without this it read
    // as a bubble in the corner rather than something that had opened over the page.
    const wrapper = mountApp()
    await flushPromises()

    const mascot = useMascotStore()
    mascot.raise({ id: 'drift', title: 'Out of date', prompt: 'Sync this routine with its run?', body: 'it drifted', actions: [] })
    mascot.openWarnings()
    await flushPromises()

    expect(wrapper.find('.app-shell').classes()).toContain('app-shell--popup-open')

    mascot.closeWarnings()
    await flushPromises()
    expect(wrapper.find('.app-shell').classes()).not.toContain('app-shell--popup-open')
  })

  it('dims the page for any open AppDialog, from the one dialog layer (DAR-UI-166)', async () => {
    const wrapper = mountApp()
    await flushPromises()
    expect(wrapper.find('.app-shell').classes()).not.toContain('app-shell--popup-open')

    const release = openDialog(() => {}, { modal: true })
    await flushPromises()
    expect(wrapper.find('.app-shell').classes()).toContain('app-shell--popup-open')

    release()
    await flushPromises()
    expect(wrapper.find('.app-shell').classes()).not.toContain('app-shell--popup-open')
  })

  it('leaves the page sharp for an anchored popover, which is not modal', async () => {
    const wrapper = mountApp()
    await flushPromises()

    const release = openDialog(() => {}, { modal: false })
    await flushPromises()
    expect(wrapper.find('.app-shell').classes()).not.toContain('app-shell--popup-open')
    release()
  })

  it('switches the shell into workflow mode for workflow routes', async () => {
    route.name = 'reconciliation-create'
    route.path = '/reconciliation/create'
    route.fullPath = '/reconciliation/create'
    route.meta = { surfaceMode: 'workflow' }

    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.find('.app-shell').classes()).toContain('app-shell--workflow')
    expect(wrapper.find('.content-shell').classes()).toContain('content-shell--workflow')
    expect(document.body.classList.contains('surface-mode-workflow')).toBe(true)
  })

  it('routes back to the hub from the launcher on non-hub routes', async () => {
    route.name = 'settings-tenant'
    route.path = '/settings/tenant'
    route.fullPath = '/settings/tenant'
    route.meta = {}

    const wrapper = mountApp()
    await flushPromises()

    const palette = await openLauncher(wrapper)
    palette.vm.$emit('execute', launcherAction(palette, 'navigate-hub'))
    await flushPromises()

    expect(push).toHaveBeenCalledWith('/')
  })

  it('ignores keydown events that carry no key instead of throwing', async () => {
    mountApp()
    await flushPromises()

    // Browsers and extensions can dispatch keydown events with no `key` (synthetic events,
    // some IME/autofill paths). The global handler must not blow up on them — it used to
    // call event.key.toLowerCase() unguarded, which threw TypeError into the error reporter
    // on every such event.
    const keyless = new KeyboardEvent('keydown', { bubbles: true, cancelable: true })
    Object.defineProperty(keyless, 'key', { value: undefined })

    expect(() => window.dispatchEvent(keyless)).not.toThrow()
    await flushPromises()
  })

  it('uses Escape to abort workflow routes back to the hub when no static origin is available', async () => {
    route.name = 'reconciliation-create'
    route.path = '/reconciliation/create'
    route.fullPath = '/reconciliation/create'
    route.meta = { surfaceMode: 'workflow' }

    mountApp()
    await flushPromises()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()

    expect(push).toHaveBeenCalledWith('/')
  })

  it('shows a temporary Escape hint when a workflow route has static origin state', async () => {
    vi.useFakeTimers()
    route.name = 'reconciliation-create'
    route.path = '/reconciliation/create'
    route.fullPath = '/reconciliation/create'
    route.meta = { surfaceMode: 'workflow' }
    draftStoreState.workflowOrigin = { label: 'Dashboard', path: '/' }

    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.text()).toContain('Esc to go back to Dashboard')

    vi.advanceTimersByTime(2000)
    await flushPromises()

    expect(wrapper.text()).not.toContain('Esc to go back to Dashboard')
  })

  it('shows workflow warning hints for five seconds in the Escape hint position', async () => {
    vi.useFakeTimers()

    const wrapper = mountApp()
    await flushPromises()

    document.dispatchEvent(new CustomEvent(WORKFLOW_HINT_REQUEST_EVENT, {
      detail: {
        message: 'Password incorrect.',
        tone: 'warning',
        durationMs: 5000,
      },
    }))
    await flushPromises()

    const hint = wrapper.get('.workflow-escape-hint')
    expect(hint.text()).toBe('Password incorrect.')
    expect(hint.classes()).toContain('workflow-escape-hint--warning')

    vi.advanceTimersByTime(4999)
    await flushPromises()
    expect(wrapper.text()).toContain('Password incorrect.')

    vi.advanceTimersByTime(1)
    await flushPromises()
    expect(wrapper.text()).not.toContain('Password incorrect.')
  })

  it('uses Escape to return workflow routes to the static origin when provided', async () => {
    route.name = 'reconciliation-create'
    route.path = '/reconciliation/create'
    route.fullPath = '/reconciliation/create'
    route.meta = { surfaceMode: 'workflow' }
    draftStoreState.workflowOrigin = { label: 'Schema Library', path: '/schemas/library' }

    mountApp()
    await flushPromises()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()

    expect(push).toHaveBeenCalledWith('/schemas/library')
  })

  // S99-129 (OC246): back on a wizard from its own detour, the origin still names the wizard until the wizard puts back
  // where it was opened from. The shell says no "Esc to go back to" the page already showing, and reads the origin when
  // Esc is pressed, not the one it saw on arrival.
  it('follows the origin as it is when Escape is pressed, and names no origin that is the page itself', async () => {
    route.name = 'reconciliation-create'
    route.path = '/reconciliation/create'
    route.fullPath = '/reconciliation/create'
    route.meta = { surfaceMode: 'workflow' }
    draftStoreState.workflowOrigin = { label: 'Reconciliation Setup', path: '/reconciliation/create' }

    const wrapper = mountApp()
    await flushPromises()
    expect(wrapper.text()).not.toContain('Esc to go back to Reconciliation Setup')

    draftStoreState.workflowOrigin = { label: 'Dashboard', path: '/' }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()

    expect(push).toHaveBeenCalledWith('/')
  })

  it('lets workflow pages handle Escape through the shared cancel request before shell fallback', async () => {
    route.name = 'reconciliation-ruleset-editor'
    route.path = '/reconciliation/ruleset-manager/rules'
    route.fullPath = '/reconciliation/ruleset-manager/rules'
    route.meta = { surfaceMode: 'workflow' }
    const handleCancelRequest = vi.fn((event: Event) => {
      event.preventDefault()
    })
    document.addEventListener(WORKFLOW_CANCEL_REQUEST_EVENT, handleCancelRequest)

    try {
      mountApp()
      await flushPromises()

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await flushPromises()

      expect(handleCancelRequest).toHaveBeenCalledTimes(1)
      expect(push).not.toHaveBeenCalled()
    } finally {
      document.removeEventListener(WORKFLOW_CANCEL_REQUEST_EVENT, handleCancelRequest)
    }
  })

  it('lets static-page popup workflows handle Escape through the shared cancel request', async () => {
    route.name = 'settings-user'
    route.path = '/settings/user'
    route.fullPath = '/settings/user'
    route.meta = {}
    const handleCancelRequest = vi.fn((event: Event) => {
      event.preventDefault()
    })
    document.addEventListener(WORKFLOW_CANCEL_REQUEST_EVENT, handleCancelRequest)

    try {
      mountApp()
      await flushPromises()

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await flushPromises()

      expect(handleCancelRequest).toHaveBeenCalledTimes(1)
      expect(push).not.toHaveBeenCalled()
    } finally {
      document.removeEventListener(WORKFLOW_CANCEL_REQUEST_EVENT, handleCancelRequest)
    }
  })

  it('carries workflow origin route state when Escape aborts a nested workflow', async () => {
    route.name = 'reconciliation-ruleset-editor'
    route.path = '/reconciliation/ruleset-manager/rules'
    route.fullPath = '/reconciliation/ruleset-manager/rules'
    route.meta = { surfaceMode: 'workflow' }
    draftStoreState.workflowOrigin = { label: 'Run Details', path: '/reconciliation/ruleset-manager' }

    mountApp()
    await flushPromises()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()

    expect(push).toHaveBeenCalledWith('/reconciliation/ruleset-manager')
  })

  it('clears retained focus after Escape aborts a workflow route', async () => {
    route.name = 'reconciliation-create'
    route.path = '/reconciliation/create'
    route.fullPath = '/reconciliation/create'
    route.meta = { surfaceMode: 'workflow' }

    const wrapper = mountApp()
    await flushPromises()

    const focusTarget = wrapper.get('.mascot-fab').element as HTMLButtonElement
    focusTarget.focus()
    expect(document.activeElement).toBe(focusTarget)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()

    expect(document.activeElement).not.toBe(focusTarget)
  })

  it('does not navigate home on Escape for non-workflow routes', async () => {
    route.name = 'settings-tenant'
    route.path = '/settings/tenant'
    route.fullPath = '/settings/tenant'
    route.meta = {}

    mountApp()
    await flushPromises()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()

    expect(push).not.toHaveBeenCalled()
  })

  it('re-checks auth via the registered auth-required handler and routes verification failures to login', async () => {
    ensureAuthenticated.mockResolvedValue(false)
    authState.error = 'Unable to verify authentication'
    authState.status = 'verification-failed'
    authState.sessionInfo = null

    mountApp()
    await flushPromises()

    expect(setAuthRequiredHandler).toHaveBeenCalled()
    expect(authRequiredHandlerRef.current).toBeTypeOf('function')
    authRequiredHandlerRef.current?.({ message: 'unauthorized', method: 'facade.X', candidateUrl: '/rpc/json', status: 401 })
    await flushPromises()

    expect(ensureAuthenticated).toHaveBeenCalled()
    expect(replace).toHaveBeenCalledWith({ name: 'login' })
  })

  it('reports recovery to the API client and stays put when the session re-verifies as valid', async () => {
    // get#SessionInfo restores the session from the persistent-login cookie, so the re-check
    // answers "authenticated" for a call the backend just rejected. Redirecting here would make
    // the user retype credentials they still hold; the client retries the call instead.
    ensureAuthenticated.mockResolvedValue(true)
    route.name = 'reconciliation-automation-dashboard'
    route.path = '/routines/100051'
    route.fullPath = '/routines/100051'
    route.meta = {}

    mountApp()
    await flushPromises()
    replace.mockClear()

    const recovered = await authRequiredHandlerRef.current?.({
      message: 'User must be logged in to call service facade.X.list#Y',
      method: 'facade.X.list#Y',
      candidateUrl: '/rpc/json',
      status: 401,
      recoveryExhausted: false,
    })

    expect(recovered).toBe(true)
    expect(replace).not.toHaveBeenCalled()
  })

  it('routes to login without re-probing once the recovery retry is spent', async () => {
    // A session that re-verifies as valid but still cannot call a service is not usable. Probing
    // again would just return "authenticated" a second time and strand the user on the error.
    ensureAuthenticated.mockResolvedValue(true)
    route.name = 'reconciliation-automation-dashboard'
    route.path = '/routines/100051'
    route.fullPath = '/routines/100051'
    route.meta = {}

    mountApp()
    await flushPromises()
    replace.mockClear()
    ensureAuthenticated.mockClear()

    const recovered = await authRequiredHandlerRef.current?.({
      message: 'User must be logged in to call service facade.X.list#Y',
      method: 'facade.X.list#Y',
      candidateUrl: '/rpc/json',
      status: 401,
      recoveryExhausted: true,
    })

    expect(recovered).toBe(false)
    expect(ensureAuthenticated).not.toHaveBeenCalled()
    expect(replace).toHaveBeenCalledWith({
      name: 'login',
      query: { redirect: '/routines/100051' },
    })
  })
})

describe('App shell deep-link tenant notice', () => {
  beforeEach(() => {
    installLocalStorageStub()
    ensureAuthenticated.mockClear()
    clearDeepLinkTenantSwitch.mockClear()
    listSftpServers.mockReset()
    listGeneratedOutputs.mockReset()
    listSftpServers.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 200, totalCount: 0, pageCount: 1 },
      servers: [],
    })
    listGeneratedOutputs.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      pagination: { pageIndex: 0, pageSize: 80, totalCount: 0, pageCount: 1 },
      generatedOutputs: [],
    })
    route.name = 'hub'
    route.path = '/'
    route.fullPath = '/'
    route.query = {}
    route.meta = {}
    document.body.classList.remove('surface-mode-static', 'surface-mode-workflow')
    authState.deepLinkTenantSwitch = null
  })

  afterEach(() => {
    authState.deepLinkTenantSwitch = null
    mountedWrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  })

  it('announces a deep-link tenant switch through the pill, not a second banner', async () => {
    authState.deepLinkTenantSwitch = 'Rails'

    const wrapper = mountApp()
    await flushPromises()

    const hint = wrapper.get('.workflow-escape-hint')
    // Verbatim the palette's sentence — a deep link and a typed /switch-tenant are the same event,
    // and the cross-tab clause is the part a user cannot guess: the active tenant is a server-side
    // preference, so arriving on this link re-pointed every other tab.
    expect(hint.text()).toContain('Now on Rails. Other tabs too.')
    expect(hint.classes()).not.toContain('workflow-escape-hint--warning')
    expect(wrapper.find('.tenant-switch-banner').exists()).toBe(false)
  })

  it('consumes the notice so a later navigation does not replay it', async () => {
    authState.deepLinkTenantSwitch = 'Rails'

    mountApp()
    await flushPromises()

    expect(clearDeepLinkTenantSwitch).toHaveBeenCalledTimes(1)
  })

  it('stays silent when no deep link switched the tenant', async () => {
    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.find('.workflow-escape-hint').exists()).toBe(false)
    expect(clearDeepLinkTenantSwitch).not.toHaveBeenCalled()
  })
})
