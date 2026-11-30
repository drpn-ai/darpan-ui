import { describe, expect, it, vi } from 'vitest'

const listCliSessions = vi.hoisted(() => vi.fn())
const getMyCliAccess = vi.hoisted(() => vi.fn())
const revokeCliSession = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api/facade', () => ({
  authFacade: { listCliSessions, getMyCliAccess, revokeCliSession },
}))

import { useCliSessions } from '../useCliSessions'

const session = (cliSessionId: string) => ({ cliSessionId, hostLabel: cliSessionId, createdDate: '2026-11-01T10:00:00Z' })

// DAR-UI-170: the CLI section draws its last copy at once, then the fresh answer.
describe('useCliSessions reads through the cache', () => {
  it('a revisit draws the last sessions and access at once, then the fresh answer', async () => {
    listCliSessions.mockResolvedValueOnce({ ok: true, cliSessions: [session('C1')] })
    getMyCliAccess.mockResolvedValueOnce({ ok: true, access: { state: 'GRANTED' } })
    const first = useCliSessions(new AbortController().signal)
    await Promise.all([first.loadCliSessions(), first.loadMyCliAccess()])

    let answerSessions!: (value: unknown) => void
    let answerAccess!: (value: unknown) => void
    listCliSessions.mockImplementationOnce(() => new Promise((resolve) => { answerSessions = resolve }))
    getMyCliAccess.mockImplementationOnce(() => new Promise((resolve) => { answerAccess = resolve }))
    const again = useCliSessions(new AbortController().signal)
    const loading = Promise.all([again.loadCliSessions(), again.loadMyCliAccess()])
    expect(again.cliSessions.value.map((row) => row.cliSessionId)).toEqual(['C1'])
    expect(again.myCliAccess.value?.state).toBe('GRANTED')

    answerSessions({ ok: true, cliSessions: [session('C1'), session('C2')] })
    answerAccess({ ok: true, access: { state: 'NOT_GRANTED' } })
    await loading
    expect(again.cliSessions.value.map((row) => row.cliSessionId)).toEqual(['C1', 'C2'])
    expect(again.myCliAccess.value?.state).toBe('NOT_GRANTED')
  })

  it('a refused list says why and is never kept for the next visit', async () => {
    listCliSessions.mockResolvedValueOnce({ ok: false, errors: ['Boom.'] })
    const first = useCliSessions(new AbortController().signal)
    await first.loadCliSessions()
    expect(first.cliSessionsLoadFailed.value).toBe(true)
    expect(first.cliSessionsError.value).toBe('Boom.')

    let answer!: (value: unknown) => void
    listCliSessions.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
    const again = useCliSessions(new AbortController().signal)
    const loading = again.loadCliSessions()
    expect(again.cliSessionsLoadFailed.value).toBe(false)
    answer({ ok: true, cliSessions: [session('C1')] })
    await loading
    expect(again.cliSessionsError.value).toBeNull()
    expect(again.cliSessions.value).toHaveLength(1)
  })

  it('a network failure still reads as the load error', async () => {
    listCliSessions.mockRejectedValueOnce(new Error('network'))
    const sessions = useCliSessions(new AbortController().signal)
    await sessions.loadCliSessions()
    expect(sessions.cliSessionsError.value).toBe('Could not load CLI sessions.')
  })
})
