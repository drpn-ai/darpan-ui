import { agentFacade, auditFacade, configFacade, peakFacade, pulseFacade, reconciliationFacade, scriptFacade, settingsFacade } from './facade'
import { loadSyncPulseView } from '../syncPulseView'
import type { ReadQuery } from './readCache'
import { nsAccountLabels } from '../nsAccountLabel'
import { ALL_RULE_FILTER_KEY, DIFF_BUCKET_ORDER, DIFF_DETAILS_PAGE_SIZE } from '../runResultDiffDetails'

/**
 * DAR-UI-051. The page reads a prefetch can warm, named once. A page and a prefetch that use the same query
 * share one cache entry and one request in flight, so the key and the call must never drift apart: pages
 * build their read from here rather than spelling the call themselves.
 */

type Scope = 'STAGE' | 'FINDING' | undefined

/**
 * DAR-BE-314. The systems and their names (DarpanSystemSource rows), read once a session by loadDarpanSystemLabels:
 * every page names a system from these, never from a literal.
 */
export const systemSourceOptions: ReadQuery<Awaited<ReturnType<typeof reconciliationFacade.listAutomationSourceOptions>>> = {
  key: 'systems.sourceOptions',
  fetch: (signal) => reconciliationFacade.listAutomationSourceOptions(signal),
}

/** Home: every run, grouped and counted on the page. */
export const homeSavedRuns: ReadQuery<Awaited<ReturnType<typeof reconciliationFacade.listSavedRuns>>> = {
  key: 'home.listSavedRuns',
  fetch: (signal) => reconciliationFacade.listSavedRuns({ pageIndex: 0, pageSize: 100, query: '' }, signal),
}

/** Home: the lifecycle runs beside the Sync ones. */
export const homeReconciliations: ReadQuery<Awaited<ReturnType<typeof reconciliationFacade.listReconciliations>>> = {
  key: 'home.listReconciliations',
  fetch: (signal) => reconciliationFacade.listReconciliations(signal),
}

/** A lifecycle and its NetSuite account names, fetched together: shared by its page, settings and start. */
export function lifecycleChart(reconciliationId: string) {
  return {
    key: `lifecycle.chart:${reconciliationId}`,
    fetch: async () => {
      const [got, accountLabels] = await Promise.all([
        reconciliationFacade.getReconciliation({ reconciliationId }),
        nsAccountLabels(),
      ])
      return { got, accountLabels }
    },
  }
}

/** The rules a lifecycle question can ask, for naming its boxes. */
export const lifecycleRules: ReadQuery<Awaited<ReturnType<typeof reconciliationFacade.listSavedRuns>>> = {
  key: 'lifecycle.listSavedRuns',
  fetch: () => reconciliationFacade.listSavedRuns({ pageIndex: 0, pageSize: 200 }),
}

export function lifecycleExecutions(reconciliationId: string) {
  return {
    key: `lifecycle.executions:${reconciliationId}`,
    fetch: () => reconciliationFacade.listReconciliationExecutions({ reconciliationId }),
  }
}

export function lifecycleExecution(reconciliationExecutionId: string) {
  return {
    key: `lifecycle.execution:${reconciliationExecutionId}`,
    fetch: () => reconciliationFacade.getReconciliationExecution({ reconciliationExecutionId }),
  }
}

/** A NetSuite record type's fields, as a rule picker offers them. Account metadata: slow to read, rarely changes. */
export function lifecycleRuleFields(source: { nsAuthConfigId: string; recordType: string }, scope?: Scope) {
  return {
    key: `lifecycle.ruleFields:${scope ?? ''}:${source.nsAuthConfigId}:${source.recordType}`,
    fetch: () => reconciliationFacade.getLifecycleRuleOptions({ ...source, ...(scope ? { scope } : {}) }),
  }
}

export const automations: ReadQuery<Awaited<ReturnType<typeof reconciliationFacade.listAutomations>>> = {
  key: 'automations.listAutomations',
  fetch: (signal) => reconciliationFacade.listAutomations({ pageIndex: 0, pageSize: 200, query: '' }, signal),
}

