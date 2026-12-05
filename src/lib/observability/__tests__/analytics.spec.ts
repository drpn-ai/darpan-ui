import { describe, it, expect, vi, afterEach } from 'vitest'
import { ref } from 'vue'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { flushPromises } from '@vue/test-utils'
import type { PostHog } from 'posthog-js'
import type { SessionInfo } from '../../api/types'
import {
  analyticsIdentity,
  installAnalytics,
  posthogConfig,
  resetAnalyticsForTests,
  sanitizeEvent,
} from '../analytics'

const ORIGIN = 'https://app.drpn.ai'

function client() {
  let optedOut = true // what opt_out_capturing_by_default gives a browser with no stored choice
  let distinctId = 'anon-1'
  return {
    init: vi.fn(),
    identify: vi.fn((id: string) => { distinctId = id }),
    register: vi.fn(),
    reset: vi.fn(() => { distinctId = 'anon-2' }),
    get_distinct_id: vi.fn(() => distinctId),
    capture: vi.fn(),
    opt_in_capturing: vi.fn(() => { optedOut = false }),
    opt_out_capturing: vi.fn(() => { optedOut = true }),
    has_opted_out_capturing: vi.fn(() => optedOut),
  }
}

function makeRouter(): Router {
  const Page = { template: '<div />' }
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'hub', component: Page },
      { path: '/audits/:audit', name: 'audit', component: Page },
    ],
  })
}

const gorjanaUser: SessionInfo = {
  userId: '100234',
  username: 'ops@gorjana.example',
  activeTenantUserGroupId: 'GORJANA',
  activeTenantLabel: 'Gorjana',
}

async function install(session = ref<SessionInfo | null>(null), key: string | undefined = 'phc_test', enabled = true) {
  const ph = client()
  const router = makeRouter()
  installAnalytics({ key, enabled, router, session: () => session.value, load: async () => ph as unknown as PostHog })
  await router.push('/')
  await flushPromises()
  return { ph, router, session }
}

afterEach(() => resetAnalyticsForTests())

describe('analyticsIdentity', () => {
  it('tracks a signed-in client user by user id and tenant, never by username or email', () => {
    expect(analyticsIdentity(gorjanaUser)).toEqual({ userId: '100234', tenantId: 'GORJANA', tenantLabel: 'Gorjana' })
  })

  it('does not track nobody, and does not track our own team (super admins)', () => {
    expect(analyticsIdentity(null)).toBeNull()
    expect(analyticsIdentity({ ...gorjanaUser, isSuperAdmin: true })).toBeNull()
  })
})

describe('installAnalytics', () => {
  it('loads nothing without a key or outside a production build', async () => {
    const load = vi.fn()
    installAnalytics({ key: undefined, enabled: true, router: makeRouter(), session: () => null, load })
    installAnalytics({ key: 'phc_test', enabled: false, router: makeRouter(), session: () => null, load })
    await flushPromises()
    expect(load).not.toHaveBeenCalled()
  })

  it('starts opted out, so the sign-in page and anyone signed out send nothing', async () => {
    const { ph } = await install()
    expect(ph.init).toHaveBeenCalledWith('phc_test', expect.objectContaining({ opt_out_capturing_by_default: true }))
    expect(ph.opt_out_capturing).toHaveBeenCalled()
    expect(ph.identify).not.toHaveBeenCalled()
  })

  it('opts a client user in, identifies them, and stamps the tenant on every event', async () => {
    const { ph, session } = await install()
    session.value = gorjanaUser
    await flushPromises()
    expect(ph.opt_in_capturing).toHaveBeenCalled()
    expect(ph.identify).toHaveBeenCalledWith('100234', { tenant_id: 'GORJANA', tenant_label: 'Gorjana' })
    expect(ph.register).toHaveBeenCalledWith({ tenant_id: 'GORJANA', tenant_label: 'Gorjana' })
  })

  it('opts in before the first page view of a session that is already signed in', async () => {
    const session = ref<SessionInfo | null>(gorjanaUser)
    const { ph } = await install(session)
    const optIn = ph.opt_in_capturing.mock.invocationCallOrder[0]!
    const pageview = ph.capture.mock.invocationCallOrder[0]!
    expect(optIn).toBeLessThan(pageview)
  })

  it('re-stamps the tenant on a tenant switch without a new identity', async () => {
    const { ph, session } = await install(ref<SessionInfo | null>(gorjanaUser))
    ph.reset.mockClear() // the first sign-in drops the browser's anonymous id
    session.value = { ...gorjanaUser, activeTenantUserGroupId: 'MALBON', activeTenantLabel: 'Malbon' }
    await flushPromises()
    expect(ph.register).toHaveBeenLastCalledWith({ tenant_id: 'MALBON', tenant_label: 'Malbon' })
    expect(ph.reset).not.toHaveBeenCalled()
  })

  it('forgets the last person before identifying a different one, even with no sign-out between', async () => {
    const { ph, session } = await install(ref<SessionInfo | null>(gorjanaUser))
    ph.reset.mockClear()
    session.value = { ...gorjanaUser, userId: '100777' }
    await flushPromises()
    expect(ph.reset).toHaveBeenCalledTimes(1)
    expect(ph.reset.mock.invocationCallOrder[0]!).toBeLessThan(ph.identify.mock.invocationCallOrder.at(-1)!)
    expect(ph.identify).toHaveBeenLastCalledWith('100777', { tenant_id: 'GORJANA', tenant_label: 'Gorjana' })
  })

  it('keeps the person (and their replay session) on a reload, when PostHog already knows them', async () => {
    const ph = client()
    ph.identify('100234')
    ph.identify.mockClear()
    const router = makeRouter()
    installAnalytics({ key: 'phc_test', enabled: true, router, session: () => gorjanaUser, load: async () => ph as unknown as PostHog })
    await router.push('/')
    await flushPromises()
    expect(ph.reset).not.toHaveBeenCalled()
    expect(ph.identify).toHaveBeenCalledWith('100234', expect.anything())
  })

  it('on sign-out opts out and forgets the person, so the next one on this browser starts fresh', async () => {
    const { ph, session } = await install(ref<SessionInfo | null>(gorjanaUser))
    ph.reset.mockClear()
    session.value = null
    await flushPromises()
    expect(ph.has_opted_out_capturing()).toBe(true)
    expect(ph.reset).toHaveBeenCalledTimes(1)
  })

  it('never opts a super admin in', async () => {
    const { ph } = await install(ref<SessionInfo | null>({ ...gorjanaUser, isSuperAdmin: true }))
    expect(ph.opt_in_capturing).not.toHaveBeenCalled()
    expect(ph.identify).not.toHaveBeenCalled()
  })

  it('sends one page view per navigation, named by the route pattern so ids group together', async () => {
    const { ph, router } = await install(ref<SessionInfo | null>(gorjanaUser))
    await router.push('/audits/R12')
    await flushPromises()
    expect(ph.capture).toHaveBeenLastCalledWith('$pageview', { route: '/audits/:audit', route_name: 'audit' })
    expect(ph.capture).toHaveBeenCalledTimes(2)
  })

  it('keeps the app working when PostHog fails to load', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const router = makeRouter()
    installAnalytics({ key: 'phc_test', enabled: true, router, session: () => gorjanaUser, load: () => Promise.reject(new Error('blocked')) })
    await router.push('/')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('hub')
    consoleSpy.mockRestore()
  })
})

