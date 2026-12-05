// Types and pure functions for a rule-set draft and the payloads built from it. The draft's state lives in
// src/stores/reconciliationDraft.ts.

import type { CreateRuleSetRunPayload, RuleSetRulePayload, SaveRuleSetRunPayload } from './api/facadeTypes'
import type { SourceExtractOptions } from './api/authoringTypes'
import type { SavedRunRule } from './api/types'
import { excludeFilterPayloadFields, type SourceExcludeFilter } from './sourceExcludeFilters'
import { normalizeString } from './utils/strings'

/** A side read from an API connector rather than an uploaded file. */
export const SOURCE_TYPE_API = 'AUT_SRC_API'
/** A side read from a database connection through its DatabaseSourceQuery (the side's sourceConfigId). */
export const SOURCE_TYPE_DB = 'AUT_SRC_DB'

/** API and database sides read a date window (the backend's run path treats them alike); any other side is a file. */
export function sourceReadsDateWindow(sourceTypeEnumId: string | null | undefined): boolean {
  const type = sourceTypeEnumId?.trim()
  return type === SOURCE_TYPE_API || type === SOURCE_TYPE_DB
}

/**
 * Every card in the create-reconciliation wizard. Lives here rather than in the page because a
 * draft records which card the operator left from, so a side trip (schema builder, settings) can
 * put them back on it instead of at card one.
 */
export type ReconciliationCreateFlowStepId =
  | 'run-name'
  | 'description'
  | 'file1-system'
  | 'file1-source'
  | 'file1-endpoint'
  | 'file1-filetype'
  | 'file1-schema'
  | 'file1-api-config'
  | 'file1-api'
  | 'file1-primary-id'
  | 'file1-options'
  | 'file2-system'
  | 'file2-source'
  | 'file2-endpoint'
  | 'file2-filetype'
  | 'file2-schema'
  | 'file2-api-config'
  | 'file2-api'
  | 'file2-primary-id'
  | 'file2-options'
  | 'ruleset-rules'

export type ReconciliationRuleSetDraftStepId = 'ruleset-manager' | ReconciliationCreateFlowStepId
export type ReconciliationRulePreAction = 'STRING_TO_INT' | 'STRING_TO_NUMBER'
export type ReconciliationRulePreActionFieldSide = 'file1' | 'file2'

export interface ReconciliationRulePreActionEntry {
  fieldSide: ReconciliationRulePreActionFieldSide
  action: ReconciliationRulePreAction
}

export interface ReconciliationRuleSetDraftRule {
  ruleId?: string
  file1FieldPath: string
  file2FieldPath: string
  operator: string
  sequenceNum: number
  preActions?: ReconciliationRulePreActionEntry[]
  /**
   * DAR-BE-210. Undefined = never named (nothing sent); '' or null = cleared (sent as null so the
   * backend drops the old name); anything else is sent trimmed.
   */
  ruleName?: string | null
  ruleText?: string
  ruleLogic?: string
  ruleType?: string
  expression?: string
  enabled?: string
  severity?: string
}

