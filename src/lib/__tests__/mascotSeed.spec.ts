import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ACTION_PATTERNS, MASCOT_ACTIONS, actionPatternKey } from '../mascotActions'
import { MASCOT_GLOSSARY } from '../mascotGlossary'
import { MASCOT_HINTS } from '../mascotHints'
import { MASCOT_GREETINGS } from '../mascotGreetings'
import { anchorsIn, routeAnchors, sourceFor } from '../mascotRouteAnchors'
import { LABEL_ALIASES, LABEL_PATTERNS, normalizeLabel } from '../mascotTargets'
import { assertMatchLabelsFit, assertMatchRegexFit, mascotSeedMark, mascotSeedRows, mascotSeedXml, xmlAttr, type SeedRow } from '../mascotSeed'
import { hintKey } from '../mascotContent'

const rows = mascotSeedRows()
const ofKind = (kind: string) => rows.filter((row) => row.contentKind === kind)

describe('mascot seed rows', () => {
  it('oneRowPerEntry', () => {
    expect(ofKind('MASCOT_GLOSSARY')).toHaveLength(Object.keys(MASCOT_GLOSSARY).length)
    expect(ofKind('MASCOT_ACTION')).toHaveLength(Object.keys(MASCOT_ACTIONS).length + ACTION_PATTERNS.length)
    expect(ofKind('MASCOT_HINT')).toHaveLength(Object.values(MASCOT_HINTS).reduce((n, hints) => n + hints.length, 0))
    expect(new Set(rows.map((row) => `${row.contentKind}/${row.contentKey}`)).size).toBe(rows.length)
  })

  it('the seed has one MASCOT_GREETING row new-year', () => {
    const greetings = ofKind('MASCOT_GREETING')
    expect(greetings.map((row) => row.contentKey)).toEqual(Object.keys(MASCOT_GREETINGS))
    expect(greetings).toEqual([expect.objectContaining({ contentKey: 'new-year', defaultTitle: null, defaultBody: 'Happy {year}!', matchLabels: [], matchRegex: [] })])
    expect(greetings[0]!.routeName).toBeUndefined()
  })

  it('keys follow the scheme', () => {
    const [first] = ACTION_PATTERNS
    expect(ofKind('MASCOT_ACTION').some((row) => row.contentKey === actionPatternKey(first![0]))).toBe(true)
    const hint = MASCOT_HINTS['hub']![0]!
    expect(ofKind('MASCOT_HINT').some((row) => row.contentKey === hintKey('hub', hint))).toBe(true)
    expect(ofKind('MASCOT_GLOSSARY').some((row) => row.contentKey === 'differenceCount')).toBe(true)
  })

  it('noSeedKeyStartsWithAdmin', () => {
    expect(rows.filter((row) => row.contentKey.startsWith('admin:'))).toEqual([])
  })

  it('matchLabelsCoverTitlesAndAliases', () => {
    const difference = ofKind('MASCOT_GLOSSARY').find((row) => row.contentKey === 'differenceCount')!
    expect(difference.matchLabels).toContain('differences')
    expect(difference.matchLabels).toContain(normalizeLabel(MASCOT_GLOSSARY['differenceCount']!.title))
    for (const [label, term] of Object.entries(LABEL_ALIASES)) {
      expect(ofKind('MASCOT_GLOSSARY').find((row) => row.contentKey === term)?.matchLabels, label).toContain(label)
    }
    for (const [term, entry] of Object.entries(MASCOT_GLOSSARY)) {
      if (!entry.byDirectiveOnly) continue
      const labels = ofKind('MASCOT_GLOSSARY').find((row) => row.contentKey === term)!.matchLabels
      expect(labels, `${term} is directive-only`).not.toContain(normalizeLabel(entry.title))
    }
  })

  it('every action row answers its control name', () => {
    expect(ofKind('MASCOT_ACTION').find((row) => row.contentKey === 'stop-run')?.matchLabels).toEqual(['stop run'])
  })

  it('everyHintAnchorIsAKnownAnchor', () => {
    const known = routeAnchors()
    for (const row of ofKind('MASCOT_HINT')) {
      expect(known[row.routeName!], `route ${row.routeName}`).toBeTruthy()
      if (row.anchorTestId) expect(known[row.routeName!]!.anchors, `${row.contentKey}`).toContain(row.anchorTestId)
    }
  })

  it('gives hints sequences in steps of ten, in authored order', () => {
    const live = ofKind('MASCOT_HINT').filter((row) => row.routeName === 'reconciliation-run-live')
    // DAR-UI-157: four of a run still going, then the six of its result, shown at the same address once it finishes.
    expect(live.map((row) => row.defaultSequence).sort((a, b) => a! - b!)).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
  })
})

