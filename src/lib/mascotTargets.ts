import { MASCOT_GLOSSARY } from './mascotGlossary'
import { bundledActionId, lookupAction } from './mascotActions'
import { dataLabel, editFor } from './mascotContentState'
import { describeTimeZone } from './utils/date'

/**
 * Makes the mascot work everywhere without annotating anything.
 *
 * Hand-wiring `v-explain` onto elements does not scale past the page you happen to be
 * editing — the first cut covered one column header and read, correctly, as broken.
 * Instead the dock watches the document and recognises two things on its own:
 *
 *   1. a LABEL whose text matches a glossary entry — "Differences", "Schedule", "Schema"
 *   2. a TIMESTAMP in the exact shape formatDateTime renders
 *
 * Both are conservative by construction. An unknown label is ignored, so a new heading
 * never produces a confident wrong answer, and the timestamp pattern only matches this
 * app's own formatter output rather than any string with digits in it.
 *
 * `v-explain` still exists and still wins: it is how a surface says something this
 * index cannot infer, like which of two counts a bare number is.
 */

/** Labels carry a colon, stray whitespace and case that the index should not care about. */
export function normalizeLabel(text: string): string {
  // Collapse first, then strip the colon, then trim again — stripping " :" leaves a
  // trailing space that would otherwise miss every entry in the index.
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[:：]$/, '')
    .trim()
    // "Timeout (seconds)", "Private Key (optional)", "Username (leave blank to keep
    // existing)" — the parenthetical is an instruction to the person filling the form,
    // not part of the field's name.
    .replace(/\s*\([^)]*\)$/, '')
    // "Source 1 Schema" and "Source 2 Schema" are the same field on two sides of a run.
    .replace(/^source \d+\s+/i, '')
    .trim()
    .toLowerCase()
}

/**
 * A heading that carries its own count — "Statements 12", "Findings 1,204", "Evidence 3/5" — is
 * still named by its word. The count lives in a child span, so the label's text ends in it and an
 * exact lookup missed every one of them (DAR-UI-103). Sibling spans leave no space ("Statements12"),
 * so a count glued to a word of three or more letters goes too; "R4" stays.
 *
 * LABELS ONLY. A control's name can end in a number that is part of it — "View auth info for
 * source 1" — and stripping it there killed that button the day this was written.
 */
function withoutCount(label: string): string {
  return label.replace(/(?:\s+|(?<=[a-z]{3}))\d[\d,]*(?:\/\d[\d,]*)?$/i, '').trim()
}

/**
 * Where the same concept is written differently on screen than in the glossary. Keys are
 * what the product actually displays; the docs' own wording is the value.
 */