export interface ReconciliationRuleSetDraft {
  savedRunId?: string
  /**
   * COMPARE (default) or EVALUATE. Carried on the draft so every surface hydrated from a saved run
   * knows whether the empty file2 fields below mean "single-sided" or "not filled in yet" — the
   * board, the wizard and the save payload all read them and cannot tell those apart on shape alone.
   */
  scopeMode?: string
  runName: string
  description?: string
  file1SystemEnumId: string
  file1SystemLabel?: string
  /** Family name for an endpoint-level system ("Shopify" for SHOPIFY_RETURN_REFS). See SavedRunSystemOption. */
  file1SystemParentLabel?: string
  /** The system answered on the first card (NETSUITE for NETSUITE_SUITEQL), so a detour resumes before the endpoint is known. */
  file1SystemParentEnumId?: string
  file1SourceTypeEnumId?: string
  file1SystemMessageRemoteId?: string
  file1SystemMessageRemoteLabel?: string
  file1SourceConfigId?: string
  file1SourceConfigType?: string
  file1FileTypeEnumId: string
  file1JsonSchemaId?: string
  file1SchemaLabel?: string
  file1SchemaFileName?: string
  file1PrimaryIdExpression: string[]
  file2SystemEnumId: string
  file2SystemLabel?: string
  /** Family name for an endpoint-level system ("Shopify" for SHOPIFY_RETURN_REFS). See SavedRunSystemOption. */
  file2SystemParentLabel?: string
  file2SystemParentEnumId?: string
  file2SourceTypeEnumId?: string
  file2SystemMessageRemoteId?: string
  file2SystemMessageRemoteLabel?: string
  file2SourceConfigId?: string
  file2SourceConfigType?: string
  file2FileTypeEnumId: string
  file2JsonSchemaId?: string
  file2SchemaLabel?: string
  file2SchemaFileName?: string
  file2PrimaryIdExpression: string[]
  /** DAR-UI-064. The side connector's declared extract options, as chosen. */
  file1ExtractOptions?: SourceExtractOptions
  file2ExtractOptions?: SourceExtractOptions
  file1ExcludeFilters?: SourceExcludeFilter[]
  file2ExcludeFilters?: SourceExcludeFilter[]
  rules?: ReconciliationRuleSetDraftRule[]
}

export interface ReconciliationRuleSetDraftState {
  draft: ReconciliationRuleSetDraft
  resumeStepId: ReconciliationRuleSetDraftStepId | null
}

export type ReconciliationDraftSide = 'file1' | 'file2'
type SideSuffix<K, P extends string> = K extends `${P}${infer S}` ? S : never
/** A draft field both sides carry under the same name: `SourceConfigId` is `file1SourceConfigId` and `file2SourceConfigId`. */
export type DraftSideField = SideSuffix<keyof ReconciliationRuleSetDraft, 'file1'> & SideSuffix<keyof ReconciliationRuleSetDraft, 'file2'>

/** One side's value of a field both sides carry, so a reader names the field once instead of branching on the side. */
export function draftSideValue<F extends DraftSideField>(
  draft: ReconciliationRuleSetDraft,
  side: ReconciliationDraftSide,
  field: F,
): ReconciliationRuleSetDraft[`file1${F}`] {
  return draft[`${side}${field}` as keyof ReconciliationRuleSetDraft] as ReconciliationRuleSetDraft[`file1${F}`]
}

function normalizePreAction(value: unknown): ReconciliationRulePreAction | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim().toUpperCase()
  if (normalized === 'STRING_TO_INTEGER' || normalized === 'TO_INT' || normalized === 'TO_INTEGER') return 'STRING_TO_INT'
  if (normalized === 'TO_NUMBER') return 'STRING_TO_NUMBER'
  return normalized === 'STRING_TO_INT' || normalized === 'STRING_TO_NUMBER' ? normalized : null
}

function normalizePreActionFieldSide(value: unknown): ReconciliationRulePreActionFieldSide | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim().toLowerCase()
  if (normalized === 'file1' || normalized === 'file_1' || normalized === 'left') return 'file1'
  if (normalized === 'file2' || normalized === 'file_2' || normalized === 'right') return 'file2'
  return null
}

