import { beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach } from 'vitest'
import type { AuditAcknowledgement, AuditFindingDocument, AuditReport } from '../../../lib/api/auditTypes'
import { emptyFindingsMore, type AuditFilter } from '../../../lib/auditColumns'

// DAR-UI-144. The finding detail's acknowledgement: the icon on an open row, the note card on an acknowledged one, the
// reminder line once it is back in Open; and the list row's line under it.

const acknowledgeFinding = vi.hoisted(() => vi.fn())
const updateAcknowledgement = vi.hoisted(() => vi.fn())
const reopenAcknowledgement = vi.hoisted(() => vi.fn())

vi.mock('../../../lib/api/facade', () => ({
  auditFacade: { acknowledgeFinding, updateAcknowledgement, reopenAcknowledgement },
}))

import AuditColumns from '../AuditColumns.vue'

// Attached to the document so focus is real; each test's mount is removed after it.
enableAutoUnmount(afterEach)

const ACK: AuditAcknowledgement = {
  note: 'Refunded in Shopify\nNetSuite catches up on the 12th',
  by: { id: 'U1', label: 'Sam R.' },
  at: '2026-10-03T09:00:00-07:00',
  remindOn: '2026-10-08',
  reminded: false,
}

function report(acknowledgement: AuditAcknowledgement | null, state = 'open', remindDays?: number): AuditReport {
  const counts = { open: 1, newToday: 0, fixedToday: 0 }
  return {
    schema: 'darpan.audit.report/v1',
    about: '',
    report: {
      tenant: { id: 'GORJANA', name: 'Gorjana', timeZone: 'America/Los_Angeles' },
      audit: { id: 'month-close', name: 'Month close', period: 'month' },
      date: '2026-10-08',
      window: { from: '2026-10-01', thru: '2026-10-08' },
      running: false,
      period: '2026-10',
      generatedAt: '2026-10-08T06:12:40-07:00',
      ...(remindDays ? { acknowledgeRemindDays: remindDays } : {}),
    },
    health: { complete: true, summary: '', sources: {}, checks: { ran: 1, partial: 0, notRun: 0 }, notCovered: [] },
    summary: { ...counts, oldestOpen: null, byCategory: {} },
    categories: {
      orders: {
        label: 'Orders',
        counts,
        statements: {
          R2: {
            id: 'R2', text: 'Every invoice carries the Etail id.', weight: 'firm', status: 'ran', reason: null,
            checks: [], counts,
            findings: [
              { id: 'F-1', headline: 'Invoice INV1 has no Etail id', state, firstFound: '2026-10-02', ageDays: 6, records: {}, difference: null, next: '', acknowledgement },
            ],
            findingsOmitted: 0,
          },
        },
      },
    },
  } as unknown as AuditReport
}

function doc(acknowledgement: AuditAcknowledgement | null, state = 'open'): AuditFindingDocument {
  return {
    schema: 'darpan.audit.finding/v1',
    finding: {
      id: 'F-1', headline: 'Invoice INV1 has no Etail id', audit: { id: 'month-close', name: 'Month close' }, period: '2026-10',
      category: { id: 'orders', label: 'Orders' }, statement: { id: 'R2', text: 'Every invoice carries the Etail id.', weight: 'firm' },
      check: { id: 'c', label: 'c', matchedBy: null },
      status: { state, firstFound: '2026-10-02', lastSeen: '2026-10-08', lastChecked: null, ageDays: 6, timesSeen: 7, closedAt: null, closedBy: null },
      records: {},
      evidence: { rule: null, expected: null, actual: null, difference: null, checks: [] },
      diagnosis: { conclusion: null, explanation: null },
      fix: { owner: null, where: null, action: null, verify: { by: 'next check', nextCheck: null, passesWhen: null }, darpanChanges: '' },
      history: [],
      acknowledgement,
    },
    access: { mode: 'read-only', note: '' },
  } as unknown as AuditFindingDocument
}

function mountColumns(acknowledgement: AuditAcknowledgement | null, state = 'open', remindDays?: number, extra: Record<string, unknown> = {}) {
  return mount(AuditColumns, {
    attachTo: document.body,
    props: {
      report: report(acknowledgement, state, remindDays), category: 'orders', statement: 'R2', finding: 'F-1', source: '', filter: 'all',
      level: 4, findingDoc: doc(acknowledgement, state), findingLoading: false, findingError: '', more: emptyFindingsMore(),
      exporting: false, verifying: false, ...extra,
    },
  })
}

