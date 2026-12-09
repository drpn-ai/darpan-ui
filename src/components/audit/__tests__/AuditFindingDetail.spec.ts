import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import AuditFindingDetail from '../AuditFindingDetail.vue'
import type { AuditFindingDocument } from '../../../lib/api/auditTypes'

// DAR-BE-349. The finding's hints on its detail: each yes, no or unknown, its why on hover (title) or a tap (shown below
// the row, never over it). Unknown never looks like a no; a broken hint is quietly unknown; no hints, no list.

enableAutoUnmount(afterEach)

function doc(hints?: unknown[]): AuditFindingDocument {
  return {
    schema: 'darpan.audit.finding/v1',
    finding: {
      id: 'F-1', headline: 'Order M1: not invoiced', audit: { id: 'month-close', name: 'Month close' }, period: '2026-10',
      category: { id: 'orders', label: 'Orders' }, statement: { id: 'R2', text: 'Every order is invoiced.', weight: 'firm' },
      check: { id: 'c', label: 'c', matchedBy: null },
      status: { state: 'open', firstFound: '2026-10-02', lastSeen: '2026-10-08', lastChecked: null, ageDays: 6, timesSeen: 7, closedAt: null, closedBy: null },
      records: {},
      evidence: { rule: null, expected: null, actual: null, difference: null, checks: [] },
      diagnosis: { conclusion: null, explanation: null },
      fix: { owner: null, where: 'NETSUITE', action: null, verify: { by: 'next check', nextCheck: null, passesWhen: null }, darpanChanges: '' },
      history: [],
      ...(hints === undefined ? {} : { hints }),
    },
    access: { mode: 'read-only', note: '' },
  } as unknown as AuditFindingDocument
}

const HINTS = [
  { id: 'posted', label: 'Credit memo is posted', why: 'A posted memo closes it', passed: true, problem: null },
  { id: 'opp', label: 'Has a payment preference', why: null, passed: false, problem: null },
  { id: 'held', label: 'Field is read', why: 'No record holds it', passed: null, problem: null },
  { id: 'bad', label: 'Broken hint', why: null, passed: null, problem: 'Unsupported conclusion operator EXPLODE' },
]

function render(hints?: unknown[]) {
  return mount(AuditFindingDetail, {
    props: {
      finding: 'F-1', findingDoc: doc(hints), findingLoading: false, findingError: '', statement: 'R2', statementDoc: null,
      row: null, acknowledgement: null, ackError: '', remindDays: 7, timeZone: 'America/Los_Angeles', verifying: false,
    },
    global: { stubs: { AuditFeedbackBubble: true, AuditAcknowledgePopover: true } },
  })
}

describe('AuditFindingDetail hints', () => {
  it('lists each hint with its answer in words, and unknown in its own mark, never the no mark', () => {
    const wrapper = render(HINTS)
    const rows = wrapper.findAll('[data-testid="audit-hint"]')
    expect(rows.map((row) => row.attributes('data-state'))).toEqual(['yes', 'no', 'unknown', 'unknown'])
    expect(rows.map((row) => row.find('[data-testid="audit-hint-answer"]').text())).toEqual(['Yes', 'No', 'Unknown', 'Unknown'])
    expect(rows[0]!.text()).toContain('Credit memo is posted')
    const markOf = (index: number) => rows[index]!.find('.audit-hint-mark')
    expect(markOf(0).classes()).toContain('audit-hint-mark--yes')
    expect(markOf(1).classes()).toContain('audit-hint-mark--no')
    expect(markOf(2).classes()).toContain('audit-hint-mark--unknown')
    expect(markOf(2).find('svg').exists()).toBe(false)
    expect(wrapper.find('[data-testid="audit-hints"]').text()).toContain('Hints')
  })

  it('shows a broken hint as unknown, with no error and none of its problem', () => {
    const wrapper = render(HINTS)
    expect(wrapper.text()).not.toContain('EXPLODE')
    expect(wrapper.find('[data-testid="audit-finding-error"]').exists()).toBe(false)
    expect(wrapper.findAll('[role="alert"]').length).toBe(0)
  })

  it('gives a hint with a why a title for hover and a tap that shows the why below the row', async () => {
    const wrapper = render(HINTS)
    const toggle = wrapper.findAll('[data-testid="audit-hint-toggle"]')
    expect(toggle.length).toBe(2)
    expect(toggle[0]!.attributes('title')).toBe('A posted memo closes it')
    expect(toggle[0]!.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[data-testid="audit-hint-why"]').exists()).toBe(false)
    await toggle[0]!.trigger('click')
    expect(toggle[0]!.attributes('aria-expanded')).toBe('true')
    const why = wrapper.findAll('[data-testid="audit-hint-why"]')
    expect(why.map((item) => item.text())).toEqual(['A posted memo closes it'])
    expect(toggle[0]!.attributes('aria-controls')).toBe(why[0]!.attributes('id'))
    await toggle[0]!.trigger('click')
    expect(wrapper.find('[data-testid="audit-hint-why"]').exists()).toBe(false)
  })

  it('gives a hint with no why no toggle', () => {
    const rows = render(HINTS).findAll('[data-testid="audit-hint"]')
    expect(rows[1]!.find('[data-testid="audit-hint-toggle"]').exists()).toBe(false)
    expect(rows[1]!.find('button').exists()).toBe(false)
  })

  it('shows nothing when there are no hints', () => {
    expect(render([]).find('[data-testid="audit-hints"]').exists()).toBe(false)
    expect(render().find('[data-testid="audit-hints"]').exists()).toBe(false)
  })

  it('folds an open why when another finding opens', async () => {
    const wrapper = render(HINTS)
    await wrapper.find('[data-testid="audit-hint-toggle"]').trigger('click')
    await wrapper.setProps({ finding: 'F-2', findingDoc: doc(HINTS) })
    expect(wrapper.find('[data-testid="audit-hint-why"]').exists()).toBe(false)
  })
})
