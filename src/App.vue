<template>
  <a class="skip-link" href="#main-content">Skip to main content</a>

  <OfflineBanner />

  <!-- DAR-UI-179. Behind everything (z-index -1); ordinary pages only, never sign-in or a wizard. -->
  <WinterVillage v-if="winterVillageOn && !isShelllessRoute && surfaceMode === 'static'" :scene="villageScene" />

  <div
    :class="[
      'app-shell',
      `app-shell--${surfaceMode}`,
      { 'app-shell--popup-open': isCommandPaletteOpen || isModalOpen },
      { 'app-shell--notice-open': workflowHint !== null && surfaceMode === 'static' },
      { 'app-shell--wide': route.meta.wide === true && surfaceMode === 'static' },
    ]"
  >
    <section id="main-content" :class="['content-shell', `content-shell--${surfaceMode}`]" tabindex="-1">
      <AppErrorBoundary>
        <RouterView :key="routerViewKey" />
      </AppErrorBoundary>
    </section>
  </div>

  <div
    v-if="workflowHint"
    :class="[
      'workflow-escape-hint',
      { 'workflow-escape-hint--static': surfaceMode === 'static' },
      { 'workflow-escape-hint--warning': workflowHint.tone === 'warning' },
    ]"
    role="status"
    aria-live="polite"
  >
    {{ workflowHint.message }}
  </div>

  <div v-if="!isShelllessRoute" class="floating-actions">
    <!-- The "Ask Darpan" pill is now a face. It is still the launcher — and it is
         also where every v-explain answer is spoken, so the corner holds one object
         rather than a button plus a help affordance. -->
    <MascotDock
      :route-name="typeof route.name === 'string' ? route.name : null"
      :route-key="route.fullPath"
      :tenant-label="activeTenantName"
      @open="openCommandPalette()"
      @switch-tenant="openCommandPalette('/switch-tenant ')"
    />
  </div>

  <!-- DAR-UI-182. Confetti and Tara's greeting once per person, first visit of 1-15 January; signed in only, so the
       account it is remembered on is known. -->
  <NewYearWelcome v-if="newYearWelcomeOn && !isShelllessRoute && authStore.authenticated" :notice-open="workflowHint !== null" />

  <CommandPalette
    v-if="!isShelllessRoute && isCommandPaletteOpen"
    :actions="commandActions"
    :recent-command-ids="recentCommandIds"
    :data-search-loading="isLoadingCommandData"
    :slash-context="slashContext"
    :initial-query="paletteInitialQuery"
    @close="closeCommandPalette"
    @execute="executeCommand"
    @run-slash="runSlashCommand"
  />
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { buildAuthRedirect, useAuthStore } from './stores/auth'
import { usePermissionsStore } from './stores/permissions'
import { useReconciliationDraftStore } from './stores/reconciliationDraft'
import { setAuthRequiredHandler, type AuthRequiredDetail } from './lib/api/client'
import { handleAuthExpiry } from './lib/api/sessionExpiry'
import { shouldAbortWorkflowOnEscape } from './lib/keyboard'
import { isModalOpen } from './lib/dialogLayer'
import { contentFacade } from './lib/api/facade'
import { loadMascotContent } from './lib/mascotContent'
import { useTheme } from './composables/useTheme'
import { useCommandPalette } from './composables/useCommandPalette'
import {
  darkThemeCommand,
  lightThemeCommand,
  logoutCommand,
  switchTenantCommand,
  type SlashCommandContext,
  type SlashResultRow,
} from './lib/slashCommands'
import type { CommandAction } from './lib/types/ux'
import { gateCommandAction, SFTP_SERVER_ACTION_ID_PREFIX, type GatedCommandAction } from './lib/commandDataSearch'
import {
  COMMAND_PALETTE_OPEN_REQUEST_EVENT,
  DISMISS_INLINE_MENUS_EVENT,
  WORKFLOW_CANCEL_REQUEST_EVENT,
  WORKFLOW_HINT_REQUEST_EVENT,
  type CommandPaletteOpenRequestDetail,
  type WorkflowHintRequestDetail,
  type WorkflowHintTone,
} from './lib/uiEvents'
import { resolveUserDisplayName } from './lib/userDisplayName'
import { resolveStaticPageLabel } from './lib/workflowOrigin'
import { formatShortDate } from './lib/utils/date'

