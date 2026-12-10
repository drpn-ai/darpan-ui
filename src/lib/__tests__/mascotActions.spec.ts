import { readFileSync } from 'node:fs'
import SHIPPED_IDS from './mascotActionIds.json'
import { sync as glob } from 'fast-glob'
import { describe, expect, it } from 'vitest'
import { MASCOT_ACTIONS, lookupAction } from '../mascotActions'
import { resolveExplainTarget } from '../mascotTargets'

function render(html: string): HTMLElement {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.appendChild(host)
  return host
}

describe('explaining a control', () => {
  it('answers an icon button through the name a screen reader would announce', () => {
    const host = render('<button type="button" aria-label="Run ruleset"><svg></svg></button>')

    expect(resolveExplainTarget(host.querySelector('svg'))?.term).toBe('run-ruleset')
  })

  it('answers a text button by what it says', () => {
    const host = render('<button type="button">Stop run</button>')

    expect(resolveExplainTarget(host.querySelector('button'))?.term).toBe('stop-run')
  })

  // DAR-UI-167 (U16a R2: an icon swap on "+ Add tenant" killed its answer). The test id is the key; the name, the fallback.
  it('keeps answering a control by its test id when its words change', () => {
    const renamed = render('<button type="button" data-testid="ruleset-manager-run-ruleset" aria-label="Start a run"></button>')
    expect(resolveExplainTarget(renamed.querySelector('button'))?.term).toBe('run-ruleset')
    expect(lookupAction('run-ruleset')?.title).toBe('Run ruleset')
  })

  it('picks between the entries one test id carries by the name it reads now, and is silent once that name is unknown', () => {
    const cancel = render('<button type="button" data-testid="run-result-cancel">Cancel run</button>')
    const stopping = render('<button type="button" data-testid="run-result-cancel">Stopping run…</button>')
    const renamed = render('<button type="button" data-testid="run-result-cancel">Halt</button>')
    expect(resolveExplainTarget(cancel.querySelector('button'))?.term).toBe('cancel-run')
    expect(resolveExplainTarget(stopping.querySelector('button'))?.term).toBe('stopping-run')
    expect(resolveExplainTarget(renamed.querySelector('button'))).toBeNull()
  })

  it('stays silent for a test id no entry claims and a name nothing answers', () => {
    const unknown = render('<button type="button" data-testid="nobody-claims-this">Frobnicate</button>')
    expect(resolveExplainTarget(unknown.querySelector('button'))).toBeNull()
  })

  it('names a list tile by its title, not by the tenant data beside it', () => {
    // "Timezone Asia/Kolkata" is a name plus a value. Taking the whole text would make
    // every tile unique to its own data and so permanently unexplainable.
    const host = render(`
      <button type="button" class="static-page-list-tile">
        <span class="static-page-tile-title static-page-list-tile__title">Timezone</span>
        <span class="tenant-settings-list-status">Asia/Kolkata</span>
      </button>
    `)

    expect(resolveExplainTarget(host.querySelector('button'))?.term).toBe('timezone')
  })

  it('lets a label inside a button keep its own answer', () => {
    // The rule-set manager's System card is a button wrapping a label. The value's own
    // explanation is the better answer there, and the button must not swallow it.
    const host = render(`
      <button type="button" class="ruleset-manager-basic-card">
        <span class="static-page-summary-label">System</span>
        <span>Shopify</span>
      </button>
    `)

    expect(resolveExplainTarget(host.querySelector('.static-page-summary-label'))?.term).toBe('systemLabel')
  })

  it('answers a control whose name carries live data', () => {
    const download = render('<button type="button" aria-label="Download orders-1.csv"></button>')
    const chip = render('<button type="button" aria-label="Remove GORJANA_US"></button>')

    // The varying half is this tenant's own record, so the answer deliberately ignores it.
    expect(resolveExplainTarget(download.querySelector('button'))?.term).toBe('download orders-1.csv')
    expect(lookupAction('download orders-1.csv')?.title).toBe('Download')
    expect(resolveExplainTarget(chip.querySelector('button'))?.term).toBe('remove gorjana_us')
    expect(lookupAction('remove gorjana_us')?.title).toBe('Remove')
  })

  it('answers an icon action that navigates, which is an anchor and not a button', () => {
    // The play beside the gear on a run history: same size, same row, same job to the
    // person using it — and a RouterLink, so matching on the tag left it dead.
    const play = render('<a class="app-icon-action" aria-label="Open run" title="Open run"><svg></svg></a>')
    const tile = render('<a class="static-page-tile"><span class="static-page-tile-title">Daily Order Reconciliation</span></a>')

    expect(resolveExplainTarget(play.querySelector('svg'))?.term).toBe('open-run')
    // A link with no name of its own is named by this tenant's data, so it stays silent.
    expect(resolveExplainTarget(tile.querySelector('.static-page-tile-title'))).toBeNull()
  })

  it('stays silent on a button nobody has written an answer for', () => {
    const host = render('<button type="button">Frobnicate</button>')

    expect(resolveExplainTarget(host.querySelector('button'))).toBeNull()
  })
})

