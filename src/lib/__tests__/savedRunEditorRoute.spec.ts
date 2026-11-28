import { describe, expect, it } from 'vitest'
import { buildRuleSetDraft, storedExtractOptions } from '../savedRunEditorRoute'
import { buildRuleSetRulePayloads, buildSaveRuleSetRunPayload, missingPathRefusal, rulesMissingAPath, savedRunRuleToDraftRule } from '../reconciliationRuleSetDraft'
import type { SavedRunRule, SavedRunSummary, SavedRunSystemOption } from '../api/types'

function createSystemOption(overrides: Partial<SavedRunSystemOption> = {}): SavedRunSystemOption {
  return {
    enumId: 'OMS',
    fileSide: 'FILE_1',
    ...overrides,
  }
}

function createSavedRun(overrides: Partial<SavedRunSummary> = {}): SavedRunSummary {
  return {
    savedRunId: 'RS_TEST',
    runName: 'Test Run',
    requiresSystemSelection: false,
    systemOptions: [
      createSystemOption({ enumId: 'OMS', fileSide: 'FILE_1' }),
      createSystemOption({ enumId: 'SHOPIFY', fileSide: 'FILE_2' }),
    ],
    ...overrides,
  }
}

describe('buildRuleSetDraft', () => {
  // DAR-UI-148: a run's stored options load into its draft, so the manager shows them and every save sends them back.
  it('loads each side\'s stored extract options, and a save sends them back', () => {
    const row = createSavedRun({
      systemOptions: [
        createSystemOption({ enumId: 'OMS_GQL', fileSide: 'FILE_1', idFieldExpression: 'externalId', extractParametersJson: '{"withOrderItems":true}' }),
        createSystemOption({ enumId: 'SHOPIFY', fileSide: 'FILE_2', idFieldExpression: 'legacyResourceId', extractParametersJson: null }),
      ],
    })
    const draft = buildRuleSetDraft(row)!
    expect(draft.file1ExtractOptions).toEqual({ withOrderItems: true })
    expect(draft.file2ExtractOptions).toBeUndefined()
    const payload = buildSaveRuleSetRunPayload(draft)
    expect(payload.file1ExtractOptions).toEqual({ withOrderItems: true })
    expect('file2ExtractOptions' in payload).toBe(false)
  })

  it('reads only boolean and text values from stored options, and nothing from unreadable JSON', () => {
    expect(storedExtractOptions(createSystemOption({ extractParametersJson: '{"a":true,"b":"x","c":3,"d":null}' }))).toEqual({ a: true, b: 'x' })
    expect(storedExtractOptions(createSystemOption({ extractParametersJson: '{not json' }))).toBeUndefined()
    expect(storedExtractOptions(createSystemOption({ extractParametersJson: '[1]' }))).toBeUndefined()
    expect(storedExtractOptions(createSystemOption({ extractParametersJson: '  ' }))).toBeUndefined()
    expect(storedExtractOptions(undefined)).toBeUndefined()
  })

  it('hydrates composite primary-key arrays from idFieldExpressions', () => {
    const row = createSavedRun({
      systemOptions: [
        createSystemOption({
          enumId: 'OMS',
          fileSide: 'FILE_1',
          idFieldExpression: undefined,
          idFieldExpressions: ['return_id', 'product_id'],
        }),
        createSystemOption({
          enumId: 'SHOPIFY',
          fileSide: 'FILE_2',
          idFieldExpression: undefined,
          idFieldExpressions: ['shopify_return_id', 'shopify_product_id'],
        }),
      ],
    })

    const draft = buildRuleSetDraft(row)

    expect(draft).not.toBeNull()
    expect(draft?.file1PrimaryIdExpression).toEqual(['return_id', 'product_id'])
    expect(draft?.file2PrimaryIdExpression).toEqual(['shopify_return_id', 'shopify_product_id'])
  })

  // Endpoint-level systems (SHOPIFY_RETURN_REFS, OMS_RETURNS) carry a `label` that names the
  // ENDPOINT, so the manager page's System card reads the family name off systemParentLabel instead
  // (see ReconciliationRuleSetManagerPage.systemTitle). Dropping it here silently reverted that card
  // to the endpoint name, which is the bug the field exists to fix.
  it('threads systemParentLabel through for endpoint-level systems', () => {
    const row = createSavedRun({
      systemOptions: [
        createSystemOption({
          enumId: 'SHOPIFY_RETURN_REFS',
          fileSide: 'FILE_1',
          label: 'Shopify Order Return References',
          systemParentEnumId: 'SHOPIFY',
          systemParentLabel: 'Shopify',
          idFieldExpression: '$.records[*].refundOrReturnId',
        }),
        createSystemOption({
          enumId: 'OMS_RETURNS',
          fileSide: 'FILE_2',
          label: 'HotWax Returns (Reconciliation API)',
          systemParentEnumId: 'OMS',
          systemParentLabel: 'HotWax',
          idFieldExpression: '$.records[*].externalId',
        }),
      ],
    })

    const draft = buildRuleSetDraft(row)

    expect(draft?.file1SystemParentLabel).toBe('Shopify')
    expect(draft?.file2SystemParentLabel).toBe('HotWax')
    // The endpoint label is still carried — the Schema card shows it.
    expect(draft?.file1SystemLabel).toBe('Shopify Order Return References')
    expect(draft?.file2SystemLabel).toBe('HotWax Returns (Reconciliation API)')
  })

  it('falls back to a single-element array for legacy single-field idFieldExpression', () => {
    const row = createSavedRun({
      systemOptions: [
        createSystemOption({ enumId: 'OMS', fileSide: 'FILE_1', idFieldExpression: 'order_id' }),
        createSystemOption({ enumId: 'SHOPIFY', fileSide: 'FILE_2', idFieldExpression: 'shopify_order_id' }),
      ],
    })

    const draft = buildRuleSetDraft(row)

    expect(draft).not.toBeNull()
    expect(draft?.file1PrimaryIdExpression).toEqual(['order_id'])
    expect(draft?.file2PrimaryIdExpression).toEqual(['shopify_order_id'])
  })

  // DAR-UI-064: the draft is what a rules save sends back, so it must carry the stored name, not the display label.
  it('keeps the run name when the run also has a description', () => {
    const row = createSavedRun({
      runName: 'Invoices - Etail id',
      description: 'Every NetSuite invoice carries the Shopify order id.',
      scopeMode: 'EVALUATE',
      systemOptions: [createSystemOption({ enumId: 'NETSUITE_SUITEQL', fileSide: 'FILE_1', idFieldExpression: 'tranId' })],
    })

    expect(buildRuleSetDraft(row)?.runName).toBe('Invoices - Etail id')
    expect(buildRuleSetDraft(createSavedRun({ ...row, runName: '' }))?.runName).toBe('Every NetSuite invoice carries the Shopify order id.')
  })

  // A single-sided run (scopeMode EVALUATE, DAR-BE-049) has one source and no FILE_2. Requiring a
  // second side made this return null, and a null draft is what sent the settings gear down
  // buildSavedRunEditorRoute's mapping branch, where it asked for a ReconciliationMapping that has
  // never existed and rendered "Mapping '<ruleSetId>' was not found."
  it('builds a one-sided draft when scopeMode is EVALUATE', () => {
    const row = createSavedRun({
      scopeMode: 'EVALUATE',
      systemOptions: [
        createSystemOption({
          enumId: 'NETSUITE_SUITEQL',
          fileSide: 'FILE_1',
          idFieldExpression: 'internalId',
        }),
      ],
    })

    const draft = buildRuleSetDraft(row)

    expect(draft).not.toBeNull()
    expect(draft?.file1SystemEnumId).toBe('NETSUITE_SUITEQL')
    expect(draft?.file1PrimaryIdExpression).toEqual(['internalId'])
    expect(draft?.scopeMode).toBe('EVALUATE')
  })

  it('leaves every file2 field empty on a one-sided draft rather than echoing file1', () => {
    const row = createSavedRun({
      scopeMode: 'EVALUATE',
      systemOptions: [
        createSystemOption({ enumId: 'NETSUITE_SUITEQL', fileSide: 'FILE_1', idFieldExpression: 'internalId' }),
      ],
    })

    const draft = buildRuleSetDraft(row)

    expect(draft?.file2SystemEnumId).toBe('')
    expect(draft?.file2PrimaryIdExpression).toEqual([])
    expect(draft?.file2SourceConfigId).toBeUndefined()
  })

  // The whole reason scopeMode had to reach the wire rather than be inferred from the option count.
  // "One system option" is also what a two-sided run looks like when its FILE_2 has gone missing,
  // and rendering that as a valid one-sided run turns a loud failure into a silent wrong answer.
  it('returns null for a single source when scopeMode is not EVALUATE', () => {
    const row = createSavedRun({
      scopeMode: 'COMPARE',
      systemOptions: [
        createSystemOption({ enumId: 'OMS', fileSide: 'FILE_1', idFieldExpression: 'order_id' }),
      ],
    })

    expect(buildRuleSetDraft(row)).toBeNull()
  })

  it('returns null for a single source when scopeMode is absent', () => {
    const row = createSavedRun({
      systemOptions: [
        createSystemOption({ enumId: 'OMS', fileSide: 'FILE_1', idFieldExpression: 'order_id' }),
      ],
    })

    expect(buildRuleSetDraft(row)).toBeNull()
  })

  it('still requires a primary id on the one side an EVALUATE run does have', () => {
    const row = createSavedRun({
      scopeMode: 'EVALUATE',
      systemOptions: [
        createSystemOption({ enumId: 'NETSUITE_SUITEQL', fileSide: 'FILE_1', idFieldExpression: undefined }),
      ],
    })

    expect(buildRuleSetDraft(row)).toBeNull()
  })

  it('returns null when a side has neither idFieldExpression nor idFieldExpressions', () => {
    const row = createSavedRun({
      systemOptions: [
        createSystemOption({ enumId: 'OMS', fileSide: 'FILE_1', idFieldExpression: undefined, idFieldExpressions: undefined }),
        createSystemOption({ enumId: 'SHOPIFY', fileSide: 'FILE_2', idFieldExpression: 'shopify_order_id' }),
      ],
    })

    const draft = buildRuleSetDraft(row)

    expect(draft).toBeNull()
  })

  it('hydrates persisted exclusion filters for both sides', () => {
    // FINAL-REVIEW CRITICAL 2. This is the ONLY converter from a loaded saved run into a rule-set
    // draft. Dropping these keys made the manager card render an em dash for a configured run, left
    // every board mark unset, and — worst — let RuleSetBoard.applyExclusionEdit compute `others` from
    // an empty list, so saving one edited exclusion deleted the rest of that side.
    const row = createSavedRun({
      systemOptions: [
        createSystemOption({ enumId: 'OMS', fileSide: 'FILE_1', idFieldExpression: 'order_id' }),
        createSystemOption({ enumId: 'SHOPIFY', fileSide: 'FILE_2', idFieldExpression: 'shopify_order_id' }),
      ],
      file1ExcludeFilters: [
        { fieldExpression: '$.records[*].salesChannelEnumId', operator: 'EXCLUDE_IN', values: ['POS_SALES_CHANNEL'] },
        { fieldExpression: '$.records[*].statusId', operator: 'EXCLUDE_IN', values: ['ORDER_CANCELLED'] },
      ],
      file2ExcludeFilters: [
        { fieldExpression: '$.records[*].test', operator: 'EXCLUDE_IN', values: ['A', 'B'] },
      ],
    })

    const draft = buildRuleSetDraft(row)

    expect(draft?.file1ExcludeFilters).toEqual(row.file1ExcludeFilters)
    expect(draft?.file2ExcludeFilters).toEqual(row.file2ExcludeFilters)
  })

  it('leaves an absent exclusion key undefined rather than defaulting it to an empty array', () => {
    // `[]` is the wire signal for "clear this side". Merely opening a run must never send it.
    const row = createSavedRun({
      systemOptions: [
        createSystemOption({ enumId: 'OMS', fileSide: 'FILE_1', idFieldExpression: 'order_id' }),
        createSystemOption({ enumId: 'SHOPIFY', fileSide: 'FILE_2', idFieldExpression: 'shopify_order_id' }),
      ],
      file2ExcludeFilters: [],
    })

    const draft = buildRuleSetDraft(row)

    expect(draft?.file1ExcludeFilters).toBeUndefined()
    expect(draft?.file2ExcludeFilters).toEqual([])
  })

  // DAR-BE-210: a saved name survives load -> save untouched; an older backend's nameless rule sends no name at all.
  it('round-trips a rule name from a saved run back onto the save payload', () => {
    const row = createSavedRun({
      systemOptions: [
        createSystemOption({ enumId: 'OMS', fileSide: 'FILE_1', idFieldExpression: 'orderId' }),
        createSystemOption({ enumId: 'NETSUITE', fileSide: 'FILE_2', idFieldExpression: 'orderId' }),
      ],
      rules: [
        { ruleId: 'R1', sequenceNum: 1, file1FieldPath: 'isFulfilled', file2FieldPath: 'isCompleted', operator: '=', ruleName: 'Fulfillment Sync' },
        { ruleId: 'R2', sequenceNum: 2, file1FieldPath: 'status', file2FieldPath: 'state', operator: '=' },
      ],
    })

    const draft = buildRuleSetDraft(row)
    if (!draft) throw new Error('Expected a draft')
    const [named, unnamed] = buildRuleSetRulePayloads(draft)

    expect(named?.ruleName).toBe('Fulfillment Sync')
    expect(unnamed).not.toHaveProperty('ruleName')
  })
})