import AppErrorBoundary from './components/shell/AppErrorBoundary.vue'
import OfflineBanner from './components/shell/OfflineBanner.vue'
import NewYearWelcome from './components/shell/NewYearWelcome.vue'
import WinterVillage from './components/shell/WinterVillage.vue'
import { isWinterVillagePreviewOn, isWinterVillageSeason } from './lib/winterVillage'
import { previewOccasionKey, todaysMoment, todaysScene } from './lib/occasions'
import MascotDock from './components/shell/MascotDock.vue'
import { routerViewKeyFor } from './lib/routerViewKey'

const CommandPalette = defineAsyncComponent(() => import('./components/shell/CommandPalette.vue').then((module) => module.default))

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const permissions = usePermissionsStore()
// The warning popup is a popup: the shell blurs behind it exactly as it does for the launcher.
const draftStore = useReconciliationDraftStore()
const { setTheme } = useTheme()

const commandPalette = useCommandPalette({
  getActiveTenantUserGroupId: () => authStore.sessionInfo?.activeTenantUserGroupId ?? null,
})
const {
  isCommandPaletteOpen,
  isLoadingCommandData,
  recentCommandIds,
  dataCommandActions,
} = commandPalette
const isLoggingOut = ref(false)
const workflowHint = ref<{ message: string, tone: WorkflowHintTone } | null>(null)

const isShelllessRoute = computed(() => route.name === 'login')
// DAR-UI-179. Read once when the app starts, like the mascot's hat: a tab left open over 15 December
// picks the village up on its next load.
// DAR-UI-182. The day's occasion scene for the village, read once with it (occasions.ts). Previewing a scene occasion
// brings the village up with it, so the scene can be looked at out of season.
const villageScene = todaysScene()
const winterVillageOn = isWinterVillageSeason() || isWinterVillagePreviewOn() || (previewOccasionKey() !== null && villageScene !== null)
// DAR-UI-182. Read once, like the village: a tab left open over New Year's Eve picks the welcome up on its next load.
const newYearWelcomeOn = todaysMoment() === 'new-year-confetti'
const surfaceMode = computed<'static' | 'workflow'>(() => (route.meta.surfaceMode === 'workflow' ? 'workflow' : 'static'))
// DAR-UI-068. A route that reads its query reactively keys on its path, so a query change does not rebuild the page.
const routerViewKey = computed(() => routerViewKeyFor(route, authStore.sessionInfo))
const userDisplayName = computed(() => resolveUserDisplayName(authStore.sessionInfo))
const activeTenantUserGroupId = computed(() => authStore.sessionInfo?.activeTenantUserGroupId ?? null)
const slashContext = computed<SlashCommandContext>(() => ({
  availableTenants: authStore.sessionInfo?.availableTenants ?? [],
  activeTenantUserGroupId: activeTenantUserGroupId.value,
}))
// The store's session already names the active tenant: its label, else its option's label, else its id.
const activeTenantName = computed<string | null>(() => (
  activeTenantUserGroupId.value ? authStore.sessionInfo?.activeTenantLabel || activeTenantUserGroupId.value : null
))
const userStatusText = computed<string | null>(() => {
  if (isLoggingOut.value) return 'Signing out'
  if (authStore.authenticated) return null
  if (authStore.error) return authStore.error
  if (authStore.status === 'verification-failed') return 'Session check failed'
  if (authStore.checked) return 'Not signed in'
  return 'Checking session'
})

/**
 * What is left of the floating user menu. Signing out and switching theme became /logout,
 * /light and /dark — a search list should hold the places you can go, not the two things
 * that act on the session itself, and the theme toggle had to relabel itself under the
 * reader to say which way it pointed.
 *
 * Still a computed rather than part of staticCommandActions because the identity row has
 * to name who and where you actually are.
 */