/** One sample label per bundled regex source. The darpan backend test (AppContentRulesTests) holds the same table and runs it through java.util.regex. */
const REGEX_SAMPLES: Record<string, string> = {
  '^missing (from|in) .+$': 'missing from netsuite',
  '^request access in( .+)?$': 'request access in shopify',
  '^revoke .+$': 'revoke token abc',
  '^download .+$': 'download results.csv',
  '^remove passkey( .+)?$': 'remove passkey laptop',
  '^remove .+$': 'remove ledger row',
  '^move .+ (up|down)$': 'move rule 3 up',
  '^change (rule|exception) .+$': 'change rule 4',
  '^.+ is a finding$': 'orders is a finding',
  '^check statement .+$': 'check statement 2',
  '^open rules for .+$': 'open rules for shopify',
  '^r\\d+ priority: .+$': 'r11 priority: p0 today',
  '^.+ priority: .+$': 'orders missing priority: same as r11',
  '^stop showing .+$': 'stop showing tips',
  '^edit chat space( .+)?$': 'edit chat space ops',
  '^send test to( .+)?$': 'send test to ops',
  '^post .+ (in .+|nowhere)$': 'post digest nowhere',
  '^edit rule .+$': 'edit rule 7',
  '^notifying — .+$': 'notifying — ops',
  '^retry (\\d+ )?not run$': 'retry 3 not run',
  '^open query .+$': 'open query backorders',
  '^schedule: .+$': 'schedule: daily',
  '^sends to: .+$': 'sends to: ops',
  '^export .+ extract$': 'export orders extract',
  '^(expand|collapse) .+ (object|array)$': 'expand items array',
  '^open statement .+$': 'open statement 4',
  '^audit schedule: .+$': 'audit schedule: daily',
  '^after each run: .+$': 'after each run: email',
  '^audit posts to: .+$': 'audit posts to: ops',
  '^open conclusion .+$': 'open conclusion 2',
  '^restore version .+$': 'restore version 3',
  '^open peak period .+$': 'open peak period 3 pm',
  '^open sync pair .+$': 'open sync pair hotwax → netsuite orders',
  '^every: .+$': 'every: 2 hours',
  '^allowance: .+$': 'allowance: 6 hours',
  '^run: .+$': 'run: daily order reconciliation',
  '^upstream side: .+$': 'upstream side: hotwax',
  '^chat space: .+$': 'chat space: none',
  '^hourly summary: .+$': 'hourly summary: off',
  '^run email: .+$': 'run email: off',
  '^change this line: .+$': 'change this line: netsuite billing_status is one of pending billing',
  '^change name: .+$': 'change name: shipped, not billed',
  '^change what it explains: .+$': 'change what it explains: the rules hold',
  '^change the question: .+$': 'change the question: is netsuite waiting to bill it?',
  '^change how it shows: .+$': 'change how it shows: shown',
  '^change the fix: .+$': 'change the fix: none',
}

