import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installLocalStorageStub } from '../../../test/localStorage'

describe('callService', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    window.history.replaceState({}, '', '/login')
    installLocalStorageStub()
  })

  it('sends the configured auth header and omits credentialed fetches', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: {
            ok: true,
            messages: [],
            errors: [],
            authenticated: true,
            sessionInfo: {
              userId: 'john.doe',
              username: 'john.doe',
            },
          },
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      ),
    )

    vi.stubGlobal('fetch', fetchMock)

    const { callService, setAuthTokenContract } = await import('../client')
    setAuthTokenContract({
      authToken: 'token-123',
      authTokenHeaderName: 'login_key',
      authTokenType: 'LOGIN_KEY',
      authTokenExpiresInSeconds: 3600,
    })

    const result = await callService<{
      authenticated: boolean
      sessionInfo?: { userId: string }
    }>('facade.AuthFacadeServices.get#SessionInfo')

    expect(result.authenticated).toBe(true)
    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit & { headers: Record<string, string> }
    expect(requestInit.credentials).toBe('omit')
    expect(requestInit.headers.login_key).toBe('token-123')
  })

  // DAR-BE-264: a refused two-factor code is a completed call whose challengeEnded decides the next screen.
  it('returns an ok:false reply instead of throwing when the call opts in, and throws without the opt-in', async () => {
    const refusal = { ok: false, messages: [], errors: ["That code didn't work."], authenticated: false, challengeEnded: true }
    const reply = () => new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: refusal }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => reply()))

    const { callService, ApiCallError } = await import('../client')
    const method = 'facade.AuthFacadeServices.verify#SignInCode'

    await expect(callService(method, { challengeToken: 't', code: '000000' }, undefined, { refusalIsResult: true }))
      .resolves.toEqual(refusal)
    await expect(callService(method, { challengeToken: 't', code: '000000' })).rejects.toBeInstanceOf(ApiCallError)
  })

  it('drops expired auth tokens before sending a request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: {
            ok: true,
            messages: [],
            errors: [],
            authenticated: false,
          },
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      ),
    )

    vi.stubGlobal('fetch', fetchMock)

    window.sessionStorage.setItem(
      'darpan.authToken',
      JSON.stringify({
        value: 'expired-token',
        headerName: 'login_key',
        tokenType: 'LOGIN_KEY',
        expiresAt: Date.now() - 1000,
      }),
    )

    vi.resetModules()
    const { callService: callWithExpiredToken, getAuthToken } = await import('../client')
    await callWithExpiredToken('facade.AuthFacadeServices.get#SessionInfo')

    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit & { headers: Record<string, string> }
    expect(requestInit.headers.login_key).toBeUndefined()
    expect(getAuthToken()).toBeNull()
    expect(window.sessionStorage.getItem('darpan.authToken')).toBeNull()
  })

  it('clears the stored auth token when the backend rejects it', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: {
            ok: false,
            messages: [],
            errors: ['Login key expired'],
            authenticated: false,
          },
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      ),
    )

    vi.stubGlobal('fetch', fetchMock)

    const { callService, getAuthToken, setAuthTokenContract } = await import('../client')
    setAuthTokenContract({ authToken: 'expired-token' })

    await expect(callService('facade.AuthFacadeServices.get#SessionInfo')).rejects.toMatchObject({
      name: 'ApiCallError',
      message: 'Login key expired',
      status: 401,
    })
    expect(getAuthToken()).toBeNull()
    expect(window.sessionStorage.getItem('darpan.authToken')).toBeNull()
  })

  // DAR-BE-264/270: confirming a first factor swaps this tab's key and ends the old one at once. A call already in
  // flight on the old key (the run-results poll, the route guard's session check) comes back signed out; clearing the
  // stored key then would sign the tab out with the new key in hand.
  it('a call refused on a key swapped while it was out goes again on the new key and leaves it stored', async () => {
    const signedOut = { jsonrpc: '2.0', id: 1, result: { ok: false, messages: [], errors: ['Login key not valid'] } }
    const answered = { jsonrpc: '2.0', id: 1, result: { ok: true, messages: [], errors: [], authenticated: true } }
    const { callService, getAuthToken, setAuthTokenContract } = await import('../client')
    let replyToOldKey: (response: Response) => void = () => {}
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { replyToOldKey = resolve }))
      .mockResolvedValueOnce(new Response(JSON.stringify(answered), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    setAuthTokenContract({ authToken: 'old-key', authTokenHeaderName: 'login_key' })

    const call = callService('facade.AuthFacadeServices.get#SessionInfo')
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    setAuthTokenContract({ authToken: 'new-key', authTokenHeaderName: 'login_key' })
    replyToOldKey(new Response(JSON.stringify(signedOut), { status: 200 }))

    await expect(call).resolves.toMatchObject({ authenticated: true })
    const headers = fetchMock.mock.calls.map((args) => (args[1] as { headers: Record<string, string> }).headers.login_key)
    expect(headers).toEqual(['old-key', 'new-key'])
    expect(getAuthToken()).toBe('new-key')
  })

  it('persists the bearer token to sessionStorage and never localStorage (audit #10)', async () => {
    const { setAuthTokenContract, getAuthToken } = await import('../client')
    setAuthTokenContract({ authToken: 'token-xyz' })

    expect(getAuthToken()).toBe('token-xyz')
    // Survives a same-tab refresh (sessionStorage) but is never written to disk (localStorage).
    expect(JSON.parse(window.sessionStorage.getItem('darpan.authToken') ?? 'null')).toMatchObject({
      value: 'token-xyz',
    })
    expect(window.localStorage.getItem('darpan.authToken')).toBeNull()
  })

  it('purges a legacy localStorage bearer token on load (audit #10)', async () => {
    window.localStorage.setItem(
      'darpan.authToken',
      JSON.stringify({ value: 'legacy-token', headerName: 'login_key', tokenType: 'LOGIN_KEY', expiresAt: null }),
    )

    vi.resetModules()
    const { getAuthToken } = await import('../client')

    // The persistent on-disk token from an older build is removed; it is not adopted as the session.
    expect(window.localStorage.getItem('darpan.authToken')).toBeNull()
    expect(getAuthToken()).toBeNull()
  })

  it('returns a friendly unreachable message for a configured rpc endpoint', async () => {
    vi.stubEnv('VITE_DARPAN_API_BASE_URL', 'https://customer.example.com')
    vi.stubEnv('VITE_DARPAN_RPC_URL', 'https://customer.example.com/rpc/json')

    const fetchMock = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'))
    vi.stubGlobal('fetch', fetchMock)

    const { callService } = await import('../client')

    await expect(callService('facade.AuthFacadeServices.get#SessionInfo')).rejects.toMatchObject({
      name: 'ApiCallError',
      message: 'Darpan stepped out for chai. Try again in a moment.',
      status: 503,
    })
    expect(fetchMock).toHaveBeenCalled()
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://customer.example.com/rpc/json')
  })

  it('prefers the same-origin Vite proxy for configured loopback rpc targets in local dev', async () => {
    vi.stubEnv('VITE_DARPAN_API_BASE_URL', 'http://localhost:8080')
    vi.stubEnv('VITE_DARPAN_RPC_URL', 'http://localhost:8080/rpc/json')
    window.history.replaceState({}, '', '/login')

    const fetchMock = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'))
    vi.stubGlobal('fetch', fetchMock)

    const { callService } = await import('../client')

    let error: unknown
    try {
      await callService('facade.AuthFacadeServices.get#SessionInfo')
    } catch (caughtError) {
      error = caughtError
    }

    expect(error).toMatchObject({
      name: 'ApiCallError',
      message: 'Darpan stepped out for chai. Try again in a moment.',
    })
    const expectedProxyUrl = `${window.location.origin}/rpc/json`
    expect(fetchMock.mock.calls[0]?.[0]).toBe(expectedProxyUrl)
    expect(fetchMock.mock.calls[1]?.[0]).toBe('http://localhost:8080/rpc/json')
  })

  it('does not probe unrelated remote rpc urls when VITE_DARPAN_RPC_URL is explicitly configured', async () => {
    vi.stubEnv('VITE_DARPAN_API_BASE_URL', 'https://customer.example.com')
    vi.stubEnv('VITE_DARPAN_RPC_URL', 'https://customer.example.com/rpc/json')

    const fetchMock = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'))
    vi.stubGlobal('fetch', fetchMock)

    const { callService } = await import('../client')

    let error: unknown
    try {
      await callService('facade.AuthFacadeServices.get#SessionInfo')
    } catch (caughtError) {
      error = caughtError
    }

    expect(error).toMatchObject({
      name: 'ApiCallError',
      message: 'Darpan stepped out for chai. Try again in a moment.',
    })
    expect((error as { message: string }).message).not.toContain('facade.AuthFacadeServices')
    expect((error as { details?: unknown }).details).toMatchObject({
      method: 'facade.AuthFacadeServices.get#SessionInfo',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://customer.example.com/rpc/json')
  })

  it('does not retry an aborted read — dispatches fn exactly once and propagates AbortError', async () => {
    vi.stubEnv('VITE_DARPAN_API_BASE_URL', 'https://customer.example.com')
    vi.stubEnv('VITE_DARPAN_RPC_URL', 'https://customer.example.com/rpc/json')

    const abortError = new DOMException('The operation was aborted.', 'AbortError')
    const fetchMock = vi.fn().mockRejectedValue(abortError)
    vi.stubGlobal('fetch', fetchMock)

    const { callService } = await import('../client')

    await expect(callService('facade.AuthFacadeServices.get#SessionInfo')).rejects.toThrow('The operation was aborted.')
    // fetch is called exactly once — no retry
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  describe('cookie-auth mode (VITE_DARPAN_COOKIE_AUTH=true)', () => {
    it('sends credentials:include and X-CSRF-Token header, omits login_key bearer', async () => {
      vi.stubEnv('VITE_DARPAN_COOKIE_AUTH', 'true')

      // First fetch: bootstrap GET for CSRF token
      // Second fetch: the RPC POST
      const fetchMock = vi.fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ moquiSessionToken: 'csrf-from-bootstrap', authenticated: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ jsonrpc: '2.0', id: 1, result: { ok: true, messages: [], errors: [], authenticated: true } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )

      vi.stubGlobal('fetch', fetchMock)

      const { callService, setAuthTokenContract } = await import('../client')
      // Simulate login response attempting to store a bearer — should be suppressed in cookie mode.
      setAuthTokenContract({
        authToken: 'should-not-be-sent',
        authTokenHeaderName: 'login_key',
        authTokenType: 'LOGIN_KEY',
        authTokenExpiresInSeconds: 3600,
      })

      await callService<{ authenticated: boolean }>('facade.AuthFacadeServices.get#SessionInfo')

      // First call must be the CSRF bootstrap GET.
      expect(fetchMock.mock.calls[0]?.[0]).toContain('/apps/darpan/csrfToken')
      expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe('GET')
      expect((fetchMock.mock.calls[0]?.[1] as RequestInit).credentials).toBe('include')

      // Second call is the actual RPC POST.
      const postInit = fetchMock.mock.calls[1]?.[1] as RequestInit & { headers: Record<string, string> }
      expect(postInit.credentials).toBe('include')
      expect(postInit.headers['X-CSRF-Token']).toBe('csrf-from-bootstrap')
      expect(postInit.headers['login_key']).toBeUndefined()
    })

    it('does not persist bearer to sessionStorage or memory when COOKIE_AUTH is on', async () => {
      vi.stubEnv('VITE_DARPAN_COOKIE_AUTH', 'true')

      const { setAuthTokenContract, getAuthToken } = await import('../client')
      setAuthTokenContract({ authToken: 'also-should-not-store', authTokenHeaderName: 'login_key' })

      expect(window.sessionStorage.getItem('darpan.authToken')).toBeNull()
      expect(getAuthToken()).toBeNull()
    })

    it('captures X-CSRF-Token from response header and keeps it fresh', async () => {
      vi.stubEnv('VITE_DARPAN_COOKIE_AUTH', 'true')
      // Seed a CSRF token so bootstrap is skipped.
      window.sessionStorage.setItem('darpan.csrfToken', 'initial-csrf')

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ jsonrpc: '2.0', id: 1, result: { ok: true, messages: [], errors: [] } }),
          { status: 200, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': 'refreshed-csrf' } },
        ),
      )
      vi.stubGlobal('fetch', fetchMock)

      const { callService } = await import('../client')
      await callService('some.Service.method')

      expect(window.sessionStorage.getItem('darpan.csrfToken')).toBe('refreshed-csrf')
    })

    it('falls back to moquiSessionToken header when X-CSRF-Token is absent', async () => {
      vi.stubEnv('VITE_DARPAN_COOKIE_AUTH', 'true')
      window.sessionStorage.setItem('darpan.csrfToken', 'initial-csrf')

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ jsonrpc: '2.0', id: 1, result: { ok: true, messages: [], errors: [] } }),
          { status: 200, headers: { 'Content-Type': 'application/json', moquiSessionToken: 'session-token-header' } },
        ),
      )
      vi.stubGlobal('fetch', fetchMock)

      const { callService } = await import('../client')
      await callService('some.Service.method')

      expect(window.sessionStorage.getItem('darpan.csrfToken')).toBe('session-token-header')
    })

    it('GETs csrfToken endpoint from JSON body when no header is present', async () => {
      vi.stubEnv('VITE_DARPAN_COOKIE_AUTH', 'true')
      // No pre-seeded token — bootstrap must fire.

      const fetchMock = vi.fn()
        .mockResolvedValueOnce(
          // Bootstrap: token only in body, not in headers.
          new Response(JSON.stringify({ moquiSessionToken: 'body-bootstrap-token' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ jsonrpc: '2.0', id: 1, result: { ok: true, messages: [], errors: [] } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )

      vi.stubGlobal('fetch', fetchMock)

      const { callService } = await import('../client')
      await callService('some.Service.method')

      // The POST should carry the bootstrapped token.
      const postInit = fetchMock.mock.calls[1]?.[1] as RequestInit & { headers: Record<string, string> }
      expect(postInit.headers['X-CSRF-Token']).toBe('body-bootstrap-token')
      expect(window.sessionStorage.getItem('darpan.csrfToken')).toBe('body-bootstrap-token')
    })

    it('skips bootstrap when CSRF token is already in sessionStorage', async () => {
      vi.stubEnv('VITE_DARPAN_COOKIE_AUTH', 'true')
      window.sessionStorage.setItem('darpan.csrfToken', 'pre-seeded-token')

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ jsonrpc: '2.0', id: 1, result: { ok: true, messages: [], errors: [] } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      vi.stubGlobal('fetch', fetchMock)

      const { callService } = await import('../client')
      await callService('some.Service.method')

      // Only one fetch — no bootstrap GET.
      expect(fetchMock).toHaveBeenCalledTimes(1)
      const postInit = fetchMock.mock.calls[0]?.[1] as RequestInit & { headers: Record<string, string> }
      expect(postInit.headers['X-CSRF-Token']).toBe('pre-seeded-token')
    })
  })

  describe('bearer-token mode (VITE_DARPAN_COOKIE_AUTH=false or unset)', () => {
    it('sends credentials:omit and login_key header, stores bearer when COOKIE_AUTH is off', async () => {
      vi.stubEnv('VITE_DARPAN_COOKIE_AUTH', 'false')

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ jsonrpc: '2.0', id: 1, result: { ok: true, messages: [], errors: [], authenticated: true } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      vi.stubGlobal('fetch', fetchMock)

      const { callService, setAuthTokenContract } = await import('../client')
      setAuthTokenContract({
        authToken: 'token-123',
        authTokenHeaderName: 'login_key',
        authTokenType: 'LOGIN_KEY',
        authTokenExpiresInSeconds: 3600,
      })

      await callService<{ authenticated: boolean }>('facade.AuthFacadeServices.get#SessionInfo')

      const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit & { headers: Record<string, string> }
      expect(requestInit.credentials).toBe('omit')
      expect(requestInit.headers['login_key']).toBe('token-123')
      expect(requestInit.headers['X-CSRF-Token']).toBeUndefined()

      // Bearer must be persisted to sessionStorage in non-cookie mode.
      expect(window.sessionStorage.getItem('darpan.authToken')).not.toBeNull()
    })
  })

  it('does not invoke the auth-required handler for get#SessionInfo failures', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('<html><title>Login</title></html>', {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
        },
      }),
    )

    vi.stubGlobal('fetch', fetchMock)

    const { callService, setAuthRequiredHandler } = await import('../client')
    const authRequiredHandler = vi.fn()
    setAuthRequiredHandler(authRequiredHandler)

    let error: unknown
    try {
      await callService('facade.AuthFacadeServices.get#SessionInfo')
    } catch (caughtError) {
      error = caughtError
    }

    expect(error).toMatchObject({
      name: 'ApiCallError',
      message: 'Your session has ended. Sign in again to continue.',
    })
    expect((error as { details?: unknown }).details).toMatchObject({
      method: 'facade.AuthFacadeServices.get#SessionInfo',
    })
    expect(authRequiredHandler).not.toHaveBeenCalled()
    setAuthRequiredHandler(null)
  })
})

