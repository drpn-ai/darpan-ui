import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter, type RouteLocationNormalized } from 'vue-router'
import router, { routes } from '../index'
import { routerViewKeyFor } from '../../lib/routerViewKey'

describe('router release scope', () => {
  const expectedRoutes = [
    { name: 'cli-login', path: '/cli-login', surfaceMode: 'static', staticPageLabel: 'Approve CLI' },
    { name: 'settings-tenant', path: '/settings/tenant', surfaceMode: 'static', staticPageLabel: 'Tenant Settings' },
    { name: 'settings-sftp', path: '/settings/sftp', surfaceMode: 'static' },
    { name: 'settings-notifications', path: '/settings/notifications', surfaceMode: 'static', staticPageLabel: 'Notifications' },
    { name: 'settings', path: '/settings', redirect: true },
    { name: 'connections-notifications', path: '/connections/notifications', redirect: true },
    { name: 'settings-sftp-create', path: '/settings/sftp/create', surfaceMode: 'workflow' },
    { name: 'settings-sftp-edit', path: '/settings/sftp/edit/:sftpServerId', surfaceMode: 'workflow' },
    { name: 'settings-netsuite', path: '/settings/netsuite', surfaceMode: 'static', staticPageLabel: 'NetSuite' },
    { name: 'settings-shopify', path: '/settings/shopify', surfaceMode: 'static', staticPageLabel: 'Shopify' },
    { name: 'settings-shopify-auth', path: '/settings/shopify/auth/:shopifyAuthConfigId', surfaceMode: 'static', staticPageLabel: 'Shopify' },
    { name: 'settings-shopify-create', path: '/settings/shopify/create', surfaceMode: 'workflow' },
    { name: 'settings-shopify-edit', path: '/settings/shopify/edit/:shopifyAuthConfigId', surfaceMode: 'workflow' },
    { name: 'connections-hotwax', path: '/connections/hotwax', redirect: true },
    { name: 'settings-oms-legacy', path: '/settings/oms', redirect: true },
    { name: 'settings-oms-auth-legacy', path: '/settings/oms/auth/:omsRestSourceConfigId', redirect: true },
    { name: 'settings-oms-create-legacy', path: '/settings/oms/create', redirect: true },
    { name: 'settings-oms-edit-legacy', path: '/settings/oms/edit/:omsRestSourceConfigId', redirect: true },
    { name: 'settings-oms', path: '/settings/hotwax', surfaceMode: 'static', staticPageLabel: 'HotWax' },
    { name: 'settings-oms-auth', path: '/settings/hotwax/auth/:omsRestSourceConfigId', surfaceMode: 'static', staticPageLabel: 'HotWax' },
    { name: 'settings-oms-create', path: '/settings/hotwax/create', surfaceMode: 'workflow' },
    { name: 'settings-oms-edit', path: '/settings/hotwax/edit/:omsRestSourceConfigId', surfaceMode: 'workflow' },
    { name: 'settings-runs', path: '/settings/runs', surfaceMode: 'static', staticPageLabel: 'Run Editor' },
    { name: 'connections-runs', path: '/connections/runs', redirect: true },
    { name: 'settings-runs-edit', path: '/settings/runs/edit/:reconciliationMappingId', surfaceMode: 'workflow' },
    { name: 'connections-netsuite', path: '/connections/netsuite', redirect: true },
    { name: 'settings-netsuite-auth-create', path: '/settings/netsuite/auth/create', surfaceMode: 'workflow' },
    { name: 'settings-netsuite-auth-edit', path: '/settings/netsuite/auth/edit/:nsAuthConfigId', surfaceMode: 'workflow' },
    // DAR-UI-184. Automations are Routines; the names stay (the mascot hints are keyed on them).
    { name: 'reconciliation-automation-create', path: '/routines/new', surfaceMode: 'workflow' },
    { name: 'reconciliation-automations', path: '/routines', surfaceMode: 'static', staticPageLabel: 'Routines' },
    { name: 'reconciliation-automation-edit', path: '/routines/edit/:automationId', surfaceMode: 'workflow' },
    { name: 'reconciliation-create', path: '/reconciliation/create', surfaceMode: 'workflow' },
    { name: 'reconciliation-ruleset-manager', path: '/reconciliation/ruleset-manager', surfaceMode: 'static', staticPageLabel: 'Ruleset Manager' },
    { name: 'reconciliation-ruleset-editor', path: '/reconciliation/ruleset-manager/rules', surfaceMode: 'workflow' },
    { name: 'reconciliation-automation-dashboard', path: '/routines/:automationId', surfaceMode: 'static', staticPageLabel: 'Routine' },
    { name: 'reconciliation-diff', path: '/reconciliation/diff', surfaceMode: 'workflow' },
    { name: 'reconciliation-run-result', path: '/reconciliation/run-result/:savedRunId/:outputFileName', surfaceMode: 'static' },
    // DAR-UI-157. A run's address is short, live or finished; the name stays (the mascot hints are keyed on it).
    { name: 'reconciliation-run-live', path: '/runs/:savedRunId/:runResultId', surfaceMode: 'static', staticPageLabel: 'Run' },
    { name: 'reconciliation-run-live-legacy', path: '/reconciliation/run-live/:savedRunId/:runResultId', redirect: true },
    { name: 'reconciliation-run-history', path: '/reconciliation/run-history/:savedRunId', surfaceMode: 'static' },
    { name: 'hub', path: '/', surfaceMode: 'static' },
    { name: 'audit-report', path: '/audits/:audit', surfaceMode: 'static', staticPageLabel: 'Audit' },
    { name: 'audit-run-start', path: '/audits/:audit/run', surfaceMode: 'workflow' },
    { name: 'audit-settings', path: '/audits/:audit/settings', surfaceMode: 'static', staticPageLabel: 'Audit settings' },
    // DAR-UI-138. Queries are top level; the names stay (the mascot hints are keyed on them).
    // DAR-UI-184. Queries are Insights now; /queries links land on the same insight.
    { name: 'settings-tenant-scripts', path: '/insights', surfaceMode: 'static', staticPageLabel: 'Insights' },
    { name: 'settings-tenant-script-new', path: '/insights/new', surfaceMode: 'static', staticPageLabel: 'Insight' },
    { name: 'settings-tenant-script', path: '/insights/:tenantScriptId', surfaceMode: 'static', staticPageLabel: 'Insight' },
    { name: 'insights-queries-legacy', path: '/queries', redirect: true },
    { name: 'insights-query-new-legacy', path: '/queries/new', redirect: true },
    { name: 'insights-query-legacy', path: '/queries/:tenantScriptId', redirect: true },
    { name: 'settings-tenant-scripts-legacy', path: '/settings/tenant/scripts', redirect: true },
    { name: 'settings-tenant-script-new-legacy', path: '/settings/tenant/scripts/new', redirect: true },
    { name: 'settings-tenant-script-legacy', path: '/settings/tenant/scripts/:tenantScriptId', redirect: true },
  ]

  it.each(expectedRoutes)('registers $name at $path', ({ name, path, surfaceMode, staticPageLabel, redirect }) => {
    const route = router.getRoutes().find((record) => record.name === name)

    expect(route?.path).toBe(path)
    if (surfaceMode) expect(route?.meta.surfaceMode).toBe(surfaceMode)
    if (staticPageLabel) expect(route?.meta.staticPageLabel).toBe(staticPageLabel)
    if (redirect) expect(route?.redirect).toBeTruthy()
  })

  // DAR-UI-157. The backend still sends the old live address (automation messages): it lands on the short one, without
  // the name and labels the page reads from the run, keeping the tenant and the way back to a lifecycle.
  it('moves an old live-run address to the short one', () => {
    const redirect = router.getRoutes().find((record) => record.name === 'reconciliation-run-live-legacy')?.redirect as (to: RouteLocationNormalized) => unknown
    const old = router.resolve('/reconciliation/run-live/RS_100033/103112?runName=Daily+Returns&file1SystemLabel=Shopify&file2SystemLabel=HotWax&tenantId=RAILS&fromLifecycle=L1')
    expect(redirect(old as RouteLocationNormalized)).toEqual({
      name: 'reconciliation-run-live',
      params: { savedRunId: 'RS_100033', runResultId: '103112' },
      query: { tenantId: 'RAILS', fromLifecycle: 'L1' },
    })
    expect(router.resolve({ name: 'reconciliation-run-live', params: { savedRunId: 'RS_100033', runResultId: '103112' }, query: { tenantId: 'RAILS' } }).fullPath)
      .toBe('/runs/RS_100033/103112?tenantId=RAILS')
  })

  // DAR-UI-123. The Slack OAuth callback returns to /settings?slack=...; it lands on Notifications with its result.
  it('lands the Slack callback on Notifications and a bare /settings on Tenant Settings', () => {
    const redirect = router.getRoutes().find((record) => record.name === 'settings')?.redirect as (to: RouteLocationNormalized) => unknown
    expect(redirect(router.resolve('/settings?slack=connected&team=Acme') as RouteLocationNormalized)).toEqual({
      name: 'settings-notifications',
      query: { slack: 'connected', team: 'Acme' },
    })
    expect(redirect(router.resolve('/settings') as RouteLocationNormalized)).toEqual({ name: 'settings-tenant' })
    expect(router.getRoutes().find((record) => record.name === 'connections-notifications')?.redirect).toEqual({ name: 'settings-notifications' })
  })

  // DAR-UI-184. Every old automation address lands on the same routine, keeping its query and hash.
  it.each([
    ['/reconciliation/automations?tab=paused#top', '/routines?tab=paused#top', 'reconciliation-automations'],
    ['/reconciliation/automations/create?run=R1', '/routines/new?run=R1', 'reconciliation-automation-create'],
    ['/reconciliation/automation/create?run=R1#x', '/routines/new?run=R1#x', 'reconciliation-automation-create'],
    ['/reconciliation/automations/edit/A1', '/routines/edit/A1', 'reconciliation-automation-edit'],
    ['/reconciliation/automations/A1?run=7#x', '/routines/A1?run=7#x', 'reconciliation-automation-dashboard'],
    ['/reconciliation/automations/A1/history?page=2', '/routines/A1?page=2', 'reconciliation-automation-dashboard'],
  ])('redirects the old automation address %s to %s', async (from, to, name) => {
    const testRouter = createRouter({ history: createMemoryHistory(), routes })
    await testRouter.push(from)
    expect(testRouter.currentRoute.value.fullPath).toBe(to)
    expect(testRouter.currentRoute.value.name).toBe(name)
  })

  it('resolves /routines/new before the routine id route', () => {
    expect(router.resolve('/routines/new').name).toBe('reconciliation-automation-create')
    expect(router.resolve('/routines/A1').params.automationId).toBe('A1')
  })

  // DAR-UI-138, DAR-UI-184. /insights/new is a new insight, not one with the id "new".
  it('resolves /insights/new before the insight id route', () => {
    expect(router.resolve('/insights/new').name).toBe('settings-tenant-script-new')
    const one = router.resolve('/insights/100')
    expect(one.name).toBe('settings-tenant-script')
    expect(one.params.tenantScriptId).toBe('100')
  })

  // DAR-UI-138, DAR-UI-184. Old Tenant Settings and /queries links land on the same insight, with query and hash.
  it.each([
    ['/settings/tenant/scripts?tab=runs#top', '/insights?tab=runs#top', 'settings-tenant-scripts'],
    ['/settings/tenant/scripts/new?from=chat', '/insights/new?from=chat', 'settings-tenant-script-new'],
    ['/settings/tenant/scripts/100?run=7', '/insights/100?run=7', 'settings-tenant-script'],
    ['/queries?tab=runs', '/insights?tab=runs', 'settings-tenant-scripts'],
    ['/queries/new', '/insights/new', 'settings-tenant-script-new'],
    ['/queries/Q1?run=1#result', '/insights/Q1?run=1#result', 'settings-tenant-script'],
  ])('redirects %s to %s', async (from, to, name) => {
    const testRouter = createRouter({ history: createMemoryHistory(), routes })
    await testRouter.push(from)
    expect(testRouter.currentRoute.value.fullPath).toBe(to)
    expect(testRouter.currentRoute.value.name).toBe(name)
    expect(testRouter.currentRoute.value.redirectedFrom?.fullPath).toBe(from)
  })

  // DAR-UI-074. The audit board takes the whole screen; its settings and run pages keep the static width.
  it('marks only the audit board wide', () => {
    expect(router.resolve('/audits/month-close').meta.wide).toBe(true)
    expect(router.resolve('/audits/month-close/settings').meta.wide).toBeUndefined()
  })

  // DAR-UI-063. The audit's play and settings change things, so they need edit access, as a lifecycle's do.
  it.each(['audit-run-start', 'audit-settings'])('%s resolves past the audit page and needs tenant edit access', (name) => {
    const suffix = name === 'audit-run-start' ? 'run' : 'settings'
    const resolved = router.resolve(`/audits/month-close/${suffix}`)
    expect(resolved.name).toBe(name)
    expect(resolved.params.audit).toBe('month-close')
    expect(resolved.meta.requiresTenantEdit).toBe(true)
    expect(resolved.meta.tenantEditRedirectName).toBe('settings-runs')
  })

  // DAR-UI-068. Each column pick on the audit page changes only the query; the page stays where it was.
  it('keeps the scroll on a query-only change of the audit page, and goes to the top otherwise', () => {
    const scroll = router.options.scrollBehavior!
    const at = (path: string) => router.resolve(path) as unknown as RouteLocationNormalized
    const from = at('/audits/month-close?category=returns')
    expect(scroll(at('/audits/month-close?category=returns&statement=R8'), from, null)).toBe(false)
    expect(scroll(at('/audits/other'), from, null)).toEqual({ top: 0 })
    expect(scroll(from, at('/'), null)).toEqual({ top: 0 })
    expect(scroll(at('/reconciliation/diff?step=2'), at('/reconciliation/diff'), null)).toEqual({ top: 0 })
  })

  // DRP-232. A record pick on a run writes ?group and ?record. Keyed on the full path, the page remounted on every pick:
  // the record list went back to page 1, the run was read again and the window jumped to the top.
  it.each([
    '/runs/RS_100012/104653',
    '/reconciliation/run-result/RS_100012/returns-diff.json',
  ])('keeps the run page %s mounted and in place when only its query changes', (path) => {
    const at = (fullPath: string) => router.resolve(fullPath) as unknown as RouteLocationNormalized
    const list = at(`${path}?group=bucket:file-2`)
    const picked = at(`${path}?group=bucket:file-2&record=file-2-M298465-72`)
    expect(picked.meta.queryKeepsPage).toBe(true)
    expect(routerViewKeyFor(picked, { activeTenantUserGroupId: 'GORJANA' }))
      .toBe(routerViewKeyFor(list, { activeTenantUserGroupId: 'GORJANA' }))
    expect(router.options.scrollBehavior!(picked, list, null)).toBe(false)
    // Another run is another page.
    expect(routerViewKeyFor(at('/runs/RS_100012/104654'), { activeTenantUserGroupId: 'GORJANA' }))
      .not.toBe(routerViewKeyFor(list, { activeTenantUserGroupId: 'GORJANA' }))
  })

  it.each([
    'reconciliation-results',
    'roadmap-reconciliation',
    'roadmap-reconciliation-create-ruleset',
    'connections-read-db',
  ])('does not register removed route %s', (name) => {
    const route = router.getRoutes().find((record) => record.name === name)

    expect(route).toBeUndefined()
  })
})