// DAR-OPS-029 S99-101 (OC222). One stored-rule mapper (reconciliationRuleSetDraft's); a rule missing a path is kept, so the
// board can mark it and a save refuses instead of deleting it.
describe('stored rules with a blank path (OC222)', () => {
  const stored = [
    { ruleId: 'R1', file1FieldPath: 'orderId', file2FieldPath: 'id', operator: '=', sequenceNum: 1 },
    { ruleId: 'R2', file1FieldPath: '  ', file2FieldPath: 'total', operator: '=', sequenceNum: 2, ruleName: 'Totals' },
    { ruleId: 'R3', file1FieldPath: 'sku', file2FieldPath: undefined, operator: ' > ', sequenceNum: 3 },
  ]
  const run = () => createSavedRun({
    rules: stored,
    systemOptions: [
      createSystemOption({ enumId: 'OMS', fileSide: 'FILE_1', idFieldExpression: 'orderId' }),
      createSystemOption({ enumId: 'SHOPIFY', fileSide: 'FILE_2', idFieldExpression: 'id' }),
    ],
  } as Partial<SavedRunSummary>)

  it('keeps every stored rule, a blank or whitespace path as an empty one, exactly as the single mapper maps it', () => {
    const draft = buildRuleSetDraft(run())!
    expect(draft.rules?.map((rule) => [rule.ruleId, rule.file1FieldPath, rule.file2FieldPath])).toEqual([
      ['R1', 'orderId', 'id'], ['R2', '', 'total'], ['R3', 'sku', ''],
    ])
    expect(draft.rules).toEqual(stored.map((rule, index) => savedRunRuleToDraftRule(rule as SavedRunRule, index)))
    expect(draft.rules?.[2]?.operator).toBe('>')
  })

  it('names the rules missing a path, and a save refuses rather than dropping them', () => {
    const draft = buildRuleSetDraft(run())!
    expect(rulesMissingAPath(draft).map((rule) => rule.sequenceNum)).toEqual([2, 3])
    expect(missingPathRefusal(rulesMissingAPath(draft))).toBe('Rules #2 (Totals) and #3 need a field on both sides. Draw them again or delete them, then save.')
    expect(missingPathRefusal(rulesMissingAPath({ ...draft, rules: draft.rules?.slice(0, 2) }))).toBe('Rule #2 (Totals) needs a field on both sides. Draw it again or delete it, then save.')
    expect(() => buildSaveRuleSetRunPayload(draft)).toThrow(/need a field on both sides/)
    expect(() => buildRuleSetRulePayloads({ ...draft, rules: draft.rules?.slice(0, 1) })).not.toThrow()
  })
})