export function normalizePreActions(value: unknown): ReconciliationRulePreActionEntry[] {
  const rawValues = Array.isArray(value) ? value : (value ? [value] : [])
  const normalized = rawValues.flatMap((rawValue): ReconciliationRulePreActionEntry[] => {
    if (typeof rawValue === 'string') {
      const action = normalizePreAction(rawValue)
      return action ? [{ fieldSide: 'file1', action }, { fieldSide: 'file2', action }] : []
    }
    if (!rawValue || typeof rawValue !== 'object') return []
    const record = rawValue as Record<string, unknown>
    const action = normalizePreAction(record.action ?? record.preAction)
    const fieldSide = normalizePreActionFieldSide(record.fieldSide ?? record.field ?? record.side)
    return action && fieldSide ? [{ fieldSide, action }] : []
  })

  const seen = new Set<string>()
  return normalized.filter((entry) => {
    const key = `${entry.fieldSide}:${entry.action}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function readRuleExpression(value: unknown): Partial<ReconciliationRuleSetDraftRule> {
  const expression = normalizeString(value)
  if (!expression) return {}
  try {
    const parsed = JSON.parse(expression) as Record<string, unknown>
    return {
      file1FieldPath: normalizeString(parsed.file1FieldPath) ?? undefined,
      file2FieldPath: normalizeString(parsed.file2FieldPath) ?? undefined,
      operator: normalizeString(parsed.operator) ?? undefined,
      preActions: normalizePreActions(parsed.preActions ?? parsed.preAction),
    }
  } catch {
    return {}
  }
}

export function readReconciliationRuleExpressionPreActions(expression: string | undefined): ReconciliationRulePreActionEntry[] {
  return readRuleExpression(expression).preActions ?? []
}

/**
 * A stored rule as the board edits it: the one stored-rule mapper (savedRunEditorRoute reuses it). DAR-OPS-029 S99-101
 * (OC222): a rule missing a field path (blank or whitespace) is kept with that path empty, never left out: the board marks
 * it, and a save refuses until it has a path on both sides or is deleted (rulesMissingAPath), so no save deletes it unseen.
 */
export function savedRunRuleToDraftRule(rule: SavedRunRule, index: number): ReconciliationRuleSetDraftRule {
  const file1FieldPath = rule.file1FieldPath?.trim() ?? ''
  const file2FieldPath = rule.file2FieldPath?.trim() ?? ''

  const preActions = normalizePreActions(rule.preActions)
  return {
    ruleId: rule.ruleId,
    file1FieldPath,
    file2FieldPath,
    // buildRuleSetRulePayloads re-checks the operator on every save, so trim-or-default is enough here.
    operator: rule.operator?.trim() || '=',
    sequenceNum: rule.sequenceNum ?? index + 1,
    preActions: preActions.length
      ? preActions
      : readReconciliationRuleExpressionPreActions(rule.expression),
    ruleName: rule.ruleName ?? undefined,
    ruleText: rule.ruleText,
    ruleLogic: rule.ruleLogic,
    ruleType: rule.ruleType,
    expression: rule.expression,
    enabled: rule.enabled,
    severity: rule.severity,
  }
}

export function buildCreateRuleSetRunPayload(draft: ReconciliationRuleSetDraft): CreateRuleSetRunPayload {
  const rules = buildRuleSetRulePayloads(draft)
  // A single-sided run sends NO second side. Not an empty one — the backend decides whether to
  // create a FILE_2 compare source from scopeMode, and a blank source row would make every
  // surface that asks "is this two-sided" answer yes and then render a comparison against nothing.
  const singleSided = (draft.scopeMode ?? '').toUpperCase() === 'EVALUATE'
  return {
    ...buildSideSourceFields('file1', draft),
    ...(singleSided ? {} : buildSideSourceFields('file2', draft)),
    ...sideOptionPayloadFields('file1', draft),
    ...(singleSided ? {} : sideOptionPayloadFields('file2', draft)),
    ...excludeFilterPayloadFields(draft.file1ExcludeFilters, 'file1'),
    ...(singleSided ? {} : excludeFilterPayloadFields(draft.file2ExcludeFilters, 'file2')),
    ...(rules.length ? { rules } : {}),
    ...(singleSided ? { scopeMode: 'EVALUATE' } : {}),
    runName: draft.runName.trim(),
    description: draft.description?.trim() || undefined,
    file1SystemEnumId: draft.file1SystemEnumId,
    ...(singleSided ? {} : { file2SystemEnumId: draft.file2SystemEnumId }),
  }
}

/**
 * DAR-UI-064. A side's extract options. An option left false or blank is not sent, and an empty set sends nothing.
 */
function sideOptionPayloadFields(side: ReconciliationDraftSide, draft: ReconciliationRuleSetDraft): Partial<CreateRuleSetRunPayload> {
  const options = Object.entries(draftSideValue(draft, side, 'ExtractOptions') ?? {})
    .flatMap(([name, value]): Array<[string, boolean | string]> => {
      if (value === true) return [[name, true]]
      if (typeof value === 'string' && value.trim()) return [[name, value.trim()]]
      return []
    })
  return options.length ? { [`${side}ExtractOptions`]: Object.fromEntries(options) } : {}
}

const API_SIDE_FIELDS = ['SystemMessageRemoteId', 'SourceConfigId', 'SourceConfigType'] as const

function buildSideSourceFields(side: ReconciliationDraftSide, draft: ReconciliationRuleSetDraft): Partial<CreateRuleSetRunPayload> {
  const primaryIdFields = primaryIdExpressionPayloadFields(draftSideValue(draft, side, 'PrimaryIdExpression'), side)
  if (draftSideValue(draft, side, 'SourceTypeEnumId') === SOURCE_TYPE_API) {
    // An API side sends only what it has: a blank id or an empty single key is left out.
    const named = API_SIDE_FIELDS.flatMap((field) => {
      const value = draftSideValue(draft, side, field)?.trim()
      return value ? [[`${side}${field}`, value]] : []
    })
    const keys = Object.entries(primaryIdFields).filter(([, value]) => Boolean(value))
    return Object.fromEntries([[`${side}SourceTypeEnumId`, SOURCE_TYPE_API], ...named, ...keys]) as Partial<CreateRuleSetRunPayload>
  }
  return {
    [`${side}FileTypeEnumId`]: draftSideValue(draft, side, 'FileTypeEnumId'),
    [`${side}SchemaFileName`]: normalizeString(draftSideValue(draft, side, 'SchemaFileName')) ?? undefined,
    ...primaryIdFields,
  } as Partial<CreateRuleSetRunPayload>
}

/**
 * Split a primary-id-expression array into the singular or plural payload field the backend
 * expects: `fileNPrimaryIdExpression` for a single field, `fileNPrimaryIdExpressions` for a
 * composite (>1 field) key. Centralized here so every caller (create, save, settings-page edit)
 * makes the same singular/plural decision.
 */
export function primaryIdExpressionPayloadFields(
  values: string[],
  side: 'file1' | 'file2' = 'file1',
): Partial<CreateRuleSetRunPayload> {
  const trimmed = values.map((value) => value.trim()).filter(Boolean)
  if (trimmed.length > 1) {
    return side === 'file1' ? { file1PrimaryIdExpressions: trimmed } : { file2PrimaryIdExpressions: trimmed }
  }
  const single = trimmed[0] ?? ''
  return side === 'file1' ? { file1PrimaryIdExpression: single } : { file2PrimaryIdExpression: single }
}

export function buildSaveRuleSetRunPayload(draft: ReconciliationRuleSetDraft): SaveRuleSetRunPayload {
  // DAR-OPS-029 S99-100: a run's mode is fixed at create; save#RuleSetRun takes no scopeMode, so it is not sent.
  const fields = buildCreateRuleSetRunPayload(draft)
  delete fields.scopeMode
  return {
    ...fields,
    savedRunId: draft.savedRunId?.trim(),
    rules: buildRuleSetRulePayloads(draft),
  }
}

/** DAR-OPS-029 S99-101 (OC222). The rules a save refuses on: a live rule (sequenceNum above 0) missing a field path on either side. */
export function rulesMissingAPath(draft: Pick<ReconciliationRuleSetDraft, 'rules'>): ReconciliationRuleSetDraftRule[] {
  return [...(draft.rules ?? [])]
    .filter((rule) => rule.sequenceNum > 0 && (!rule.file1FieldPath?.trim() || !rule.file2FieldPath?.trim()))
    .sort((left, right) => left.sequenceNum - right.sequenceNum)
}

/** What a refused save says, naming each rule by its number (and name, when it has one). */
export function missingPathRefusal(rules: ReadonlyArray<ReconciliationRuleSetDraftRule>): string {
  const names = rules.map((rule) => `#${rule.sequenceNum}${rule.ruleName?.trim() ? ` (${rule.ruleName.trim()})` : ''}`)
  if (names.length === 1) return `Rule ${names[0]} needs a field on both sides. Draw it again or delete it, then save.`
  const listed = `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  return `Rules ${listed} need a field on both sides. Draw them again or delete them, then save.`
}

/**
 * The rules as save#RuleSetRun takes them. A rule missing a path is never dropped (that deleted it on the server unseen):
 * every save site refuses first with missingPathRefusal, and this throws as the last guard if one ever does not.
 */
export function buildRuleSetRulePayloads(draft: ReconciliationRuleSetDraft): RuleSetRulePayload[] {
  const incomplete = rulesMissingAPath(draft)
  if (incomplete.length) throw new Error(missingPathRefusal(incomplete))
  return [...(draft.rules ?? [])]
    .filter((rule) => rule.sequenceNum > 0)
    .sort((left, right) => left.sequenceNum - right.sequenceNum)
    .map((rule, index) => {
      const operator = normalizeRuleOperator(rule.operator)
      const preActions = normalizePreActions(rule.preActions)
      const expression = {
        type: 'FIELD_COMPARISON',
        file1FieldPath: rule.file1FieldPath.trim(),
        file2FieldPath: rule.file2FieldPath.trim(),
        operator,
        ...(preActions.length ? { preActions } : {}),
      }

      return {
        ...(rule.ruleId?.trim() ? { ruleId: rule.ruleId.trim() } : {}),
        sequenceNum: rule.sequenceNum,
        ...ruleNamePayloadField(rule.ruleName),
        ruleText: `${formatFieldKey(rule.file1FieldPath)} ${operator} ${formatFieldKey(rule.file2FieldPath)}`,
        ruleLogic: buildFieldComparisonRuleLogic(draft, rule, operator, preActions, index),
        ruleType: 'FIELD_COMPARISON',
        expression: JSON.stringify(expression),
        enabled: rule.enabled?.trim() || 'Y',
        severity: rule.severity?.trim() || 'WARN',
      }
    })
}

export const RULE_NAME_MAX_LENGTH = 60

function ruleNamePayloadField(ruleName: string | null | undefined): Pick<RuleSetRulePayload, 'ruleName'> {
  if (ruleName === undefined) return {}
  return { ruleName: ruleName?.trim().slice(0, RULE_NAME_MAX_LENGTH) || null }
}

// Operators whose meaning lives in RuleDiffSupport.matchesOperator. DAR-BE-126: "requires" breaks when the left value
// is true and the right is not; "required by" is its mirror. DAR-BE-153: "all in" breaks when a comma-separated value on
// the left is not on the right; "contains all" is its mirror.
const RULE_DIFF_OPERATORS = ['>', '<', '>=', '<=', 'requires', 'required by', 'all in', 'contains all']

function normalizeRuleOperator(operator: string | undefined): string {
  const normalized = operator?.trim()
  return normalized && ['=', '==', '!=', ...RULE_DIFF_OPERATORS].includes(normalized) ? normalized : '='
}

function buildFieldComparisonRuleLogic(
  draft: ReconciliationRuleSetDraft,
  rule: ReconciliationRuleSetDraftRule,
  operator: string,
  preActions: ReconciliationRulePreActionEntry[],
  index: number,
): string {
  const ruleName = rule.ruleId?.trim() || `FIELD_COMPARISON_${index + 1}`
  const file1Path = fieldPathRelativeToPrimary(rule.file1FieldPath, draft.file1PrimaryIdExpression[0] ?? '')
  const file2Path = fieldPathRelativeToPrimary(rule.file2FieldPath, draft.file2PrimaryIdExpression[0] ?? '')
  const file1RawValueExpression = buildDrlMapAccess('$m.get("file1")', file1Path)
  const file2RawValueExpression = buildDrlMapAccess('$m.get("file2")', file2Path)
  const file1ValueExpression = buildPreActionValueExpression(file1RawValueExpression, preActionNamesForSide(preActions, 'file1'))
  const file2ValueExpression = buildPreActionValueExpression(file2RawValueExpression, preActionNamesForSide(preActions, 'file2'))
  const violationExpression = buildViolationExpression(file1ValueExpression, file2ValueExpression, operator, preActions.length > 0)
  const fieldLabel = `${formatFieldKey(rule.file1FieldPath)} ${operator} ${formatFieldKey(rule.file2FieldPath)}`
  const severity = rule.severity?.trim() || 'WARN'

  return `rule "${escapeDrlString(ruleName)}"
when
    $m : Map(this["file1"] != null, this["file2"] != null)
    eval(${violationExpression})
then
    Object _file1Value = ${file1ValueExpression};
    Object _file2Value = ${file2ValueExpression};
    reconciliation.rule.RuleDiffSupport.addFieldMismatch(
        $m,
        kcontext.getRule().getName(),
        "${escapeDrlString(fieldLabel)}",
        _file1Value,
        _file2Value,
        "${escapeDrlString(severity)}",
        "Field comparison failed: ${escapeDrlString(fieldLabel)}"
    );
end`
}

function preActionNamesForSide(
  preActions: ReconciliationRulePreActionEntry[],
  fieldSide: ReconciliationRulePreActionFieldSide,
): ReconciliationRulePreAction[] {
  return preActions
    .filter((preAction) => preAction.fieldSide === fieldSide)
    .map((preAction) => preAction.action)
}

function buildPreActionValueExpression(valueExpression: string, preActions: ReconciliationRulePreAction[]): string {
  if (!preActions.length) return valueExpression
  const drlPreActions = preActions.map((preAction) => `"${escapeDrlString(preAction)}"`).join(', ')
  return `reconciliation.rule.RuleDiffSupport.applyPreActions(${valueExpression}, java.util.Arrays.asList(${drlPreActions}))`
}

function buildDrlMapAccess(rootExpression: string, fieldPath: string): string {
  return pathSegments(fieldPath).reduce((expression, segment) => (
    `((Map) ${expression}).get("${escapeDrlString(segment)}")`
  ), rootExpression)
}

function pathSegments(fieldPath: string): string[] {
  return stripRootPrefix(fieldPath)
    .replace(/\[['"]?([A-Za-z_$][\w$-]*)['"]?\]/g, '.$1')
    .replace(/\[(\d+)\]/g, '.$1')
    .replace(/\[\*\]/g, '')
    .split('.')
    .map((segment) => segment.trim())
    .filter(Boolean)
}

function buildViolationExpression(file1ValueExpression: string, file2ValueExpression: string, operator: string, useRuleDiffSupport = false): string {
  if (useRuleDiffSupport || RULE_DIFF_OPERATORS.includes(operator)) {
    return `reconciliation.rule.RuleDiffSupport.violatesOperator(${file1ValueExpression}, ${file2ValueExpression}, "${escapeDrlString(operator)}")`
  }
  switch (operator) {
    case '!=':
      return `java.util.Objects.equals(${file1ValueExpression}, ${file2ValueExpression})`
    default:
      return `!java.util.Objects.equals(${file1ValueExpression}, ${file2ValueExpression})`
  }
}

export function normalizeReconciliationFieldPath(fieldPath: string | undefined): string {
  const trimmed = fieldPath?.trim()
  if (!trimmed) return ''
  const expression = trimmed.split('|', 1)[0] ?? ''
  return expression
    .trim()
    .replace(/\[(\d+)\]/g, '[*]')
    .replace('.[*]', '[*]')
}

function fieldPathRelativeToPrimary(fieldPath: string, primaryExpression: string): string {
  const normalizedField = normalizeReconciliationFieldPath(fieldPath)
  const normalizedPrimary = normalizeReconciliationFieldPath(primaryExpression)
  if (!normalizedField) return ''
  const starIndex = normalizedPrimary.indexOf('[*]')
  if (starIndex >= 0) {
    const recordPrefix = normalizedPrimary.slice(0, starIndex + 3)
    const prefixWithDot = `${recordPrefix}.`
    if (normalizedField.startsWith(prefixWithDot)) return stripRootPrefix(normalizedField.slice(prefixWithDot.length))
  }
  return stripRootPrefix(normalizedField)
}

/**
 * True when two JSON field paths resolve to the same exploded-array record level — i.e. they can
 * safely be combined as fields of one composite compare key. Two non-array (no `[*]`) paths are
 * always considered to share the (implicit top-level) root.
 */
export function fieldSharesRecordRoot(candidateFieldPath: string, referenceFieldPath: string): boolean {
  const candidate = normalizeReconciliationFieldPath(candidateFieldPath)
  const reference = normalizeReconciliationFieldPath(referenceFieldPath)
  const candidateRoot = recordRootPrefix(candidate)
  const referenceRoot = recordRootPrefix(reference)
  return candidateRoot === referenceRoot
}

function recordRootPrefix(fieldPath: string): string {
  const starIndex = fieldPath.indexOf('[*]')
  return starIndex >= 0 ? fieldPath.slice(0, starIndex + 3) : ''
}

function stripRootPrefix(fieldPath: string): string {
  return fieldPath
    .replace(/^\$\[\*\]\.?/, '')
    .replace(/^\$\./, '')
    .replace(/^\$/, '')
    .replace(/^\./, '')
}

export function buildReconciliationFieldPathAliases(fieldPath: string | undefined): Set<string> {
  const normalized = normalizeReconciliationFieldPath(fieldPath)
  if (!normalized) return new Set()
  const aliases = new Set<string>([normalized])
  if (normalized.startsWith('$.')) aliases.add(normalized.slice(2))
  else if (normalized.startsWith('$[')) aliases.add(normalized.slice(1))
  else if (!normalized.startsWith('$')) aliases.add(normalized.startsWith('[') ? `$${normalized}` : `$.${normalized}`)
  return aliases
}

export function fieldsReferenceSamePath(left: string | undefined, right: string | undefined): boolean {
  const rightAliases = buildReconciliationFieldPathAliases(right)
  return [...buildReconciliationFieldPathAliases(left)].some((alias) => rightAliases.has(alias))
}

export function formatReconciliationFieldKey(fieldPath: string | undefined): string {
  const normalized = normalizeReconciliationFieldPath(fieldPath)
  if (!normalized) return 'Field pending'
  const segments = stripRootPrefix(normalized)
    .replace(/\[['"]?([A-Za-z_$][\w$-]*)['"]?\]/g, '.$1')
    .replace(/\[\*\]/g, '')
    .split('.')
    .map((segment) => segment.trim())
    .filter((segment) => segment && segment !== '$')
  return segments.at(-1) || normalized
}

const formatFieldKey = formatReconciliationFieldKey

function escapeDrlString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, ' ')
}

/**
 * The SYSTEM a side belongs to — Shopify, HotWax, NetSuite — for surfaces that name systems rather
 * than the endpoint an extract came through.
 *
 * Since endpoint-level systems exist (SHOPIFY_RETURN_REFS, OMS_RETURNS), the side's own
 * `systemLabel` names the ENDPOINT — "Shopify Order Return References" — not the system, so this
 * prefers the family label the backend resolves from the enum's parentEnumId. The endpoint keeps
 * its own card: it is what the Schema card shows. Falls back to the endpoint/enum label for the
 * family enums themselves, which carry no parent.
 *
 * Shared by the rule set manager's System card and the rule set board's column titles, which ask
 * "how should Darpan compare these two systems?" and so must answer with a system. `fallbackNoun`
 * exists only because those two surfaces label an empty draft differently.
 */
export function reconciliationSystemTitle(
  draftValue: ReconciliationRuleSetDraft | null,
  side: ReconciliationDraftSide,
  fallbackNoun: 'System' | 'Source' = 'System',
): string {
  const fallback = side === 'file1' ? `${fallbackNoun} 1` : `${fallbackNoun} 2`
  if (!draftValue) return fallback

  return draftSideValue(draftValue, side, 'SystemParentLabel')?.trim()
    || draftSideValue(draftValue, side, 'SystemLabel')
    || draftSideValue(draftValue, side, 'SystemEnumId')
    || fallback
}