const accountCommandActions = computed<CommandAction[]>(() => [
  {
    // The menu showed who you are and which tenant you are in, at a glance. That is
    // load-bearing in a multi-tenant app — switching tenant re-points every other tab —
    // so it is stated here rather than dropped with the button that used to carry it.
    id: 'action-identity',
    label: activeTenantName.value
      ? `${userDisplayName.value} · ${activeTenantName.value}`
      : userDisplayName.value,
    description: userStatusText.value ?? 'Signed in. Open user settings to switch tenant.',
    group: 'Navigate',
    to: '/settings/user',
    aliases: ['who am i', 'account', 'tenant', 'company', 'signed in', 'switch tenant'],
  },
])

/**
 * DAR-UI-173: an entry the role can't take stays listed, disabled, carrying the access it needs; never filtered out.
 * Creating a schema, flow or run needs edit; running needs run; an SFTP server saves on run access (DAR-BE-292).
 */
const STATIC_COMMAND_NEEDS: Partial<Record<string, 'run' | 'edit'>> = {
  'navigate-run-reconciliation': 'run',
  'navigate-schema-infer': 'edit',
  'navigate-create-reconciliation': 'edit',
  'navigate-create-run-flowchart': 'edit',
}

function allowedFor(needs: 'run' | 'edit'): boolean {
  return needs === 'run' ? permissions.canRunActiveTenantReconciliation : permissions.canEditTenantSettings
}

const commandActions = computed<GatedCommandAction[]>(() => [
  ...accountCommandActions.value,
  ...staticCommandActions.map((action) => {
    const needs = STATIC_COMMAND_NEEDS[action.id]
    return needs ? gateCommandAction(action, needs, allowedFor(needs)) : action
  }),
  ...dataCommandActions.value.map((action) => (
    action.id.startsWith(`${SFTP_SERVER_ACTION_ID_PREFIX}-`)
      ? gateCommandAction(action, 'run', permissions.canManageConnections)
      : action
  )),
])

