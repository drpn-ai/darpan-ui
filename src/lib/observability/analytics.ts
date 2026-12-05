import { watch, type WatchStopHandle } from 'vue'
import type { RouteLocationNormalized, Router } from 'vue-router'
import type { CaptureResult, PostHog, PostHogConfig, Properties } from 'posthog-js'
import type { SessionInfo } from '../api/types'
import { reportError } from './report'

// DAR-UI-177. Product analytics through PostHog Cloud US: page views per user and tenant, heat maps,
// and session replay with every piece of text and every input masked (Darpan screens show clients'
// orders, payments and refunds). Production builds with VITE_POSTHOG_KEY only; anything else loads
// nothing. Only signed-in client users are tracked: the sign-in page, anyone signed out and our own
// team (super admins) send nothing. People are known by Darpan user id and tenant, never by name or email.

export const POSTHOG_HOST = 'https://us.i.posthog.com'

export interface AnalyticsIdentity {
  userId: string
  tenantId: string | null
  tenantLabel: string | null
}

/** Who to track for this session, or null for nobody. */
export function analyticsIdentity(session: SessionInfo | null | undefined): AnalyticsIdentity | null {
  if (!session?.userId || session.isSuperAdmin === true) return null
  return {
    userId: session.userId,
    tenantId: session.activeTenantUserGroupId ?? null,
    tenantLabel: session.activeTenantLabel ?? null,
  }
}

function stripOwnQuery(value: unknown, origin: string): unknown {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return value
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return value
  }
  return url.origin === origin ? `${url.origin}${url.pathname}` : value
}

function stripUrls(props: Properties | undefined, origin: string): void {
  if (!props) return
  for (const key of Object.keys(props)) props[key] = stripOwnQuery(props[key], origin)
}

/** Our own URLs, under any key (referrers too), lose their query and hash: filters, searched order
 *  numbers and tokens sit there. */
export function sanitizeEvent(event: CaptureResult | null, origin: string): CaptureResult | null {
  if (!event) return null
  stripUrls(event.properties, origin)
  stripUrls(event.$set, origin)
  stripUrls(event.$set_once, origin)
  return event
}

// Replay and heat-map URLs never pass through before_send, so PostHog masks these query values there
// itself. Every query key the app reads (grep "query\.<key>" in src); a new key belongs here too.
const APP_QUERY_PARAMS = [
  'audit', 'automationFlow', 'date', 'description', 'fetch', 'file', 'focus', 'fromLifecycle',
  'fromLifecycleRun', 'group', 'includes', 'key', 'period', 'q', 'queryName', 'readSpecJson', 'reason',
  'record', 'redirect', 'replace', 'returnTo', 'runName', 'savedRunId', 'scriptBody', 'side', 'slack',
  'team', 'tenantId', 'tenantQueryId', 'value',
]

export function posthogConfig(origin: string): Partial<PostHogConfig> {
  return {
    api_host: POSTHOG_HOST,
    // The app's CSP allows no outside scripts: the replay recorder is bundled (lazy-recorder) instead.
    disable_external_dependency_loading: true,
    person_profiles: 'identified_only',
    opt_out_capturing_by_default: true,
    // The router sends page views itself, named by route pattern (installAnalytics).
    capture_pageview: false,
    capture_pageleave: true,
    capture_heatmaps: true,
    capture_dead_clicks: false,
    capture_performance: false,
    capture_exceptions: false,
    disable_surveys: true,
    mask_all_text: true,
    mask_all_element_attributes: true,
    enable_recording_console_log: false,
    session_recording: { maskAllInputs: true, maskTextSelector: '*' },
    disable_capture_url_hashes: true,
    mask_personal_data_properties: true,
    custom_personal_data_properties: APP_QUERY_PARAMS,
    before_send: (event) => sanitizeEvent(event, origin),
  }
}

function pageviewProperties(to: RouteLocationNormalized): Properties {
  return { route: to.matched.at(-1)?.path ?? to.path, route_name: to.name == null ? null : String(to.name) }
}

async function loadPostHog(): Promise<PostHog> {
  const { default: posthog } = await import('posthog-js/no-external')
  await import('posthog-js/dist/lazy-recorder') // registers the recorder before init looks for it
  return posthog
}

let stopWatch: WatchStopHandle | null = null
let removeAfterEach: (() => void) | null = null

export function installAnalytics(options: {
  key: string | undefined
  enabled: boolean
  router: Router
  session: () => SessionInfo | null | undefined
  load?: () => Promise<PostHog>
}): void {
  const key = options.key?.trim()
  if (!options.enabled || !key) return

  const client = (options.load ?? loadPostHog)()
    .then((posthog) => {
      posthog.init(key, posthogConfig(window.location.origin))
      return posthog
    })
    .catch((err: unknown) => {
      reportError(err, { source: 'analytics' })
      return null
    })
  // Calls queue on the one load in the order made, so an opt-in lands before the page view after it.
  const call = (fn: (posthog: PostHog) => void) => {
    void client.then((posthog) => {
      if (posthog) fn(posthog)
    })
  }

  let tracked: string | null = null
  // flush 'sync': the guard sets the session before afterEach runs, so the identity is queued first.
  stopWatch = watch(
    () => analyticsIdentity(options.session()),
    (identity) => {
      const next = identity ? `${identity.userId}|${identity.tenantId ?? ''}` : null
      if (next !== null && next === tracked) return
      if (!identity) {
        const wasTracked = tracked !== null
        tracked = null
        call((posthog) => {
          posthog.opt_out_capturing()
          if (wasTracked) posthog.reset()
        })
        return
      }
      tracked = next
      const tenant = { tenant_id: identity.tenantId, tenant_label: identity.tenantLabel }
      call((posthog) => {
        // Someone else's id (a session swapped with no sign-out between, or one left stored by the last
        // person on this browser): forget them first, so their session, replay and tenant don't carry over.
        // Nothing anonymous is lost: it was never captured (opted out until now).
        if (posthog.get_distinct_id() !== identity.userId) posthog.reset()
        if (posthog.has_opted_out_capturing()) posthog.opt_in_capturing()
        posthog.identify(identity.userId, tenant)
        posthog.register(tenant)
      })
    },
    { immediate: true, flush: 'sync' },
  )

  removeAfterEach = options.router.afterEach((to, _from, failure) => {
    if (failure) return
    const properties = pageviewProperties(to)
    call((posthog) => posthog.capture('$pageview', properties))
  })
}

export function resetAnalyticsForTests(): void {
  stopWatch?.()
  removeAfterEach?.()
  stopWatch = null
  removeAfterEach = null
}
