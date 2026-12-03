import { describe, expect, it } from 'vitest'
import type { GeneratedOutputDifferenceRow } from '../api/types'
import {
  ALL_RULE_FILTER_KEY,
  BASE_RULE_FILTER_KEY,
  DIFF_BUCKET_ORDER,
  buildDiffDetailPayload,
  buildPageRow,
  createEmptyDiffBucketCounts,
  isJsonCollapseValue,
  normalizeDiffBucketSelection,
  normalizeServerBucketCounts,
  normalizeServerRuleOption,
  parseDiffData,
  stringifyDiffJson,
} from '../runResultDiffDetails'

describe('runResultDiffDetails', () => {
  it('exposes the canonical bucket order and filter keys', () => {
    expect(DIFF_BUCKET_ORDER).toEqual(['file-1', 'file-2', 'rule', 'duplicate'])
    expect(ALL_RULE_FILTER_KEY).toBe('all')
    expect(BASE_RULE_FILTER_KEY).toBe('base-diff')
  })

  it('createEmptyDiffBucketCounts returns zeroed counts for every bucket', () => {
    expect(createEmptyDiffBucketCounts()).toEqual({ 'file-1': 0, 'file-2': 0, rule: 0, duplicate: 0 })
  })

  it('normalizeDiffBucketSelection preserves canonical order regardless of input order', () => {
    expect(normalizeDiffBucketSelection(['rule', 'file-1'])).toEqual(['file-1', 'rule'])
    expect(normalizeDiffBucketSelection([])).toEqual([])
  })

  it('stringifyDiffJson pretty-prints JSON strings, objects, and falls back on invalid input', () => {
    expect(stringifyDiffJson(null)).toBe('')
    expect(stringifyDiffJson('{"a":1}')).toBe('{\n  "a": 1\n}')
    expect(stringifyDiffJson('not json')).toBe('not json')
    expect(stringifyDiffJson({ a: 1 })).toBe('{\n  "a": 1\n}')
  })

  it('isJsonCollapseValue accepts only non-null objects', () => {
    expect(isJsonCollapseValue({ a: 1 })).toBe(true)
    expect(isJsonCollapseValue([1])).toBe(true)
    expect(isJsonCollapseValue(null)).toBe(false)
    expect(isJsonCollapseValue('text')).toBe(false)
  })

  it('parseDiffData parses JSON strings and passes through everything else', () => {
    expect(parseDiffData('{"order_id":"1001"}')).toEqual({ order_id: '1001' })
    expect(parseDiffData('not json')).toBe('not json')
    expect(parseDiffData({ raw: true })).toEqual({ raw: true })
  })

  it('buildDiffDetailPayload returns parsed data when present', () => {
    expect(buildDiffDetailPayload({}, { order_id: '1001' })).toEqual({ order_id: '1001' })
  })

  const RAILS_LABELS = { file1Label: 'HotWax', file2Label: 'Shopify' }

  it('buildDiffDetailPayload reads a mismatch like a record: what differs, then each system\'s record', () => {
    const payload = buildDiffDetailPayload(
      {
        diffType: 'FIELD_MISMATCH',
        compareScopeId: '100160',
        primaryId: '18944551977129',
        field: 'isCompleted = isFulfilled',
        file1Value: 'Y',
        file2Value: 'N',
        ids: '{"file1":{"orderId":"HW1001"},"file2":{"id":"18944551977129"}}',
        sideRecords: '{"file1":{"isCompleted":"Y","statusId":"ORDER_COMPLETED"},"file2":{"isFulfilled":"N"}}',
        ruleId: '100160',
        severity: 'WARN',
        message: 'Field comparison failed: isCompleted = isFulfilled',
      },
      null,
      RAILS_LABELS,
    )
    expect(payload).toEqual({
      'isCompleted = isFulfilled': { HotWax: 'Y', Shopify: 'N' },
      HotWax: { isCompleted: 'Y', statusId: 'ORDER_COMPLETED' },
      Shopify: { isFulfilled: 'N' },
    })
    expect(Object.keys(payload as object)).toEqual(['isCompleted = isFulfilled', 'HotWax', 'Shopify'])
  })

  it('buildDiffDetailPayload falls back to the ids when the row carries no records', () => {
    expect(
      buildDiffDetailPayload(
        {
          diffType: 'FIELD_MISMATCH',
          field: 'grand_total = total_amount',
          file1Value: '89.89',
          file2Value: '90.32',
          ids: '{"file1":{"orderId":"HW1"},"file2":{"id":"6678"}}',
        },
        null,
        RAILS_LABELS,
      ),
    ).toEqual({
      'grand_total = total_amount': { HotWax: '89.89', Shopify: '90.32' },
      HotWax: { orderId: 'HW1' },
      Shopify: { id: '6678' },
    })
  })

  it('buildDiffDetailPayload tells two sides of one system apart', () => {
    expect(
      buildDiffDetailPayload({ field: 'a = b', file1Value: '1', file2Value: '2' }, null, {
        file1Label: 'HotWax',
        file2Label: 'HotWax',
      }),
    ).toEqual({ 'a = b': { 'HotWax (file 1)': '1', 'HotWax (file 2)': '2' } })
  })

  it('buildDiffDetailPayload keeps a rule message when the rule names no field', () => {
    expect(
      buildDiffDetailPayload({ diffType: 'BUSINESS_RULE_DIFF', message: 'Order total exceeds credit' }, null, RAILS_LABELS),
    ).toEqual({ rule: 'Order total exceeds credit' })
  })

  it('buildDiffDetailPayload returns null when there is nothing to show', () => {
    expect(buildDiffDetailPayload({}, '   ')).toBeNull()
  })

  it('buildPageRow keeps server classification and rebuilds the detail payload', () => {
    const serverRow = {
      rowKey: 'file-1-1001-0',
      recordId: '1001',
      bucket: 'file-1',
      ruleFilterKey: 'base-diff',
      ruleId: 'base-diff',
      ruleLabel: 'Base comparison',
      record: { id: '1001', data: '{"order_id":"1001"}' },
    } as unknown as GeneratedOutputDifferenceRow

    expect(buildPageRow(serverRow)).toEqual({
      rowKey: 'file-1-1001-0',
      recordId: '1001',
      bucket: 'file-1',
      detailValue: { order_id: '1001' },
      ruleFilterKey: 'base-diff',
      ruleId: 'base-diff',
      ruleLabel: 'Base comparison',
    })
  })

  it('normalizeServerBucketCounts keeps known buckets and zeroes bad values', () => {
    expect(normalizeServerBucketCounts(undefined)).toEqual({ 'file-1': 0, 'file-2': 0, rule: 0, duplicate: 0 })
    expect(
      normalizeServerBucketCounts({ 'file-1': 3, 'file-2': Number.NaN, rule: 2, unknown: 9 }),
    ).toEqual({ 'file-1': 3, 'file-2': 0, rule: 2, duplicate: 0 })
    // OC52: a server from before the duplicate class sends no duplicate facet; it reads as none, never as missing.
    expect(normalizeServerBucketCounts({ 'file-1': 1, 'file-2': 0, rule: 4 }).duplicate).toBe(0)
    expect(normalizeServerBucketCounts({ 'file-1': 1, 'file-2': 0, rule: 1, duplicate: 3 }).duplicate).toBe(3)
  })

  it('normalizeServerRuleOption drops unknown bucket keys', () => {
    expect(
      normalizeServerRuleOption({
        key: 'order_id_match',
        label: 'Rule 1',
        detail: 'OMS order id = Shopify order id',
        count: 4,
        bucketKeys: ['rule', 'bogus', 'file-1'],
      }),
    ).toEqual({
      key: 'order_id_match',
      label: 'Rule 1',
      detail: 'OMS order id = Shopify order id',
      count: 4,
      bucketKeys: ['rule', 'file-1'],
    })
  })
})


