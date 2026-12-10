import { readFileSync } from 'node:fs'
import { sync as glob } from 'fast-glob'
import { MASCOT_GLOSSARY } from '../mascotGlossary'
import { describe, expect, it } from 'vitest'
import { NEEDS_TERMS, resolveExplainTarget } from '../mascotTargets'

/**
 * Markup copied from ReconciliationRuleSetManagerPage — the saved-run page a real
 * screenshot showed. Guessing selectors is what left whole pages dead twice, so this
 * asserts against the shapes the page genuinely renders rather than idealised ones.
 */
const PAGE = `
  <div class="static-fact-strip">
    <button type="button" class="static-fact static-fact--button" aria-label="View auth info for source 1">
      <span class="static-page-summary-label">Shopify</span>
      <span class="static-fact__value">gorjana_prod</span>
      <span class="static-fact__sub">Shopify Return References</span>
    </button>
    <button type="button" class="static-fact static-fact--button" aria-label="Edit run setup">
      <span class="static-page-summary-label">Pairs rows on</span>
      <span class="static-fact__value">refundOrReturnId = externalId</span>
    </button>
    <div class="static-fact">
      <span class="static-page-summary-label">Primary ID</span>
      <span class="static-fact__value">refundOrReturnId</span>
    </div>
  </div>
  <div class="ruleset-manager-section-header section-header-row">
    <h2 class="static-page-section-heading">Filters</h2>
    <button type="button" class="app-icon-action" aria-label="Edit filters"><svg></svg></button>
  </div>
  <div class="ruleset-manager-section-header section-header-row">
    <h2 class="static-page-section-heading">Rules</h2>
    <button type="button" class="app-icon-action" aria-label="Edit rules"><svg></svg></button>
  </div>
  <h2 class="static-page-section-heading">Conclusions</h2>
  <button type="button" class="run-conclusion__open" aria-label="Open conclusion Sync stuck"><span>Sync stuck</span></button>
`

function mountPage(): HTMLElement {
  const host = document.createElement('div')
  host.innerHTML = PAGE
  document.body.appendChild(host)
  return host
}

function termFor(host: HTMLElement, selector: string, text: string): string | undefined {
  const el = Array.from(host.querySelectorAll<HTMLElement>(selector))
    .find((node) => node.textContent?.trim() === text)
  expect(el, `no element matched ${selector} with text "${text}"`).toBeTruthy()
  return resolveExplainTarget(el as HTMLElement)?.term
}

describe('the saved run page', () => {
  it('explains every heading and control it puts on screen', () => {
    const host = mountPage()

    expect(termFor(host, 'h2', 'Filters')).toBe('exclusions')
    expect(termFor(host, 'h2', 'Rules')).toBe('ruleSet')
    expect(termFor(host, 'h2', 'Conclusions')).toBe('runConclusions')
    expect(termFor(host, 'span', 'Primary ID')).toBe('primaryId')
    expect(resolveExplainTarget(host.querySelector('[aria-label="Edit filters"] svg'))?.term).toBe('edit-filters')
    expect(resolveExplainTarget(host.querySelector('[aria-label="Edit rules"] svg'))?.term).toBe('edit-rules')
    expect(resolveExplainTarget(host.querySelector('[aria-label="Edit run setup"]'))?.term).toBe('edit-run-setup')
    expect(resolveExplainTarget(host.querySelector('[aria-label="Open conclusion Sync stuck"] span'))?.term).toBe('open conclusion sync stuck')
  })

  it('answers a system fact through its connection, the button it sits in', () => {
    // The system's own name is the fact's label and is data; v-explain answers it at runtime, and the cell itself
    // answers as the auth popup it opens.
    const host = mountPage()
    const value = Array.from(host.querySelectorAll('span')).find((node) => node.textContent?.trim() === 'gorjana_prod')

    expect(resolveExplainTarget(value as HTMLElement)?.term).toBe('view-auth-info-for-source-1')
  })

  it('says nothing about the values themselves outside a control', () => {
    // "refundOrReturnId" is data, not vocabulary. Explaining a value would mean inventing an answer about this
    // tenant's own records.
    const host = mountPage()
    const value = Array.from(host.querySelectorAll('div.static-fact span'))
      .find((node) => node.textContent?.trim() === 'refundOrReturnId')

    expect(resolveExplainTarget(value as HTMLElement)).toBeNull()
  })
})

