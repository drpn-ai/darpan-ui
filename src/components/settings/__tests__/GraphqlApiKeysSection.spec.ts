import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'

// DAR-DOCS-010. Tenant Settings' API keys: list, add (the key shown once), rotate, disable with a confirm.

const listGraphqlApiKeys = vi.hoisted(() => vi.fn())
const createGraphqlApiKey = vi.hoisted(() => vi.fn())
const rotateGraphqlApiKey = vi.hoisted(() => vi.fn())
const disableGraphqlApiKey = vi.hoisted(() => vi.fn())
const permissionsState = vi.hoisted(() => ({ canManageApiKeys: true }))

vi.mock('../../../lib/api/facade', () => ({
  settingsFacade: { listGraphqlApiKeys, createGraphqlApiKey, rotateGraphqlApiKey, disableGraphqlApiKey },
}))
vi.mock('../../../stores/permissions', () => ({
  usePermissionsStore: () => permissionsState,
}))

import GraphqlApiKeysSection from '../GraphqlApiKeysSection.vue'
import { ApiCallError } from '../../../lib/api/client'

const RAW = 'dgql_shown_once_value'
const KEYS = [
  { apiKeyId: 'K1', clientName: 'Warehouse sync', enabled: true, active: true, expireDate: '2027-02-01T00:00:00Z', lastUsedDate: '2026-11-30T09:00:00Z' },
  { apiKeyId: 'K2', clientName: 'Old BI', enabled: true, active: false, expireDate: '2026-10-01T00:00:00Z' },
  { apiKeyId: 'K3', clientName: 'Retired', enabled: false, active: false, expireDate: '2027-01-01T00:00:00Z' },
]

let wrapper: VueWrapper | null = null

async function mountSection(): Promise<VueWrapper> {
  wrapper = mount(GraphqlApiKeysSection, {
    global: { directives: { explain: {} }, stubs: { AppIcon: true } },
  })
  await flushPromises()
  return wrapper
}

const rows = (w: VueWrapper) => w.findAll('[data-testid="api-key-row"]')

beforeEach(() => {
  vi.resetAllMocks()
  wrapper?.unmount()
  wrapper = null
  permissionsState.canManageApiKeys = true
  listGraphqlApiKeys.mockResolvedValue({ ok: true, apiKeys: KEYS, maxExpireDays: 90 })
})