describe('callService auth recovery', () => {
  const METHOD = 'facade.ReconciliationFacadeServices.list#AutomationExecutions'

  // The exact prod payload: Moqui rejects the call in ServiceCallSyncImpl BEFORE the service
  // body runs, and reports it as HTTP 200 carrying a JSON-RPC error.
  function authRejection(): Response {
    return new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        error: { code: 500, message: `User must be logged in to call service ${METHOD}` },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  function executionsPayload(): Response {
    return new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: { ok: true, messages: [], errors: [], executions: [{ automationExecutionId: 'EX_1' }] },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  beforeEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    window.history.replaceState({}, '', '/reconciliation/automations/100051')
    installLocalStorageStub()
  })

  it('retries the call once when the handler reports the session recovered', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(authRejection())
      .mockResolvedValueOnce(executionsPayload())
    vi.stubGlobal('fetch', fetchMock)

    const { callService, setAuthRequiredHandler } = await import('../client')
    // get#SessionInfo restores the session from the persistent-login cookie, so the shell's
    // re-check answers "still authenticated" for a request the service call just rejected.
    const handler = vi.fn().mockResolvedValue(true)
    setAuthRequiredHandler(handler)

    const result = await callService<{ executions: Array<{ automationExecutionId: string }> }>(METHOD, {
      automationId: '100051',
    })

    expect(result.executions).toEqual([{ automationExecutionId: 'EX_1' }])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    setAuthRequiredHandler(null)
  })

  it('stops after one recovery retry and tells the handler recovery is exhausted', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(authRejection())
      .mockResolvedValueOnce(authRejection())
    vi.stubGlobal('fetch', fetchMock)

    const { callService, setAuthRequiredHandler } = await import('../client')
    const handler = vi.fn().mockResolvedValue(true)
    setAuthRequiredHandler(handler)

    await expect(callService(METHOD, { automationId: '100051' })).rejects.toMatchObject({
      name: 'AuthRequiredError',
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(handler).toHaveBeenCalledTimes(2)
    expect(handler.mock.calls[0]?.[0]).toMatchObject({ recoveryExhausted: false })
    expect(handler.mock.calls[1]?.[0]).toMatchObject({ recoveryExhausted: true })
    setAuthRequiredHandler(null)
  })

  // DAR-OPS-029 U13a: a non-JSON reply is read with the same phrase list as a JSON one, so a session-token refusal sent
  // as an error page is a signed-out session, not "answered in interpretive dance".
  it('reads a non-JSON session-token refusal as signed out, as it reads the same words in JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Session token does not match', { status: 403 })))
    const { callService, setAuthRequiredHandler } = await import('../client')
    setAuthRequiredHandler(vi.fn().mockResolvedValue(false))

    await expect(callService('facade.ReconciliationFacadeServices.save#Reconciliation', {})).rejects.toMatchObject({
      name: 'AuthRequiredError',
      message: 'Your session has ended. Sign in again to continue.',
    })
    setAuthRequiredHandler(null)
  })

  it('surfaces the friendly session message instead of the raw backend service name', async () => {
    const fetchMock = vi.fn().mockResolvedValue(authRejection())
    vi.stubGlobal('fetch', fetchMock)

    const { callService, setAuthRequiredHandler } = await import('../client')
    setAuthRequiredHandler(vi.fn().mockResolvedValue(false))

    let error: unknown
    try {
      await callService(METHOD, { automationId: '100051' })
    } catch (caught) {
      error = caught
    }

    expect((error as Error).message).toBe('Your session has ended. Sign in again to continue.')
    // The raw backend text stays available for diagnostics, just never as the rendered message.
    expect((error as { detail?: { message?: string } }).detail?.message).toContain(
      'User must be logged in to call service',
    )
    setAuthRequiredHandler(null)
  })
})

