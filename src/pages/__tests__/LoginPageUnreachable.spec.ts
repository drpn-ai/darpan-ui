import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'

// Aditi 2026-12-10: with "Darpan stepped out for chai" on the card, nothing typed can be sent, so nothing can be typed:
// the sign-in steps lock until a quiet re-check finds Darpan answering again.

const UNREACHABLE = 'Darpan stepped out for chai. Try again in a moment.'
const NO_SESSION = 'No active authenticated session detected.'

const loginWithCredentials = vi.hoisted(() => vi.fn())
const ensureAuthenticated = vi.hoisted(() => vi.fn())
const getPasswordResetAvailable = vi.hoisted(() => vi.fn())
const authState = vi.hoisted(() => ({
  error: null as string | null,
  status: 'unauthenticated' as 'authenticated' | 'unauthenticated' | 'verification-failed',
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ replace: vi.fn().mockResolvedValue(undefined) }),
}))

vi.mock('../../stores/auth', async (importOriginal) => {
  const { reactive: makeReactive } = await vi.importActual<typeof import('vue')>('vue')
  const live = makeReactive(authState)
  return {
    PASSWORD_CHANGED_SIGN_IN_AGAIN: (await importOriginal<typeof import('../../stores/auth')>()).PASSWORD_CHANGED_SIGN_IN_AGAIN,
    buildAuthRedirect: (redirect: string) => ({ name: 'login', query: { redirect } }),
    useAuthStore: () => ({
      get error() { return live.error },
      get status() { return live.status },
      get authenticated() { return live.status === 'authenticated' },
      passwordChangeReason: null,
      recoveryEmailMissing: false,
      checked: false,
      sessionInfo: null,
      loginWithCredentials,
      ensureAuthenticated,
      getPasswordResetAvailable,
    }),
  }
})

import LoginPage from '../LoginPage.vue'
import { installLocalStorageStub } from '../../test/localStorage'

const live = reactive(authState)

function locked(wrapper: ReturnType<typeof mount>, selectors: string[]): boolean[] {
  return selectors.map((selector) => wrapper.get(selector).attributes('disabled') !== undefined)
}

describe('LoginPage while Darpan does not answer', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    installLocalStorageStub()
    live.error = null
    live.status = 'unauthenticated'
    loginWithCredentials.mockReset()
    ensureAuthenticated.mockReset()
    ensureAuthenticated.mockResolvedValue(false)
    getPasswordResetAvailable.mockReset()
    getPasswordResetAvailable.mockResolvedValue(true)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('locks Username? from the start, and opens it once a re-check finds Darpan back', async () => {
    live.error = UNREACHABLE
    const wrapper = mount(LoginPage, { attachTo: document.body })
    await flushPromises()
    expect(wrapper.text()).toContain(UNREACHABLE)
    expect(locked(wrapper, ['#login-username', '[data-testid="login-username-next"]'])).toEqual([true, true])

    // Still down: checked again, still locked, and checked again after that.
    await vi.advanceTimersByTimeAsync(5000)
    expect(ensureAuthenticated).toHaveBeenCalledTimes(1)
    expect(ensureAuthenticated).toHaveBeenLastCalledWith(true)
    expect(locked(wrapper, ['#login-username'])).toEqual([true])

    ensureAuthenticated.mockImplementation(async () => { live.error = NO_SESSION; return false })
    await vi.advanceTimersByTimeAsync(5000)
    expect(ensureAuthenticated).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain(UNREACHABLE)
    expect(locked(wrapper, ['#login-username', '[data-testid="login-username-next"]'])).toEqual([false, false])
    expect(document.activeElement?.id).toBe('login-username')

    // Back up: no more checks.
    await vi.advanceTimersByTimeAsync(15000)
    expect(ensureAuthenticated).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('locks the password step when the sign-in finds Darpan away, keeping Back, and opens it again', async () => {
    loginWithCredentials.mockImplementation(async () => { live.error = UNREACHABLE; return false })
    const wrapper = mount(LoginPage, { attachTo: document.body })
    await flushPromises()
    await wrapper.get('#login-username').setValue('aditi.patel')
    await wrapper.get('[data-testid="login-username-next"]').trigger('click')
    await flushPromises()
    await wrapper.get('#login-password').setValue('a-password')
    await wrapper.get('[data-testid="login-current-password-next"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain(UNREACHABLE)
    const fields = ['#login-password', '[data-testid="login-current-password-next"]', '[data-testid="login-forgot-password"]']
    expect(locked(wrapper, fields)).toEqual([true, true, true])
    // Enter on the form sends nothing while locked.
    await wrapper.get('form').trigger('submit')
    expect(loginWithCredentials).toHaveBeenCalledTimes(1)
    // Back changes nothing on the server: it stays.
    expect(wrapper.get('button.wizard-back').attributes('disabled')).toBeUndefined()

    ensureAuthenticated.mockImplementation(async () => { live.error = NO_SESSION; return false })
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.text()).not.toContain(UNREACHABLE)
    expect(locked(wrapper, fields)).toEqual([false, false, false])
    // What they typed is still there to send.
    expect((wrapper.get('#login-password').element as HTMLInputElement).value).toBe('a-password')
    wrapper.unmount()
  })

  it('stops checking once the card is gone', async () => {
    live.error = UNREACHABLE
    const wrapper = mount(LoginPage)
    await flushPromises()
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(20000)
    expect(ensureAuthenticated).not.toHaveBeenCalled()
  })
})
