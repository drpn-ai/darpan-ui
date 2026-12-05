import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'

const flattenJsonSchema = vi.hoisted(() => vi.fn())
const getJsonSchema = vi.hoisted(() => vi.fn())
const listAutomationSourceOptions = vi.hoisted(() => vi.fn())

vi.mock('../../../lib/api/facade', () => ({
  jsonSchemaFacade: {
    flatten: flattenJsonSchema,
    get: getJsonSchema,
  },
  reconciliationFacade: {
    listAutomationSourceOptions,
  },
}))

const draftStoreState = vi.hoisted(() => {
  const state = {
    ruleSetDraftState: null as null | { draft: unknown, resumeStepId: string | null },
    setRuleSetDraft: vi.fn(),
    clearRuleSetDraft: vi.fn(),
    // DAR-UI-044: the one-shot exclusion "Stop flagging in rules board" hands over.
    pendingExclusion: null as null | Record<string, unknown>,
    takePendingExclusion: () => {
      const pending = state.pendingExclusion
      state.pendingExclusion = null
      return pending
    },
  }
  return state
})

vi.mock('../../../stores/reconciliationDraft', () => ({
  useReconciliationDraftStore: () => draftStoreState,
}))

import RuleSetBoard from '../RuleSetBoard.vue'
import { WORKFLOW_CANCEL_REQUEST_EVENT } from '../../../lib/uiEvents'

// The board listens on document, so a board left mounted by one test would answer another test's events.
enableAutoUnmount(afterEach)