const ICON = '[aria-label="Acknowledge"]'
const PENCIL = '[aria-label="Edit acknowledgement"]'

beforeEach(() => {
  acknowledgeFinding.mockReset()
  updateAcknowledgement.mockReset()
  reopenAcknowledgement.mockReset()
})

describe('AuditColumns acknowledgement', () => {
  it('offers Acknowledge on an open finding with none, and nothing on a fixed one', async () => {
    const open = mountColumns(null)
    expect(open.find(ICON).exists()).toBe(true)
    expect(open.find('[data-testid="audit-ack-card"]').exists()).toBe(false)
    expect(open.find('[data-testid="audit-finding-ack"]').exists()).toBe(false)

    const fixed = mountColumns(null, 'fixed')
    expect(fixed.find(ICON).exists()).toBe(false)
    expect(fixed.find(PENCIL).exists()).toBe(false)
    expect(fixed.find('[data-testid="audit-ack-card"]').exists()).toBe(false)
  })

  // DAR-UI-155 (Aditi: "UI changes should always be immediate.. backend can do its thing").
  it('shows the acknowledgement the moment it is submitted, before the save answers, then says it is saved', async () => {
    let answer: (value: unknown) => void = () => {}
    acknowledgeFinding.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    const w = mountColumns(null, 'open', 7, { me: { id: 'U9', label: 'Aditi P.' } })
    expect(w.find('[data-testid="audit-ack-popover"]').exists()).toBe(false)
    await w.get(ICON).trigger('click')
    expect(w.get('[data-testid="audit-ack-remind-label"]').text()).toBe('Remind me in 7 days if still open')
    await w.get('[data-testid="audit-ack-note-input"]').setValue('Refunded')
    await w.get('[data-testid="audit-ack-popover"] form').trigger('submit')
    // The save has not answered: the popover is closed and the card, badge and pencil are already there.
    expect(acknowledgeFinding).toHaveBeenCalledWith('F-1', 'Refunded', true)
    expect(w.find('[data-testid="audit-ack-popover"]').exists()).toBe(false)
    expect(w.get('[data-testid="audit-ack-card"]').text()).toContain('Aditi P.')
    expect(w.get('[data-testid="audit-ack-note"]').text()).toBe('Refunded')
    expect(w.get('.audit-col--detail .status-badge').text()).toBe('Acknowledged')
    expect(w.find(ICON).exists()).toBe(false)
    const [shown] = w.emitted('acknowledging')!
    expect(shown![0]).toBe('F-1')
    expect(shown![1]).toMatchObject({ note: 'Refunded', by: { id: 'U9', label: 'Aditi P.' }, reminded: false })
    expect(shown![2]).toBeNull()
    expect(w.emitted('acknowledged')).toBeUndefined()

    answer({ ok: true, acknowledgement: ACK })
    await flushPromises()
    expect(w.emitted('acknowledged')).toEqual([['F-1', 1]])
    // The backend's own record replaces the one shown.
    expect(w.get('[data-testid="audit-ack-card"]').text()).toContain('Sam R.')
  })

  it('puts the row back and says why when the backend refuses an acknowledge', async () => {
    let answer: (value: unknown) => void = () => {}
    acknowledgeFinding.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    const w = mountColumns(null)
    await w.get(ICON).trigger('click')
    await w.get('[data-testid="audit-ack-popover"] form').trigger('submit')
    expect(w.find('[data-testid="audit-ack-card"]').exists()).toBe(true)
    answer({ ok: false, errors: ['Finding F-1 is fixed'] })
    await flushPromises()
    expect(w.find('[data-testid="audit-ack-card"]').exists()).toBe(false)
    expect(w.find(ICON).exists()).toBe(true)
    expect(w.get('[data-testid="audit-ack-error"]').text()).toBe('Finding F-1 is fixed')
    expect(w.emitted('ackFailed')).toEqual([['F-1', 'Finding F-1 is fixed', true, null, 1]])
    expect(w.emitted('acknowledged')).toBeUndefined()
  })

  // Review I1: an earlier save in the queue showed a value the backend may never have kept. A refusal puts back what the
  // backend holds, never that.
  it('puts back what the backend holds when a queued change is refused after an earlier one was', async () => {
    let answerFirst: (value: unknown) => void = () => {}
    acknowledgeFinding.mockReturnValue(new Promise((resolve) => { answerFirst = resolve }))
    updateAcknowledgement.mockResolvedValue({ ok: false, errors: ['Nothing to change'] })
    const w = mountColumns(null)
    await w.get(ICON).trigger('click')
    await w.get('[data-testid="audit-ack-popover"] form').trigger('submit')
    await flushPromises()
    await w.get(PENCIL).trigger('click')
    await w.get('[data-testid="audit-ack-note-input"]').setValue('Edited')
    await w.get('[data-testid="audit-ack-popover"] form').trigger('submit')
    answerFirst({ ok: false, errors: ['Finding F-1 is fixed'] })
    await flushPromises()
    // Both refused: the card is what the backend holds (none), not the first save's unsaved acknowledgement.
    expect(w.find('[data-testid="audit-ack-card"]').exists()).toBe(false)
    expect(w.find(ICON).exists()).toBe(true)
    const shown = w.emitted('acknowledging')!
    expect(shown[1]![2]).toBeNull()
    expect(w.emitted('ackFailed')!.map((event) => [event[3], event[4]])).toEqual([[null, 1], [null, 2]])
  })

  // Review I2: the person opened another finding before the backend answered; the page has the mascot say it.
  it('says a refusal is not shown here once another finding is open', async () => {
    let answer: (value: unknown) => void = () => {}
    acknowledgeFinding.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    const w = mountColumns(null)
    await w.get(ICON).trigger('click')
    await w.get('[data-testid="audit-ack-popover"] form').trigger('submit')
    await w.setProps({ finding: 'F-2', findingDoc: null })
    answer({ ok: false, errors: ['Finding F-1 is fixed'] })
    await flushPromises()
    expect(w.emitted('ackFailed')).toEqual([['F-1', 'Finding F-1 is fixed', false, null, 1]])
  })

  // A Reopen pressed while its acknowledge is still saving goes to the backend after it, never before.
  it('saves an acknowledge then a quick Reopen in order', async () => {
    const calls: string[] = []
    let answer: (value: unknown) => void = () => {}
    acknowledgeFinding.mockImplementation(() => { calls.push('acknowledge'); return new Promise((resolve) => { answer = resolve }) })
    reopenAcknowledgement.mockImplementation(() => { calls.push('reopen'); return Promise.resolve({ ok: true }) })
    const w = mountColumns(null)
    await w.get(ICON).trigger('click')
    await w.get('[data-testid="audit-ack-popover"] form').trigger('submit')
    await flushPromises()
    await w.get('[data-testid="audit-ack-reopen"]').trigger('click')
    expect(w.find('[data-testid="audit-ack-card"]').exists()).toBe(false)
    await flushPromises()
    expect(calls).toEqual(['acknowledge'])
    answer({ ok: true, acknowledgement: ACK })
    await flushPromises()
    expect(calls).toEqual(['acknowledge', 'reopen'])
    expect(w.emitted('acknowledged')).toEqual([['F-1', 1], ['F-1', 2]])
    // The acknowledge's answer does not bring back the card the Reopen took away.
    expect(w.find('[data-testid="audit-ack-card"]').exists()).toBe(false)
  })

  it('reads 5 remind days when the report says none', async () => {
    const w = mountColumns(null)
    await w.get(ICON).trigger('click')
    expect(w.get('[data-testid="audit-ack-remind-label"]').text()).toBe('Remind me in 5 days if still open')
  })

  // DAR-UI-152: acknowledged with no note, the card says who and when and shows no empty note line.
  it('shows an acknowledgement with no note without a note line', () => {
    const card = mountColumns({ ...ACK, note: null }).get('[data-testid="audit-ack-card"]')
    expect(card.text()).toContain('Sam R.')
    expect(card.find('[data-testid="audit-ack-note"]').exists()).toBe(false)
  })

  it('shows an acknowledged finding\'s badge, note card, pencil and Reopen', async () => {
    reopenAcknowledgement.mockResolvedValue({ ok: true })
    const w = mountColumns(ACK)
    expect(w.get('.audit-col--detail .status-badge').text()).toBe('Acknowledged')
    expect(w.find(ICON).exists()).toBe(false)
    const card = w.get('[data-testid="audit-ack-card"]')
    expect(card.text()).toContain('Sam R.')
    expect(card.text()).toContain('Oct 3')
    expect(card.findAll('[data-testid="audit-ack-para"]').map((para) => para.text())).toEqual((ACK.note ?? '').split('\n'))

    await card.get(PENCIL).trigger('click')
    expect((w.get('[data-testid="audit-ack-note-input"]').element as HTMLTextAreaElement).value).toBe(ACK.note)

    await w.get('[data-testid="audit-ack-reopen"]').trigger('click')
    // Gone at once; the save answers after.
    expect(w.find('[data-testid="audit-ack-card"]').exists()).toBe(false)
    expect(w.find(ICON).exists()).toBe(true)
    await flushPromises()
    expect(reopenAcknowledgement).toHaveBeenCalledWith('F-1')
    expect(w.emitted('acknowledged')).toEqual([['F-1', 1]])
  })

  // DAR-UI-175 (Aditi 2026-12-04: "make the acknowledgements box collapsable.. show only name and date"): folded to its
  // line; the line opens the note and closes it again.
  it('folds the acknowledgement note under the who and when line until the line is clicked', async () => {
    const w = mountColumns(ACK)
    const toggle = w.get('[data-testid="audit-ack-toggle"]')
    expect(toggle.text()).toContain('Sam R.')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(w.get('[data-testid="audit-ack-note"]').isVisible()).toBe(false)
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(w.get('[data-testid="audit-ack-note"]').isVisible()).toBe(true)
    await toggle.trigger('click')
    expect(w.get('[data-testid="audit-ack-note"]').isVisible()).toBe(false)
  })

  // DAR-UI-175: open, a note reads as paragraphs and a leading "Reason:" stands above its text as a label.
  it('shows an acknowledgement note as paragraphs with a leading label lifted out', async () => {
    const w = mountColumns({ ...ACK, note: 'Synced to NetSuite on Dec 3\n\nReason: the feed runs once a day' })
    await w.get('[data-testid="audit-ack-toggle"]').trigger('click')
    const paras = w.findAll('[data-testid="audit-ack-para"]')
    expect(paras.map((para) => para.find('.micro-label').exists() ? para.get('.micro-label').text() : null)).toEqual([null, 'Reason'])
    expect(paras.map((para) => para.get('p').text())).toEqual(['Synced to NetSuite on Dec 3', 'The feed runs once a day'])
  })

  // T10-M1. Days count to the tenant's today: 03:00 UTC on Oct 10 is Oct 9 in Los Angeles, 6 days after Oct 3 (the
  // report's morning, Oct 8, would say 5; UTC would say 7).
  it('keeps a reminded finding open, says how long ago and offers Acknowledge again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-10T03:00:00Z'))
    const w = mountColumns({ ...ACK, reminded: true })
    vi.useRealTimers()
    expect(w.get('.audit-col--detail .status-badge').text()).toBe('Open')
    expect(w.get('[data-testid="audit-ack-card"]').text()).toContain('Acknowledged 6 days ago by Sam R., still open')
    expect(w.findAll('[data-testid="audit-ack-para"]').map((para) => para.text())).toEqual((ACK.note ?? '').split('\n'))
    expect(w.find(ICON).exists()).toBe(true)
    expect(w.find(PENCIL).exists()).toBe(true)
    expect(w.find('[data-testid="audit-ack-reopen"]').exists()).toBe(false)
  })

  it('names only who acknowledged it on an acknowledged list row', () => {
    const w = mountColumns(ACK)
    const row = w.get('[data-testid="audit-finding-row"]')
    expect(row.text()).toContain('Acknowledged')
    expect(row.get('[data-testid="audit-finding-ack"]').text()).toBe('Sam R.')
  })

  // Review I1. Focus never falls to the page: Esc hands it back to the trigger, a save to the pencil, a reopen to the icon.
  it('hands focus back to the trigger on Esc, to the pencil after a save and to the icon after a reopen', async () => {
    acknowledgeFinding.mockResolvedValue({ ok: true, acknowledgement: ACK })
    reopenAcknowledgement.mockResolvedValue({ ok: true })
    const w = mountColumns(null)
    await w.get(ICON).trigger('click')
    expect(document.activeElement).toBe(w.get('[data-testid="audit-ack-note-input"]').element)
    await w.get('[data-testid="audit-ack-popover"]').trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(w.find('[data-testid="audit-ack-popover"]').exists()).toBe(false)
    expect(document.activeElement).toBe(w.get(ICON).element)

    await w.get(ICON).trigger('click')
    await w.get('[data-testid="audit-ack-note-input"]').setValue('Refunded')
    await w.get('[data-testid="audit-ack-popover"] form').trigger('submit')
    await flushPromises()
    expect(document.activeElement).toBe(w.get(PENCIL).element)

    await w.get(PENCIL).trigger('click')
    await w.get('[data-testid="audit-ack-popover"]').trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(document.activeElement).toBe(w.get(PENCIL).element)

    await w.get('[data-testid="audit-ack-reopen"]').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(w.get(ICON).element)
  })

  it('closes on a press outside without pulling focus back from where it went', async () => {
    const w = mountColumns(null)
    await w.get(ICON).trigger('click')
    const outside = w.get('[data-testid="audit-export-finding"]').element as HTMLButtonElement
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    outside.focus()
    await flushPromises()
    expect(w.find('[data-testid="audit-ack-popover"]').exists()).toBe(false)
    expect(document.activeElement).toBe(outside)
  })

  // Review I2. The finding's own read wins over its list row, which can be a cached copy from before the acknowledgement.
  it('reads the acknowledgement from the finding once it is read, not from a stale list row', () => {
    const staleRow = { id: 'M1', kind: 'order', order: 'M1', headline: 'Order M1', state: 'open', acknowledgement: null, lines: [] }
    const w = mountColumns(ACK, 'open', undefined, { orderUnit: staleRow })
    expect(w.get('.audit-col--detail .status-badge').text()).toBe('Acknowledged')
    expect(w.find(ICON).exists()).toBe(false)
    expect(w.get('[data-testid="audit-ack-card"]').text()).toContain('Sam R.')
  })

  it('brings a refused reopen\'s note card back and says why', async () => {
    reopenAcknowledgement.mockResolvedValue({ ok: false, errors: ['Finding F-1 was not found'] })
    const w = mountColumns(ACK)
    await w.get('[data-testid="audit-ack-reopen"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="audit-ack-card"]').text()).toContain('Sam R.')
    expect(w.get('[data-testid="audit-ack-error"]').text()).toBe('Finding F-1 was not found')
    expect(w.emitted('ackFailed')).toEqual([['F-1', 'Finding F-1 was not found', true, ACK, 1]])
    expect(w.emitted('acknowledged')).toBeUndefined()
  })
})

