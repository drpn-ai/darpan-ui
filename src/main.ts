import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { installDataPrefetch } from './router/dataPrefetch'
import { initTheme } from './composables/useTheme'
import { setApiCacheReset } from './lib/api/facade'
import { clearStoredReads, invalidateReadCache } from './lib/api/readCache'
import { useAuthStore } from './stores/auth'
import { useReferenceDataStore } from './stores/referenceData'
import { useRunResultsStore } from './stores/runResults'
import { useRunSubmissionsStore } from './stores/runSubmissions'
import { useReconciliationDraftStore } from './stores/reconciliationDraft'
import { reportError } from './lib/observability/report'
import { installAnalytics } from './lib/observability/analytics'
import { vExplain } from './directives/vExplain'
import './style.css'
import { clearAgentConversations } from './components/audit/AuditAgentPanel.vue'
import { clearRecentCommands } from './lib/commandSearch'
// DAR-UI-140. The audit board's remembered By choice (record type or priority) is the person's own.
import { AUDIT_BY_STORAGE_KEY } from './lib/auditReport'


initTheme()

const pinia = createPinia()

// Wire the API cache-reset coordinator. `clearApiResponseCache()` (called by
// auth.ts on login / logout / tenant switch) will now reset every prefetch
// cache via this hook, plus clear the cross-tenant-leaking draft store and
// any per-user localStorage that survives logout.
setApiCacheReset(() => {
  invalidateReadCache() // DAR-UI-051: callService already drops it around writes; this covers any reset path
  clearStoredReads() // DAR-UI-057: finished runs too — login, logout and tenant switch start with nothing stored
  useReferenceDataStore(pinia).reset()
  useRunResultsStore(pinia).reset()
  useRunSubmissionsStore(pinia).reset() // DAR-UI-156: a run still starting is the last tenant's
  useReconciliationDraftStore(pinia).resetAll() // setup-style store: explicit reset; clears its sessionStorage too
  clearAgentConversations() // DAR-UI-104: the agent panel's conversation ids are per user and tenant
  clearRecentCommands()
  try {
    window.localStorage.removeItem(AUDIT_BY_STORAGE_KEY)
  } catch {
    // Storage may be unavailable in some embedded contexts; the in-memory resets above
    // are what actually close the cross-tenant data path.
  }
})

const app = createApp(App)

app.config.errorHandler = (err, _instance, info) => reportError(err, { source: 'vue', info: String(info) })
window.addEventListener('error', (e) => reportError(e.error ?? e.message, { source: 'window' }))
window.addEventListener('unhandledrejection', (e) => reportError(e.reason, { source: 'unhandledrejection' }))

app
  .use(pinia)
  .use(router)
  // v-explain needs pinia already installed: the directive resolves the mascot
  // store on mount, which is after this point for every element that uses it.
  .directive('explain', vExplain)
  .mount('#app')

// DAR-UI-177: PostHog, production builds with VITE_POSTHOG_KEY only (lib/observability/analytics.ts).
installAnalytics({
  key: import.meta.env.VITE_POSTHOG_KEY,
  enabled: import.meta.env.PROD,
  router,
  session: () => useAuthStore(pinia).sessionInfo,
})

installDataPrefetch(router, () => useAuthStore(pinia).authenticated)
