import { afterEach, describe, expect, it } from 'vitest'
import { applyAppContent, resetMascotContentForTests } from '../mascotContent'
import { lookupGlossary } from '../mascotGlossary'
import { resolveExplainTarget } from '../mascotTargets'
import { formatDateTime } from '../utils/date'

function render(html: string): HTMLElement {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.appendChild(host)
  return host
}

/**
 * A bare <td> inside a <div> is dropped by the HTML parser, so querySelector finds
 * nothing and every assertion about it passes for the wrong reason. Cells must be
 * rendered inside a real table.
 */
function renderCell(inner: string): HTMLElement {
  const host = render(`<table><tbody><tr><td>${inner}</td></tr></tbody></table>`)
  return host.querySelector('td') as HTMLElement
}

describe('resolveExplainTarget', () => {
  it('recognises a label by its text, with no markup of its own', () => {
    const host = render('<dl><dt class="micro-label">Schedule</dt><dd>Daily</dd></dl>')

    const target = resolveExplainTarget(host.querySelector('dt'))

    expect(target?.term).toBe('automationSchedule')
  })

  it('reads a table header through the span it renders into', () => {
    const host = render('<table><thead><tr><th><span>Differences</span></th></tr></thead></table>')

    // The pointer lands on the span, not the th — resolution has to walk up.
    const target = resolveExplainTarget(host.querySelector('th span'))

    expect(target?.term).toBe('differenceCount')
    expect(target?.el.tagName).toBe('TH')
  })

  it('ignores case, trailing colons and stray whitespace', () => {
    const host = render('<dt class="micro-label">  RULE SET :  </dt>')

    expect(resolveExplainTarget(host.querySelector('dt'))?.term).toBe('ruleSet')
  })

  it('reads the label classes the product actually uses', () => {
    // .static-page-summary-label and .workflow-context-label carry most labels in the
    // app. An earlier selector list guessed ".summary-label", which exists nowhere, so
    // whole pages had nothing to hover.
    const summary = render('<span class="static-page-summary-label">Timezone</span>')
    const context = render('<span class="workflow-context-label">Primary ID</span>')

    expect(resolveExplainTarget(summary.querySelector('span'))?.term).toBe('timezone')
    expect(resolveExplainTarget(context.querySelector('span'))?.term).toBe('primaryId')
  })

  it('ignores a parenthetical aimed at the person filling the form', () => {
    const host = render('<span class="static-page-summary-label">Timeout (seconds)</span>')

    expect(resolveExplainTarget(host.querySelector('span'))?.term).toBe('timeoutSeconds')
  })

  it('treats the same field on both sides of a run as one term', () => {
    const one = render('<span class="workflow-context-label">Source 1 Schema</span>')
    const two = render('<span class="workflow-context-label">Source 2 Schema</span>')

    expect(resolveExplainTarget(one.querySelector('span'))?.term).toBe('schema')
    expect(resolveExplainTarget(two.querySelector('span'))?.term).toBe('schema')
  })

  it('explains section headings, which is what someone lost reads first', () => {
    const section = render('<h2 class="static-page-section-heading">Previous Runs</h2>')
    const plain = render('<h3>Exclusions</h3>')

    expect(resolveExplainTarget(section.querySelector('h2'))?.term).toBe('previousRuns')
    expect(resolveExplainTarget(plain.querySelector('h3'))?.term).toBe('exclusions')
  })

  it('explains the NetSuite OAuth fields as themselves, not as a base URL', () => {
    const host = render(`
      <article class="static-page-summary-card"><span class="static-page-summary-label">Token URL</span><span>https://x</span></article>
      <article class="static-page-summary-card"><span class="static-page-summary-label">Scope</span><span>RESTlets</span></article>
    `)
    const [tokenUrl, scope] = host.querySelectorAll('.static-page-summary-label')

    // The token URL only mints the sign-in token; reading it as "the root of every request" was wrong.
    expect(resolveExplainTarget(tokenUrl ?? null)?.term).toBe('tokenUrl')
    expect(resolveExplainTarget(scope ?? null)?.term).toBe('netSuiteScope')
    expect(lookupGlossary('tokenUrl')?.title).toBe('Token URL')
    expect(lookupGlossary('netSuiteScope')?.title).toBe('Scope')
  })

  it('stays silent on a label it has no phrase for', () => {
    // Silence is the right answer for an unknown heading. Guessing would produce a
    // confident wrong explanation, which is worse than no explanation.
    const host = render('<dt class="micro-label">Favourite colour</dt>')

    expect(resolveExplainTarget(host.querySelector('dt'))).toBeNull()
  })

  // DAR-UI-103. Audit headings carry their count in a child span; the word still names them.
  it('reads a heading by its word when its count rides along, spaced or glued', () => {
    expect(resolveExplainTarget(render('<h2 class="micro-label"><span>Statements</span> <span>12</span></h2>').querySelector('h2'))?.term).toBe('auditStatements')
    expect(resolveExplainTarget(render('<h2 class="micro-label"><span>Statements</span><span>12</span></h2>').querySelector('h2'))?.term).toBe('auditStatements')
    expect(resolveExplainTarget(render('<summary class="micro-label">Evidence <span>3/5</span></summary>').querySelector('summary'))?.term).toBe('auditEvidence')
    expect(resolveExplainTarget(render('<h2 class="micro-label"><span>Findings</span><span>1,204</span></h2>').querySelector('h2'))?.term).toBe('auditFindings')
  })

  // DAR-UI-103. Username, Password, Host, Expires, Name, Time mean something different on each form;
  // their entries are reached by v-explain only, so an unmarked use says nothing rather than borrow one.
  it('keeps a word that means different things on different forms out of the shared index', () => {
    for (const word of ['Username', 'Password', 'Host', 'Expires', 'Name', 'Time', 'Day']) {
      expect(resolveExplainTarget(render(`<span class="workflow-context-label">${word}</span>`).querySelector('span')), word).toBeNull()
    }
  })

  it('strips only a count, so a name with a number in it stays silent', () => {
    // An order number is data; dropping its digits must not leave a word that answers.
    expect(resolveExplainTarget(render('<span class="micro-label">Order 1234</span>').querySelector('span'))).toBeNull()
    expect(resolveExplainTarget(render('<span class="micro-label">R4</span>').querySelector('span'))).toBeNull()
  })

  it('recognises a timestamp in the exact shape the app renders', () => {
    const rendered = formatDateTime('2026-05-02T06:00:00.000Z', { locale: 'en-US', timeZone: 'Asia/Kolkata' })
    const cell = renderCell(rendered)

    const target = resolveExplainTarget(cell)

    expect(target?.term).toBe('timestamp')
    expect(target?.detail).toBeTruthy()
  })

  it('resolves the zone at the displayed instant rather than at "now"', () => {
    // Parsed back from the rendered text, so a summer and a winter timestamp answer
    // with different codes instead of both reporting whatever today happens to be.
    const summer = renderCell(formatDateTime('2026-08-02T06:00:00.000Z', { locale: 'en-US', timeZone: 'America/Los_Angeles' }))
    const winter = renderCell(formatDateTime('2026-01-02T06:00:00.000Z', { locale: 'en-US', timeZone: 'America/Los_Angeles' }))

    expect(resolveExplainTarget(summer)?.detail).toBeTruthy()
    expect(resolveExplainTarget(winter)?.detail).toBeTruthy()
  })

  it('does not mistake an id or a bare number for a timestamp', () => {
    for (const text of ['#SM-40318', '4,182', '2026', 'May 2', 'fulfilled']) {
      const cell = renderCell(text)
      expect(cell, `cell for ${text} must exist or the assertion is vacuous`).toBeTruthy()
      expect(resolveExplainTarget(cell), text).toBeNull()
    }
  })

  it('answers nothing for an element that is neither a label nor a value', () => {
    const host = render('<p>Some prose about differences.</p>')

    expect(resolveExplainTarget(host.querySelector('p'))).toBeNull()
  })

  // DAR-UI-173. An action the role can't take stays on the page disabled; hovering it says what access it needs.
  it('answers a role-disabled action with the access it needs, for a button and a disabled link alike', () => {
    const host = render(`
      <button type="button" disabled data-needs="edit" data-testid="sync-pair-delete" aria-label="Delete sync pair"><span>x</span></button>
      <button type="button" disabled data-needs="run" aria-label="Run now">Run</button>
      <a role="link" aria-disabled="true" data-needs="tenant-admin" aria-label="Schedule">S</a>`)

    expect(resolveExplainTarget(host.querySelector('button span'))?.term).toBe('needsEditAccess')
    expect(resolveExplainTarget(host.querySelectorAll('button')[1] ?? null)?.term).toBe('needsRunAccess')
    expect(resolveExplainTarget(host.querySelector('a'))?.term).toBe('needsTenantAdmin')
    for (const term of ['needsRunAccess', 'needsEditAccess', 'needsTenantAdmin']) {
      expect(lookupGlossary(term), term).not.toBeNull()
    }
  })

  it('answers an enabled action, or one disabled for another reason, as itself', () => {
    const host = render(`
      <button type="button" data-needs="edit" aria-label="Stop run">Stop</button>
      <button type="button" disabled aria-label="Stop run">Stop</button>
      <button type="button" disabled data-needs="sideways" aria-label="Stop run">Stop</button>`)

    for (const button of host.querySelectorAll('button')) {
      expect(resolveExplainTarget(button)?.term).not.toMatch(/^needs/)
    }
  })

  it('never answers a heading that only reads like the access line', () => {
    const host = render('<h2>Needs edit access</h2>')

    expect(resolveExplainTarget(host.querySelector('h2'))).toBeNull()
  })
})

describe('resolveExplainTarget with data entries behind the bundle', () => {
  afterEach(() => {
    resetMascotContentForTests()
    document.body.innerHTML = ''
  })

  it('answers a bundled label from the bundle even when data claims the same words', () => {
    applyAppContent([{ kind: 'MASCOT_GLOSSARY', key: 'admin:mine', source: 'ADMIN', title: 'Mine', body: 'is mine.', aliases: ['schedule'] }])
    const host = render('<dt class="micro-label">Schedule</dt>')

    expect(resolveExplainTarget(host.querySelector('dt'))?.term).toBe('automationSchedule')
  })

  it('reaches a data term through a counted heading like a bundled one', () => {
    applyAppContent([{ kind: 'MASCOT_GLOSSARY', key: 'admin:ledger', source: 'ADMIN', title: 'Ledger', body: 'the books side of a run.', aliases: ['ledger lines'] }])
    const host = render('<h2 class="static-page-section-heading">Ledger lines 12</h2>')

    expect(resolveExplainTarget(host.querySelector('h2'))?.term).toBe('admin:ledger')
  })
})