describe('callService read-cache invalidation (DAR-UI-051)', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    installLocalStorageStub()
  })

  function okResponse(): Response {
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { ok: true, messages: [], errors: [] } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  async function primedCache() {
    const { cachedRead } = await import('../readCache')
    await cachedRead('runs', () => Promise.resolve('cached'), () => {})
    return async () => {
      const apply = vi.fn()
      await cachedRead('runs', () => Promise.resolve('fresh'), apply)
      return apply.mock.calls.map(([value]) => value)
    }
  }

  it('drops every cached read when a write succeeds', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(okResponse())))
    const { callService } = await import('../client')
    const readAgain = await primedCache()
    await callService('facade.ReconciliationFacadeServices.save#Reconciliation', {})
    expect(await readAgain()).toEqual(['fresh'])
  })

  it('drops every cached read when a write fails, since it may have half-applied', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(new Response('not json', { status: 500 }))))
    const { callService } = await import('../client')
    const readAgain = await primedCache()
    await expect(callService('facade.ReconciliationFacadeServices.delete#Question', {})).rejects.toThrow()
    expect(await readAgain()).toEqual(['fresh'])
  })

  it('leaves cached reads alone for a read', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(okResponse())))
    const { callService } = await import('../client')
    const readAgain = await primedCache()
    await callService('facade.ReconciliationFacadeServices.list#SavedRuns', {})
    expect(await readAgain()).toEqual(['cached', 'fresh'])
  })

  // DAR-UI-182 review: storing a person's own seen flag changes nothing any page reads, so it keeps the cache
  it('leaves cached reads alone for a write that says no cached read sees it', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(okResponse())))
    const { callService } = await import('../client')
    const readAgain = await primedCache()
    await callService('facade.UserPreferenceFacadeServices.store#MyPreference', {}, undefined, { keepsReadCache: true })
    expect(await readAgain()).toEqual(['cached', 'fresh'])
  })
})