/** An automation and its run history, as its dashboard draws them first. */
export function automationDashboard(automationId: string) {
  return {
    key: `automationDashboard.load:${automationId}`,
    fetch: (signal?: AbortSignal) => Promise.all([
      reconciliationFacade.getAutomation({ automationId }, signal),
      reconciliationFacade.listAutomationExecutions({ automationId, pageIndex: 0, pageSize: 200 }, signal),
    ]),
  }
}

export const RUN_HISTORY_PAGE_SIZE = 6

export function runHistoryPage(savedRunId: string, pageIndex = 0) {
  return {
    key: `runHistory.generatedOutputs:${savedRunId}:${pageIndex}:${RUN_HISTORY_PAGE_SIZE}`,
    fetch: (signal?: AbortSignal) => reconciliationFacade.listGeneratedOutputs({
      savedRunId, pageIndex, pageSize: RUN_HISTORY_PAGE_SIZE, query: '',
    }, signal),
  }
}

/** A run result's first page of differences, with the facets its filters are built from. */
export function runResultFirstPage(fileName: string) {
  const request = {
    fileName,
    pageIndex: 0,
    pageSize: DIFF_DETAILS_PAGE_SIZE,
    buckets: DIFF_BUCKET_ORDER.join(','),
    ruleFilterKey: ALL_RULE_FILTER_KEY,
    search: '',
    includeFacets: true,
    // DAR-BE-450: the records open, as the state pills start.
    state: 'open',
    // DAR-BE-427: the rows that count; expected rows are listed apart, under Expected.
    expected: 'exclude',
  }
  return {
    key: `runResult.differences:${JSON.stringify(request)}`,
    fetch: (signal?: AbortSignal) => reconciliationFacade.getGeneratedOutputDifferences(request, signal),
  }
}

/** useSettingsPagedList appends `:<pageIndex>:<pageSize>` to these; its default page size is 12. */
export const SETTINGS_LIST_KEYS = {
  netsuite: 'netSuiteSettings.listNsAuthConfigs',
  oms: 'omsRestSettings.listOmsRestSourceConfigs',
  runs: 'runsSettings.listSavedRuns',
  sftp: 'sftpServers.listSftpServers',
  shopify: 'shopifySettings.listShopifyAuthConfigs',
} as const
const SETTINGS_LIST_PAGE_SIZE = 12
const firstSettingsPage = { pageIndex: 0, pageSize: SETTINGS_LIST_PAGE_SIZE }

export const settingsLists = {
  oms: { key: `${SETTINGS_LIST_KEYS.oms}:0:${SETTINGS_LIST_PAGE_SIZE}`, fetch: () => settingsFacade.listOmsRestSourceConfigs(firstSettingsPage) },
  runs: { key: `${SETTINGS_LIST_KEYS.runs}:0:${SETTINGS_LIST_PAGE_SIZE}`, fetch: () => reconciliationFacade.listSavedRuns({ ...firstSettingsPage, query: '' }) },
  sftp: { key: `${SETTINGS_LIST_KEYS.sftp}:0:${SETTINGS_LIST_PAGE_SIZE}`, fetch: () => settingsFacade.listSftpServers(firstSettingsPage) },
  shopify: { key: `${SETTINGS_LIST_KEYS.shopify}:0:${SETTINGS_LIST_PAGE_SIZE}`, fetch: () => settingsFacade.listShopifyAuthConfigs(firstSettingsPage) },
}

/*
 * DAR-UI-170 (Aditi 2026-11-30: "App should be caching lists like these by practice"). The reads of the pages DAR-UI-051
 * left fresh. The cache is per tab and cleared on every write, tenant switch, sign-in and sign-out (readCache.ts), so a
 * key names the call and its parameters only.
 */

/** Pulses (/pulses) and the sync pulse settings list: every pair, the new-pair pickers and the live peak periods. */
export const pulsesView = {
  key: 'pulses.view',
  fetch: (signal?: AbortSignal) => loadSyncPulseView(signal),
}