/**
 * Markup copied from ReconciliationAutomationsPage — hero, section heading, and one
 * tile per saved automation. Nothing on this page is an execution, which is the whole
 * point of the block below: a screenshot showed the mascot describing a run history
 * over a list of automations.
 */
const AUTOMATIONS_PAGE = `
  <h1>Routines</h1>
  <section class="static-page-section">
    <header class="static-page-section-head">
      <h2 class="static-page-section-heading">Routine Runs</h2>
    </header>
    <div class="static-page-section-body">
      <div class="static-page-tile-grid static-page-record-grid">
        <a class="static-page-tile static-page-record-tile">
          <span class="static-page-tile-title">Daily Order Reconciliation</span>
        </a>
      </div>
    </div>
  </section>
`

describe('the automations list page', () => {
  function mountAutomations(): HTMLElement {
    const host = document.createElement('div')
    host.innerHTML = AUTOMATIONS_PAGE
    document.body.appendChild(host)
    return host
  }

  it('describes the automations it lists, not some other page’s run history', () => {
    // Both headings sit over a grid of automation tiles. "Previous runs" belongs to the
    // dashboard's own Previous Runs table and is false here in every particular.
    const host = mountAutomations()

    expect(termFor(host, 'h1', 'Routines')).toBe('automations')
    expect(termFor(host, 'h2', 'Routine Runs')).toBe('automations')
  })

  it('says nothing about an automation’s name', () => {
    // A tile title is this tenant's own data, not vocabulary.
    const host = mountAutomations()
    const title = host.querySelector('.static-page-tile-title')

    expect(resolveExplainTarget(title)).toBeNull()
  })
})

/**
 * Three pages title a section "<something> Runs" over things that are not executions.
 * The alias table was written from the wording rather than from what each heading sits
 * over, so all three answered with the automation dashboard's run history.
 */
describe('headings that say "runs" over something that is not an execution', () => {
  function headingTerm(html: string): string | undefined {
    const host = document.createElement('div')
    host.innerHTML = html
    document.body.appendChild(host)
    return resolveExplainTarget(host.querySelector('h2'))?.term
  }

  it('reads Other Runs on the home page as the saved runs it lists', () => {
    // HomePage's Other Runs grid is otherFlowCards -> savedRunCards: setups you open,
    // each of which executions are instances of. Nothing there has ever run.
    expect(headingTerm('<h2 class="static-page-section-heading">Other Runs</h2>')).toBe('savedRuns')
  })

  it('reads Most Recent on the run history as a result, not a run', () => {
    // featuredOutput is completedGeneratedOutputs[0] — the same list the sibling
    // "Previous Results" section renders the rest of, and it links to a result route.
    expect(headingTerm('<h2 class="static-page-section-heading">Most Recent</h2>')).toBe('previousResults')
  })

  it('still reads Previous Runs on the automation dashboard as the run history', () => {
    expect(headingTerm('<h2 class="static-page-section-heading">Previous Runs</h2>')).toBe('previousRuns')
  })
})

/**
 * Markup lifted from a real mount of ReconciliationRunResultPage, not composed by hand:
 * a sweep of that page resolved ZERO explainable elements, on the one page most of the
 * glossary was written for. Everything it labels uses page-local BEM classes the
 * selector list never named, so the index was looking at a page it could not see.
 */