// DAR-OPS-029 U13a: a refusal's reply is read through client.ts, which built it, not by casting `details` in each page.
describe('refusedResult and serviceErrors', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    installLocalStorageStub()
  })

  function reply(body: object): Response {
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, ...body }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  async function caughtFrom(body: object): Promise<unknown> {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => reply(body)))
    const { callService } = await import('../client')
    return callService('facade.NetSuiteQueryFacadeServices.save#NsSuiteQlSourceQuery', {}).catch((error: unknown) => error)
  }

  it('lists every sentence a refusal gave, where the thrown message names only the first', async () => {
    const caught = await caughtFrom({ result: { ok: false, messages: [], errors: ['Name is required.', '', 'Pick a day.'] } })
    const { serviceErrors } = await import('../client')
    expect((caught as Error).message).toBe('Name is required.')
    expect(serviceErrors(caught, 'Not saved.')).toEqual(['Name is required.', 'Pick a day.'])
  })

  it('hands back the refused reply, so a caller can read the fields that came with the refusal', async () => {
    const caught = await caughtFrom({ result: { ok: false, messages: [], errors: ['Too many rows.'], preview: { rows: 3 } } })
    const { refusedResult } = await import('../client')
    expect(refusedResult<{ preview: { rows: number } }>(caught)?.preview).toEqual({ rows: 3 })
  })

  it('falls back to the thrown message when the refusal listed nothing', async () => {
    const caught = await caughtFrom({ result: { ok: false, messages: [], errors: [] } })
    const { serviceErrors } = await import('../client')
    expect(serviceErrors(caught, 'Not saved.')).toEqual([(caught as Error).message])
  })

  it('a JSON-RPC error carries no refused reply; its message is the one sentence', async () => {
    const caught = await caughtFrom({ error: { code: 400, message: 'Missing parameter query.' } })
    const { refusedResult, serviceErrors } = await import('../client')
    expect(refusedResult(caught)).toBeUndefined()
    expect(serviceErrors(caught, 'Not saved.')).toEqual(['Missing parameter query.'])
  })

  it('anything not from the client shows the caller\'s line, never a raw script error', async () => {
    const { refusedResult, serviceErrors } = await import('../client')
    const bug = new TypeError("Cannot read properties of undefined (reading 'rows')")
    expect(refusedResult(bug)).toBeUndefined()
    expect(serviceErrors(bug, 'Not saved.')).toEqual(['Not saved.'])
    expect(serviceErrors(undefined, 'Not saved.')).toEqual(['Not saved.'])
  })
})