describe('action entries', () => {
  // DAR-UI-167. The id is the contentKey a prod edit is stored under: never renamed once shipped.
  it('keeps every shipped id', () => {
    const missing = (SHIPPED_IDS as string[]).filter((id) => !Object.prototype.hasOwnProperty.call(MASCOT_ACTIONS, id))
    expect(missing, 'a shipped id is gone: its prod edits strand on the old row. Restore the id, or retire it with a migration and drop it here.').toEqual([])
    const unlisted = Object.keys(MASCOT_ACTIONS).filter((id) => !(SHIPPED_IDS as string[]).includes(id))
    expect(unlisted, 'a new entry: add its id to mascotActionIds.json').toEqual([])
  })

  it('has kebab ids, and each name and test id answering one entry only (a test id may carry several, by name)', () => {
    const names = new Map<string, string>()
    for (const [id, entry] of Object.entries(MASCOT_ACTIONS)) {
      expect(id, id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(entry.names.length, id).toBeGreaterThan(0)
      for (const name of entry.names) {
        expect(name, `${id}: names are normalised`).toBe(name.replace(/\s+/g, ' ').trim().toLowerCase())
        expect(names.get(name), `${name} answers ${names.get(name)} and ${id}`).toBeUndefined()
        names.set(name, id)
      }
      expect(new Set(entry.controls ?? []).size, id).toBe((entry.controls ?? []).length)
    }
  })

  const RENDERED_LIMIT = 200

  it('keeps every entry to something a person will actually read', () => {
    const overruns = Object.entries(MASCOT_ACTIONS)
      .map(([name, entry]) => ({ name, length: `${entry.title} — ${entry.body}`.length }))
      .filter((row) => row.length > RENDERED_LIMIT)

    expect(overruns, `too long for a corner bubble: ${JSON.stringify(overruns)}`).toEqual([])
  })

  it('starts every body lowercase, since the title leads the sentence', () => {
    for (const [name, entry] of Object.entries(MASCOT_ACTIONS)) {
      const first = entry.body.trimStart().charAt(0)
      expect(first === first.toLowerCase(), `${name}: "${entry.body.slice(0, 24)}…"`).toBe(true)
    }
  })

  it('never opens by conjugating its own title', () => {
    // The rule that makes an entry worth having. "Stop run — stops the run" costs a hover
    // and teaches nothing. Narrow on purpose: it catches the one restatement that is
    // mechanically detectable — a body whose first word is the title's first word in
    // another tense — and leaves the rest to review, rather than guessing at meaning.
    const stem = (word: string) => word.toLowerCase().replace(/[^a-z]/g, '').slice(0, 4)
    const echoes = Object.entries(MASCOT_ACTIONS).filter(([, entry]) => {
      const titleWord = stem(entry.title.split(/\s+/)[0] ?? '')
      const bodyWord = stem(entry.body.trimStart().split(/\s+/)[0] ?? '')
      return titleWord.length >= 3 && titleWord === bodyWord
    })

    expect(echoes.map(([name]) => name)).toEqual([])
  })

})

/**
 * "All buttons should have hints" — enforced rather than asserted.
 *
 * Sweeps every component in the app, reads each button's name the way the runtime does,
 * and fails on any that resolves to nothing. A new button without an entry cannot reach
 * a user silently: it breaks this test first.
 */
describe('every button in the app has an answer', () => {
  /**
   * Controls whose name is not in the template at all, with the reason each is allowed to
   * be. Two honest kinds: a name supplied by whoever renders the component, and a name
   * that IS this tenant's data — an option, a tenant, a date — where silence is the
   * correct answer rather than a gap. A new computed-name button fails this test until
   * somebody decides which kind it is.
   */
  const COMPUTED_NAMES: Readonly<Record<string, string>> = {
    'pages/settings/ConnectionDashboard.vue': 'edit/delete/back names are props; each page\'s literal names are swept with the wrappers below (DAR-OPS-029 U11)',
    'components/reconciliation/ConclusionPart.vue': 'fieldLabel prop; the conclusions editor\'s six Change … names are swept with the wrappers below (S99-115)',
    'components/ui/AppCancelAction.vue': "label prop, default 'Cancel' — the entry answers it",
    'components/ui/AppSaveAction.vue': "label prop, default 'Save'; callers pass Save rule / Save exclusion",
    'components/ui/AppToggleSwitch.vue': 'label prop; the automation running/paused pair is entered',
    'components/ui/JsonCollapseNode.vue': 'toggleLabel builds "Expand <name> object" — the expand/collapse pattern answers it',
    'components/ui/AppSelect.vue': 'the trigger shows the selected value and each option IS a value, not vocabulary',
    'components/ui/StaticRecordTitle.vue': 'toggleLabel prop; each caller\'s toggle-label is swept with the wrappers below',
    // DAR-BE-334: the agent's offered answers are its own words; the title toggle's three labels are each entered
    // ('on schedule', 'on schedule: scheduling needs tenant admin', 'on schedule: set up a schedule first').
    'components/settings/QueryDataPopup.vue': 'each Keep chip is named by the field it keeps (data)',
    'pages/settings/TenantScriptPage.vue': 'agent answer choices (data) and toggleLabel (three entered labels)',
    'components/ui/EmptyState.vue': 'the caller supplies action.label; the caller is where the entry belongs',
    'components/ui/ErrorState.vue': 'the caller supplies action.label; the caller is where the entry belongs',
    'components/shell/CommandPalette.vue': 'rows are named by the command list, and are navigation rather than an action on data',
    'components/shell/MascotDock.vue': 'the mascot itself: hovering it shows its own label, not an explanation of it',
    'components/shell/MascotWarningPopup.vue': 'a warning action\'s label comes from the page that raised it, and Dismiss is entered',
    // DAR-UI-181: a suggestion under the box (a schedule recipient) is a person and their address, as a select's option is a value.
    'components/workflow/WorkflowChipTextInput.vue': 'each suggestion IS a value (a person and their address), not vocabulary; its chip button is covered by the remove pattern',
    'components/workflow/WorkflowSelect.vue': 'ariaLabel is supplied per caller; its chip button is covered by the remove pattern',
    'components/workflow/WorkflowStepForm.vue': 'primaryLabel is the step\'s own verb, supplied by each workflow',
    'components/workflow/WorkflowShortcutChoiceCards.vue': 'a choice card is named by the choice, which is data',
    'pages/reconciliation/ReconciliationRunResultPage.vue': 'a result row is named by its bucket, conclusion or rule, a record row by its record and a step row by its stage (data); the icon actions are entered',
    'pages/reconciliation/ReconciliationDiffPage.vue': 'a calendar cell is a date',
    'components/reconciliation/RunFlowchartBoard.vue': 'a question box and an openable finding are named by their question and finding, which are data; the + buttons are entered',
    // DAR-UI-175: a folded acknowledgement opens from its own who · date line, which is data (a person and a day).
    'components/audit/AuditFindingDetail.vue': 'the acknowledgement fold toggle is named by who acknowledged it and when (data)',
    'components/reconciliation/RunRecordCard.vue': 'the acknowledgement fold toggle is named by who acknowledged it and when (data)',
    'components/audit/AuditColumns.vue': 'the drill-down rows, breadcrumb steps and cause-group toggles are named by the audit\'s own categories, statements, checks, findings and causes; its icon actions and retries are entered',
    'components/workflow/WorkflowDateRangeCalendar.vue': 'the start and end fields and each day cell are named by a date; the month arrows are entered',
    'pages/reconciliation/AuditReportPage.vue': 'a filter pill is named by its live count and its status label; Export report is entered',
    'pages/reconciliation/ReconciliationAutomationDashboardPage.vue': 'the running/paused toggle is named by activeToggleLabel — Automation is running / Automation is paused, both entered',
    'pages/reconciliation/AuditSettingsPage.vue': 'a level option in the priority popup is named by its level word (P0 today, Same as R11), a value not vocabulary; the cells that open it are answered by the priority patterns',
    'components/audit/AuditFeedbackBubble.vue': 'the trigger is "Feedback" (entered) or "Feedback, N recent notes", a live count; Send is entered',
    'components/audit/AuditAcknowledgePopover.vue': 'the reminder switch is named by the tenant\'s remind days ("Remind me in 5 days if still open"), a live setting',
    'pages/reconciliation/ReconciliationRuleSetManagerPage.vue': 'a read-option switch is named by the option and its system ("Open orders only, HotWax"), which is data',
    'components/audit/AuditAgentPanel.vue': 'a question\'s option buttons are named by the agent\'s own options, which are data; Send to agent is entered',
    'components/audit/AuditPopover.vue': 'the trigger is named by its caller\'s label (AuditAcknowledgePopover, AuditFeedbackBubble), swept as a wrapper',
  }

  /**
   * Not only <button>. Several icon actions are RouterLinks because they navigate — the
   * play beside the gear on a run history is an anchor, and scoping this sweep to the
   * literal tag left it a dead hover next to a working one. A link is included only when
   * it carries an explicit name; a link named by its own content is named by data.
   */
  // DAR-UI-173: AppActionLink is a RouterLink that stays on the page disabled for a role that can't take it.
  const CONTROL_TAGS = ['button', 'RouterLink', 'AppActionLink', 'a ']

  function buttonTags(source: string): { tag: string, inner: string }[] {
    const found: { tag: string, inner: string }[] = []
    for (const openTag of CONTROL_TAGS) {
    for (let i = 0; ;) {
      const start = source.indexOf(`<${openTag}`, i)
      if (start === -1) break
      let j = start + openTag.length + 1
      let quote: string | null = null
      while (j < source.length) {
        const char = source[j] as string
        if (quote) { if (char === quote) quote = null }
        else if (char === '"' || char === "'") quote = char
        else if (char === '>') break
        j += 1
      }
      const closeTag = openTag.trim() === 'button' ? '</button>' : `</${openTag.trim()}>`
      const close = source.indexOf(closeTag, j)
      const tag = source.slice(start, j + 1)
      const named = /(?<![\w:-])(aria-label|title)="[^"]+"/.test(tag) || /:(aria-label|title)="[^"]+"/.test(tag)
      // A link with no name of its own is named by what it contains, which is data.
      if (openTag === 'button' || named) {
        found.push({ tag, inner: close === -1 ? '' : source.slice(j + 1, close) })
      }
      i = j + 1
    }
    }
    return found
  }

  /**
   * A template literal is a real name with a hole in it; probe it with the hole filled. One
   * that is only holes and punctuation (`${item.label}, ${item.sub}`) is this tenant's data.
   */
  function probeTemplates(expression: string): { probes: string[], rest: string } {
    const probes: string[] = []
    const rest = expression.replace(/`([^`]*)`/g, (_all, body: string) => {
      const probe = body.replace(/\$\{[^}]*\}/g, 'x').trim()
      if (/[a-z]/i.test(probe.replace(/\bx\b/g, ''))) probes.push(probe)
      return ''
    })
    return { probes, rest }
  }

  /** Quoted words in an expression are a name only as a branch, never as a call's argument ('en-US'). */
  function quotedNames(expression: string): string[] {
    const branches = expression.replace(/\(\s*'[^']*'\s*(?=[,)])/g, '(')
    return Array.from(branches.matchAll(/'([^']+)'/g)).map((match) => match[1] as string)
  }

  function namesFor(tag: string, inner: string): string[] {
    for (const attribute of ['aria-label', 'title']) {
      const literal = tag.match(new RegExp(`(?<![\\w:-])${attribute}="([^"]*)"`))
      if (literal?.[1]?.trim()) return [literal[1].trim()]
      const bound = tag.match(new RegExp(`(?<![\\w-]):${attribute}="([^"]*)"`))
      if (bound?.[1]) {
        const { probes, rest } = probeTemplates(bound[1])
        return [...probes, ...quotedNames(rest)].filter(Boolean)
      }
    }
    // Mirrors controlName(): a list tile is named by its title span, not by the data beside it.
    const tile = inner.match(/class="[^"]*static-page-tile-title[^"]*"[^>]*>([^<]+)</)
    if (tile) {
      // controlName() reads this span and nothing else, so if its text is pure
      // interpolation the runtime name is this tenant's data — and silence is right.
      const tileText = (tile[1] ?? '').replace(/\{\{[\s\S]*?\}\}/g, '').replace(/\s+/g, ' ').trim()
      return tileText ? [tileText] : []
    }

    const names: string[] = []
    // An aria-hidden glyph (a chevron, an icon) is not part of what the control is called.
    const spoken = inner.replace(/<(\w+)\b[^>]*\baria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, '')
    const plain = spoken.replace(/\{\{([\s\S]*?)\}\}/g, (_all, expression: string) => {
      const { probes, rest } = probeTemplates(expression)
      names.push(...probes, ...quotedNames(rest))
      return ''
    })
    const text = plain.replace(/<[^>]*>/g, '').replace(/&times;/g, '×').replace(/\s+/g, ' ').trim()
    if (text) names.push(text)
    return names.filter(Boolean)
  }

  /** The named entry whose names hold this one, or null. */
  function entryNamed(name: string): string | null {
    return Object.entries(MASCOT_ACTIONS).find(([, entry]) => entry.names.includes(name))?.[0] ?? null
  }

  function normalize(name: string): string {
    return name.replace(/\s+/g, ' ').trim().replace(/[:：]$/, '').toLowerCase()
  }

  // The sweep reads names the way controlName() does at runtime, so these three are not names.
  it('reads no name from an aria-hidden glyph, a call argument, or a template that is only holes', () => {
    expect(namesFor('<button type="button">', '<span aria-hidden="true">›</span> <span>{{ groupLabel(index) }}</span>')).toEqual([])
    expect(namesFor('<button type="button">', "<span>{{ pill.count.toLocaleString('en-US') }}</span> <span>{{ pill.label }}</span>")).toEqual([])
    expect(namesFor('<button :aria-label="rail ? `${item.label}, ${item.sub}` : undefined">', '')).toEqual([])
  })

  it('still reads a name written as a ternary branch or a template with words in it', () => {
    expect(namesFor('<button type="button">', "{{ retrying ? 'Retrying…' : retryLabel }}")).toEqual(['Retrying…'])
    expect(namesFor('<button :aria-label="`Export ${bar.system} extract`">', '')).toEqual(['Export x extract'])
    expect(namesFor('<button type="button">', '<span aria-hidden="true">›</span> Retry from last read')).toEqual(['Retry from last read'])
  })

  it('answers the names those buttons carry at runtime, not just their template form', () => {
    expect(lookupAction('retry 3 not run')?.title).toBe('Retry not run')
    expect(lookupAction('revoke aditis-macbook.local')?.title).toBe('Revoke')
    expect(lookupAction('export shopify extract')?.title).toBe('Export extract')
    expect(lookupAction('edit chat space ops')?.title).toBe('Edit')
    expect(lookupAction('retry not running')).toBeNull()
  })

  // DAR-UI-126. A StaticFactStrip cell is named in script ("Label: value"), out of the template sweep's reach.
  it('answers the settings-page facts by the names their pages give them', () => {
    expect(lookupAction('schedule: daily at 7:00 am')?.title).toBe('Schedule')
    expect(lookupAction('sends to: 2 addresses · #ops-daily')?.title).toBe('Sends to')
    // DAR-UI-127: Audit settings names its own, so a query's answer never reads over an audit's.
    expect(lookupAction('audit schedule: daily at 6:00 am')?.body).toContain('every check of this audit')
    expect(lookupAction('after each run: email to 4 people + 1 more')?.title).toBe('After each run')
    expect(lookupAction('audit posts to: gorjana ops')?.body).toContain('summary card')
    // DAR-UI-128: the Ruleset manager's facts and conclusion rows.
    expect(lookupAction('view auth info for source 1')?.title).toBe('Source 1 connection')
    expect(lookupAction('edit run setup')?.title).toBe('Edit run setup')
    expect(lookupAction('open conclusion return not in netsuite')?.title).toBe('Conclusion')
  })

  it('resolves every button name written in a template', () => {
    const files = glob('src/**/*.vue', { ignore: ['**/__tests__/**', '**/.claude/**'] })
    expect(files.length, 'no components were swept — the glob is wrong').toBeGreaterThan(30)

    const unanswered: string[] = []
    for (const file of files) {
      const relative = file.split('src/')[1] as string
      // The template only: <script> and <style> both mention "<button>" in prose, and a
      // comment is not a control.
      const source = readFileSync(file, 'utf-8').match(/<template>([\s\S]*)<\/template>/)?.[1] ?? ''
      for (const { tag, inner } of buttonTags(source)) {
        const names = namesFor(tag, inner)
        if (names.length === 0) {
          if (!COMPUTED_NAMES[relative]) unanswered.push(`${relative}: a button whose name is computed and undocumented`)
          continue
        }
        for (const name of names) {
          if (!lookupAction(normalize(name))) unanswered.push(`${relative}: "${name}"`)
          // And through the dock's own path: a registry hit is no proof if the recogniser
          // normalises the name differently on the way in (DAR-UI-103 cut "source 1" to "source").
          else if (!answersAtRuntime(name)) unanswered.push(`${relative}: "${name}" (in the registry, but the dock never reaches it)`)
        }
      }
    }

    expect(unanswered, `buttons with no answer:\n${unanswered.join('\n')}`).toEqual([])
  })

  /** DAR-UI-167. Controls a named entry answers that carry no static test id: keyed by name only. May only shrink. */
  const NO_TEST_ID: readonly string[] = [
    'components/audit/AuditColumns.vue: explain to the agent',
    'components/audit/AuditColumns.vue: retry from last read',
    'components/reconciliation/ConclusionLine.vue: done with this line',
    'components/reconciliation/ConclusionPart.vue: done with this line',
    'components/reconciliation/RuleSetBoard.vue: delete pre-action',
    'components/reconciliation/RuleSetBoard.vue: delete rule',
    'components/reconciliation/RunFlowchartBoard.vue: add next question',
    'components/reconciliation/RunFlowchartBoard.vue: ask why',
    'components/reconciliation/RunFlowchartBoard.vue: next',
    'components/shell/CommandPalette.vue: close',
    'components/ui/AppListPager.vue: next',
    'components/ui/AppListPager.vue: previous',
    'components/workflow/WorkflowDateRangeCalendar.vue: end',
    'components/workflow/WorkflowDateRangeCalendar.vue: show next month',
    'components/workflow/WorkflowDateRangeCalendar.vue: show previous month',
    'components/workflow/WorkflowDateRangeCalendar.vue: start',
    'components/workflow/WorkflowStepForm.vue: back',
    'pages/HomePage.vue: more',
    'pages/jsonschema/JsonSchemaEditorPage.vue: remove field row',
    'pages/jsonschema/JsonSchemaEditorPage.vue: retry loading schema',
    'pages/reconciliation/RunFlowchartSettingsPage.vue: add exception',
    'pages/reconciliation/RunFlowchartSettingsPage.vue: add finding',
    'pages/reconciliation/RunFlowchartSettingsPage.vue: stop editing',
    'pages/settings/ConnectionDashboard.vue: run connection diagnostics',
    'pages/settings/TenantScriptsPage.vue: more',
  ]

  it('keys every control with a static test id by it: claimed by the entries its names answer, and by no other', () => {
    const files = glob('src/**/*.vue', { ignore: ['**/__tests__/**', '**/.claude/**'] })
    const namesById = new Map<string, Set<string>>()
    const noTestId = new Set<string>()
    for (const file of files) {
      const relative = file.split('src/')[1] as string
      const source = readFileSync(file, 'utf-8').match(/<template>([\s\S]*)<\/template>/)?.[1] ?? ''
      for (const { tag, inner } of buttonTags(source)) {
        const testId = tag.match(/(?<![\w:-])data-testid="([^"]+)"/)?.[1]
        for (const name of namesFor(tag, inner).map(normalize)) {
          if (testId) namesById.set(testId, (namesById.get(testId) ?? new Set()).add(name))
          else if (entryNamed(name)) noTestId.add(`${relative}: ${name}`)
        }
      }
    }
    expect(namesById.size, 'no test ids were swept — the scan is wrong').toBeGreaterThan(100)
    const wrong: string[] = []
    const claimants = (testId: string) => Object.entries(MASCOT_ACTIONS).filter(([, entry]) => entry.controls?.includes(testId)).map(([id]) => id).sort()
    for (const [testId, names] of namesById) {
      const ids = [...names].map(entryNamed)
      // Every name it reads is a named entry's: exactly those entries claim it. Else (a pattern or data name) none may.
      const want = ids.every(Boolean) ? [...new Set(ids as string[])].sort() : []
      if (claimants(testId).join() !== want.join()) wrong.push(`${testId} (${[...names].join(' / ')}): claimed by [${claimants(testId)}], want [${want}]`)
    }
    for (const [id, entry] of Object.entries(MASCOT_ACTIONS)) {
      for (const testId of entry.controls ?? []) if (!namesById.has(testId)) wrong.push(`${id} claims ${testId}, which no template carries`)
    }
    expect(wrong, wrong.join('\n')).toEqual([])
    expect([...noTestId].sort(), 'a control with no test id: give it one (then claim it), or list it in NO_TEST_ID').toEqual([...NO_TEST_ID].sort())
  })

  /**
   * DAR-UI-103. Save, Cancel and toggle are components that render a <button> named by their
   * `label` prop, so the raw-tag sweep above never saw a caller's name: "Save deployment",
   * "Save conclusions", "Revert" and "Run on schedule" were all dead while it stayed green.
   */
  /** What the dock does on hover: render the control and resolve it. */
  function answersAtRuntime(name: string): boolean {
    const host = document.createElement('div')
    const button = document.createElement('button')
    button.setAttribute('aria-label', name)
    host.appendChild(button)
    document.body.appendChild(host)
    const answered = resolveExplainTarget(button) !== null
    host.remove()
    return answered
  }

  const WRAPPERS: Readonly<Record<string, string | null>> = { AppSaveAction: 'Save', AppCancelAction: 'Cancel', AppToggleSwitch: null, StaticRecordTitle: null, AuditPopover: null, ConnectionDashboard: null, ConclusionPart: null }
  /** The prop(s) each wrapper names its buttons by: the settings-page title (DAR-UI-126) names its switch by toggle-label. */
  const NAME_PROP: Readonly<Record<string, string | readonly string[]>> = {
    StaticRecordTitle: 'toggle-label',
    ConnectionDashboard: ['edit-aria-label', 'delete-aria-label', 'back-aria-label'],
    ConclusionPart: 'field-label',
  }

  function wrapperTags(source: string): { component: string, tag: string }[] {
    const found: { component: string, tag: string }[] = []
    for (const component of Object.keys(WRAPPERS)) {
      for (let i = 0; ;) {
        const start = source.indexOf(`<${component}`, i)
        if (start === -1) break
        let j = start + component.length + 1
        let quote: string | null = null
        while (j < source.length) {
          const char = source[j] as string
          if (quote) { if (char === quote) quote = null }
          else if (char === '"' || char === "'") quote = char
          else if (char === '>') break
          j += 1
        }
        found.push({ component, tag: source.slice(start, j + 1) })
        i = j + 1
      }
    }
    return found
  }

  it('resolves every name a Save, Cancel or toggle component is given', () => {
    const files = glob('src/**/*.vue', { ignore: ['**/__tests__/**', '**/.claude/**', '**/components/ui/App*.vue'] })
    const unanswered: string[] = []
    let swept = 0
    for (const file of files) {
      const relative = file.split('src/')[1] as string
      const source = readFileSync(file, 'utf-8').match(/<template>([\s\S]*)<\/template>/)?.[1] ?? ''
      for (const { component, tag } of wrapperTags(source)) {
        swept += 1
        for (const prop of [NAME_PROP[component] ?? 'label'].flat()) {
        const literal = tag.match(new RegExp(`(?<![\\w:-])${prop}="([^"]*)"`))?.[1]
        const bound = tag.match(new RegExp(`(?<![\\w-]):${prop}="([^"]*)"`))?.[1]
        let names: string[]
        if (literal !== undefined) names = [literal]
        else if (bound !== undefined) {
          const { probes, rest } = probeTemplates(bound)
          names = [...probes, ...quotedNames(rest)]
          // A label bound to a script computed has no literal here; the caller must document it.
          if (names.length === 0 && !COMPUTED_NAMES[relative]) unanswered.push(`${relative}: <${component}> whose label is computed and undocumented`)
        } else names = WRAPPERS[component] ? [WRAPPERS[component] as string] : []
        // A title with no switch has nothing to name.
        if (names.length === 0 && literal === undefined && bound === undefined && !NAME_PROP[component]) unanswered.push(`${relative}: <${component}> with no label`)
        for (const name of names) {
          if (!lookupAction(normalize(name)) || !answersAtRuntime(name)) unanswered.push(`${relative}: <${component}> "${name}"`)
        }
        }
      }
    }
    expect(swept, 'no Save/Cancel/toggle components were swept — the scan is wrong').toBeGreaterThan(15)
    expect(unanswered, `wrapper buttons with no answer:\n${unanswered.join('\n')}`).toEqual([])
  })
})

