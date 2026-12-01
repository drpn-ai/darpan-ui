import { beforeEach, describe, expect, it, vi } from 'vitest'

const listGraphqlApiKeys = vi.hoisted(() => vi.fn())
const createGraphqlApiKey = vi.hoisted(() => vi.fn())
const rotateGraphqlApiKey = vi.hoisted(() => vi.fn())
const disableGraphqlApiKey = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api/facade', () => ({
  settingsFacade: { listGraphqlApiKeys, createGraphqlApiKey, rotateGraphqlApiKey, disableGraphqlApiKey },
}))

import { ApiCallError } from '../../lib/api/client'
import { graphqlApiKeys } from '../../lib/api/queries'
import { invalidateReadCache, readQueryOnce } from '../../lib/api/readCache'
import { useGraphqlApiKeys } from '../useGraphqlApiKeys'

const key = (apiKeyId: string, extra: Record<string, unknown> = {}) => ({
  apiKeyId, clientName: `${apiKeyId} sync`, enabled: true, active: true, expireDate: '2027-02-01T00:00:00Z', ...extra,
})
const RAW = 'dgql_secret_value'

beforeEach(() => {
  vi.resetAllMocks()
  listGraphqlApiKeys.mockResolvedValue({ ok: true, apiKeys: [], maxExpireDays: 90 })
})

describe('useGraphqlApiKeys (DAR-DOCS-010)', () => {
  it('a revisit draws the last list at once, then the fresh answer, with the server ceiling', async () => {
    listGraphqlApiKeys.mockResolvedValueOnce({ ok: true, apiKeys: [key('K1')], maxExpireDays: 30 })
    const first = useGraphqlApiKeys(new AbortController().signal)
    await first.loadApiKeys()
    expect(first.maxExpireDays.value).toBe(30)

    let answer!: (value: unknown) => void
    listGraphqlApiKeys.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
    const again = useGraphqlApiKeys(new AbortController().signal)
    const loading = again.loadApiKeys()
    expect(again.apiKeys.value.map((row) => row.apiKeyId)).toEqual(['K1'])
    answer({ ok: true, apiKeys: [key('K1'), key('K2')], maxExpireDays: 30 })
    await loading
    expect(again.apiKeys.value.map((row) => row.apiKeyId)).toEqual(['K1', 'K2'])
  })

  it('a refusal says why, never reads as an empty list, and is not kept for the next visit', async () => {
    listGraphqlApiKeys.mockRejectedValueOnce(new ApiCallError('Listing API keys requires tenant-admin access to the active tenant.', 403))
    const refused = useGraphqlApiKeys(new AbortController().signal)
    await refused.loadApiKeys()
    expect(refused.loadError.value).toBe('Listing API keys requires tenant-admin access to the active tenant.')
    expect(refused.loaded.value).toBe(false)

    listGraphqlApiKeys.mockResolvedValueOnce({ ok: false, errors: ['Nope.'] })
    const notOk = useGraphqlApiKeys(new AbortController().signal)
    await notOk.loadApiKeys()
    expect(notOk.loadError.value).toBe('Nope.')
    expect(notOk.loaded.value).toBe(false)
  })

  it('create hands back the raw key once and keeps no copy: the list cache never holds it', async () => {
    createGraphqlApiKey.mockResolvedValueOnce({ ok: true, apiKey: RAW, apiKeyId: 'K9', expireDate: '2027-01-01T00:00:00Z' })
    listGraphqlApiKeys.mockResolvedValue({ ok: true, apiKeys: [key('K9')], maxExpireDays: 90 })
    const keys = useGraphqlApiKeys(new AbortController().signal)

    const outcome = await keys.createApiKey('Warehouse sync', 30)

    expect(createGraphqlApiKey).toHaveBeenCalledWith({ clientName: 'Warehouse sync', expireDays: 30 }, expect.anything())
    expect(outcome).toEqual({ ok: true, key: { apiKey: RAW, expireDate: '2027-01-01T00:00:00Z' } })
    await vi.waitFor(() => expect(keys.apiKeys.value.map((row) => row.apiKeyId)).toEqual(['K9']))
    expect(JSON.stringify(await readQueryOnce(graphqlApiKeys))).not.toContain(RAW)
    expect(JSON.stringify(keys.apiKeys.value)).not.toContain(RAW)
  })

  it('create leaves the expiry to the server when no days are given', async () => {
    createGraphqlApiKey.mockResolvedValueOnce({ ok: true, apiKey: RAW })
    await useGraphqlApiKeys(new AbortController().signal).createApiKey('CI')
    expect(createGraphqlApiKey).toHaveBeenCalledWith({ clientName: 'CI' }, expect.anything())
  })

  it('create and rotate report a refusal instead of a key', async () => {
    createGraphqlApiKey.mockRejectedValueOnce(new ApiCallError('Creating an API key requires tenant-admin access to the active tenant.'))
    rotateGraphqlApiKey.mockResolvedValueOnce({ ok: false, errors: ['API key K1 was not found'] })
    const keys = useGraphqlApiKeys(new AbortController().signal)
    expect(await keys.createApiKey('CI')).toEqual({ ok: false, error: 'Creating an API key requires tenant-admin access to the active tenant.' })
    expect(await keys.rotateApiKey('K1')).toEqual({ ok: false, error: 'API key K1 was not found' })
    createGraphqlApiKey.mockRejectedValueOnce(new Error('network'))
    expect(await keys.createApiKey('CI')).toEqual({ ok: false, error: 'Could not create the key.' })
  })

  it('rotate hands back the new key and when the old one stops', async () => {
    rotateGraphqlApiKey.mockResolvedValueOnce({
      ok: true, apiKey: RAW, newApiKeyId: 'K2', expireDate: '2027-03-01T00:00:00Z', oldKeyExpireDate: '2026-12-01T10:00:00Z',
    })
    const outcome = await useGraphqlApiKeys(new AbortController().signal).rotateApiKey('K1')
    expect(rotateGraphqlApiKey).toHaveBeenCalledWith({ apiKeyId: 'K1' }, expect.anything())
    expect(outcome).toEqual({
      ok: true, key: { apiKey: RAW, expireDate: '2027-03-01T00:00:00Z', oldKeyExpireDate: '2026-12-01T10:00:00Z' },
    })
  })

  it('disable turns the row off at once; a refusal leaves it on and says why', async () => {
    listGraphqlApiKeys.mockResolvedValue({ ok: true, apiKeys: [key('K1')], maxExpireDays: 90 })
    const keys = useGraphqlApiKeys(new AbortController().signal)
    await keys.loadApiKeys()

    disableGraphqlApiKey.mockRejectedValueOnce(new ApiCallError('API key K1 was not found'))
    expect(await keys.disableApiKey('K1')).toBe(false)
    expect(keys.disableError.value).toBe('API key K1 was not found')
    expect(keys.apiKeys.value[0]?.enabled).toBe(true)

    let answer!: (value: unknown) => void
    listGraphqlApiKeys.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
    // The real client clears the read cache around every write; the mocked facade does it here.
    disableGraphqlApiKey.mockImplementationOnce(async () => { invalidateReadCache(); return { ok: true } })
    expect(await keys.disableApiKey('K1')).toBe(true)
    expect(disableGraphqlApiKey).toHaveBeenLastCalledWith({ apiKeyId: 'K1' }, expect.anything())
    expect(keys.disableError.value).toBeNull()
    expect(keys.apiKeys.value[0]).toMatchObject({ enabled: false, active: false })
    answer({ ok: true, apiKeys: [key('K1', { enabled: false, active: false })], maxExpireDays: 90 })
  })
})