// DAR-UI-144 (review C1/I1). The report lists every open row of a statement, acknowledged ones too: the findings column and
// its count follow the pill. Open leaves out acknowledged rows (a reminded one is open again), acknowledged lists only
// those, all lists every open row and counts open plus acknowledged.
describe('AuditColumns findings under each pill', () => {
  function pillReport(): AuditReport {
    const doc = report(null)
    const counts = { open: 2, newToday: 0, fixedToday: 0, acknowledged: 1 }
    const r2 = doc.categories.orders!.statements.R2!
    r2.counts = counts
    doc.categories.orders!.counts = counts
    doc.summary = { ...doc.summary, ...counts }
    r2.findings = [
      { ...r2.findings[0]!, id: 'F-1', headline: 'Plain open row', acknowledgement: null },
      { ...r2.findings[0]!, id: 'F-2', headline: 'Acknowledged row', acknowledgement: ACK },
      { ...r2.findings[0]!, id: 'F-3', headline: 'Reminded row', acknowledgement: { ...ACK, reminded: true } },
      { ...r2.findings[0]!, id: 'F-4', headline: 'Fixed row', state: 'fixed', acknowledgement: ACK },
    ]
    return doc
  }
  function mountPill(filter: AuditFilter) {
    return mount(AuditColumns, {
      props: {
        report: pillReport(), category: 'orders', statement: 'R2', finding: '', source: '', filter, level: 3,
        findingDoc: null, findingLoading: false, findingError: '', more: emptyFindingsMore(), exporting: false, verifying: false,
      },
    })
  }
  const shown = (w: ReturnType<typeof mountPill>) => w.findAll('[data-testid="audit-finding-row"]').map((row) =>
    ['Plain open row', 'Acknowledged row', 'Reminded row', 'Fixed row'].find((text) => row.text().includes(text)))

  it('open: hides the acknowledged row, keeps the reminded one, counts 2', () => {
    const w = mountPill('open')
    expect(shown(w)).toEqual(['Plain open row', 'Reminded row'])
    expect(w.get('[data-testid="audit-findings-count"]').text()).toBe('2')
  })

  it('acknowledged: lists only the acknowledged row, counts 1', () => {
    const w = mountPill('acknowledged')
    expect(shown(w)).toEqual(['Acknowledged row'])
    expect(w.get('[data-testid="audit-findings-count"]').text()).toBe('1')
  })

  it('all: lists every open row, counts open plus acknowledged', () => {
    const w = mountPill('all')
    expect(shown(w)).toEqual(['Plain open row', 'Acknowledged row', 'Reminded row'])
    expect(w.get('[data-testid="audit-findings-count"]').text()).toBe('3')
  })
})