// S99-105: one place turns a caught error or a returned refusal into what a page shows; a script error never reaches
// the person as its raw text.
describe('errorMessage and refusalText', () => {
  beforeEach(() => {
    vi.resetModules()
    installLocalStorageStub()
  })

  it('errorMessage gives a thrown refusal its every sentence, and anything else the caller\'s line', async () => {
    const { ApiCallError, errorMessage } = await import('../client')
    const refused = new ApiCallError('Name is required.', 200, { result: { ok: false, errors: ['Name is required.', 'Pick a day.'] } })
    expect(errorMessage(refused, 'Not saved.')).toBe('Name is required. Pick a day.')
    expect(errorMessage(new ApiCallError('Missing parameter query.'), 'Not saved.')).toBe('Missing parameter query.')
    expect(errorMessage(new TypeError("Cannot read properties of undefined (reading 'then')"), 'Not saved.')).toBe('Not saved.')
    expect(errorMessage('boom', 'Not saved.')).toBe('Not saved.')
  })

  it('refusalText reads a returned refusal: nothing when it went through, its sentences, or the caller\'s line', async () => {
    const { refusalText } = await import('../client')
    expect(refusalText({ ok: true, errors: [] }, 'Not saved.')).toBe('')
    expect(refusalText({}, 'Not saved.')).toBe('')
    expect(refusalText({ ok: false, errors: ['Name is required.', 'Pick a day.'] }, 'Not saved.')).toBe('Name is required. Pick a day.')
    expect(refusalText({ ok: false, errors: [] }, 'Not saved.')).toBe('Not saved.')
  })
})