const RUN_RESULT_PAGE = `
  <div class="run-result-hero">
    <h1 class="static-page-inline-edit-title">CSV Order Compare</h1>
    <p class="static-page-section-description">Mar 31, 2026, 8:11 AM</p>
  </div>
  <section class="run-result-source-details">
    <div class="run-result-source-details__summary">
      <span class="run-result-source-details__eyebrow">Source files</span>
    </div>
    <div class="run-result-source-details__files">
      <span class="run-result-source-details__files-label">Files compared</span>
      <div class="run-result-source-file">
        <span class="run-result-source-file__label">HotWax</span>
        <span class="run-result-source-file__name">orders-1.csv</span>
      </div>
    </div>
  </section>
  <button type="button" class="run-result-step-timeline__toggle">
    <span class="run-result-step-timeline__label micro-label">Run steps</span>
  </button>
  <div class="reconciliation-diff-details__bucket-grid">
    <button type="button" class="reconciliation-diff-bucket">
      <span class="reconciliation-diff-bucket__label">Missing from HotWax</span><strong>1</strong>
    </button>
    <button type="button" class="reconciliation-diff-bucket">
      <span class="reconciliation-diff-bucket__label">Missing from Shopify</span><strong>0</strong>
    </button>
    <button type="button" class="reconciliation-diff-bucket">
      <span class="reconciliation-diff-bucket__label">Rule differences</span><strong>4</strong>
    </button>
    <button type="button" class="reconciliation-diff-bucket">
      <span class="reconciliation-diff-bucket__label">Duplicated</span><strong>2</strong>
    </button>
    <div class="reconciliation-diff-bucket reconciliation-diff-bucket--active">
      <span class="reconciliation-diff-bucket__label">Total results</span><strong>7</strong>
    </div>
  </div>
  <table><thead><tr><th><span>Record ID</span></th><th><span>Diff Detail</span></th></tr></thead></table>
`

describe('the run result page', () => {
  function mountRunResult(): HTMLElement {
    const host = document.createElement('div')
    host.innerHTML = RUN_RESULT_PAGE
    document.body.appendChild(host)
    return host
  }

  it('explains the labels the page actually renders', () => {
    const host = mountRunResult()

    expect(termFor(host, 'span', 'Source files')).toBe('sourceFiles')
    expect(termFor(host, 'span', 'Files compared')).toBe('sourceFiles')
    expect(termFor(host, 'span', 'Run steps')).toBe('runSteps')
    expect(termFor(host, 'th', 'Record ID')).toBe('primaryId')
    expect(termFor(host, 'th', 'Diff Detail')).toBe('diffDetail')
  })

  it('answers both missing buckets, whatever the two systems are called', () => {
    // The bucket label carries the tenant's own system names — "Missing from HotWax",
    // "Missing from Shopify" — so no fixed phrase can match it. One direction-neutral
    // answer beats two that have to know which side is which.
    const host = mountRunResult()

    expect(termFor(host, 'span', 'Missing from HotWax')).toBe('missingInSource')
    expect(termFor(host, 'span', 'Missing from Shopify')).toBe('missingInSource')
  })

  // S99-108: the other bucket tiles were dead hovers (a label inside a button escapes the static sweep below).
  it('answers every other bucket tile too', () => {
    const host = mountRunResult()

    expect(termFor(host, 'span', 'Rule differences')).toBe('ruleDifferences')
    expect(termFor(host, 'span', 'Duplicated')).toBe('duplicateRows')
    expect(termFor(host, 'span', 'Total results')).toBe('selectedRuleTotal')
  })

  it('reaches the run time in the hero, which is a paragraph rather than a cell', () => {
    const host = mountRunResult()
    const target = resolveExplainTarget(host.querySelector('.static-page-section-description'))

    expect(target?.term).toBe('timestamp')
    expect(target?.detail).toBeTruthy()
  })

  it('still says nothing about the values beside those labels', () => {
    // Widening the selector must not turn data into vocabulary: the system name and the
    // file name sit in label-classed spans and are still this tenant's own records.
    const host = mountRunResult()
    const system = host.querySelector('.run-result-source-file__label')
    const file = host.querySelector('.run-result-source-file__name')
    const title = host.querySelector('.static-page-inline-edit-title')

    expect(resolveExplainTarget(system)).toBeNull()
    expect(resolveExplainTarget(file)).toBeNull()
    expect(resolveExplainTarget(title)).toBeNull()
  })

  it('explains the API date range on a run that pulled instead of uploading', () => {
    const host = document.createElement('div')
    host.innerHTML = '<span class="run-result-source-details__eyebrow">API date range</span>'
    document.body.appendChild(host)

    expect(resolveExplainTarget(host.querySelector('span'))?.term).toBe('apiDateRange')
  })
})