describe('GraphqlApiKeysSection', () => {
  it('lists each key with its state, and rotate and disable only on a key that is still on', async () => {
    const w = await mountSection()
    expect(rows(w)).toHaveLength(3)
    expect(rows(w).map((row) => row.get('[data-testid="api-key-name"]').text())).toEqual(['Warehouse sync', 'Old BI', 'Retired'])
    expect(rows(w).map((row) => row.get('[data-testid="api-key-state"]').text())).toEqual(['Active', 'Expired', 'Disabled'])
    expect(rows(w)[1]!.get('[data-testid="api-key-last-used"]').text()).toBe('Never used')
    // Each row's buttons are described by that row's key name.
    const rotate = rows(w)[0]!.get('[data-testid="api-key-rotate"]')
    expect(rotate.attributes('aria-label')).toBe('Rotate API key')
    expect(w.get(`#${rotate.attributes('aria-describedby')}`).text()).toBe('Warehouse sync')
    // An expired key can still be switched off, but not rotated (the server refuses it).
    expect(rows(w)[1]!.find('[data-testid="api-key-rotate"]').exists()).toBe(false)
    expect(rows(w)[1]!.find('[data-testid="api-key-disable"]').exists()).toBe(true)
    expect(rows(w)[2]!.find('[data-testid="api-key-rotate"]').exists()).toBe(false)
    expect(rows(w)[2]!.find('[data-testid="api-key-disable"]').exists()).toBe(false)
    expect(w.get('[data-testid="api-key-add"]').attributes('aria-label')).toBe('Add API key')
    expect(w.get('[data-testid="api-keys-docs"]').attributes('href')).toBe('https://developers.drpn.ai/graphql/authentication')
  })

  it('says when a key ended, adds the time when it stops within two days, the day alone otherwise', async () => {
    const soon = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    listGraphqlApiKeys.mockResolvedValue({ ok: true, maxExpireDays: 90, apiKeys: [
      { apiKeyId: 'K5', clientName: 'Graced', enabled: true, active: true, expireDate: soon },
      { apiKeyId: 'K1', clientName: 'Warehouse sync', enabled: true, active: true, expireDate: '2099-02-01T12:00:00Z' },
      { apiKeyId: 'K2', clientName: 'Old BI', enabled: true, active: false, expireDate: '2026-10-01T12:00:00Z' },
      { apiKeyId: 'K6', clientName: 'Forever', enabled: true, active: true },
    ] })
    const w = await mountSection()
    const expires = rows(w).map((row) => row.get('[data-testid="api-key-expires"]').text())
    expect(expires[0]).toMatch(/^Expires \d{1,2} \w{3}, \d{1,2}:\d{2}/)
    expect(expires[1]).toBe('Expires 1 Feb')
    expect(expires[2]).toBe('Ended 1 Oct')
    expect(expires[3]).toBe('No expiry')
    // Every row has an actions cell, so the columns line up whether or not it holds buttons.
    expect(rows(w).every((row) => row.find('.api-key-row__actions').exists())).toBe(true)
  })

  it('says there are none only once the list has answered', async () => {
    listGraphqlApiKeys.mockResolvedValue({ ok: true, apiKeys: [], maxExpireDays: 90 })
    const w = await mountSection()
    expect(w.get('[data-testid="api-keys-empty"]').text()).toBe('No API keys.')
  })

  it('is not shown, and never asks, for anyone but a tenant admin', async () => {
    permissionsState.canManageApiKeys = false
    const w = await mountSection()
    expect(w.find('[data-testid="tenant-section-api-keys"]').exists()).toBe(false)
    expect(listGraphqlApiKeys).not.toHaveBeenCalled()
  })

  it('shows a refusal, not an empty list', async () => {
    listGraphqlApiKeys.mockRejectedValue(new ApiCallError('Listing API keys requires tenant-admin access to the active tenant.', 403))
    const w = await mountSection()
    expect(w.get('[data-testid="api-keys-error"]').text()).toBe('Listing API keys requires tenant-admin access to the active tenant.')
    expect(w.find('[data-testid="api-keys-empty"]').exists()).toBe(false)
  })

  it('adds a key, shows it once with copy, and drops it when the popup closes', async () => {
    createGraphqlApiKey.mockResolvedValue({ ok: true, apiKey: RAW, apiKeyId: 'K9', expireDate: '2027-03-01T00:00:00Z' })
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const w = await mountSection()

    await w.get('[data-testid="api-key-add"]').trigger('click')
    expect(w.get('[data-testid="api-key-create"]').attributes('disabled')).toBeDefined()
    await w.get('[data-testid="api-key-name-input"]').setValue('  Warehouse sync  ')
    await w.get('[data-testid="api-key-days-input"]').setValue('120')
    expect(w.get('[data-testid="api-key-create"]').attributes('disabled'), 'over the 90-day ceiling').toBeDefined()
    await w.get('[data-testid="api-key-days-input"]').setValue('30')
    await w.get('[data-testid="api-key-create"]').trigger('click')
    await flushPromises()

    expect(createGraphqlApiKey).toHaveBeenCalledWith({ clientName: 'Warehouse sync', expireDays: 30 }, expect.anything())
    expect(w.get('[data-testid="api-key-secret"]').text()).toBe(RAW)
    expect(w.text()).toContain("It won't be shown again.")
    await w.get('[data-testid="api-key-copy"]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(RAW)
    expect(w.get('[data-testid="api-key-copy-note"]').text()).toBe('Copied.')

    await w.get('[data-testid="api-key-done"]').trigger('click')
    expect(w.find('[data-testid="api-key-popup"]').exists()).toBe(false)
    expect(w.html()).not.toContain(RAW)

    // Opening Add again starts blank: the key is gone, not waiting behind the form.
    await w.get('[data-testid="api-key-add"]').trigger('click')
    expect(w.find('[data-testid="api-key-secret"]').exists()).toBe(false)
    expect(w.html()).not.toContain(RAW)
  })

  it('keeps the form open with the refusal when create is refused', async () => {
    createGraphqlApiKey.mockRejectedValue(new ApiCallError('Creating an API key requires tenant-admin access to the active tenant.'))
    const w = await mountSection()
    await w.get('[data-testid="api-key-add"]').trigger('click')
    await w.get('[data-testid="api-key-name-input"]').setValue('CI')
    await w.get('[data-testid="api-key-create"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="api-key-popup-error"]').text()).toBe('Creating an API key requires tenant-admin access to the active tenant.')
    expect(w.find('[data-testid="api-key-secret"]').exists()).toBe(false)
    expect(createGraphqlApiKey).toHaveBeenCalledWith({ clientName: 'CI' }, expect.anything())
  })

  it('rotates after a confirm, showing the new key once and when the old one stops', async () => {
    rotateGraphqlApiKey.mockResolvedValue({
      ok: true, apiKey: RAW, newApiKeyId: 'K4', expireDate: '2027-03-01T00:00:00Z', oldKeyExpireDate: '2026-12-01T10:00:00Z',
    })
    const w = await mountSection()
    await rows(w)[0]!.get('[data-testid="api-key-rotate"]').trigger('click')
    expect(w.text()).toContain('Rotate Warehouse sync?')
    expect(rotateGraphqlApiKey).not.toHaveBeenCalled()
    await w.get('[data-testid="api-key-rotate-confirm"]').trigger('click')
    await flushPromises()

    expect(rotateGraphqlApiKey).toHaveBeenCalledWith({ apiKeyId: 'K1' }, expect.anything())
    expect(w.get('[data-testid="api-key-secret"]').text()).toBe(RAW)
    expect(w.get('[data-testid="api-key-old-expires"]').text()).toMatch(/^The old key works until .+\.$/)
    await w.get('[data-testid="api-key-done"]').trigger('click')
    expect(w.html()).not.toContain(RAW)
  })

  it('disables only after a confirm, and a cancel changes nothing', async () => {
    disableGraphqlApiKey.mockResolvedValue({ ok: true })
    const w = await mountSection()
    await rows(w)[0]!.get('[data-testid="api-key-disable"]').trigger('click')
    expect(w.text()).toContain('Disable Warehouse sync?')
    await w.get('[data-testid="api-key-cancel"]').trigger('click')
    expect(w.find('[data-testid="api-key-popup"]').exists()).toBe(false)
    expect(disableGraphqlApiKey).not.toHaveBeenCalled()

    await rows(w)[0]!.get('[data-testid="api-key-disable"]').trigger('click')
    await w.get('[data-testid="api-key-disable-confirm"]').trigger('click')
    await flushPromises()
    expect(disableGraphqlApiKey).toHaveBeenCalledWith({ apiKeyId: 'K1' }, expect.anything())
    expect(w.find('[data-testid="api-key-popup"]').exists()).toBe(false)
  })

  it('keeps the disable confirm open with the refusal', async () => {
    disableGraphqlApiKey.mockRejectedValue(new ApiCallError('API key K1 was not found'))
    const w = await mountSection()
    await rows(w)[0]!.get('[data-testid="api-key-disable"]').trigger('click')
    await w.get('[data-testid="api-key-disable-confirm"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="api-key-popup-error"]').text()).toBe('API key K1 was not found')
    expect(rows(w)[0]!.get('[data-testid="api-key-state"]').text()).toBe('Active')
  })
})