// DAR-UI-141. The saved active tenant is one per user, shared by every tab; each call names this tab's own tenant
// (X-Darpan-Tenant, which the backend honours without reading or moving that preference) so tabs stop steering
// each other.
describe('tab tenant header', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    installLocalStorageStub()
  })

  const okReply = () => new Response(
    JSON.stringify({ jsonrpc: '2.0', id: 1, result: { ok: true, messages: [], errors: [] } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
  const sentHeaders = (fetchMock: ReturnType<typeof vi.fn>, call: number) =>
    (fetchMock.mock.calls[call]?.[1] as { headers: Record<string, string> }).headers

  it('names no tenant until the tab has one, then names it on every call', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => okReply())
    vi.stubGlobal('fetch', fetchMock)
    const { callService, setTabTenant } = await import('../client')

    await callService('facade.AuthFacadeServices.get#SessionInfo')
    setTabTenant('MALBON')
    await callService('facade.AuthFacadeServices.get#SessionInfo')

    expect(sentHeaders(fetchMock, 0)['X-Darpan-Tenant']).toBeUndefined()
    expect(sentHeaders(fetchMock, 1)['X-Darpan-Tenant']).toBe('MALBON')
  })

  it('keeps the tab tenant through a reload of the tab, and only in this tab', async () => {
    const { setTabTenant } = await import('../client')
    setTabTenant('MALBON')
    expect(window.sessionStorage.getItem('darpan.tabTenant')).toBe('MALBON')
    expect(window.localStorage.getItem('darpan.tabTenant')).toBeNull()

    vi.resetModules()
    const reloaded = await import('../client')
    expect(reloaded.getTabTenant()).toBe('MALBON')
  })

  it('leaves the header off a call that opts out (the switch itself)', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => okReply())
    vi.stubGlobal('fetch', fetchMock)
    const { callService, setTabTenant } = await import('../client')
    setTabTenant('GORJANA')

    await callService('facade.AuthFacadeServices.save#ActiveTenant', { activeTenantUserGroupId: 'MALBON' }, undefined, {
      withoutTabTenant: true,
    })

    expect(sentHeaders(fetchMock, 0)['X-Darpan-Tenant']).toBeUndefined()
  })

  it('forgets the tab tenant when the tab signs out', async () => {
    const { clearAuthToken, getTabTenant, setTabTenant } = await import('../client')
    setTabTenant('GORJANA')
    clearAuthToken()
    expect(getTabTenant()).toBeNull()
    expect(window.sessionStorage.getItem('darpan.tabTenant')).toBeNull()
  })
})