describe('RuleSetBoard with CSV column lists', () => {
  beforeEach(() => {
    flattenJsonSchema.mockReset()
    getJsonSchema.mockReset()
    listAutomationSourceOptions.mockReset()
    draftStoreState.ruleSetDraftState = null

    listAutomationSourceOptions.mockResolvedValue({ ok: true, systemRemotes: [] })
  })

  it('populates both columns for CSV sides carrying a flat schema', async () => {
    // The board already routes non-API sides through resolveSchemaId -> flatten#JsonSchema
    // (loadSourceFields). This proves a CSV side carrying a schema id needs no board change at
    // all -- the whole point of storing CSV columns as an ordinary flat schema.
    flattenJsonSchema.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      fieldList: [
        { fieldPath: 'orderId', type: 'string', required: false },
        { fieldPath: 'status', type: 'string', required: false },
      ],
    })

    draftStoreState.ruleSetDraftState = {
      resumeStepId: null,
      draft: {
        runName: 'CSV vs CSV',
        file1SystemEnumId: 'SHOPIFY',
        file1SystemLabel: 'SHOPIFY',
        file1FileTypeEnumId: 'DftCsv',
        file1JsonSchemaId: 'SchemaFlatCsvOne',
        file1SchemaFileName: 'orders-a.csv',
        file1PrimaryIdExpression: ['orderId'],
        file2SystemEnumId: 'OMS',
        file2SystemLabel: 'OMS',
        file2FileTypeEnumId: 'DftCsv',
        file2JsonSchemaId: 'SchemaFlatCsvTwo',
        file2SchemaFileName: 'orders-b.csv',
        file2PrimaryIdExpression: ['orderId'],
        rules: [],
      },
    }

    const wrapper = mount(RuleSetBoard)
    await flushPromises()

    expect(wrapper.text()).toContain('orderId')
    expect(wrapper.text()).toContain('status')
    // One flatten per side -- the board must resolve both CSV schemas, not just file1.
    expect(flattenJsonSchema).toHaveBeenCalledTimes(2)

    wrapper.unmount()
  })

  // DAR-OPS-029 S99-101 (OC222): a stored rule missing a field is kept, listed by name with its delete, and never drawn.
  // DRP-159: the board never showed which fields a run pairs its rows on, and the ghost hint joined the first field of
  // each column, so on RS_100106 it read as the key (order_name = order_name) when HotWax keys on external_order_id.
  it('marks each side\'s ID field and keeps the ghost hint off them', async () => {
    flattenJsonSchema.mockResolvedValue({
      ok: true,
      messages: [],
      errors: [],
      fieldList: [
        { fieldPath: 'order_name', type: 'string', required: false },
        { fieldPath: 'external_order_id', type: 'string', required: false },
        { fieldPath: 'total', type: 'string', required: false },
      ],
    })
    draftStoreState.ruleSetDraftState = {
      resumeStepId: null,
      draft: {
        runName: 'Shopify orders vs HotWax orders',
        file1SystemEnumId: 'SHOPIFY', file1SystemLabel: 'Shopify', file1FileTypeEnumId: 'DftCsv',
        file1JsonSchemaId: 'SchemaOne', file1SchemaFileName: 'shopify.csv', file1PrimaryIdExpression: ['order_name'],
        file2SystemEnumId: 'OMS', file2SystemLabel: 'HotWax', file2FileTypeEnumId: 'DftCsv',
        file2JsonSchemaId: 'SchemaTwo', file2SchemaFileName: 'hotwax.csv', file2PrimaryIdExpression: ['external_order_id'],
        rules: [],
      },
    }

    const wrapper = mount(RuleSetBoard)
    await flushPromises()

    const marked = wrapper.findAll('.ruleset-field-key').map((mark) => mark.element.closest('[data-field-path]')?.getAttribute('data-rule-side')
      + ':' + mark.element.closest('[data-field-path]')?.getAttribute('data-field-path'))
    expect(marked).toEqual(['file1:order_name', 'file2:external_order_id'])
    expect(wrapper.find('.ruleset-field-key').text()).toBe('ID')
    const ghost = wrapper.get('[data-testid="ruleset-ghost-rule"]')
    expect(ghost.attributes('data-file1-field')).toBe('external_order_id')
    expect(ghost.attributes('data-file2-field')).toBe('order_name')
  })

  it('draws no ghost hint when a side has no field but its ID', async () => {
    flattenJsonSchema.mockResolvedValue({ ok: true, messages: [], errors: [], fieldList: [{ fieldPath: 'orderId', type: 'string', required: false }] })
    draftStoreState.ruleSetDraftState = {
      resumeStepId: null,
      draft: {
        runName: 'Keys only',
        file1SystemEnumId: 'SHOPIFY', file1SystemLabel: 'Shopify', file1FileTypeEnumId: 'DftCsv',
        file1JsonSchemaId: 'SchemaOne', file1SchemaFileName: 'a.csv', file1PrimaryIdExpression: ['orderId'],
        file2SystemEnumId: 'OMS', file2SystemLabel: 'HotWax', file2FileTypeEnumId: 'DftCsv',
        file2JsonSchemaId: 'SchemaTwo', file2SchemaFileName: 'b.csv', file2PrimaryIdExpression: ['orderId'],
        rules: [],
      },
    }

    const wrapper = mount(RuleSetBoard)
    await flushPromises()

    expect(wrapper.findAll('.ruleset-field-key')).toHaveLength(2)
    expect(wrapper.find('[data-testid="ruleset-ghost-rule"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="ruleset-ghost-caption"]').exists()).toBe(false)
  })

  it('lists a rule missing a field instead of drawing it, and its delete removes it from the draft', async () => {
    flattenJsonSchema.mockResolvedValue({
      ok: true, messages: [], errors: [],
      fieldList: [{ fieldPath: 'orderId', type: 'string', required: true }, { fieldPath: 'status', type: 'string', required: false }],
    })
    const draft = {
      runName: 'CSV vs CSV',
      file1SystemEnumId: 'SHOPIFY', file1SystemLabel: 'SHOPIFY', file1FileTypeEnumId: 'DftCsv', file1JsonSchemaId: 'SchemaFlatCsvOne',
      file1SchemaFileName: 'orders-a.csv', file1PrimaryIdExpression: ['orderId'],
      file2SystemEnumId: 'OMS', file2SystemLabel: 'OMS', file2FileTypeEnumId: 'DftCsv', file2JsonSchemaId: 'SchemaFlatCsvTwo',
      file2SchemaFileName: 'orders-b.csv', file2PrimaryIdExpression: ['orderId'],
      rules: [
        { ruleId: 'R1', file1FieldPath: 'orderId', file2FieldPath: 'orderId', operator: '=', sequenceNum: 1 },
        { ruleId: 'R2', file1FieldPath: '', file2FieldPath: 'status', operator: '=', sequenceNum: 2, ruleName: 'Totals' },
      ],
    }
    draftStoreState.ruleSetDraftState = { resumeStepId: null, draft }

    const wrapper = mount(RuleSetBoard)
    await flushPromises()

    expect(wrapper.findAll('.ruleset-incomplete-rule').map((row) => row.text())).toEqual(['#2 Totals needs a field on both sides'])
    expect(wrapper.find('[data-testid="ruleset-rule-operator-R1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="ruleset-rule-operator-R2"]').exists()).toBe(false)

    await wrapper.get('.ruleset-incomplete-rule button[aria-label="Delete rule"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('.ruleset-incomplete-rules').exists()).toBe(false)
    expect((draft.rules as Array<{ ruleId: string }>).map((rule) => rule.ruleId)).toEqual(['R1'])
  })

  it('titles each column with the system family, not the endpoint it reads through', async () => {
    // Endpoint-level systems (OMS_RETURNS, SHOPIFY_RETURN_REFS) make the side's own systemLabel
    // name the ENDPOINT -- "HotWax Returns (Reconciliation API)". The board asks how to compare two
    // SYSTEMS, so its column titles must read the family name, the same way the rule set manager's
    // System card already does. The endpoint is still named on the schema/source cards.
    flattenJsonSchema.mockResolvedValue({ ok: true, messages: [], errors: [], fieldList: [] })

    draftStoreState.ruleSetDraftState = {
      resumeStepId: null,
      draft: {
        runName: 'Returns presence',
        file1SystemEnumId: 'OMS_RETURNS',
        file1SystemLabel: 'HotWax Returns (Reconciliation API)',
        file1SystemParentLabel: 'HotWax',
        file1FileTypeEnumId: 'DftCsv',
        file1PrimaryIdExpression: ['returnId'],
        file2SystemEnumId: 'SHOPIFY_RETURN_REFS',
        file2SystemLabel: 'Shopify Order Return References',
        file2SystemParentLabel: 'Shopify',
        file2FileTypeEnumId: 'DftCsv',
        file2PrimaryIdExpression: ['refundOrReturnId'],
        rules: [],
      },
    }

    const wrapper = mount(RuleSetBoard)
    await flushPromises()

    expect(wrapper.text()).toContain('HotWax')
    expect(wrapper.text()).toContain('Shopify')
    expect(wrapper.text()).not.toContain('HotWax Returns (Reconciliation API)')
    expect(wrapper.text()).not.toContain('Shopify Order Return References')

    wrapper.unmount()
  })

  it('falls back to the side label for a family system that has no parent', async () => {
    // SHOPIFY and OMS are the families themselves and carry no systemParentLabel; dropping the
    // fallback would regress every ordinary run to a bare enum id.
    flattenJsonSchema.mockResolvedValue({ ok: true, messages: [], errors: [], fieldList: [] })

    draftStoreState.ruleSetDraftState = {
      resumeStepId: null,
      draft: {
        runName: 'Orders',
        file1SystemEnumId: 'SHOPIFY',
        file1SystemLabel: 'Shopify',
        file1FileTypeEnumId: 'DftCsv',
        file1PrimaryIdExpression: ['orderId'],
        file2SystemEnumId: 'OMS',
        file2SystemLabel: 'HotWax',
        file2FileTypeEnumId: 'DftCsv',
        file2PrimaryIdExpression: ['orderId'],
        rules: [],
      },
    }

    const wrapper = mount(RuleSetBoard)
    await flushPromises()

    expect(wrapper.text()).toContain('Shopify')
    expect(wrapper.text()).toContain('HotWax')

    wrapper.unmount()
  })

  // DAR-UI-044: "Stop flagging in rules board" opens the exclusion editor pre-filled. Nothing is
  // saved until the operator applies it — the board is where the filter is seen and confirmed.
  it('opens the exclusion editor pre-filled from a pending exclusion and saves nothing', async () => {
    listAutomationSourceOptions.mockResolvedValue({
      ok: true,
      systemRemotes: [{
        optionKey: 'gorjana_prod',
        systemMessageRemoteId: 'HOTWAX_ORDERS_API',
        sourceConfigId: 'gorjana_prod',
        systemEnumId: 'OMS_ORDER_ITEMS',
        supportsExcludeFilters: true,
        fieldOptions: [{ fieldPath: 'facilityId' }, { fieldPath: 'omsOrderId' }],
      }],
    })
    const draft = {
      runName: 'Order sync',
      file1SystemEnumId: 'OMS_ORDER_ITEMS',
      file1SourceTypeEnumId: 'AUT_SRC_API',
      file1SystemMessageRemoteId: 'HOTWAX_ORDERS_API',
      file1SourceConfigId: 'gorjana_prod',
      file1PrimaryIdExpression: ['omsOrderId'],
      file1ExcludeFilters: [],
      file2SystemEnumId: 'NETSUITE_SUITEQL',
      file2SourceTypeEnumId: 'AUT_SRC_API',
      file2PrimaryIdExpression: ['orderId'],
      rules: [],
    }
    draftStoreState.ruleSetDraftState = { resumeStepId: null, draft }
    draftStoreState.pendingExclusion = { fileSide: 'FILE_1', fieldExpression: 'facilityId', operator: 'EXCLUDE_IN', values: ['_NA_'] }

    const wrapper = mount(RuleSetBoard)
    await flushPromises()

    expect(wrapper.find('[data-testid="ruleset-exclusion-popover"]').exists()).toBe(true)
    expect((wrapper.get('[data-testid="ruleset-exclusion-field"]').element as HTMLInputElement).value).toBe('facilityId')
    expect(wrapper.get('[data-testid="ruleset-exclusion-popover"]').text()).toContain('_NA_')
    expect(draft.file1ExcludeFilters).toEqual([])
    expect(draftStoreState.pendingExclusion).toBeNull()
  })
})

