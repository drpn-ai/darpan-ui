import { describe, expect, it } from 'vitest'
import {
  RUN_STAGE_SEQUENCE,
  formatRunStepDuration,
  isSingleSidedOutput,
  reconciliationStageLabel,
  runStatusTone,
  uncleanRunOutcome,
} from '../reconciliationDisplay'

describe('reconciliationStageLabel', () => {
  it('labels lifecycle stages with operator-friendly text', () => {
    expect(reconciliationStageLabel('RESOLVE')).toBe('Preparing run')
    expect(reconciliationStageLabel('COMPARE')).toBe('Comparing records')
    expect(reconciliationStageLabel('WRITE_OUTPUT')).toBe('Writing results')
    expect(reconciliationStageLabel('VERIFY')).toBe('Verifying differences')
    expect(reconciliationStageLabel('NOTIFY')).toBe('Sending notifications')
  })

  it('labels extract stages with the run system names when provided', () => {
    // A raw enum token on either side resolves to the system name the rest of the screen uses.
    expect(reconciliationStageLabel('EXTRACT_FILE1', 'SHOPIFY', 'OMS')).toBe('Extracting Shopify')
    expect(reconciliationStageLabel('EXTRACT_FILE2', 'SHOPIFY', 'OMS')).toBe('Extracting HotWax')
    expect(reconciliationStageLabel('EXTRACT_FILE1')).toBe('Extracting source 1')
    expect(reconciliationStageLabel('EXTRACT_FILE2')).toBe('Extracting source 2')
  })

  it('names the system an extract pulled from, not the endpoint it used', () => {
    // A run stamps the endpoint enum's description into its side labels, so the timeline read
    // 'Extracting Shopify Order Return References' -- the transport, not the system, and long
    // enough to push the duration and record count off the end of the row.
    expect(reconciliationStageLabel('EXTRACT_FILE1', 'Shopify Order Return References', 'HotWax Returns (Reconciliation API)'))
      .toBe('Extracting Shopify')
    expect(reconciliationStageLabel('EXTRACT_FILE2', 'Shopify Order Return References', 'HotWax Returns (Reconciliation API)'))
      .toBe('Extracting HotWax')
  })

  it('keeps the endpoint labels when both extracts hit the same system', () => {
    // Collapsing here would print 'Extracting HotWax' on both rows and leave the two extracts
    // indistinguishable in the timeline, which is worse than a long label.
    expect(reconciliationStageLabel('EXTRACT_FILE1', 'HotWax Returns (Reconciliation API)', 'HotWax Transfer Orders'))
      .toBe('Extracting HotWax Returns (Reconciliation API)')
    expect(reconciliationStageLabel('EXTRACT_FILE2', 'HotWax Returns (Reconciliation API)', 'HotWax Transfer Orders'))
      .toBe('Extracting HotWax Transfer Orders')
  })

  it('names the systems a verify step actually checked, from its own metrics', () => {
    // Three different verification passes share the VERIFY stage code, so two rows on one run read
    // identically unless each says which system it rechecked. The backend stamps the side labels it
    // used; the system name is resolved here, same as every other label on this screen.
    expect(reconciliationStageLabel('VERIFY', 'HotWax Returns (Reconciliation API)', 'Shopify Order Return References',
      '{"verifiedSystems":["Shopify Order Return References"]}')).toBe("Verifying Shopify's diffs")
    expect(reconciliationStageLabel('VERIFY', 'HotWax Returns (Reconciliation API)', 'Shopify Order Return References',
      '{"verifiedSystems":["HotWax Returns (Reconciliation API)"]}')).toBe("Verifying HotWax's diffs")
  })

  it('joins both systems when one verify pass checked both sides', () => {
    expect(reconciliationStageLabel('VERIFY', 'HotWax', 'Shopify',
      '{"verifiedSystems":["HotWax","Shopify"]}')).toBe("Verifying HotWax and Shopify's diffs")
  })

  it('tells the three verification passes apart by their own stage codes', () => {
    // The passes used to share one VERIFY code, so a run performing two of them rendered two rows
    // reading exactly the same. The code says WHICH check ran; metricsJson says on which systems.
    expect(reconciliationStageLabel('VERIFY_MISSING', 'HotWax', 'Shopify',
      '{"verifiedSystems":["Shopify"]}')).toBe("Verifying Shopify's diffs")
    expect(reconciliationStageLabel('VERIFY_EXCHANGE', 'HotWax', 'Shopify',
      '{"verifiedSystems":["HotWax","Shopify"]}')).toBe("Verifying HotWax and Shopify's exchange pairs")
    expect(reconciliationStageLabel('VERIFY_RETURNS', 'HotWax', 'Shopify',
      '{"verifiedSystems":["HotWax","Shopify"]}')).toBe("Verifying HotWax and Shopify's returns")
  })

  it('names each verification pass even when it recorded no systems', () => {
    expect(reconciliationStageLabel('VERIFY_MISSING')).toBe('Verifying differences')
    expect(reconciliationStageLabel('VERIFY_EXCHANGE')).toBe('Verifying exchange pairs')
    expect(reconciliationStageLabel('VERIFY_RETURNS')).toBe('Verifying returns')
  })

  it('still labels the retired shared code, which older runs stored', () => {
    expect(reconciliationStageLabel('VERIFY')).toBe('Verifying differences')
    expect(reconciliationStageLabel('VERIFY', 'HotWax', 'Shopify',
      '{"verifiedSystems":["Shopify"]}')).toBe("Verifying Shopify's diffs")
  })

  it('keeps the generic verify label when the step names no systems', () => {
    expect(reconciliationStageLabel('VERIFY')).toBe('Verifying differences')
    expect(reconciliationStageLabel('VERIFY', 'HotWax', 'Shopify', '{}')).toBe('Verifying differences')
    expect(reconciliationStageLabel('VERIFY', 'HotWax', 'Shopify', '{"verifiedSystems":[]}')).toBe('Verifying differences')
    // Malformed metrics must never blank out or crash a timeline row.
    expect(reconciliationStageLabel('VERIFY', 'HotWax', 'Shopify', 'not json')).toBe('Verifying differences')
  })

  it('falls back to the raw code for unknown stages and empty for blank input', () => {
    expect(reconciliationStageLabel('FUTURE_STAGE')).toBe('FUTURE_STAGE')
    expect(reconciliationStageLabel('')).toBe('')
    expect(reconciliationStageLabel(null)).toBe('')
  })
})