describe('posthogConfig', () => {
  it('masks every piece of text and input in replay and autocapture, and loads no outside scripts', () => {
    const config = posthogConfig(ORIGIN)
    expect(config).toMatchObject({
      api_host: 'https://us.i.posthog.com',
      disable_external_dependency_loading: true,
      opt_out_capturing_by_default: true,
      capture_pageview: false,
      capture_heatmaps: true,
      mask_all_text: true,
      mask_all_element_attributes: true,
      enable_recording_console_log: false,
      session_recording: { maskAllInputs: true, maskTextSelector: '*' },
      disable_capture_url_hashes: true,
      mask_personal_data_properties: true,
    })
  })

  it('masks the query values the app puts in its URLs in replay and heat-map URLs, which before_send never sees', () => {
    const masked = posthogConfig(ORIGIN).custom_personal_data_properties
    for (const param of ['record', 'q', 'value', 'key', 'file', 'scriptBody', 'redirect', 'returnTo']) {
      expect(masked).toContain(param)
    }
  })
})

describe('sanitizeEvent', () => {
  it('drops the query and hash from our own URLs, where filters and order numbers can sit', () => {
    const event = sanitizeEvent(
      {
        uuid: 'u',
        event: '$pageview',
        properties: { $current_url: `${ORIGIN}/audits/R12?orderId=GOR196940093#row`, $referrer: 'https://mail.google.com/?q=x' },
        $set_once: { $initial_current_url: `${ORIGIN}/?token=abc` },
      },
      ORIGIN,
    )
    expect(event?.properties.$current_url).toBe(`${ORIGIN}/audits/R12`)
    expect(event?.$set_once?.$initial_current_url).toBe(`${ORIGIN}/`)
    expect(event?.properties.$referrer).toBe('https://mail.google.com/?q=x')
  })

  it('strips our own URLs under any key, referrers included, and matches the origin exactly', () => {
    const event = sanitizeEvent(
      {
        uuid: 'u',
        event: '$pageview',
        properties: {
          $referrer: `${ORIGIN}/runs?record=GOR196940093`,
          $initial_referrer: `${ORIGIN}/?q=refund`,
          note: 'not a url',
          lookalike: 'https://app.drpn.ai.example.com/?keep=1',
        },
        $set: { $referrer: `${ORIGIN}/x?record=1` },
      },
      ORIGIN,
    )
    expect(event?.properties).toMatchObject({
      $referrer: `${ORIGIN}/runs`,
      $initial_referrer: `${ORIGIN}/`,
      note: 'not a url',
      lookalike: 'https://app.drpn.ai.example.com/?keep=1',
    })
    expect(event?.$set?.$referrer).toBe(`${ORIGIN}/x`)
  })

  it('passes a dropped event through as dropped', () => {
    expect(sanitizeEvent(null, ORIGIN)).toBeNull()
  })
})