// DAR-UI-064: a NetSuite SuiteQL side has no remote; its query's projection is its field list.
describe('RuleSetBoard with SuiteQL query sides', () => {
  beforeEach(() => {
    listAutomationSourceOptions.mockReset()
    draftStoreState.ruleSetDraftState = null
    draftStoreState.pendingExclusion = null
  })

  it('lists each side from its query row', async () => {
    listAutomationSourceOptions.mockResolvedValue({
      ok: true,
      systemRemotes: [],
      sourceConfigs: [
        { sourceConfigId: 'NS_WARRANTY_CLAIM', systemEnumId: 'NETSUITE_SUITEQL',
          fieldOptions: [{ fieldPath: '$.records[*].returnId' }, { fieldPath: '$.records[*].amount' }] },
        { sourceConfigId: 'NS_RETURN_MEMO', systemEnumId: 'NETSUITE_SUITEQL',
          fieldOptions: [{ fieldPath: '$.records[*].returnId' }, { fieldPath: '$.records[*].amount' }, { fieldPath: '$.records[*].status' }] },
      ],
    })
    draftStoreState.ruleSetDraftState = { resumeStepId: null, draft: {
      runName: 'Warranty claims - credit memos',
      file1SystemEnumId: 'NETSUITE_SUITEQL', file1SourceTypeEnumId: 'AUT_SRC_API', file1SourceConfigId: 'NS_WARRANTY_CLAIM',
      file1PrimaryIdExpression: ['$.records[*].returnId'],
      file2SystemEnumId: 'NETSUITE_SUITEQL', file2SourceTypeEnumId: 'AUT_SRC_API', file2SourceConfigId: 'NS_RETURN_MEMO',
      file2PrimaryIdExpression: ['$.records[*].returnId'],
      rules: [],
    } }

    const wrapper = mount(RuleSetBoard)
    await flushPromises()

    expect(wrapper.get('[data-testid="ruleset-field-list-file1"]').text()).toContain('amount')
    expect(wrapper.get('[data-testid="ruleset-field-list-file2"]').text()).toContain('status')
  })

  it('names the side in a pre-action field when both sides are the same system', async () => {
    listAutomationSourceOptions.mockResolvedValue({ ok: true, systemRemotes: [], sourceConfigs: [
      { sourceConfigId: 'NS_WARRANTY_CLAIM', systemEnumId: 'NETSUITE_SUITEQL', fieldOptions: [{ fieldPath: '$.records[*].amount' }] },
      { sourceConfigId: 'NS_RETURN_MEMO', systemEnumId: 'NETSUITE_SUITEQL', fieldOptions: [{ fieldPath: '$.records[*].amount' }] },
    ] })
    draftStoreState.ruleSetDraftState = { resumeStepId: null, draft: {
      runName: 'Warranty claims - credit memos',
      file1SystemEnumId: 'NETSUITE_SUITEQL', file1SourceTypeEnumId: 'AUT_SRC_API', file1SourceConfigId: 'NS_WARRANTY_CLAIM',
      file1PrimaryIdExpression: ['$.records[*].amount'],
      file2SystemEnumId: 'NETSUITE_SUITEQL', file2SourceTypeEnumId: 'AUT_SRC_API', file2SourceConfigId: 'NS_RETURN_MEMO',
      file2PrimaryIdExpression: ['$.records[*].amount'],
      // A draft rule carries its paths at the top level, as savedRunRuleToDraftRule maps them (OC222: one missing them is listed, not drawn).
      rules: [{ id: 'r1', ruleId: 'r1', sequenceNum: 1, ruleType: 'FIELD_COMPARISON', enabled: 'Y', ruleText: 'amount = amount',
        file1FieldPath: '$.records[*].amount', file2FieldPath: '$.records[*].amount', operator: '=',
        expression: JSON.stringify({ type: 'FIELD_COMPARISON', file1FieldPath: '$.records[*].amount', file2FieldPath: '$.records[*].amount', operator: '=' }) }],
    } }
    const wrapper = mount(RuleSetBoard, { attachTo: document.body })
    await flushPromises()
    await wrapper.get('[data-testid="ruleset-rule-operator-r1"]').trigger('click')
    // DAR-OPS-029 U08: "add" is the plus icon, never a typed "+".
    const add = wrapper.get('[data-testid="ruleset-rule-add-pre-action"]')
    expect(add.find('svg[data-icon="plus"]').exists()).toBe(true)
    expect(add.text()).toBe('')
    await add.trigger('click')
    await flushPromises()

    expect(wrapper.get('.ruleset-rule-popover').text()).toContain('(source 1)')

    // DAR-BE-126: one-way presence rules are their own operators.
    await wrapper.get('[data-testid="ruleset-rule-operator-select"]').trigger('click')
    const operators = wrapper.findAll('[data-testid="app-select-option"]').map((option) => option.attributes('data-option-value'))
    expect(operators).toEqual(expect.arrayContaining(['requires', 'required by', 'all in', 'contains all']))
  })
})