describe('buildPageRow contradiction brief', () => {
  // A state-contradiction run writes the reason INTO the record (contradiction + contradictionBrief),
  // frozen at run time. The row carries it so the table can show it under the record id without
  // expanding the JSON — 57 findings otherwise look identical until each one is opened.
  it('lifts the written brief onto the row', () => {
    const row = buildPageRow({
      rowKey: 'r1',
      recordId: '77986655',
      bucket: 'file-1',
      ruleFilterKey: 'base',
      ruleId: '',
      ruleLabel: '',
      record: {
        data: JSON.stringify({
          internalId: '77986655',
          status: 'G',
          contradiction: 'NOT_SHIPPED',
          contradictionBrief: 'Status expects a shipment; none recorded',
        }),
      },
    } as never)

    expect(row.contradictionBrief).toBe('Status expects a shipment; none recorded')
  })

  it('leaves the brief undefined on a run that writes none', () => {
    const row = buildPageRow({
      rowKey: 'r1',
      recordId: '1001',
      bucket: 'file-1',
      ruleFilterKey: 'base',
      ruleId: '',
      ruleLabel: '',
      record: { data: JSON.stringify({ orderId: '1001' }) },
    } as never)

    expect(row.contradictionBrief).toBeUndefined()
  })

  // DAR-UI-044
  it('lifts a well-formed conclusion onto the row', () => {
    const conclusion = { code: 'CONC_NS_BACKORDERED', label: 'Backordered in NetSuite', systems: [], checks: [], question: null }
    const row = buildPageRow({
      rowKey: 'k', recordId: 'M1', bucket: 'file-2', ruleFilterKey: 'base-diff', ruleId: '', ruleLabel: '',
      record: { conclusion },
    } as unknown as GeneratedOutputDifferenceRow)
    expect(row.conclusion?.label).toBe('Backordered in NetSuite')
  })

  it('ignores a malformed conclusion rather than rendering garbage', () => {
    const row = buildPageRow({
      rowKey: 'k', recordId: 'M1', bucket: 'file-2', ruleFilterKey: 'base-diff', ruleId: '', ruleLabel: '',
      record: { conclusion: 'x' },
    } as unknown as GeneratedOutputDifferenceRow)
    expect(row.conclusion).toBeUndefined()
    const noLabel = buildPageRow({
      rowKey: 'k', recordId: 'M1', bucket: 'file-2', ruleFilterKey: 'base-diff', ruleId: '', ruleLabel: '',
      record: { conclusion: { code: 'X' } },
    } as unknown as GeneratedOutputDifferenceRow)
    expect(noLabel.conclusion).toBeUndefined()
  })

  it('lifts the order name for the collapsed row from the present side\'s record', () => {
    const row = buildPageRow({
      rowKey: 'k', recordId: 'M1', bucket: 'file-2', ruleFilterKey: 'base-diff', ruleId: '', ruleLabel: '',
      record: { data: '{"omsOrderName":"#GOR197263793"}' },
    } as unknown as GeneratedOutputDifferenceRow)
    expect(row.orderName).toBe('#GOR197263793')
  })

  // DAR-BE-157 (Aditi 2026-10-29: "for record ID use SKU"): a product row's key is a NetSuite id or DUPLICATE:id:product.
  it('labels a product row with its SKU, from either side, and leaves other rows alone', () => {
    const product = (data: Record<string, unknown>) => buildPageRow({
      rowKey: 'k', recordId: 'DUPLICATE:22139:M100880', bucket: 'file-1', ruleFilterKey: 'base-diff', ruleId: '', ruleLabel: '',
      record: { objectType: 'PRODUCT', data: JSON.stringify(data) },
    } as unknown as GeneratedOutputDifferenceRow)
    expect(product({ internalName: 'GORSDED-23-2100', productId: 'M100880' }).recordLabel).toBe('GORSDED-23-2100')
    expect(product({ sku: '271-010-185-G', id: '43649' }).recordLabel).toBe('271-010-185-G')
    expect(product({ productId: 'M117115' }).recordLabel).toBeUndefined()
    const line = buildPageRow({
      rowKey: 'k', recordId: 'M1', bucket: 'file-2', ruleFilterKey: 'base-diff', ruleId: '', ruleLabel: '',
      record: { objectType: 'ORDER_LINE_UNIT', data: '{"sku":"271-010-185-G"}' },
    } as unknown as GeneratedOutputDifferenceRow)
    expect(line.recordLabel).toBeUndefined()
  })
})

describe('buildPageRow side reads (DAR-UI-174)', () => {
  it("keeps a rule row's two records as each system read them, and only real records", () => {
    const pageRow = buildPageRow({
      rowKey: 'rule-1', recordId: '609667', bucket: 'rule', ruleFilterKey: '100051', ruleId: '100051', ruleLabel: 'returnMemoTotal = amount',
      record: { diffType: 'FIELD_MISMATCH', sideRecords: '{"file1":{"returnId":"609667","returnTotal":226},"file2":["not a record"]}' },
    } as unknown as GeneratedOutputDifferenceRow, { file1Label: 'HotWax returns', file2Label: 'NetSuite SuiteQL' })
    expect(pageRow.sideReads).toEqual({ file1: { returnId: '609667', returnTotal: 226 } })
    const plain = buildPageRow({ rowKey: 'r2', recordId: '1', bucket: 'file-1', ruleFilterKey: 'base-diff', ruleId: '', ruleLabel: '', record: {} } as unknown as GeneratedOutputDifferenceRow)
    expect(plain.sideReads).toBeUndefined()
  })
})