export const LABEL_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'differences': 'differenceCount',
  'difference count': 'differenceCount',
  'compared': 'comparedCount',
  'records compared': 'comparedCount',
  'only in oms': 'onlyInFile1Count',
  'only in the first source': 'onlyInFile1Count',
  'only in the second source': 'onlyInFile2Count',
  'missing in source': 'missingInSource',
  'value mismatch': 'valueMismatch',
  'processing error': 'processingError',
  'matched': 'matched',
  'status': 'runStatus',
  'run status': 'runStatus',
  'scheduled': 'scheduledDate',
  'completed': 'completedDate',
  'schedule': 'automationSchedule',
  'window': 'automationWindow',
  'previous run': 'previousRun',
  'next run': 'nextRun',
  'rule set': 'ruleSet',
  'ruleset': 'ruleSet',
  'rules': 'ruleSet',
  'schema': 'schema',
  'connection': 'connection',
  'connections': 'connection',
  'saved run': 'savedRun',
  'generated output': 'generatedOutput',
  'source strategy': 'sourceStrategy',
  'active tenant': 'activeTenant',
  'active company': 'activeTenant',
  'company': 'activeTenant',
  'reconciliation run': 'reconciliationRun',
  'run': 'reconciliationRun',

  // The setup vocabulary, which is most of what is on screen outside a run result.
  'timezone': 'timezone',
  'time zone': 'timezone',
  'system': 'systemLabel',
  'active': 'activeFlag',
  'primary id': 'primaryId',
  'schema id': 'schema',
  'schema name': 'schema',
  'endpoint': 'endpoint',
  'api config': 'connection',
  'field': 'sourceField',
  // The schema editor and wizard title their field table's column this way.
  'field path': 'sourceField',
  'base url': 'baseUrl',
  'shop/api url': 'baseUrl',
  'token url': 'tokenUrl',
  'scope': 'netSuiteScope',
  'auth type': 'authType',
  'api version': 'apiVersion',
  'config id': 'configId',
  'webhook url': 'webhookUrl',
  'timeout': 'timeoutSeconds',
  'read timeout': 'timeoutSeconds',
  'shared with': 'sharedWith',
  'permissions': 'permissions',
  'run name': 'runName',
  'start date': 'startDate',
  'start': 'startDate',
  'updated': 'updatedAt',
  'remote attributes': 'remoteAttributes',
  'files compared': 'sourceFiles',
  'record id': 'primaryId',

  // Section headings, as the pages actually title them.
  'exclusions': 'exclusions',
  'exclusion': 'exclusions',
  // The glossary key stays `exclusions` because other surfaces already point at it; only the
  // words operators read changed when filters gained a second direction (DAR-BE-054).
  'filters': 'exclusions',
  'filter': 'exclusions',
  'previous runs': 'previousRuns',
  'read options': 'readOptions',
  // NOT previousRuns: the Automations page titles its list of saved automations
  // "Automation Runs", so this label sits over automation tiles, never over executions.
  'automation runs': 'automations',
  // Same trap as "Automation Runs": HomePage's Other Runs grid holds saved runs, and
  // the run history's Most Recent is one generated result — neither is an execution.
  'other runs': 'savedRuns',
  'most recent': 'previousResults',
  'previous results': 'previousResults',
  'results': 'previousResults',
  'saved schemas': 'savedSchemas',
  'schemas': 'savedSchemas',
  'saved runs': 'savedRuns',
  'saved configs': 'savedConfigs',
  'saved servers': 'savedConfigs',
  'endpoints': 'endpoints',
  'tenant context': 'tenantContext',
  'localization': 'localization',
  'preferences': 'localization',
  'pinned runs': 'pinnedRuns',
  'activity': 'activity',
  'operations': 'operations',
  'auth': 'authType',
  'rule sets': 'ruleSet',
  'automations': 'automations',

  // Result surfaces (DAR-UI-103). Most new entries are reached by their own title; these are
  // the places the screen words it differently.
  'total differences': 'differenceCount',
  'validation': 'validationMessages',
  'warnings': 'processingWarnings',
  // The page writes a straight apostrophe; the entry's title uses the typographic one.
  "today's run": 'auditHealth',
  'checks': 'auditCheck',
  // Explicit, because flowchartFindings carries the same title: on the audit report "Findings" is
  // the open-until-cleared ledger. The flowchart page points at its own meaning with v-explain.
  'findings': 'auditFindings',
  // The run result's diff table heads each row's conclusion this way once a run has conclusions.
  'conclusion': 'runConclusions',

  // Setup forms (DAR-UI-103). Generic words (Username, Password, Host, Expires, Name, Time, Day) are
  // NOT here: each form points at its own meaning with v-explain, and those entries stay out of the index.
  'change password': 'accountPassword',
  'date window': 'automationWindow',

  // The audit's agent (DAR-UI-104/105).
  'ask the agent': 'agentMessage',
  'before the change': 'changeBefore',
  'after the change': 'changeAfter',
  'backtest': 'changeBacktest',
})

/**
 * Labels the product builds out of this tenant's own data, where no fixed phrase can
 * ever match. Tried only after the exact index misses, and deliberately kept to almost
 * nothing: a pattern that fires on something it did not mean is precisely the confident
 * wrong answer the exact index exists to prevent.
 */
