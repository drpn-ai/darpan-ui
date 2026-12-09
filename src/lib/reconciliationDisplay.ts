import type { GeneratedOutput } from './api/types'
import { darpanSystemNameFromLabel, darpanSystemNamePair } from './utils/darpanSystems'

export type RunStatusTone = 'neutral' | 'success' | 'warning' | 'danger'

// One tone per run/execution status (AutomationSeedData AUT_STAT_*), named rather than matched by
// substring: "RUN" inside AUT_STAT_NOT_RUN once painted a step that never ran in the running colour.
const RUN_STATUS_TONES: Record<string, RunStatusTone> = {
  AUT_STAT_PENDING: 'warning',
  AUT_STAT_RUNNING: 'warning',
  AUT_STAT_SUCCESS: 'success',
  AUT_STAT_FAILED: 'danger',
  AUT_STAT_DEAD_LETTER: 'danger',
  AUT_STAT_CANCELLED: 'danger',
  // DAR-BE-415: finished, but records were left unchecked
  AUT_STAT_PARTIAL: 'warning',
}

export function runStatusTone(statusEnumId: unknown): RunStatusTone {
  return RUN_STATUS_TONES[normalizeDisplayText(statusEnumId)] ?? 'neutral'
}

// A run that finished without a clean answer. DAR-OPS-029 D2: a rule-failed run still writes its result file,
// so a result can belong to one of these, and its counts must never read as a clean run.
const UNCLEAN_RUN_OUTCOME_LABELS: Record<string, string> = {
  AUT_STAT_FAILED: 'Failed',
  AUT_STAT_DEAD_LETTER: 'Failed',
  AUT_STAT_CANCELLED: 'Cancelled',
  AUT_STAT_NO_DATA: 'No data',
  AUT_STAT_PARTIAL: 'Partial',
}

/** The badge a finished run's result carries when the run did not end cleanly; null for a clean or live run. */
export function uncleanRunOutcome(statusEnumId: unknown): { label: string, tone: RunStatusTone } | null {
  const status = normalizeDisplayText(statusEnumId)
  const label = UNCLEAN_RUN_OUTCOME_LABELS[status]
  return label ? { label, tone: runStatusTone(status) } : null
}

/**
 * A run with no second side. Read from the stored counts rather than the labels, which always fall back to
 * something: a two-sided run writes both counts, even when they are zero, and a single-sided one writes neither.
 */
export function isSingleSidedOutput(output: Pick<GeneratedOutput, 'onlyInFile1Count' | 'onlyInFile2Count'>): boolean {
  return output.onlyInFile1Count == null && output.onlyInFile2Count == null
}

export function normalizeDisplayText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function normalizeDisplayToken(value: unknown): string {
  return normalizeDisplayText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export function fileNameFromPath(value: unknown): string {
  const normalizedValue = normalizeDisplayText(value)
  if (!normalizedValue) return ''
  return normalizedValue.split(/[\\/]/).filter(Boolean).pop() ?? normalizedValue
}

// Stage codes come from the backend RunObservability lifecycle
// (darpan.reconciliation.ReconciliationRunStep.stageCode). Extract stages take the
// run's own system labels so operators read "Extracting SHOPIFY", not a code.

// Canonical stage order. RunObservability.STAGE_SEQUENCE numbers the same stages; only the ORDER must match (this list
// holds it by position), so change both together. Step rows are created
// lazily as stages start, so a live view synthesizes the not-yet-started remainder from this
// list; conditional stages (VERIFY, file-mode extracts) simply drop out as real rows arrive.
export const RUN_STAGE_SEQUENCE: readonly string[] = [
  'RESOLVE',
  'EXTRACT_FILE1',
  'EXTRACT_FILE2',
  // DAR-BE-156: paired with RunObservability.STAGE_SEQUENCE (RECHECK = 4). Only an audit window with older findings
  // opens it; like VERIFY it drops out of the synthesized remainder once a later stage arrives.
  'RECHECK',
  'COMPARE',
  // DAR-BE-346: the free returns grading runs before the paid missing-diff lookup (VERIFY_RETURNS = 6).
  'VERIFY_RETURNS',
  'VERIFY_MISSING',
  'VERIFY_EXCHANGE',
  // DAR-UI-044: paired with RunObservability.STAGE_SEQUENCE (CONCLUDE = 9). Only runs whose scope has
  // conclusion rules open it; like VERIFY it drops out of the synthesized remainder otherwise.
  'CONCLUDE',
  'WRITE_OUTPUT',
  'NOTIFY',
]

const RUN_STAGE_LABELS: Record<string, string> = {
  RESOLVE: 'Preparing run',
  RECHECK: 'Re-checking older findings',
  COMPARE: 'Comparing records',
  WRITE_OUTPUT: 'Writing results',
  // VERIFY is retired as a stage a run can enter — one code per pass now — but rows recorded
  // before the split still carry it, so it keeps the label it always had.
  VERIFY: 'Verifying differences',
  VERIFY_MISSING: 'Verifying differences',
  VERIFY_EXCHANGE: 'Verifying exchange pairs',
  VERIFY_RETURNS: 'Verifying returns',
  CONCLUDE: 'Drawing conclusions',
  NOTIFY: 'Sending notifications',
}

// What each verification pass is checking, appended to the systems it checked them on. Keyed by the
// same codes as RUN_STAGE_LABELS above, whose values are the no-systems fallbacks.
const VERIFY_STAGE_SUBJECTS: Record<string, string> = {
  VERIFY: 'diffs',
  VERIFY_MISSING: 'diffs',
  VERIFY_EXCHANGE: 'exchange pairs',
  VERIFY_RETURNS: 'returns',
}

// The three verification passes (missing-record lookups, exchange pairs, returns presence) each own
// a stage code, which says WHICH check ran; each also records the side labels it actually rechecked
// in its own metricsJson, which says on WHICH systems. Resolve those labels to system names here so
// a row names both — they shared one code and one label until a run performing two of them rendered
// two byte-identical rows.
// DAR-BE-156: a re-check names the systems it read again the same way, under recheckedSystems (root codes).
function stepSystemNames(metricsJson: unknown, field: 'verifiedSystems' | 'recheckedSystems'): string[] {
  const raw = normalizeDisplayText(metricsJson)
  if (!raw) return []

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    // A step row must never lose its label to malformed metrics.
    return []
  }

  const systems = (parsed as Record<string, unknown> | null)?.[field]
  if (!Array.isArray(systems)) return []

  const names: string[] = []
  for (const system of systems) {
    const name = darpanSystemNameFromLabel(normalizeDisplayText(system))
    if (name && !names.includes(name)) names.push(name)
  }
  return names
}

function joinSystemNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

export function reconciliationStageLabel(
  stageCode: unknown,
  file1Label?: string,
  file2Label?: string,
  metricsJson?: unknown,
): string {
  const code = normalizeDisplayText(stageCode)
  if (!code) return ''
  if (code === 'EXTRACT_FILE1' || code === 'EXTRACT_FILE2') {
    // The side labels a run stamps are the ENDPOINTS its extracts used ("Shopify Order Return
    // References"), but a step pulls from a SYSTEM -- so name the system, matching the compared-file
    // chips above and leaving the row width for the duration and record count. Resolved as a PAIR:
    // two endpoints of the same system would both collapse to "Extracting HotWax" and leave the two
    // extract rows indistinguishable, which darpanSystemNamePair avoids by keeping both endpoints.
    const systemNames = darpanSystemNamePair(file1Label, file2Label)
    if (code === 'EXTRACT_FILE1') return `Extracting ${normalizeDisplayText(systemNames.file1) || 'source 1'}`
    return `Extracting ${normalizeDisplayText(systemNames.file2) || 'source 2'}`
  }
  if (code === 'RECHECK') {
    const systemNames = joinSystemNames(stepSystemNames(metricsJson, 'recheckedSystems'))
    if (systemNames) return `Re-checking older findings on ${systemNames}`
  }
  const verifySubject = VERIFY_STAGE_SUBJECTS[code]
  if (verifySubject) {
    const systemNames = joinSystemNames(stepSystemNames(metricsJson, 'verifiedSystems'))
    if (systemNames) return `Verifying ${systemNames}'s ${verifySubject}`
  }
  return RUN_STAGE_LABELS[code] ?? code
}

function parseRunTimestamp(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? null : parsed
  }
  return null
}

export function formatRunStepDuration(startedDate: unknown, completedDate: unknown): string {
  const startMs = parseRunTimestamp(startedDate)
  const endMs = parseRunTimestamp(completedDate)
  if (startMs == null || endMs == null || endMs < startMs) return ''
  const totalSeconds = Math.round((endMs - startMs) / 1000)
  if (totalSeconds < 1) return '<1s'
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`
  return `${seconds}s`
}

export function humanizeToken(value: unknown): string {
  const normalizedValue = normalizeDisplayText(value)
  if (!normalizedValue) return ''

  return normalizedValue
    .replace(/^AUT_(IN|WIN)_/, '')
    .replace(/^API_/, 'API ')
    .replace(/^SFTP_/, 'SFTP ')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b(api|sftp|utc)\b/g, (match) => match.toUpperCase())
    .replace(/\b\w/g, (match) => match.toUpperCase())
}