describe('RUN_STAGE_SEQUENCE', () => {
  it('verifies before writing results, so the written artifact is the verified one', () => {
    expect(RUN_STAGE_SEQUENCE.indexOf('VERIFY_MISSING')).toBeLessThan(RUN_STAGE_SEQUENCE.indexOf('WRITE_OUTPUT'))
    expect(RUN_STAGE_SEQUENCE.indexOf('VERIFY_EXCHANGE')).toBeLessThan(RUN_STAGE_SEQUENCE.indexOf('WRITE_OUTPUT'))
    expect(RUN_STAGE_SEQUENCE.indexOf('VERIFY_RETURNS')).toBeLessThan(RUN_STAGE_SEQUENCE.indexOf('WRITE_OUTPUT'))
    // The retired shared code is not a stage a new run can enter, so it must not be synthesized
    // as a pending row on a live run.
    expect(RUN_STAGE_SEQUENCE).not.toContain('VERIFY')
    expect(RUN_STAGE_SEQUENCE.indexOf('WRITE_OUTPUT')).toBeLessThan(RUN_STAGE_SEQUENCE.indexOf('NOTIFY'))
    expect(RUN_STAGE_SEQUENCE.indexOf('COMPARE')).toBeLessThan(RUN_STAGE_SEQUENCE.indexOf('VERIFY_MISSING'))
  })

  // DAR-BE-346. Paired by POSITION with RunObservability.STAGE_SEQUENCE (VERIFY_RETURNS = 6,
  // VERIFY_MISSING = 7, VERIFY_EXCHANGE = 8): the free returns grading runs before the paid lookup.
  it('grades returns before the missing-diff lookup, at the backend sequence numbers', () => {
    expect(RUN_STAGE_SEQUENCE.indexOf('VERIFY_RETURNS') + 1).toBe(6)
    expect(RUN_STAGE_SEQUENCE.indexOf('VERIFY_MISSING') + 1).toBe(7)
    expect(RUN_STAGE_SEQUENCE.indexOf('VERIFY_EXCHANGE') + 1).toBe(8)
  })

  // DAR-UI-044. Paired with RunObservability.STAGE_SEQUENCE (CONCLUDE = 9): conclusions read the
  // VERIFIED findings and the written artifact is the concluded one.
  it('concludes after the last verification pass and before writing results', () => {
    expect(RUN_STAGE_SEQUENCE.indexOf('CONCLUDE')).toBe(RUN_STAGE_SEQUENCE.indexOf('VERIFY_EXCHANGE') + 1)
    expect(RUN_STAGE_SEQUENCE.indexOf('CONCLUDE')).toBe(RUN_STAGE_SEQUENCE.indexOf('WRITE_OUTPUT') - 1)
    expect(reconciliationStageLabel('CONCLUDE')).toBe('Drawing conclusions')
  })

  // DAR-BE-156. Paired by POSITION with RunObservability.STAGE_SEQUENCE (RECHECK = 4, COMPARE = 5, NOTIFY = 11): an
  // audit run reads its older findings again after the extracts and before the compare that judges them.
  it('re-checks older findings between the extracts and the compare, at the backend sequence numbers', () => {
    expect(RUN_STAGE_SEQUENCE.indexOf('RECHECK') + 1).toBe(4)
    expect(RUN_STAGE_SEQUENCE.indexOf('COMPARE') + 1).toBe(5)
    expect(RUN_STAGE_SEQUENCE.indexOf('CONCLUDE') + 1).toBe(9)
    expect(RUN_STAGE_SEQUENCE.indexOf('NOTIFY') + 1).toBe(11)
  })
})