describe('bundled regex matchers in the seed', () => {
  const regexRows = rows.filter((row) => row.matchRegex.length > 0)

  it('every bundled pattern is emitted, each with a sample, and the sample matches in JS', () => {
    const sources = regexRows.flatMap((row) => row.matchRegex).sort()
    expect(sources).toEqual([...ACTION_PATTERNS.map(([re]) => re.source), ...LABEL_PATTERNS.map(([re]) => re.source)].sort())
    expect(Object.keys(REGEX_SAMPLES).sort(), 'add a sample here and in AppContentRulesTests for a new pattern').toEqual(sources)
    for (const [source, sample] of Object.entries(REGEX_SAMPLES)) expect(new RegExp(source).test(sample), source).toBe(true)
  })

  it('stays inside the column and uses only the syntax Java and JS share', () => {
    expect(() => assertMatchRegexFit(rows)).not.toThrow()
    for (const row of regexRows) for (const source of row.matchRegex) expect(source, source).not.toMatch(/\(\?|\\[pPkbB]|\n/)
  })

  it('refuses a matchRegex over the column', () => {
    const row: SeedRow = { contentKind: 'MASCOT_ACTION', contentKey: 'k', defaultTitle: 'T', defaultBody: 'b', matchLabels: [], matchRegex: ['a'.repeat(256)], whereShown: 'x' }
    expect(() => assertMatchRegexFit([row])).toThrow(/matchRegex.*255/)
  })
})

describe('routeAnchors', () => {
  it('routeAnchorsReadsRealComponents', () => {
    const anchors = routeAnchors()
    expect(Object.keys(anchors).length).toBeGreaterThan(30)
    expect(anchors['reconciliation-run-result']!.anchors).toContain('run-result-download')
    expect(anchors['reconciliation-run-result']!.path).toBe('/reconciliation/run-result/:savedRunId/:outputFileName')
  })

  // DAR-UI-165: AuditReportPage → AuditColumns → AuditAcknowledgePopover. An anchor two imports down renders on the route,
  // so moving markup into a child component must not drop it from the seed (prod hint rows point at anchors).
  it('reads anchors from components nested more than one import deep', () => {
    expect(routeAnchors()['audit-report']!.anchors).toContain('audit-ack-popover')
  })

  it('follows nested .vue and use* imports once each, but not import type or a file outside the root', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mascot-anchors-'))
    const root = join(dir, 'src')
    mkdirSync(join(root, 'parts'), { recursive: true })
    const file = (name: string, text: string) => writeFileSync(join(root, name), text)
    file('Page.vue', `<template><Child data-testid="on-page" /></template>\n<script setup lang="ts">\nimport Child from './parts/Child.vue'\nimport type { Shape } from './parts/TypeOnly.vue'\n</script>`)
    file('parts/Child.vue', `<template><b data-testid="in-child" /></template>\n<script setup lang="ts">\nimport {\n  useDeep,\n} from './useDeep'\nimport Page from '../Page.vue'\nimport Outside from '../../Outside.vue'\n</script>`)
    file('parts/useDeep.ts', `export function useDeep() { return { deepTestId: ok ? 'in-composable' : 'in-composable-alt' } }`)
    file('parts/TypeOnly.vue', `<template><i data-testid="type-only" /></template>`)
    writeFileSync(join(dir, 'Outside.vue'), `<template><i data-testid="outside-root" /></template>`)
    const source = sourceFor(join(root, 'Page.vue'), root)
    expect(anchorsIn(source)).toEqual(['in-child', 'in-composable', 'in-composable-alt', 'on-page'])
    expect(source.split('data-testid="on-page"').length, 'an import cycle reads each file once').toBe(2)
  })
})