// D11 (Aditi 2026-11-28: "U1, but show the rest"; OC53). The rows of a check's run that no rule targets: no statement owns
// them, so they are listed under their check as one group and never added to a count.
describe('AuditColumns rows outside every rule', () => {
  const OUTSIDE = {
    count: 3, omitted: 1, rows: [
      { recordKey: 'M1/01', diffType: 'MISSING_IN_FILE_2', bucket: 'MISSING_FROM_FILE_2', note: 'not in NetSuite', records: {} },
      { recordKey: 'M2/01', diffType: 'MISSING_IN_FILE_2', bucket: 'MISSING_FROM_FILE_2', note: null, records: {} },
    ],
  }

  function mountStatement(outsideRules: unknown, extra: Record<string, unknown> = {}) {
    const r = report(null)
    const st = (r.categories.orders!.statements.R2 as unknown as Record<string, unknown>)
    st.checks = [{ id: 'inv', label: 'Invoices with no Etail id', status: 'ran', reason: null, matchedBy: null, compared: null, outsideRules }]
    return mount(AuditColumns, {
      attachTo: document.body,
      props: {
        report: r, category: 'orders', statement: 'R2', finding: '', source: '', filter: 'all', level: 3, findingDoc: null,
        findingLoading: false, findingError: '', more: emptyFindingsMore(), exporting: false, verifying: false, ...extra,
      },
    })
  }

  it('lists them under their check with how many more there are, and counts none of them', () => {
    const w = mountStatement(OUTSIDE)
    const group = w.get('[data-testid="audit-outside-inv"]')
    expect(group.text()).toContain('Not covered by any rule')
    expect(group.text()).toContain('3')
    expect(group.findAll('[data-testid="audit-outside-row"]').map((row) => row.text())).toEqual(['M1/01not in NetSuite', 'M2/01'])
    expect(group.get('[data-testid="audit-outside-more"]').text()).toBe('1 more')
    expect(w.get('[data-testid="audit-statement-counts"]').text()).toContain('1 open')
  })

  it('shows nothing when the run had none or there was no run that morning', () => {
    expect(mountStatement({ count: 0, rows: [], omitted: 0 }).find('[data-testid="audit-outside-inv"]').exists()).toBe(false)
    expect(mountStatement(null).find('[data-testid="audit-outside-inv"]').exists()).toBe(false)
    expect(mountStatement(undefined).find('[data-testid="audit-outside-inv"]').exists()).toBe(false)
  })

  it('offers them to the agent only when the agent is on', async () => {
    expect(mountStatement(OUTSIDE).find('[data-testid="audit-outside-agent-inv"]').exists()).toBe(false)
    const w = mountStatement(OUTSIDE, { agent: true })
    await w.get('[data-testid="audit-outside-agent-inv"]').trigger('click')
    expect(w.emitted('agent')?.at(-1)).toEqual([true])
  })
})