export const LABEL_PATTERNS: readonly (readonly [RegExp, string])[] = Object.freeze([
  // The diff buckets read "Missing from HotWax" / "Missing from Shopify" — the system
  // names come from the run. The direction is already visible in the heading, so one
  // direction-neutral answer serves both sides and cannot get the sides backwards.
  [/^missing (from|in) .+$/, 'missingInSource'],
] as const)

/** Every glossary title is its own label, so a new entry is reachable the moment it exists. */
function buildIndex(): Record<string, string> {
  const index: Record<string, string> = {}
  for (const [term, entry] of Object.entries(MASCOT_GLOSSARY)) {
    // A per-place entry stays out of the shared index: its title is a generic word.
    if (!entry.byDirectiveOnly) index[normalizeLabel(entry.title)] = term
  }
  // Aliases are applied second so an explicit mapping beats a coincidental title match.
  return { ...index, ...LABEL_ALIASES }
}

const LABEL_INDEX = buildIndex()

/** The bundle alone: the index, then the bundled patterns. What a data entry may never shadow. */
export function lookupBundledLabel(text: string): string | null {
  const exact = LABEL_INDEX[text]
  if (exact) return exact
  for (const [pattern, term] of LABEL_PATTERNS) if (pattern.test(text)) return term
  return null
}

/**
 * Bundled index, bundled patterns, then data aliases and wildcards (DAR-BE-313). A term an admin hid resolves to
 * nothing, so it is silent rather than stumped.
 */
function lookupLabel(text: string): string | null {
  const term = lookupBundledLabel(text) ?? dataLabel(text)
  if (!term) return null
  return editFor('MASCOT_GLOSSARY', term)?.hidden ? null : term
}

/**
 * Elements that carry a name rather than a value.
 *
 * These are the classes the product actually uses — counted from the templates rather
 * than guessed. The first cut listed `.summary-label`, which exists nowhere, and missed
 * `.static-page-summary-label` and `.workflow-context-label`, which between them carry
 * most of the labels in the app. That is why whole pages had nothing to hover.
 */
const LABEL_SELECTOR = [
  'th',
  'dt',
  'legend',
  // Section and page headings. "Exclusions", "Previous Runs", "Saved Schemas" name a
  // whole region, so they are the first thing someone lost on a page reads — and the
  // cheapest place to answer "what am I looking at".
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  '.static-page-section-heading',
  // Every label class in this app ends in "label" — .micro-label, .option-label,
  // .static-page-summary-label, .workflow-context-label, and the page-local BEM ones
  // (.reconciliation-diff-bucket__label, .run-result-source-file__label). Naming them
  // one at a time is what left the run result page with NOTHING to hover: the list only
  // ever grew for whichever page was being edited, and a sweep of that page — the one
  // most of the glossary was written for — resolved zero elements. Matching the
  // convention instead is safe because resolution is TEXT-driven: a label class over an
  // unrecognised phrase still answers nothing.
  '[class*="label"]',
  // Section eyebrows do the same job under a different word.
  '[class*="eyebrow"]',
  '[data-explain-label]',
  // Controls, not values. Every button in the app was a dead hover until this: 94 of them,
  // 61 distinct names, and none reachable. Their answers live in MASCOT_ACTIONS because a
  // control's question is "what will this do", not "what is this".
  'button',
  // And not only <button>. Several icon actions are RouterLinks because they navigate —
  // the play beside the gear on a run history is an anchor, and matching the tag rather
  // than the role left it dead next to a working one. Only links that carry a name of
  // their own: a link named by its content is named by this tenant's data.
  'a[aria-label]',
  'a[title]',
  '[role="button"]',
].join(', ')

/**
 * Elements that could carry one of our rendered timestamps. `span` and `p` are in the
 * list only because the pattern below is strict enough to carry them: an element whose
 * ENTIRE text is this app's date format is a timestamp, not a coincidence. `p` earns its
 * place on the run result page, where the run's own time is the hero's description
 * paragraph rather than a table cell.
 */
const VALUE_SELECTOR = 'td, dd, time, span, p'