describe('mascotSeedXml', () => {
  const xml = mascotSeedXml()

  it('xmlNeverWritesEditColumns', () => {
    for (const edit of ['title=', 'body=', 'aliases=', 'hidden=']) {
      expect(xml.replace(/default(Title|Body)=/g, '')).not.toMatch(new RegExp(`[\\s"]${edit}`))
    }
    expect(xml).toContain('source="SEED"')
  })

  it('is stable and parses as XML', () => {
    expect(mascotSeedXml()).toBe(xml)
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    expect(doc.querySelector('parsererror')).toBeNull()
    expect(doc.getElementsByTagName('darpan.content.AppContentEntry').length).toBe(rows.length)
    expect(doc.getElementsByTagName('darpan.content.AppRoute').length).toBe(Object.keys(routeAnchors()).length)
  })

  it('stamps every seed entry with one mark that the CURRENT row carries', () => {
    const mark = mascotSeedMark()
    expect(mark).toMatch(/^[0-9a-f]{16}$/)
    expect(xml).toContain(`<darpan.content.AppContentSeed seedId="CURRENT" seedMark="${mark}"/>`)
    expect(xml.match(new RegExp(`source="SEED" seedMark="${mark}"`, 'g'))?.length).toBe(rows.length)
    expect(mascotSeedMark()).toBe(mark)
  })

  it('writes every seed-owned column, an absent value as "", so a dropped value is cleared by the next load', () => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    const entries = Array.from(doc.getElementsByTagName('darpan.content.AppContentEntry'))
    for (const column of ['defaultTitle', 'defaultBody', 'matchLabels', 'matchRegex', 'routeName', 'conditionKind', 'anchorTestId', 'defaultSequence', 'whereShown']) {
      expect(entries.every((entry) => entry.hasAttribute(column)), column).toBe(true)
    }
    const hint = entries.find((entry) => entry.getAttribute('contentKind') === 'MASCOT_HINT' && !entry.getAttribute('anchorTestId'))!
    expect(hint.getAttribute('conditionKind')).toBe('ALWAYS')
    const glossary = entries.find((entry) => entry.getAttribute('contentKey') === 'differenceCount')!
    expect(glossary.getAttribute('routeName')).toBe('')
    expect(glossary.getAttribute('defaultSequence')).toBe('')
  })

  it('stamps routes and anchors with the mark, so a release that drops one retires it', () => {
    const mark = mascotSeedMark()
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    for (const tag of ['darpan.content.AppRoute', 'darpan.content.AppRouteAnchor']) {
      const found = Array.from(doc.getElementsByTagName(tag))
      expect(found.length, tag).toBeGreaterThan(0)
      expect(found.every((node) => node.getAttribute('seedMark') === mark), tag).toBe(true)
    }
  })

  it('writes the seed file when MASCOT_SEED_OUT is set', () => {
    const out = process.env['MASCOT_SEED_OUT']
    if (out) writeFileSync(out, xml)
    expect(true).toBe(true)
  })
})

describe('anchor sweep', () => {
  it('readsOnlyTestIdForms', () => {
    const source = [
      '<button data-testid="real-one" class="foo-bar">',
      "<Wizard :primary-test-id=\"ok ? 'wizard-next' : 'wizard-done'\" />",
      "const spec = { backTestId: ok ? 'wizard-back' : 'wizard-prev', title: 'not-an-anchor' }",
      "const label = 'some-label' // mentions a test id in passing",
      "<p :title=\"'also-not'\" data-test-id-doc>see test-id notes 'nor-this'</p>",
    ].join('\n')
    expect(anchorsIn(source)).toEqual(['real-one', 'wizard-back', 'wizard-done', 'wizard-next', 'wizard-prev'])
  })
})

describe('generator guards', () => {
  it('escapesTabAndLoneCarriageReturn', () => {
    expect(xmlAttr('a\tb\rc\r\nd\ne&"<>')).toBe('a&#9;b&#13;c&#10;d&#10;e&amp;&quot;&lt;&gt;')
  })

  it('refusesMatchLabelsOverTheColumn', () => {
    const row = (labels: string[]): SeedRow => ({ contentKind: 'MASCOT_GLOSSARY', contentKey: 'longTerm', defaultTitle: 'T', defaultBody: 'b', matchLabels: labels, matchRegex: [], whereShown: 'x' })
    expect(() => assertMatchLabelsFit([row(['a'.repeat(255)])])).not.toThrow()
    expect(() => assertMatchLabelsFit([row(['a'.repeat(200), 'b'.repeat(100)])])).toThrow(/longTerm.*matchLabels.*255/)
  })
})