// DAR-UI-173 (Aditi: actions they can't take are disabled, not removed). Without run access the finding's Resolve, the
// statement's Re-check and a check's Retry stay on the page, disabled, saying the access they need for the mascot.
describe('AuditColumns actions without run access', () => {
  function withUnrunCheck(): AuditReport {
    const r = report(null)
    const statement = r.categories.orders!.statements.R2! as unknown as { checks: unknown[]; status: string }
    statement.checks = [{ id: 'inv', label: 'Invoices with an Etail id', status: 'notRun', reason: 'Not run' }]
    return r
  }

  it('keeps Resolve and Re-check, disabled with data-needs, and enables them with run access', async () => {
    const denied = mountColumns(null, 'open', undefined, { canResolve: false })
    for (const id of ['audit-verify-finding', 'audit-recheck-statement']) {
      const button = denied.get(`[data-testid="${id}"]`)
      expect(button.attributes('disabled')).toBeDefined()
      expect(button.attributes('data-needs')).toBe('run')
      await button.trigger('click')
    }
    expect(denied.emitted('verify')).toBeUndefined()
    expect(denied.emitted('recheck')).toBeUndefined()

    const allowed = mountColumns(null, 'open', undefined, { canResolve: true })
    expect(allowed.get('[data-testid="audit-verify-finding"]').attributes('disabled')).toBeUndefined()
    expect(allowed.get('[data-testid="audit-recheck-statement"]').attributes('disabled')).toBeUndefined()
  })

  it('keeps a retryable check\'s Retry, disabled with data-needs, and enables it with run access', async () => {
    const props = { category: 'orders', statement: 'R2', finding: '', source: '', filter: 'all' as AuditFilter, level: 3, findingDoc: null,
      findingLoading: false, findingError: '', more: emptyFindingsMore(), exporting: false, verifying: false, retryable: true }
    const denied = mount(AuditColumns, { props: { ...props, report: withUnrunCheck(), canResolve: false } })
    const retry = denied.get('[data-testid="audit-retry-check-inv"]')
    expect(retry.attributes('disabled')).toBeDefined()
    expect(retry.attributes('data-needs')).toBe('run')
    await retry.trigger('click')
    expect(denied.emitted('retry')).toBeUndefined()

    const allowed = mount(AuditColumns, { props: { ...props, report: withUnrunCheck(), canResolve: true } })
    await allowed.get('[data-testid="audit-retry-check-inv"]').trigger('click')
    expect(allowed.emitted('retry')?.[0]).toEqual([['inv']])
  })
})