const staticCommandActions: CommandAction[] = [
  {
    id: 'navigate-hub',
    label: 'Go to Dashboard',
    description: 'See the main workspace, setup areas, and reconciliation entry points.',
    group: 'Navigate',
    to: '/',
    // DAR-UI-049: Home lists the Sync and Lifecycle runs (the separate Runs list retired).
    aliases: ['home', 'dashboard', 'start', 'main page', 'overview', 'runs', 'lifecycle runs', 'flowchart'],
  },
  {
    // DAR-UI-154. Tara opens Ask Darpan; this is how a client finds the pulses on a sale day.
    id: 'navigate-pulses',
    label: 'Go to Pulses',
    description: 'Watch the sync pulses: orders waiting for the next system and the ones past the allowance.',
    group: 'Navigate',
    to: '/pulses',
    aliases: ['pulses', 'pulse', 'sync pulse', 'sync', 'waiting orders', 'late orders', 'past allowance', 'black friday', 'peak', 'sale'],
  },
  {
    id: 'navigate-user-settings',
    label: 'Open User Settings',
    description: 'Manage account display name, active tenant, and user preferences.',
    group: 'Navigate',
    to: '/settings/user',
    aliases: ['user settings', 'profile', 'display name', 'tenant switcher'],
  },
  {
    id: 'navigate-tenant-settings',
    label: 'Open Tenant Settings',
    description: 'Timezone, notifications, peak periods and sync pulse for this tenant.',
    group: 'Navigate',
    to: '/settings/tenant',
    aliases: ['tenant settings', 'settings', 'timezone', 'time zone', 'peak periods', 'sync pulse', 'connections'],
  },
  {
    id: 'navigate-sftp',
    label: 'Open SFTP Servers',
    description: 'Set up remote file-transfer connections.',
    group: 'Navigate',
    to: '/settings/sftp',
    aliases: ['sftp', 'file server', 'file transfer', 'ftp', 'server connection'],
  },
  {
    id: 'navigate-notifications',
    label: 'Configure Notifications',
    description: 'Choose where streaks, audit updates, routines and insights post, and add chat spaces.',
    group: 'Navigate',
    to: '/settings/notifications',
    aliases: ['notifications', 'google chat', 'gchat', 'slack', 'webhook', 'chat space', 'streaks', 'run notification', 'run completion'],
  },
  {
    id: 'navigate-netsuite',
    label: 'Open NetSuite Settings',
    description: 'Manage NetSuite auth profiles.',
    group: 'Navigate',
    to: '/settings/netsuite',
    aliases: ['netsuite', 'login', 'credentials', 'token', 'oauth', 'auth', 'endpoint', 'api url', 'timeout', 'settings'],
  },
  {
    id: 'navigate-shopify',
    label: 'Open Shopify Settings',
    description: 'Manage Shopify Admin API source credentials.',
    group: 'Navigate',
    to: '/settings/shopify',
    aliases: ['shopify', 'shopify connection', 'shopify auth', 'shopify token', 'shopify api', 'orders api', 'automation source'],
  },
  {
    id: 'navigate-oms',
    label: 'Open HotWax Settings',
    description: 'Manage HotWax source credentials and order API setup.',
    group: 'Navigate',
    to: '/settings/hotwax',
    aliases: ['hotwax', 'oms', 'hotwax connection', 'oms connection', 'oms rest', 'orders api', 'order source', 'automation source'],
  },
  {
    id: 'navigate-runs-settings',
    label: 'Open Runs Settings',
    description: 'Review saved runs and reopen one for edit.',
    group: 'Navigate',
    to: '/settings/runs',
    aliases: ['runs', 'run settings', 'saved runs', 'edit run', 'mapping settings', 'reconciliation settings'],
  },
  {
    id: 'navigate-schema-library',
    label: 'Open Schema Library',
    description: 'Upload, review, and manage saved schemas.',
    group: 'Navigate',
    to: '/schemas/library',
    aliases: ['schema', 'schemas', 'upload schema', 'json schema', 'field map', 'data shape'],
  },
  {
    id: 'navigate-schema-infer',
    label: 'Create Schema',
    description: 'Upload a file and save a new schema through the guided workflow.',
    group: 'Navigate',
    to: '/schemas/create',
    aliases: ['generate schema', 'infer schema', 'sample json', 'make schema', 'create schema', 'new schema'],
  },
  {
    id: 'navigate-create-reconciliation',
    label: 'Create Sync Run',
    description: 'Set up a new Sync run step by step.',
    group: 'Navigate',
    to: '/reconciliation/create',
    aliases: ['new sync', 'new reconciliation', 'create reconciliation flow', 'create compare flow', 'new workflow', 'match setup'],
  },
  {
    id: 'navigate-create-run-flowchart',
    label: 'Create Run',
    description: 'Pick Sync, Lifecycle or Audit, then build it.',
    group: 'Navigate',
    to: '/reconciliation/new',
    aliases: ['new run', 'new flowchart', 'new chart'],
  },
  {
    // DAR-UI-138, DAR-UI-184. Insights (were Queries) are a top-level page, open to everyone who can open the app (as
    // the page itself is). The old words stay as aliases so they still find it.
    id: 'navigate-queries',
    label: 'Insights',
    description: 'Ask your data a question and send the answer.',
    group: 'Navigate',
    to: '/insights',
    aliases: ['insights', 'insight', 'new insight', 'scheduled insight', 'queries', 'query', 'scripts', 'script', 'jexl', 'scheduled query', 'new query'],
  },
  {
    id: 'navigate-run-reconciliation',
    label: 'Start a Run',
    description: 'Compare two files or datasets and review the result.',
    group: 'Navigate',
    to: '/reconciliation/diff',
    aliases: ['run reconciliation', 'compare files', 'compare data', 'match records', 'reconcile data', 'run comparison', 'execute', 'diff'],
  },
  {
    id: 'navigate-automations',
    label: 'Open Routines',
    description: 'Review scheduled routines.',
    group: 'Navigate',
    to: '/routines',
    aliases: ['automations', 'automation dashboard', 'scheduled runs', 'scheduled reconciliation', 'pause automation', 'run automation'],
  },
]

let workflowEscapeHintTimer: ReturnType<typeof globalThis.setTimeout> | null = null

/** DAR-UI-119. Set by the mascot's bow so the palette opens already in /switch-tenant. */
const paletteInitialQuery = ref('')

function openCommandPalette(initialQuery = ''): void {
  document.dispatchEvent(new Event(DISMISS_INLINE_MENUS_EVENT))
  paletteInitialQuery.value = initialQuery
  commandPalette.open()
}

