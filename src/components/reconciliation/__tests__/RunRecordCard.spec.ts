import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import RunRecordCard from '../RunRecordCard.vue'
import type { RunConclusion } from '../../../lib/api/types'
import type { RunRecordCard as Card } from '../../../lib/runRecordCard'

const card: Card = {
  subject: 'Order EX-3305',
  eyebrow: 'Exchange not created in NetSuite · Order EX-3305',
  lead: 'Exchange not created in NetSuite',
  basics: [{ key: 'system0', label: 'Shopify', value: 'Exchange created' }, { key: 'system1', label: 'NetSuite', value: 'Missing' }],
  kind: 'Order',
  details: [{ key: 'customer', label: 'Customer', value: 'Minji Park', status: '' }],
  lines: [],
}

const exchange: RunConclusion = {
  code: 'CONC_100466',
  label: 'Exchange not created in NetSuite',
  systems: [
    { side: 'FILE_1', system: 'Shopify', presence: 'KEPT', state: 'Exchange created', facts: [] },
    { side: 'FILE_2', system: 'NetSuite', presence: 'ABSENT', state: null, facts: [] },
  ],
  checks: [{ label: 'Shopify exchange is created', value: 'exchanged', passed: true }],
  question: null,
}

describe('RunRecordCard', () => {
  // DAR-UI-172 (Aditi: "the evidence tab needs work... it look messy"): the audit card's Evidence fold, no boxes, and the
  // systems' states said once, in the basics.
  it('folds the evidence as the audit card does: passed out of total, one row a check', () => {
    const wrapper = mount(RunRecordCard, { props: { card, rawValue: { a: 1 }, conclusion: exchange } })
    const evidence = wrapper.get('[data-testid="run-record-evidence"]')
    expect(evidence.get('summary').text()).toBe('Evidence 1/1')
    expect(evidence.attributes('open')).toBeUndefined()
    expect(evidence.findAll('[data-testid="conclusion-check"]').map((check) => check.text())).toEqual(['✓Shopify exchange is created passedexchanged'])
    expect(wrapper.find('[data-testid="conclusion-system"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('How Darpan concluded')
    // The raw record is its own fold after the evidence, as the mockup's.
    const folds = wrapper.findAll('details').map((fold) => fold.attributes('data-testid'))
    expect(folds).toEqual(['run-record-evidence', 'run-record-raw'])
    expect(wrapper.get('[data-testid="run-record-raw"]').text()).toContain('1 key')
  })

  it('opens the evidence when a check failed, and marks it', () => {
    const failed = { ...exchange, checks: [...exchange.checks, { label: 'NetSuite has the exchange', value: null, passed: false }] }
    const wrapper = mount(RunRecordCard, { props: { card, rawValue: null, conclusion: failed } })
    const evidence = wrapper.get('[data-testid="run-record-evidence"]')
    expect(evidence.get('summary').text()).toBe('Evidence 1/2')
    expect(evidence.attributes('open')).toBeDefined()
    expect(evidence.findAll('[data-testid="conclusion-check"]')[1]!.text()).toBe('✗NetSuite has the exchange failed')
  })

  // Aditi 2026-12-03 ("show item details too? like SKU and item status"): the lines under the record's facts, none drawn
  // for a read without them.
  it("lists the order's lines by SKU, each system's status and the quantity", () => {
    const lines = [{ key: 'l1', label: 'M1001-BLK-M', quantity: '2', statuses: [{ system: 'Shopify', status: 'Fulfilled' }, { system: 'HotWax', status: 'Completed' }] }]
    const wrapper = mount(RunRecordCard, { props: { card: { ...card, lines }, rawValue: null } })
    expect(wrapper.findAll('[data-testid="run-record-line"]').map((line) => line.findAll('span').map((part) => part.text())))
      .toEqual([['M1001-BLK-M', 'Shopify Fulfilled · HotWax Completed', '× 2']])
    expect(wrapper.find('[data-testid="run-record-line-type"]').exists()).toBe(false)
    expect(mount(RunRecordCard, { props: { card, rawValue: null } }).find('[data-testid="run-record-lines"]').exists()).toBe(false)
  })

  // DAR-BE-454: a line whose read named its kind says it after the SKU (a digital good HotWax completes on its own).
  it("says a line's item type after its SKU", () => {
    const lines = [{ key: 'l3', label: 'ONWARDINS01', quantity: '1', itemType: 'Digital good', statuses: [{ system: 'Shopify', status: 'Unfulfilled' }] }]
    const wrapper = mount(RunRecordCard, { props: { card: { ...card, lines }, rawValue: null } })
    expect(wrapper.get('[data-testid="run-record-line-type"]').text()).toBe('· Digital good')
  })

  it('has no evidence fold without a conclusion, only the raw record', () => {
    const wrapper = mount(RunRecordCard, { props: { card, rawValue: { a: 1 } } })
    expect(wrapper.findAll('details').map((fold) => fold.attributes('data-testid'))).toEqual(['run-record-raw'])
  })

  // Aditi 2026-12-03: "dont add the conclusion question to the page for now".
  it('never asks the conclusion question', () => {
    const suggestedFilter = { fileSide: 'FILE_1' as const, fieldExpression: 'facilityId', operator: 'EXCLUDE_IN' as const, values: ['_NA_'] }
    const wrapper = mount(RunRecordCard, {
      props: { card, rawValue: null, conclusion: { ...exchange, question: { text: 'Did the exchange reach NetSuite?', count: 3, suggestedFilter } } },
    })
    expect(wrapper.text()).not.toContain('Did the exchange reach NetSuite?')
    expect(wrapper.find('[data-testid="conclusion-decision"]').exists()).toBe(false)
  })

  // DAR-BE-450 (Aditi 2026-12-03: "bring back acknowledged, open and all filters"): the audit's state and Acknowledge icon.
  describe('acknowledgement', () => {
    const ack = { note: 'known: import paused\nsecond line', by: { id: 'U1', label: 'Minji Park' }, at: '2026-12-03T10:00:00-08:00', remindOn: '2026-12-08', reminded: false }

    it('says Open and offers the Acknowledge icon, which hands the note and reminder up', async () => {
      const wrapper = mount(RunRecordCard, { props: { card, rawValue: null, canAcknowledge: true, acknowledgement: null, remindDays: 9 }, attachTo: document.body })
      expect(wrapper.get('[data-testid="run-record-state"]').text()).toBe('Open')
      expect(wrapper.find('[data-testid="run-record-ack-card"]').exists()).toBe(false)
      await wrapper.get('[data-testid="run-record-acknowledge"]').trigger('click')
      expect(wrapper.text()).toContain('Remind me in 9 days if still open')
      await wrapper.get('[data-testid="audit-ack-note-input"]').setValue('  known  ')
      await wrapper.get('form').trigger('submit')
      expect(wrapper.emitted('acknowledge')).toEqual([['known', true]])
      wrapper.unmount()
    })

    it('says Acknowledged with who, when and until when, the note, the pencil and Reopen', async () => {
      const wrapper = mount(RunRecordCard, { props: { card, rawValue: null, canAcknowledge: true, acknowledgement: ack } })
      expect(wrapper.get('[data-testid="run-record-state"]').text()).toBe('Acknowledged')
      expect(wrapper.find('[data-testid="run-record-acknowledge"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="run-record-ack-line"]').text()).toBe('Minji Park · Dec 3 · until Dec 8')
      // DAR-UI-175: a paragraph per line, a leading "Word:" lifted into its label.
      const paras = wrapper.findAll('[data-testid="run-record-ack-para"]')
      expect(paras.map((para) => para.find('.micro-label').exists() ? para.get('.micro-label').text() : null)).toEqual(['known', null])
      expect(paras.map((para) => para.get('p').text())).toEqual(['Import paused', 'second line'])
      expect(wrapper.find('[data-testid="run-record-ack-edit"]').exists()).toBe(true)
      await wrapper.get('[data-testid="run-record-ack-reopen"]').trigger('click')
      expect(wrapper.emitted('reopen')).toHaveLength(1)
    })

    // DAR-UI-175 (Aditi 2026-12-04: "make the acknowledgements box collapsable.. show only name and date"): folded to its
    // line; the line opens the note and closes it again, and another record starts folded.
    it('folds the note under the who and when line until the line is clicked', async () => {
      const wrapper = mount(RunRecordCard, { props: { card, rawValue: null, canAcknowledge: true, acknowledgement: ack }, attachTo: document.body })
      const toggle = wrapper.get('[data-testid="run-record-ack-toggle"]')
      expect(toggle.attributes('aria-expanded')).toBe('false')
      expect(wrapper.get('[data-testid="run-record-ack-note"]').isVisible()).toBe(false)
      await toggle.trigger('click')
      expect(toggle.attributes('aria-expanded')).toBe('true')
      expect(wrapper.get('[data-testid="run-record-ack-note"]').isVisible()).toBe(true)
      await wrapper.setProps({ card: { ...card, subject: 'Order EX-3306' } })
      expect(wrapper.get('[data-testid="run-record-ack-note"]').isVisible()).toBe(false)
      wrapper.unmount()
    })

    it('has nothing to fold when the acknowledgement carries no note', () => {
      const wrapper = mount(RunRecordCard, { props: { card, rawValue: null, canAcknowledge: true, acknowledgement: { ...ack, note: null } } })
      expect(wrapper.get('[data-testid="run-record-ack-line"]').text()).toBe('Minji Park · Dec 3 · until Dec 8')
      expect(wrapper.find('[data-testid="run-record-ack-toggle"]').exists()).toBe(false)
    })

    it('shows no state, icon or note against a backend that keeps no acknowledgements', () => {
      const wrapper = mount(RunRecordCard, { props: { card, rawValue: null, acknowledgement: ack } })
      expect(wrapper.find('[data-testid="run-record-state"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="run-record-ack-card"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="run-record-acknowledge"]').exists()).toBe(false)
    })

    it('says a refused save in the backend\'s words', () => {
      const wrapper = mount(RunRecordCard, { props: { card, rawValue: null, canAcknowledge: true, ackError: 'Saved run RS_1 was not found' } })
      expect(wrapper.get('[data-testid="run-record-ack-error"]').text()).toContain('Saved run RS_1 was not found')
    })
  })
})