// DAR-UI-047: Escape on an open popover must close the popover, not abort the create-run workflow (which
// discarded the whole draft). App.vue dispatches this cancelable request before aborting; the board claims it.
describe('RuleSetBoard and the workflow Escape', () => {
  const apiDraft = () => ({
    runName: 'Order sync',
    file1SystemEnumId: 'OMS_ORDER_ITEMS',
    file1SourceTypeEnumId: 'AUT_SRC_API',
    file1SystemMessageRemoteId: 'HOTWAX_ORDERS_API',
    file1SourceConfigId: 'gorjana_prod',
    file1PrimaryIdExpression: ['omsOrderId'],
    file1ExcludeFilters: [],
    file2SystemEnumId: 'NETSUITE_SUITEQL',
    file2SourceTypeEnumId: 'AUT_SRC_API',
    file2PrimaryIdExpression: ['orderId'],
    rules: [{ id: 'r1', ruleId: 'r1', sequenceNum: 1, file1FieldPath: 'omsOrderId', file2FieldPath: 'orderId', operator: '=', preActions: [] }],
  })

  beforeEach(() => {
    listAutomationSourceOptions.mockReset()
    listAutomationSourceOptions.mockResolvedValue({
      ok: true,
      systemRemotes: [{
        optionKey: 'gorjana_prod',
        systemMessageRemoteId: 'HOTWAX_ORDERS_API',
        sourceConfigId: 'gorjana_prod',
        systemEnumId: 'OMS_ORDER_ITEMS',
        supportsExcludeFilters: true,
        fieldOptions: [{ fieldPath: 'facilityId' }, { fieldPath: 'omsOrderId' }],
      }],
    })
    draftStoreState.pendingExclusion = null
  })

  function requestCancel(): Event {
    const request = new Event(WORKFLOW_CANCEL_REQUEST_EVENT, { cancelable: true })
    document.dispatchEvent(request)
    return request
  }

  it('closes an open filter popover and claims the Escape', async () => {
    draftStoreState.ruleSetDraftState = { resumeStepId: null, draft: apiDraft() }
    draftStoreState.pendingExclusion = { fileSide: 'FILE_1', fieldExpression: 'facilityId', operator: 'EXCLUDE_IN', values: ['_NA_'] }
    const wrapper = mount(RuleSetBoard, { attachTo: document.body })
    await flushPromises()
    expect(wrapper.find('[data-testid="ruleset-exclusion-popover"]').exists()).toBe(true)

    const later = vi.fn()
    document.addEventListener(WORKFLOW_CANCEL_REQUEST_EVENT, later)
    const request = requestCancel()
    await flushPromises()

    expect(request.defaultPrevented).toBe(true)
    expect(later).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="ruleset-exclusion-popover"]').exists()).toBe(false)
    document.removeEventListener(WORKFLOW_CANCEL_REQUEST_EVENT, later)
  })

  it('closes an open rule editor and claims the Escape', async () => {
    draftStoreState.ruleSetDraftState = { resumeStepId: null, draft: apiDraft() }
    const wrapper = mount(RuleSetBoard, { attachTo: document.body })
    await flushPromises()
    await wrapper.get('[data-testid="ruleset-rule-operator-r1"]').trigger('click')
    expect(wrapper.find('.ruleset-rule-popover').exists()).toBe(true)

    const request = requestCancel()
    await flushPromises()

    expect(request.defaultPrevented).toBe(true)
    expect(wrapper.find('.ruleset-rule-popover').exists()).toBe(false)
  })

  it('leaves the Escape to the workflow when no popover is open', async () => {
    draftStoreState.ruleSetDraftState = { resumeStepId: null, draft: apiDraft() }
    mount(RuleSetBoard, { attachTo: document.body })
    await flushPromises()

    expect(requestCancel().defaultPrevented).toBe(false)
  })
})