describe('filter mode actions (DAR-BE-054)', () => {
  // The sweep below only reads raw <button> tags, so it covers "Delete filter" but cannot see
  // "Save filter" (an AppSaveAction component) or "Filter mode" (a <select>). These three name
  // those aria-labels directly, because the mascot matches them as plain strings and a rename
  // without a rekey is a hint that silently never fires.
  it('explains the renamed filter actions', () => {
    expect(lookupAction('save filter')).toBeTruthy()
    expect(lookupAction('delete filter')).toBeTruthy()
  })

  it('answers both mode phrases wherever they appear', () => {
    // AppSelect's trigger is a button whose accessible name is its own text, so these phrases are
    // the reachable name in three places: the trigger, its options, and a pill's sr-only status.
    expect(lookupAction('exclude these values')?.body).toContain('is kept')
    expect(lookupAction('excludes values')?.body).toContain('is kept')
    expect(lookupAction('only these values')?.body).toContain('drops the rest')
  })

  it('keeps the comparison-rule operator entry distinct from the filter phrases', () => {
    // A filter's direction and a compare rule's operator are different concepts sharing one board.
    expect(MASCOT_ACTIONS.operator?.title).toBe('Operator')
    expect(MASCOT_ACTIONS['only-these-values']?.title).not.toBe('Operator')
  })
})

// DAR-UI-184. Insight replaced "query" only as the name of the tenant's own questions; a NetSuite query is still a query.
describe('feature names (DAR-UI-184)', () => {
  it('NetSuite query entries keep the word query', () => {
    expect(MASCOT_ACTIONS['add-match-rule']?.body).toContain('narrows the query inside NetSuite')
    expect(MASCOT_ACTIONS.preview?.body).toContain('runs the query against NetSuite')
  })
})