/** DAR-UI-121. The same open as the bow's, asked for by a page (User Settings' Switch) that cannot reach the shell. */
function handleCommandPaletteOpenRequest(event: Event): void {
  if (isShelllessRoute.value) return
  openCommandPalette((event as CustomEvent<CommandPaletteOpenRequestDetail>).detail?.initialQuery ?? '')
}

function closeCommandPalette(): void {
  commandPalette.close()
}

function clearActiveElementFocus(): void {
  if (typeof document === 'undefined') return

  const activeElement = document.activeElement
  if (activeElement instanceof HTMLElement && activeElement !== document.body) {
    activeElement.blur()
  }
}

// Read when Esc is pressed, not on arrival (S99-129): a page may put back its own origin after it mounts, as the create
// wizard does on its way back from a detour.
async function goToWorkflowOrigin(options: { clearFocus?: boolean } = {}): Promise<void> {
  const targetPath = draftStore.workflowOrigin?.path || '/'

  commandPalette.close()
  if (options.clearFocus) clearActiveElementFocus()
  if (route.fullPath === targetPath) return
  await router.push(targetPath)
  if (options.clearFocus) {
    await nextTick()
    clearActiveElementFocus()
  }
}

async function handleLogout(): Promise<void> {
  if (isLoggingOut.value) return

  commandPalette.close()
  isLoggingOut.value = true
  try {
    const loggedOut = await authStore.logoutSession()
    if (!loggedOut) return
    await router.replace({ name: 'login' })
  } finally {
    isLoggingOut.value = false
  }
}

async function executeCommand(action: GatedCommandAction): Promise<void> {
  if (action.disabled) return
  commandPalette.close()
  commandPalette.recordExecution(action.id)
  if (router.resolve(action.to).fullPath === route.fullPath) return
  const staticPageLabel = resolveStaticPageLabel(route)
  if (staticPageLabel && router.resolve(action.to).meta.surfaceMode === 'workflow') {
    draftStore.setWorkflowOrigin(staticPageLabel, route.fullPath)
  }
  await router.push(action.to)
}

// One wording for both switch paths — the palette and a deep link are the same event, and the
// previous split was the whole reason the deep-link notice looked like a different feature. The
// pill is the product's only transient-notice surface, so this still owes the cross-tab warning:
// the active tenant is a server-side preference, so a switch re-points every other open tab.
// 'Other tabs too.' is the shortest form of that which still says it.
function tenantSwitchNotice(label: string): string {
  return `Now on ${label}. Other tabs too.`
}

async function runSlashCommand(row: SlashResultRow): Promise<void> {
  // The three commands the floating user menu used to hold. They carry no value — the command name
  // is the whole instruction — so they dispatch on the name alone.
  if (row.commandName === logoutCommand.name) {
    // handleLogout closes the launcher itself, and guards against a second press mid-flight.
    await handleLogout()
    return
  }

  if (row.commandName === lightThemeCommand.name || row.commandName === darkThemeCommand.name) {
    commandPalette.close()
    // Absolute, not a toggle: /light while already light is a no-op rather than a surprise.
    setTheme(row.commandName === lightThemeCommand.name ? 'light' : 'dark')
    return
  }

  if (row.commandName !== switchTenantCommand.name || !row.value) return

  commandPalette.close()
  const outcome = await authStore.switchActiveTenant(row.value)
  if (outcome === 'switched') {
    // DRP-234. A deep link's ?tenantId names the tenant just left. Left in the address, the page's
    // next query click (or a reload) hands it to the router guard, which switches straight back.
    if (route.query.tenantId !== undefined) {
      void router.replace({ query: { ...route.query, tenantId: undefined }, hash: route.hash })
    }
    showWorkflowHint(tenantSwitchNotice(row.label), { durationMs: 3000 })
    return
  }

  showWorkflowHint(
    // 'refused' is a permission verdict, 'failed' never reached one — the store is explicit that a
    // failure must not read as a denial, so the two keep separate wording even at this length.
    outcome === 'refused'
      ? `No access to ${row.label}.`
      : `${row.label} would not let us in. We knocked.`,
    { tone: 'warning', durationMs: 5000 },
  )
}