/**
 * DAR-UI-103: every label in the app has an answer — first the result surfaces, then (the same day)
 * every setup form. The sweep reads each template the way the dock reads the rendered page: a
 * `{{ }}` hole becomes a stand-in, once as a count and once as a name, so "Statements {{ n }}" and
 * "Missing from {{ system }}" are asked about in the shape they really take. A label marked with
 * v-explain answers through the directive, which wins at runtime.
 */
describe('every label in the app has an answer', () => {
  const FILES = glob('src/**/*.vue', { ignore: ['**/__tests__/**', '**/.claude/**'] })

  /** Labels that are right to say nothing, each with the reason. Silence is a decision, not a gap. */
  const SILENT: Readonly<Record<string, string>> = {
    "let's investigate": 'the home hero is a greeting, not vocabulary',
    'notify me': 'the picker\'s title repeats the button that opened it, and that button already answers',
    'checking…': 'a loading line, gone as soon as the first step lands',
    'darpan': 'the login page has no mascot dock (design system: MascotDock.prompt.md)',
    'sign in': 'the login page has no mascot dock, and the Sign In button answers once signed out pages gain one',
    'user settings': 'page title: it names the page you are on',
    'audit settings': 'page title only while the audit loads or fails to; the audit\'s own name replaces it',
    'account': 'section title over fields that each answer for themselves',
    'approve cli': 'page title; the Approve button carries the consequence',
    'insights': 'page title (DAR-BE-334, DAR-UI-184); the section note says what an insight is',
    'insight': 'page title only while the insight loads or fails to; its own name replaces it (DAR-BE-334, DAR-UI-184)',
    'schema library': 'page title; Saved Schemas right below it answers',
    'netsuite': 'page title naming the system whose connections are listed',
    'hotwax': 'page title naming the system whose connections are listed',
    'shopify': 'page title naming the system whose connections are listed',
    'sftp servers': 'page title over the list',
    'run editor': 'page title',
    'no matching results': 'an empty state; the next line suggests words to try',
    'enabled': 'AI Configuration stores it and nothing reads it (DAR-BE-213) — any consequence would be invented',
  }

  /**
   * Silent in one place only, keyed `<file>: "<label>"` as the sweep reports it, so a generic word stays a gap
   * everywhere else it shows up.
   */
  const SILENT_HERE: Readonly<Record<string, string>> = {
    'pages/reconciliation/NetSuiteQueryWorkflowPage.vue: "Values"': 'match-rule table column; the Add match rule button below it says what a rule does',
    'pages/reconciliation/ReconciliationRunResultPage.vue: "Cancel run"': 'the confirm dialog\'s title repeats the cancel button that opened it, and that button already answers',
    'pages/reconciliation/NetSuiteQueryWorkflowPage.vue: "Column"': 'column-editor table column; the Add column button below it says what a column can be',
  }

  const LABELS = 'th, dt, legend, h1, h2, h3, h4, h5, h6, .static-page-section-heading, [class*="label"], [class*="eyebrow"]'
  const CONTROLS = 'button, a, [role="button"]'

  /** `fill` stands in for every hole: a number for a count, a word for a system's name. */
  function staticMarkup(template: string, fill: string): string {
    return template
      .replace(/<!--[\s\S]*?-->/g, '')
      // A nested <template> parses into an inert fragment that querySelectorAll cannot see.
      .replace(/<template\b/g, '<div').replace(/<\/template>/g, '</div>')
      .replace(/\{\{[\s\S]*?\}\}/g, fill)
      // A self-closing component would otherwise swallow its siblings as children.
      .replace(/<([A-Z][\w]*)((?:[^>"']|"[^"]*"|'[^']*')*?)\/>/g, '<$1$2></$1>')
  }

  it('answers every label they put on screen', () => {
    const unanswered: string[] = []
    let swept = 0
    for (const file of FILES) {
      const relative = file.split('src/')[1] as string
      const source = readFileSync(file, 'utf-8').match(/<template>([\s\S]*)<\/template>/)?.[1] ?? ''
      // The same template twice — holes as a count, holes as a name — so "Statements {{ n }}" and
      // "Missing from {{ system }}" are each asked about in the shape they really take.
      const asCount = document.createElement('div')
      asCount.innerHTML = staticMarkup(source, '12')
      const asName = document.createElement('div')
      asName.innerHTML = staticMarkup(source, 'Shopify')
      document.body.append(asCount, asName)
      const named = Array.from(asName.querySelectorAll(LABELS))
      Array.from(asCount.querySelectorAll(LABELS)).forEach((el, index) => {
        if (el.closest(CONTROLS) || el.hasAttribute('v-explain')) return
        // A part marked with v-explain answers for itself, so its words are not this label's.
        const own = el.cloneNode(true) as Element
        own.querySelectorAll('[v-explain]').forEach((part) => part.remove())
        const text = (own.textContent ?? '').replace(/\s+/g, ' ').trim()
        // Only holes, or only punctuation: the label is this tenant's data, and silence is right.
        if (!/[a-z]{2}/i.test(text.replace(/\d+/g, ''))) return
        swept += 1
        if (resolveExplainTarget(el) || resolveExplainTarget(named[index] ?? null)) return
        if (!SILENT[text.toLowerCase()]) unanswered.push(`${relative}: "${text}"`)
      })
      asCount.remove()
      asName.remove()
      // A fact drawn from data names its label in script ({ key: 'url', label: 'Base URL', … }: StaticFactStrip,
      // the connection pages' ConnectionDashboard). One that carries explain: '…' answers for itself.
      for (const [fact, text = ''] of readFileSync(file, 'utf-8').matchAll(/\{\s*key: '[^']*', label: '([^']+)'[^{}]*\}/g)) {
        if (fact.includes("explain: '")) continue
        const el = document.createElement('span')
        el.className = 'static-page-summary-label'
        el.textContent = text
        swept += 1
        if (!resolveExplainTarget(el) && !SILENT[text.toLowerCase()]) unanswered.push(`${relative}: "${text}"`)
      }
    }
    expect(FILES.length, 'no components were swept — the glob is wrong').toBeGreaterThan(80)
    // A floor, not a tally: folding a component written twice into one (S99-122) sweeps its labels once, not twice.
    expect(swept, 'no labels were swept — the markup rewrite is wrong').toBeGreaterThan(140)
    expect(Object.keys(SILENT_HERE).filter((gap) => !unanswered.includes(gap)), 'answered or gone now: remove it from SILENT_HERE').toEqual([])
    const fresh = unanswered.filter((gap) => !SILENT_HERE[gap])
    expect(fresh, `labels with no answer:\n${fresh.join('\n')}`).toEqual([])
  })

  /** DAR-OPS-029 U14: the five labels the label-literal sweep found unanswered now answer as their page means them. */
  it('answers the script-drawn labels by the meaning they have on their page', () => {
    const label = (text: string) => {
      const el = document.createElement('span')
      el.className = 'static-page-summary-label'
      el.textContent = text
      return resolveExplainTarget(el)?.term
    }
    expect(label('Sends as')).toBe('scriptSendsAs')
    expect(label('Conclusion')).toBe('runConclusions')
    expect(label('Field Path')).toBe('sourceField')
  })

  /**
   * "Answers" is not "answers right". A browser hover found Status on the automation editor reading as a run's
   * status, Run (the schedule preset) as one execution, and Active on every connection form as an automation's
   * schedule switch — all through one-word global aliases, all counted as answered by the sweep above. These pin
   * each such word to the meaning it has on that page.
   */
  it('gives a word that means different things on different pages its own meaning there', () => {
    const PINNED: readonly (readonly [string, string, string, number])[] = [
      ['pages/reconciliation/ReconciliationAutomationWorkflowPage.vue', 'Status', 'activeFlag', 1],
      ['pages/reconciliation/ReconciliationAutomationWorkflowPage.vue', 'Run', 'automationSchedule', 1],
      ['components/audit/AuditCheckEditor.vue', 'Run', 'savedRun', 1],
      ['pages/reconciliation/AuditSettingsPage.vue', 'Schedule', 'auditScheduleTime', 1],
      ['pages/settings/NetSuiteAuthDashboardPage.vue', 'Active', 'connectionActive', 1],
      ['pages/settings/NetSuiteAuthWorkflowPage.vue', 'Active', 'connectionActive', 1],
      ['pages/settings/OmsRestSourceDashboardPage.vue', 'Active', 'connectionActive', 1],
      ['pages/settings/OmsRestSourceWorkflowPage.vue', 'Active', 'connectionActive', 1],
      ['pages/settings/ShopifyAuthDashboardPage.vue', 'Active', 'connectionActive', 1],
      ['pages/settings/ShopifyAuthWorkflowPage.vue', 'Active', 'connectionActive', 1],
      // S99-108: a match rule's field is a NetSuite transaction field, not a schema field (this page has no schema).
      ['pages/reconciliation/NetSuiteQueryWorkflowPage.vue', 'Field', 'netSuiteMatchField', 1],
    ]
    for (const [file, word, key, count] of PINNED) {
      const source = readFileSync(`src/${file}`, 'utf-8')
      const labels = Array.from(source.matchAll(new RegExp(`<[a-z0-9]+[^>]*class="[^"]*label[^"]*"[^>]*>${word}<`, 'g'))).map((m) => m[0])
      // A StaticFactStrip fact names its label in script (DAR-UI-126): { label: 'Schedule', …, explain: 'auditScheduleTime', … }.
      const facts = Array.from(source.matchAll(new RegExp(`label: '${word}'[^{}]*`, 'g'))).map((m) => m[0])
      expect(labels.length + facts.length, `${file}: expected ${count} "${word}" label(s)`).toBe(count)
      for (const tag of labels) expect(tag, `${file}: "${word}"`).toContain(`v-explain="'${key}'"`)
      for (const fact of facts) expect(fact, `${file}: "${word}"`).toContain(`explain: '${key}'`)
    }
  })

  /**
   * A glossary key as a template names it: the directive itself, or the explain prop of a component that puts the
   * directive on its own element (StaticRecordTitle's explain="…", a StaticFactStrip fact's explain: '…', DAR-UI-126).
   */
  const EXPLAIN_KEY = /(?:v-explain="'|(?<![\w-])explain="|(?<![\w-])explain: ')([A-Za-z]+)['"]/g

  /** A directive naming an entry nobody wrote is a hover that silently says nothing. */
  it('points every v-explain at an entry that exists', () => {
    const missing: string[] = []
    let directives = 0
    for (const file of FILES) {
      for (const match of readFileSync(file, 'utf-8').matchAll(EXPLAIN_KEY)) {
        directives += 1
        if (!MASCOT_GLOSSARY[match[1] as string]) missing.push(`${file.split('src/')[1]}: ${match[1]}`)
      }
    }
    expect(directives, 'no v-explain was found — the pattern is wrong').toBeGreaterThan(40)
    expect(missing).toEqual([])
  })

  /** An entry kept out of the index and named by no directive can never be reached. */
  it('reaches every directive-only entry from some template', () => {
    const used = new Set<string>()
    for (const file of FILES) for (const match of readFileSync(file, 'utf-8').matchAll(EXPLAIN_KEY)) used.add(match[1] as string)
    // DAR-UI-173. The access lines are reached through data-needs on a disabled action, and only if some template carries it.
    for (const [needs, term] of Object.entries(NEEDS_TERMS)) {
      if (FILES.some((file) => new RegExp(`(?:data-needs|needs)="${needs}"`).test(readFileSync(file, 'utf-8')))) used.add(term)
    }
    const orphans = Object.entries(MASCOT_GLOSSARY).filter(([key, entry]) => entry.byDirectiveOnly && !used.has(key)).map(([key]) => key)
    expect(orphans).toEqual([])
  })
})
