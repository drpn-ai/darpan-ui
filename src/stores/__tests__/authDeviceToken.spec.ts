import { beforeEach, describe, expect, it, vi } from 'vitest'

// DAR-BE-459: the five sign-in calls send this browser's device token when one is kept, and a completed sign-in keeps
// the token its reply carries. A refusal or a two-factor challenge carries none and leaves the kept one. Facade mocked,
// real localStorage-backed helper.

const loginSession = vi.hoisted(() => vi.fn())
const verifySignInCode = vi.hoisted(() => vi.fn())
const confirmTwoFactorSetup = vi.hoisted(() => vi.fn())
const finishPasskeyFirstSignIn = vi.hoisted(() => vi.fn())
const finishPasskeyRegistration = vi.hoisted(() => vi.fn())
const logoutSession = vi.hoisted(() => vi.fn())

vi.mock('../../lib/api/facade', () => ({
  authFacade: {
    loginSession,
    verifySignInCode,
    confirmTwoFactorSetup,
    finishPasskeyFirstSignIn,
    finishPasskeyRegistration,
    logoutSession,
  },
  settingsFacade: {},
  clearApiResponseCache: vi.fn(),
}))
vi.mock('../referenceData', () => ({ useReferenceDataStore: () => ({ hydrate: vi.fn().mockResolvedValue(undefined) }) }))
vi.mock('../runResults', () => ({ useRunResultsStore: () => ({ hydrate: vi.fn().mockResolvedValue(undefined) }) }))

import { useAuthStore } from '../auth'
import { installLocalStorageStub } from '../../test/localStorage'
import { clearAuthToken, setAuthTokenContract } from '../../lib/api/client'
import { keepDeviceToken, readDeviceToken } from '../../lib/deviceToken'

const KEPT = 'k'.repeat(43)
const MINTED = 'm'.repeat(40) + '_-9'
const CHALLENGE = 'challenge-token-abc'

const signedIn = (authToken: string, extra: Record<string, unknown> = {}) => ({
  ok: true,
  messages: [],
  errors: [],
  authenticated: true,
  authToken,
  authTokenHeaderName: 'login_key',
  sessionInfo: { userId: 'U1', username: 'ada' },
  ...extra,
})
const refusal = (reason = "That code didn't work.") => ({ ok: false, messages: [], errors: [reason], authenticated: false, challengeEnded: false })
const challengeReply = (purpose: 'code' | 'setup') => ({
  ok: true,
  messages: [],
  errors: [],
  authenticated: false,
  ...(purpose === 'code' ? { twoFactorRequired: true } : { twoFactorSetupRequired: true }),
  challengeToken: CHALLENGE,
})

async function toChallenge(purpose: 'code' | 'setup') {
  loginSession.mockResolvedValueOnce(challengeReply(purpose))
  const store = useAuthStore()
  await store.loginWithCredentials('ada', 'right-password')
  return store
}