describe('the re-check step', () => {
  it('names the systems it read again, from its own metrics', () => {
    expect(reconciliationStageLabel('RECHECK')).toBe('Re-checking older findings')
    expect(reconciliationStageLabel('RECHECK', 'HotWax order lines (NetSuite)', 'NetSuite SuiteQL',
      '{"recheckedSystems":["OMS","NETSUITE"],"keys":{"FILE_1":1294,"FILE_2":427}}')).toBe('Re-checking older findings on HotWax and NetSuite')
    expect(reconciliationStageLabel('RECHECK', 'Shopify', 'HotWax', '{"recheckedSystems":["SHOPIFY"]}'))
      .toBe('Re-checking older findings on Shopify')
    expect(reconciliationStageLabel('RECHECK', 'HotWax', 'NetSuite', 'not json')).toBe('Re-checking older findings')
  })
})

describe('formatRunStepDuration', () => {
  it('formats second, minute, and hour scale durations', () => {
    expect(formatRunStepDuration(0, 12000)).toBe('12s')
    expect(formatRunStepDuration(0, 272000)).toBe('4m 32s')
    expect(formatRunStepDuration(0, 3900000)).toBe('1h 05m')
    expect(formatRunStepDuration(0, 400)).toBe('<1s')
  })

  it('accepts ISO strings and epoch millis interchangeably', () => {
    expect(formatRunStepDuration('2026-07-25T10:00:00.000Z', '2026-07-25T10:00:45.000Z')).toBe('45s')
    expect(formatRunStepDuration(1784955159000, 1784955171000)).toBe('12s')
  })

  it('returns empty for missing or inverted timestamps', () => {
    expect(formatRunStepDuration(null, 12000)).toBe('')
    expect(formatRunStepDuration(12000, null)).toBe('')
    expect(formatRunStepDuration(20000, 10000)).toBe('')
    expect(formatRunStepDuration('not-a-date', 12000)).toBe('')
  })
})

describe('runStatusTone', () => {
  it('names a tone per status, never by substring', () => {
    expect(runStatusTone('AUT_STAT_RUNNING')).toBe('warning')
    expect(runStatusTone('AUT_STAT_PENDING')).toBe('warning')
    expect(runStatusTone('AUT_STAT_SUCCESS')).toBe('success')
    expect(runStatusTone('AUT_STAT_FAILED')).toBe('danger')
    expect(runStatusTone('AUT_STAT_DEAD_LETTER')).toBe('danger')
    expect(runStatusTone('AUT_STAT_CANCELLED')).toBe('danger')
    // "RUN" is inside NOT_RUN: a step that never ran must not read as running.
    expect(runStatusTone('AUT_STAT_NOT_RUN')).toBe('neutral')
    expect(runStatusTone('AUT_STAT_SKIP_DUP')).toBe('neutral')
    expect(runStatusTone('AUT_STAT_NO_DATA')).toBe('neutral')
    // DAR-BE-415: a run that left records unchecked is not clean
    expect(runStatusTone('AUT_STAT_PARTIAL')).toBe('warning')
    expect(runStatusTone(undefined)).toBe('neutral')
  })
})

describe('uncleanRunOutcome', () => {
  it('badges a run that finished without a clean answer, and nothing else', () => {
    expect(uncleanRunOutcome('AUT_STAT_FAILED')).toEqual({ label: 'Failed', tone: 'danger' })
    expect(uncleanRunOutcome('AUT_STAT_DEAD_LETTER')).toEqual({ label: 'Failed', tone: 'danger' })
    expect(uncleanRunOutcome('AUT_STAT_CANCELLED')).toEqual({ label: 'Cancelled', tone: 'danger' })
    expect(uncleanRunOutcome('AUT_STAT_NO_DATA')).toEqual({ label: 'No data', tone: 'neutral' })
    // DAR-BE-415: its counts never read as a clean run's
    expect(uncleanRunOutcome('AUT_STAT_PARTIAL')).toEqual({ label: 'Partial', tone: 'warning' })
    expect(uncleanRunOutcome('AUT_STAT_SUCCESS')).toBeNull()
    expect(uncleanRunOutcome('AUT_STAT_RUNNING')).toBeNull()
    // Older descriptors carry no status: a result without one is a finished, clean run.
    expect(uncleanRunOutcome(undefined)).toBeNull()
  })
})

describe('isSingleSidedOutput', () => {
  it('reads one side from both counts being absent, not from zero counts', () => {
    expect(isSingleSidedOutput({})).toBe(true)
    expect(isSingleSidedOutput({ onlyInFile1Count: 0, onlyInFile2Count: 0 })).toBe(false)
    expect(isSingleSidedOutput({ onlyInFile1Count: 3 })).toBe(false)
  })
})