function handleKeyboard(event: KeyboardEvent): void {
  // `key` is absent on some synthetic keydown events (extension-dispatched, certain IME and
  // autofill paths). Reading it unguarded threw a TypeError out of this global listener and
  // into the error reporter on every such event, so bail before touching it.
  if (typeof event.key !== 'string') return
  const key = event.key.toLowerCase()
  const launcherPressed = (event.metaKey || event.ctrlKey) && key === 'k'

  if (launcherPressed) {
    event.preventDefault()
    openCommandPalette()
    return
  }

  if (key === 'escape' && isCommandPaletteOpen.value) {
    event.preventDefault()
    commandPalette.close()
    return
  }

  const plainEscapePressed = shouldAbortWorkflowOnEscape(event, { workflowActive: true })
  if (plainEscapePressed) {
    const cancelRequest = new Event(WORKFLOW_CANCEL_REQUEST_EVENT, { cancelable: true })
    document.dispatchEvent(cancelRequest)
    if (cancelRequest.defaultPrevented) {
      event.preventDefault()
      return
    }
  }

  if (plainEscapePressed && surfaceMode.value === 'workflow') {
    event.preventDefault()
    void goToWorkflowOrigin({ clearFocus: true })
  }
}

async function redirectToAuthBoundary(): Promise<void> {
  if (isShelllessRoute.value) return

  commandPalette.close()
  handleAuthExpiry(route.fullPath, { push: (to) => router.replace(to as Parameters<typeof router.replace>[0]), build: buildAuthRedirect })
}

// Returns true when the session is usable again, which tells the API client to replay the call
// that failed. Backend note: `get#SessionInfo` runs a cookie-based session restore before it
// reports `authenticated`, while a normal `authenticate="true"` service just checks `ec.user`.
// So this re-check can legitimately answer "signed in" about a request the backend just rejected
// with "User must be logged in" -- the session was restored a moment too late for that call.
// Redirecting to login there would strand a user who is, by then, signed in; replaying works.
async function handleAuthRequired(detail: AuthRequiredDetail): Promise<boolean> {
  if (isShelllessRoute.value) return false

  // The replay already happened and hit the same wall. Stop believing the probe.
  if (detail.recoveryExhausted) {
    await redirectToAuthBoundary()
    return false
  }

  const authenticated = await authStore.ensureAuthenticated(true)
  if (authenticated) return true

  await redirectToAuthBoundary()
  return false
}

function syncBodySurfaceMode(nextMode: 'static' | 'workflow'): void {
  if (typeof document === 'undefined') return
  document.body.classList.remove('surface-mode-static', 'surface-mode-workflow')
  document.body.classList.add(`surface-mode-${nextMode}`)
}

function clearWorkflowEscapeHintTimer(): void {
  if (workflowEscapeHintTimer === null) return
  globalThis.clearTimeout(workflowEscapeHintTimer)
  workflowEscapeHintTimer = null
}

function hideWorkflowEscapeHint(): void {
  clearWorkflowEscapeHintTimer()
  workflowHint.value = null
}

function showWorkflowHint(message: string, options: { tone?: WorkflowHintTone, durationMs?: number } = {}): void {
  const normalizedMessage = message.trim()
  if (!normalizedMessage) return

  workflowHint.value = {
    message: normalizedMessage,
    tone: options.tone ?? 'neutral',
  }
  clearWorkflowEscapeHintTimer()
  workflowEscapeHintTimer = globalThis.setTimeout(() => {
    workflowHint.value = null
    workflowEscapeHintTimer = null
  }, options.durationMs ?? 2000)
}

function handleWorkflowHintRequest(event: Event): void {
  const detail = (event as CustomEvent<WorkflowHintRequestDetail>).detail
  if (!detail?.message) return

  showWorkflowHint(detail.message, {
    tone: detail.tone,
    durationMs: detail.durationMs,
  })
}