describe('auth store device token', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    installLocalStorageStub()
    clearAuthToken()
  })

  describe('login#Session', () => {
    it('sends the kept token and keeps the one a completed sign-in returns', async () => {
      keepDeviceToken(KEPT)
      loginSession.mockResolvedValue(signedIn('key', { deviceToken: MINTED }))

      expect(await useAuthStore().loginWithCredentials('ada', 'pw')).toBe(true)

      expect(loginSession).toHaveBeenCalledWith('ada', 'pw', KEPT)
      expect(readDeviceToken()).toBe(MINTED)
    })

    it('with no token kept, sends none and keeps the minted one', async () => {
      loginSession.mockResolvedValue(signedIn('key', { deviceToken: MINTED }))

      expect(await useAuthStore().loginWithCredentials('ada', 'pw')).toBe(true)

      expect(loginSession.mock.calls[0]?.[2] ?? null).toBeNull()
      expect(readDeviceToken()).toBe(MINTED)
    })

    it('a two-factor challenge or a refused password keeps the old token', async () => {
      keepDeviceToken(KEPT)
      await toChallenge('code')
      expect(readDeviceToken()).toBe(KEPT)

      loginSession.mockResolvedValueOnce({ ok: false, messages: [], errors: ['Wrong password'], authenticated: false, deviceToken: MINTED })
      expect(await useAuthStore().loginWithCredentials('ada', 'wrong')).toBe(false)
      expect(readDeviceToken()).toBe(KEPT)
    })

    it('a completed sign-in without a token, or with a malformed one, keeps the old token', async () => {
      keepDeviceToken(KEPT)
      loginSession.mockResolvedValueOnce(signedIn('key'))
      expect(await useAuthStore().loginWithCredentials('ada', 'pw')).toBe(true)
      expect(readDeviceToken()).toBe(KEPT)

      loginSession.mockResolvedValueOnce(signedIn('key', { deviceToken: 'short' }))
      expect(await useAuthStore().loginWithCredentials('ada', 'pw')).toBe(true)
      expect(readDeviceToken()).toBe(KEPT)
    })

    it('signing out leaves the token kept: it belongs to the browser, not the account', async () => {
      loginSession.mockResolvedValue(signedIn('key', { deviceToken: MINTED }))
      logoutSession.mockResolvedValue({ ok: true, messages: [], errors: [], authenticated: false })
      const store = useAuthStore()
      await store.loginWithCredentials('ada', 'pw')

      await store.logoutSession()

      expect(readDeviceToken()).toBe(MINTED)
    })
  })

  describe('verify#SignInCode', () => {
    it('sends the kept token with the code and keeps the reply\'s', async () => {
      keepDeviceToken(KEPT)
      const store = await toChallenge('code')
      verifySignInCode.mockResolvedValue(signedIn('key', { deviceToken: MINTED }))

      expect((await store.verifySignInCode({ code: '123456' })).outcome).toBe('signedIn')

      expect(verifySignInCode).toHaveBeenCalledWith({ challengeToken: CHALLENGE, code: '123456', deviceToken: KEPT })
      expect(readDeviceToken()).toBe(MINTED)
    })

    it('a refused code keeps the old token', async () => {
      keepDeviceToken(KEPT)
      const store = await toChallenge('code')
      verifySignInCode.mockResolvedValue(refusal())

      expect((await store.verifySignInCode({ code: '000000' })).outcome).toBe('refused')
      expect(readDeviceToken()).toBe(KEPT)
    })

    it('with no token kept, sends none and keeps the minted one', async () => {
      const store = await toChallenge('code')
      verifySignInCode.mockResolvedValue(signedIn('key', { deviceToken: MINTED }))

      await store.verifySignInCode({ code: '123456' })

      expect(verifySignInCode.mock.calls[0]?.[0]).not.toHaveProperty('deviceToken')
      expect(readDeviceToken()).toBe(MINTED)
    })
  })

  describe('confirm#TwoFactorSetup', () => {
    it('through a setup challenge, sends the kept token and keeps the reply\'s', async () => {
      keepDeviceToken(KEPT)
      const store = await toChallenge('setup')
      confirmTwoFactorSetup.mockResolvedValue(signedIn('key', { deviceToken: MINTED, recoveryCodes: ['a'] }))

      expect((await store.confirmTwoFactorSetup('123456')).outcome).toBe('confirmed')

      expect(confirmTwoFactorSetup).toHaveBeenCalledWith({ code: '123456', challengeToken: CHALLENGE, deviceToken: KEPT })
      expect(readDeviceToken()).toBe(MINTED)
    })

    it('signed in, sends the kept token too and keeps the reissued sign-in\'s', async () => {
      keepDeviceToken(KEPT)
      setAuthTokenContract({ authToken: 'old-key', authTokenHeaderName: 'login_key' })
      confirmTwoFactorSetup.mockResolvedValue(signedIn('new-key', { deviceToken: MINTED }))

      await useAuthStore().confirmTwoFactorSetup('123456')

      expect(confirmTwoFactorSetup).toHaveBeenCalledWith({ code: '123456', deviceToken: KEPT })
      expect(readDeviceToken()).toBe(MINTED)
    })

    it('a refused code keeps the old token', async () => {
      keepDeviceToken(KEPT)
      const store = await toChallenge('setup')
      confirmTwoFactorSetup.mockResolvedValue(refusal())

      await store.confirmTwoFactorSetup('000000')
      expect(readDeviceToken()).toBe(KEPT)
    })
  })

  describe('finish#PasskeyFirstSignIn', () => {
    it('sends the kept token with the assertion and keeps the reply\'s', async () => {
      keepDeviceToken(KEPT)
      finishPasskeyFirstSignIn.mockResolvedValue(signedIn('key', { deviceToken: MINTED }))

      expect(await useAuthStore().finishPasskeyFirstSignIn('first-token', '{"id":"cred"}')).toEqual({ outcome: 'signedIn' })

      expect(finishPasskeyFirstSignIn).toHaveBeenCalledWith({ challengeToken: 'first-token', passkeyAssertion: '{"id":"cred"}', deviceToken: KEPT })
      expect(readDeviceToken()).toBe(MINTED)
    })

    it('a refusal keeps the old token', async () => {
      keepDeviceToken(KEPT)
      finishPasskeyFirstSignIn.mockResolvedValue({ ...refusal("That passkey didn't work."), reason: 'PASSKEY' })

      expect((await useAuthStore().finishPasskeyFirstSignIn('first-token', '{}')).outcome).toBe('refused')
      expect(readDeviceToken()).toBe(KEPT)
    })

    it('with no token kept, sends none', async () => {
      finishPasskeyFirstSignIn.mockResolvedValue(signedIn('key', { deviceToken: MINTED }))

      await useAuthStore().finishPasskeyFirstSignIn('first-token', '{}')

      expect(finishPasskeyFirstSignIn).toHaveBeenCalledWith({ challengeToken: 'first-token', passkeyAssertion: '{}' })
      expect(finishPasskeyFirstSignIn.mock.calls[0]?.[0]).not.toHaveProperty('deviceToken')
      expect(readDeviceToken()).toBe(MINTED)
    })
  })

  describe('finish#PasskeyRegistration', () => {
    it('through a setup challenge, sends the kept token and keeps the reply\'s', async () => {
      keepDeviceToken(KEPT)
      const store = await toChallenge('setup')
      finishPasskeyRegistration.mockResolvedValue(signedIn('key', { passkeyId: 'P1', recoveryCodes: ['a'], deviceToken: MINTED }))

      expect((await store.finishPasskeyRegistration('{"id":"cred"}')).outcome).toBe('added')

      expect(finishPasskeyRegistration).toHaveBeenCalledWith({ credential: '{"id":"cred"}', challengeToken: CHALLENGE, deviceToken: KEPT })
      expect(readDeviceToken()).toBe(MINTED)
    })

    it('an added passkey that changes no session carries no token and keeps the old one', async () => {
      keepDeviceToken(KEPT)
      setAuthTokenContract({ authToken: 'old-key', authTokenHeaderName: 'login_key' })
      finishPasskeyRegistration.mockResolvedValue({ ok: true, messages: [], errors: [], passkeyId: 'P2', challengeEnded: false })

      expect((await useAuthStore().finishPasskeyRegistration('{"id":"two"}')).outcome).toBe('added')

      expect(finishPasskeyRegistration).toHaveBeenCalledWith({ credential: '{"id":"two"}', deviceToken: KEPT })
      expect(readDeviceToken()).toBe(KEPT)
    })

    it('a refusal keeps the old token', async () => {
      keepDeviceToken(KEPT)
      const store = await toChallenge('setup')
      finishPasskeyRegistration.mockResolvedValue(refusal("That passkey didn't work."))

      await store.finishPasskeyRegistration('{}')
      expect(readDeviceToken()).toBe(KEPT)
    })
  })
})