// DAR-UI-186 (Aditi: "show Shopify order name instead of hotwax id"; "make it uniform ... no need for long sentences...
// only order name"). Every list row names its order and nothing else; a finding with no order keeps its headline's subject.
// The row's id, link and screen-reader id stay the finding's own.
describe('AuditColumns finding row subject', () => {
  type Named = { categories: { orders: { statements: { R2: { findings: Record<string, unknown>[] } } } } }
  const row = (headline: string, records: unknown) => {
    const named = report(null) as unknown as Named
    Object.assign(named.categories.orders.statements.R2.findings[0]!, { headline, records })
    return mountColumns(null, 'open', undefined, { report: named }).get('[data-testid="audit-finding-row"]')
  }
  const order = { OMS: { order: [{ id: '#GOR197395235', internalId: 'M1173432', status: 'Completed' }] } }
  const shopify = { Shopify: { order: [{ id: '19063245275230', internalId: null, status: null, orderName: '#97516' }] } }

  it('shows only the order name, whatever the headline says', () => {
    expect(row('Order M1173432: not invoiced', order).get('.audit-finding-subject').text()).toBe('#GOR197395235')
    expect(row('Shopify order 19063245275230 is completed in HotWax and on hold in Shopify', shopify).get('.audit-finding-subject').text()).toBe('#97516')
    expect(row('Order M1173432: not invoiced', order).attributes('title')).toBe('F-1')
  })

  it("keeps the headline's subject when the finding names no order", () => {
    expect(row('Invoice INV1 has no Etail id', {}).get('.audit-finding-subject').text()).toBe('Invoice INV1 has no Etail id')
    expect(row('Order M1173432: not invoiced', {}).get('.audit-finding-subject').text()).toBe('Order M1173432')
  })
})