/** One pulse's page (/pulses/:syncPairId); without an id, only the new-pair pickers. */
export function syncPair(syncPairId: string) {
  return {
    key: `pulses.pair:${syncPairId}`,
    fetch: (signal?: AbortSignal) => pulseFacade.getSyncPair(syncPairId ? { syncPairId } : {}, signal),
  }
}

export const peakPeriods = {
  key: 'peak.listPeakPeriods',
  fetch: (signal?: AbortSignal) => peakFacade.listPeakPeriods(signal),
}

export function peakPeriod(peakPeriodId: string) {
  return {
    key: `peak.period:${peakPeriodId}`,
    fetch: (signal?: AbortSignal) => peakFacade.getPeakPeriod({ peakPeriodId }, signal),
  }
}

/**
 * DAR-UI-181. The tenant's current members, offered as a query schedule's recipients. Tenant admins only (who can
 * schedule); the popup is an edit form, so it reads this fresh (readQueryOnce), never a kept copy.
 */
export const tenantMembers: ReadQuery<Awaited<ReturnType<typeof settingsFacade.listTenantMembers>>> = {
  key: 'tenant.members',
  fetch: (signal?: AbortSignal) => settingsFacade.listTenantMembers(signal),
}

/**
 * The tenant's chat spaces for pickers and names. For an editor the API answers each space's webhook URL in clear text;
 * a webhook URL is a secret, so this copy drops it before anything is kept. The page that edits a space
 * (NotificationsPage) reads the full list live and never through here.
 */
export const chatSpaceNames = {
  key: 'chatSpaces.names',
  fetch: async (signal?: AbortSignal) => {
    const response = await settingsFacade.listTenantChatSpaces(signal)
    return {
      ...response,
      chatSpaces: (response.chatSpaces ?? []).map((space) => {
        const kept = { ...space }
        delete kept.webhookUrl
        return kept
      }),
    }
  },
}

/** A read the server refused (ok: false). Thrown, never kept: the next visit must not draw the refusal first. */
export class ReadRefused extends Error {}

/**
 * DAR-DOCS-010. The tenant's GraphQL API keys: names, state and dates only. The API never answers a key here (it is
 * shown once, in the create or rotate reply, which is never read through the cache).
 */
export const graphqlApiKeys = {
  key: 'settings.listGraphqlApiKeys',
  fetch: async (signal?: AbortSignal) => {
    const response = await settingsFacade.listGraphqlApiKeys(signal)
    if (!response.ok) throw new ReadRefused(response.errors?.[0] ?? 'Could not load API keys.')
    return response
  },
}

export function auditSettings(audit: string) {
  return {
    key: `audit.settings:${audit}`,
    fetch: (signal?: AbortSignal) => auditFacade.getAuditSettings({ audit }, signal),
  }
}

/**
 * DAR-UI-192. The drafts the agent made that still wait on a person (OPEN: drafted, planned, stale, invalid), tenant-wide:
 * the run triage's own included, which sit in no one's conversation. The audit and run pages' agent panels each keep
 * their own runs' drafts from this one answer.
 */
export const openAgentProposals = {
  key: 'agent.proposals:OPEN:AGENT',
  fetch: (signal?: AbortSignal) => agentFacade.listAuditChangeProposals({ status: 'OPEN', origin: 'AGENT' }, signal),
}

export const configVersions = {
  key: 'config.getTenantConfigVersions',
  fetch: (signal?: AbortSignal) => configFacade.getTenantConfigVersions({}, signal),
}

export const tenantQueries = {
  key: 'scripts.listTenantQueries',
  fetch: (signal?: AbortSignal) => scriptFacade.listTenantQueries({}, signal),
}

export const notificationRoutes = {
  key: 'notifications.getNotificationRoutes',
  fetch: (signal?: AbortSignal) => settingsFacade.getNotificationRoutes(signal),
}