/**
 * Exactly what `formatDateTime` produces — "May 2, 2026, 1:00 PM" — and nothing else.
 * Matching our own output rather than dates in general is what keeps this from firing
 * on an order id that happens to contain numbers.
 */
const TIMESTAMP_PATTERN = /^[A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2}\s?(AM|PM)$/

export interface ExplainTarget {
  el: HTMLElement
  term: string
  detail: string | null
}

function ownText(el: Element): string {
  return (el.textContent ?? '').trim()
}

/**
 * A control's accessible name, the way a screen reader would announce it: aria-label,
 * else title, else what it shows. The one Darpan-specific step is the tile title — the
 * settings and dashboard list tiles are buttons whose visible text is the title PLUS this
 * tenant's own data ("Timezone Asia/Kolkata"), and the data half would swamp the name.
 */
function controlName(el: HTMLElement): string {
  const aria = (el.getAttribute('aria-label') ?? '').trim()
  if (aria) return aria
  const title = (el.getAttribute('title') ?? '').trim()
  if (title) return title
  const tileTitle = (el.querySelector('.static-page-tile-title')?.textContent ?? '').trim()
  if (tileTitle) return tileTitle
  return ownText(el)
}

/** Anything you press. The tag is not the test — a navigating icon action is an anchor. */
function isControl(el: HTMLElement): boolean {
  return el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute('role') === 'button'
}

/** A disabled button, or an AppActionLink anchor disabled for the role (aria-disabled, no href). */
function isDisabledControl(el: HTMLElement): boolean {
  return (el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true'
}

/** data-needs (DAR-UI-173) → the glossary term that names that access. */
export const NEEDS_TERMS: Readonly<Record<string, string>> = Object.freeze({
  run: 'needsRunAccess',
  edit: 'needsEditAccess',
  'tenant-admin': 'needsTenantAdmin',
})

export function resolveExplainTarget(start: Element | null): ExplainTarget | null {
  if (!start) return null

  const label = start.closest<HTMLElement>(LABEL_SELECTOR)
  if (label) {
    // DAR-UI-173. An action the role can't take stays on the page disabled, marked with the access it asks for: the
    // question on hover is then "why can't I", so it answers with that access instead of what the action would do.
    const needs = isControl(label) && isDisabledControl(label) ? NEEDS_TERMS[label.getAttribute('data-needs') ?? ''] : undefined
    if (needs) return { el: label, term: needs, detail: null }
    if (isControl(label)) {
      // DAR-UI-167. The control's test id first, so a copy or icon change keeps its answer; its name is the fallback
      // (and picks between the entries one id carries by state). A named entry's term is its id; a pattern's or a data
      // entry's is the name, which is what they match.
      const name = normalizeLabel(controlName(label))
      const id = bundledActionId(name, label.getAttribute('data-testid'))
      if (id && lookupAction(id)) return { el: label, term: id, detail: null }
      if (!id && lookupAction(name)) return { el: label, term: name, detail: null }
      // A tile button can still be naming a concept rather than an action — the Timezone
      // tile is a heading with a hit area. Fall through to the noun index for those.
      const noun = lookupLabel(name)
      if (noun) return { el: label, term: noun, detail: null }
    } else {
      // A header cell wraps its text in a span; either way the label's own text is the name.
      const term = lookupLabel(withoutCount(normalizeLabel(ownText(label))))
      if (term) return { el: label, term, detail: null }
    }
  }

  const value = start.closest<HTMLElement>(VALUE_SELECTOR)
  if (value) {
    const text = ownText(value)
    if (TIMESTAMP_PATTERN.test(text)) {
      // Parse the rendered text back so the zone is resolved at THAT instant — August
      // and January answer differently, and a "now" fallback would quietly be wrong.
      const parsed = new Date(text)
      const at = Number.isNaN(parsed.getTime()) ? undefined : parsed
      return { el: value, term: 'timestamp', detail: describeTimeZone(at) }
    }
  }

  return null
}

