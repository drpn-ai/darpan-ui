import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keepDeviceToken, readDeviceToken, withDeviceToken } from '../deviceToken'
import { installLocalStorageStub } from '../../test/localStorage'

// DAR-BE-459: this browser's device token. Per browser (localStorage), shared by every account on it, kept across tab
// close and restarts. Only the backend's shape is kept; anything else, or storage that throws, is no token.

const KEY = 'darpan.deviceToken'
const TOKEN = 'A'.repeat(20) + 'b-_9'.repeat(5) + 'xyz'

describe('device token', () => {
  beforeEach(() => {
    installLocalStorageStub()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps a 43-character base64url token in localStorage, and the next one replaces it', () => {
    expect(TOKEN).toHaveLength(43)
    expect(readDeviceToken()).toBeNull()

    keepDeviceToken(TOKEN)
    expect(readDeviceToken()).toBe(TOKEN)
    expect(window.localStorage.getItem(KEY)).toBe(TOKEN)
    expect(window.sessionStorage.getItem(KEY)).toBeNull()

    const next = 'Z'.repeat(43)
    keepDeviceToken(next)
    expect(readDeviceToken()).toBe(next)
  })

  it.each([
    [undefined],
    [null],
    [''],
    [42],
    [{ token: 'x' }],
    ['A'.repeat(42)],
    ['A'.repeat(44)],
    ['A'.repeat(42) + '='],
    ['A'.repeat(42) + '+'],
    [' ' + 'A'.repeat(42)],
  ])('a value that is not a device token (%j) is not kept and leaves the kept one', (value) => {
    keepDeviceToken(TOKEN)
    keepDeviceToken(value)
    expect(readDeviceToken()).toBe(TOKEN)
  })

  it('a stored value that is not a device token reads as none', () => {
    window.localStorage.setItem(KEY, 'not-a-token')
    expect(readDeviceToken()).toBeNull()
  })

  it('storage that throws reads as none, and keeping does not throw', () => {
    keepDeviceToken(TOKEN)
    vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => { throw new Error('blocked') })

    expect(readDeviceToken()).toBeNull()
    expect(() => keepDeviceToken('Z'.repeat(43))).not.toThrow()
  })

  it('no localStorage at all reads as none', () => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get: () => { throw new Error('denied') } })
    expect(readDeviceToken()).toBeNull()
    expect(() => keepDeviceToken(TOKEN)).not.toThrow()
  })

  it('adds the kept token to a payload, and leaves the payload as it is without one', () => {
    const payload = { challengeToken: 'c', code: '123456' }
    expect(withDeviceToken(payload)).toEqual(payload)
    expect(withDeviceToken(payload)).not.toHaveProperty('deviceToken')

    keepDeviceToken(TOKEN)
    expect(withDeviceToken(payload)).toEqual({ ...payload, deviceToken: TOKEN })
    expect(payload).not.toHaveProperty('deviceToken')
  })
})
