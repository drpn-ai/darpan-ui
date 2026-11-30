// DAR-BE-209, DAR-OPS-029 U09. The User Settings page's CLI section: the signed-in CLI sessions with Revoke, and the
// CLI state in the active tenant (with the request when it is not on). A failed or refused list says so and never
// reads as "No CLI signed in"; the access card is simply not shown when it cannot be read.
import { ref } from 'vue'
import { ApiCallError } from '../lib/api/client'
import { authFacade } from '../lib/api/facade'
import { cachedRead } from '../lib/api/readCache'
import type { CliSession, MyCliAccess } from '../lib/api/types'

const LOAD_ERROR = 'Could not load CLI sessions.'
const REVOKE_ERROR = 'Could not revoke that CLI session.'

class CliSessionsRefused extends Error {}

// DAR-UI-170: the last copy at once, then the fresh answer. In memory only (never persisted): the cache is per tab and
// cleared on every write (a revoke included), sign-in, sign-out and tenant switch, so a key names the call alone.
const myCliAccessQuery = {
  key: 'auth.getMyCliAccess',
  fetch: (signal?: AbortSignal) => authFacade.getMyCliAccess(signal),
}
const cliSessionsQuery = {
  key: 'auth.listCliSessions',
  // A refused list is thrown, never kept: the next visit must not draw the refusal first.
  fetch: async (signal?: AbortSignal) => {
    const response = await authFacade.listCliSessions(signal)
    if (!response.ok) throw new CliSessionsRefused(response.errors?.[0] ?? LOAD_ERROR)
    return response
  },
}

export function useCliSessions(signal: AbortSignal) {
  const cliSessions = ref<CliSession[]>([])
  const cliSessionsError = ref<string | null>(null)
  const cliSessionsLoadFailed = ref(false)
  const revokingCliSessionId = ref<string | null>(null)
  const myCliAccess = ref<MyCliAccess | null>(null)

  async function loadMyCliAccess(): Promise<void> {
    try {
      await cachedRead(myCliAccessQuery.key, () => myCliAccessQuery.fetch(signal), (response) => {
        if (!signal.aborted) myCliAccess.value = response.access ?? null
      })
    } catch {
      if (!signal.aborted) myCliAccess.value = null
    }
  }

  async function loadCliSessions(): Promise<void> {
    try {
      await cachedRead(cliSessionsQuery.key, () => cliSessionsQuery.fetch(signal), (response) => {
        if (!signal.aborted) cliSessions.value = response.cliSessions ?? []
      })
    } catch (error) {
      if (signal.aborted) return
      cliSessionsLoadFailed.value = true
      cliSessionsError.value = error instanceof CliSessionsRefused ? error.message : LOAD_ERROR
    }
  }

  async function revokeCliSession(cliSessionId: string): Promise<void> {
    if (revokingCliSessionId.value) return
    revokingCliSessionId.value = cliSessionId
    cliSessionsError.value = null
    try {
      const response = await authFacade.revokeCliSession({ cliSessionId }, signal)
      if (signal.aborted) return
      if (!response.ok || (response.errors?.length ?? 0) > 0) {
        cliSessionsError.value = response.errors?.[0] ?? REVOKE_ERROR
        return
      }
      cliSessions.value = cliSessions.value.filter((session) => session.cliSessionId !== cliSessionId)
    } catch (error) {
      if (signal.aborted) return
      cliSessionsError.value = error instanceof ApiCallError ? error.message : REVOKE_ERROR
    } finally {
      revokingCliSessionId.value = null
    }
  }

  return {
    cliSessions, cliSessionsError, cliSessionsLoadFailed, revokingCliSessionId, myCliAccess,
    loadCliSessions, loadMyCliAccess, revokeCliSession,
  }
}
