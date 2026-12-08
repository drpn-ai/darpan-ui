import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../client')>()
  return { ...actual, callService: vi.fn() }
})

import { callService } from '../client'
import { preferenceFacade } from '../facade'

const call = vi.mocked(callService)

// DAR-UI-182: the signed-in person's own darpan.seen.* flags.
describe('preference facade', () => {
  beforeEach(() => call.mockReset())

  it('reads one flag by name, and answers null when it is not set', async () => {
    call.mockResolvedValueOnce({ ok: true, preferenceValue: '2027-01-01T09:00:00.000Z' }).mockResolvedValueOnce({ ok: true })
    expect(await preferenceFacade.getMyPreference('darpan.seen.newYear2027')).toBe('2027-01-01T09:00:00.000Z')
    expect(await preferenceFacade.getMyPreference('darpan.seen.newYear2027')).toBeNull()
    expect(call.mock.calls[0]?.slice(0, 2)).toEqual(['facade.UserPreferenceFacadeServices.get#MyPreference', { preferenceKey: 'darpan.seen.newYear2027' }])
  })

  it('stores one flag by name', async () => {
    call.mockResolvedValueOnce({ ok: true })
    await preferenceFacade.storeMyPreference('darpan.seen.newYear2027', '2027-01-01T09:00:00.000Z')
    expect(call.mock.calls[0]?.slice(0, 2)).toEqual([
      'facade.UserPreferenceFacadeServices.store#MyPreference',
      { preferenceKey: 'darpan.seen.newYear2027', preferenceValue: '2027-01-01T09:00:00.000Z' },
    ])
  })

  it('stores without dropping the read cache: no page reads a seen flag', async () => {
    call.mockResolvedValueOnce({ ok: true })
    await preferenceFacade.storeMyPreference('darpan.seen.newYear2027', 'x')
    expect(call.mock.calls[0]?.[3]).toEqual({ keepsReadCache: true })
  })
})