// DAR-BE-210: run notifications show a rule's name instead of its formula. The board rewrites the draft's rules on
// every change, so a name it does not carry is a name the next save silently drops.
describe('RuleSetBoard rule names', () => {
  type DraftRule = { ruleId?: string, ruleName?: string | null }
  const namedDraft = () => ({
    runName: 'Order sync',
    file1SystemEnumId: 'OMS',
    file1FileTypeEnumId: 'DftCsv',
    file1PrimaryIdExpression: ['isFulfilled'],
    file2SystemEnumId: 'NETSUITE',
    file2FileTypeEnumId: 'DftCsv',
    file2PrimaryIdExpression: ['isCompleted'],
    rules: [
      { ruleId: 'r1', sequenceNum: 1, file1FieldPath: 'isFulfilled', file2FieldPath: 'isCompleted', operator: '=', ruleName: 'Fulfillment Sync' },
      { ruleId: 'r2', sequenceNum: 2, file1FieldPath: 'status', file2FieldPath: 'state', operator: '=', ruleName: 'Status' },
      { ruleId: 'r3', sequenceNum: 3, file1FieldPath: 'total', file2FieldPath: 'amount', operator: '=' },
    ],
  })
  const draftRules = () => (draftStoreState.ruleSetDraftState?.draft as { rules: DraftRule[] }).rules
  const ruleById = (ruleId: string) => draftRules().find((rule) => rule.ruleId === ruleId)

  beforeEach(() => {
    listAutomationSourceOptions.mockReset()
    listAutomationSourceOptions.mockResolvedValue({ ok: true, systemRemotes: [] })
    draftStoreState.pendingExclusion = null
    draftStoreState.ruleSetDraftState = { resumeStepId: null, draft: namedDraft() }
  })

  async function editName(wrapper: ReturnType<typeof mount>, ruleId: string, name: string): Promise<void> {
    await wrapper.get(`[data-testid="ruleset-rule-operator-${ruleId}"]`).trigger('click')
    await wrapper.get('[data-testid="ruleset-rule-name-input"]').setValue(name)
    await wrapper.get('[data-testid="ruleset-rule-apply"]').trigger('click')
    await flushPromises()
  }

  it('shows the name with the formula as placeholder, and saves an edit without touching other names', async () => {
    const wrapper = mount(RuleSetBoard, { attachTo: document.body })
    await flushPromises()
    await wrapper.get('[data-testid="ruleset-rule-operator-r1"]').trigger('click')

    const input = wrapper.get<HTMLInputElement>('[data-testid="ruleset-rule-name-input"]')
    expect(input.element.value).toBe('Fulfillment Sync')
    expect(input.attributes('placeholder')).toBe('isFulfilled = isCompleted')
    expect(input.attributes('maxlength')).toBe('60')

    await input.setValue('Order Match')
    await wrapper.get('[data-testid="ruleset-rule-apply"]').trigger('click')
    await flushPromises()

    expect(ruleById('r1')?.ruleName).toBe('Order Match')
    expect(ruleById('r2')?.ruleName).toBe('Status')
    expect(ruleById('r3')).not.toHaveProperty('ruleName')
  })

  it('records a blanked name as a clear, and leaves a never-named rule unnamed', async () => {
    const wrapper = mount(RuleSetBoard, { attachTo: document.body })
    await flushPromises()

    await editName(wrapper, 'r1', '  ')
    await editName(wrapper, 'r3', '')

    expect(ruleById('r1')?.ruleName).toBe('')
    expect(ruleById('r3')).not.toHaveProperty('ruleName')
  })
})

// Aditi 2026-11-28 (DAR-OPS-029 U08): the ghost rule is a still dashed line. Motion confirms, never decorates, so the
// board runs no animation of its own; its transitions answer hover and selection only.
describe('RuleSetBoard motion', () => {
  it('runs no animation and defines no keyframes', () => {
    const source = readFileSync(resolve(__dirname, '../RuleSetBoard.vue'), 'utf8')
    const style = source.slice(source.indexOf('<style'))
    expect(style).not.toMatch(/(?<![\w-])animation(-name)?\s*:/)
    expect(style).not.toMatch(/@keyframes\b/)
    expect(style).toMatch(/\.ruleset-editor-line--ghost\s*\{[^}]*stroke-dasharray/)
  })
})