function syncWorkflowEscapeOrigin(): void {
  if (surfaceMode.value !== 'workflow') {
    hideWorkflowEscapeHint()
    return
  }

  const workflowOrigin = draftStore.workflowOrigin
  // An origin that is the page showing (a wizard back from its own detour, before it puts back its own) names nowhere.
  if (!workflowOrigin || workflowOrigin.path.split('?')[0] === route.path) {
    hideWorkflowEscapeHint()
    return
  }

  showWorkflowHint(`Esc to go back to ${workflowOrigin.label}`, { durationMs: 2000 })
}

// DAR-BE-264 grace period: two-factor will be required from a date and is not set up. The sign-in page asks at
// sign-in; a tab that arrived already signed in (restored session) hears it once here instead.
function announceTwoFactorDue(): void {
  if (isShelllessRoute.value || authStore.twoFactorDueAnnounced || !authStore.twoFactorDueDate) return
  const due = formatShortDate(authStore.twoFactorDueDate)
  authStore.noteTwoFactorDueAnnounced()
  showWorkflowHint(
    due ? `Two-factor due ${due}. Set it up in User Settings.` : 'Set up two-factor in User Settings.',
    { tone: 'warning', durationMs: 6000 },
  )
}

function announceDeepLinkTenantSwitch(): void {
  const tenantLabel = authStore.deepLinkTenantSwitch
  if (!tenantLabel) return

  // Consume before showing. The notice describes an arrival, so a later navigation must not replay
  // it — and this runs on every route change, which is what makes replay possible at all.
  authStore.clearDeepLinkTenantSwitch()
  // Same words as the palette, held longer: nobody asked for this one, and it competes with a page
  // the reader is seeing for the first time.
  showWorkflowHint(tenantSwitchNotice(tenantLabel), { durationMs: 6000 })
}

// DAR-BE-313: the mascot's edited and admin-made words, once per tab. A failed read leaves the bundle as it is.
watch(
  () => authStore.authenticated,
  (authenticated) => {
    if (authenticated) void loadMascotContent(() => contentFacade.getAppContent())
  },
  { immediate: true },
)

watch(activeTenantUserGroupId, () => {
  commandPalette.clearCommandData()
  if (isCommandPaletteOpen.value) {
    void commandPalette.loadCommandData()
  }
})

// The router guard checks the session on every navigation; the shell only closes the launcher.
watch(
  () => route.fullPath,
  () => {
    commandPalette.close()
    syncWorkflowEscapeOrigin()
    // After, never before: syncWorkflowEscapeOrigin clears the pill on any non-workflow surface, so
    // announcing first would show the tenant notice and wipe it in the same tick. The router guard
    // sets the flag mid-navigation, which lands before this fires on the confirmed route.
    // One pill at a time: an arrival's tenant notice wins, and the due notice waits for the next route.
    const tenantNoticePending = Boolean(authStore.deepLinkTenantSwitch)
    announceDeepLinkTenantSwitch()
    if (!tenantNoticePending) announceTwoFactorDue()
  },
  { immediate: true },
)

// The first route watch can run before the session is known; say it when the due date arrives with the session.
watch(() => authStore.twoFactorDueDate, () => announceTwoFactorDue())

watch(
  surfaceMode,
  (nextMode) => {
    syncBodySurfaceMode(nextMode)
  },
  { immediate: true },
)

onMounted(() => {
  commandPalette.loadRecentFromStorage()
  window.addEventListener('keydown', handleKeyboard)
  setAuthRequiredHandler((detail) => handleAuthRequired(detail))
  document.addEventListener(WORKFLOW_HINT_REQUEST_EVENT, handleWorkflowHintRequest)
  document.addEventListener(COMMAND_PALETTE_OPEN_REQUEST_EVENT, handleCommandPaletteOpenRequest)
})

onBeforeUnmount(() => {
  hideWorkflowEscapeHint()
  window.removeEventListener('keydown', handleKeyboard)
  setAuthRequiredHandler(null)
  document.removeEventListener(WORKFLOW_HINT_REQUEST_EVENT, handleWorkflowHintRequest)
  document.removeEventListener(COMMAND_PALETTE_OPEN_REQUEST_EVENT, handleCommandPaletteOpenRequest)
  if (typeof document !== 'undefined') {
    document.body.classList.remove('surface-mode-static', 'surface-mode-workflow')
  }
})
</script>
