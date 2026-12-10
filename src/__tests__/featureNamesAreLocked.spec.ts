import { readFileSync } from 'node:fs'
import { sync as glob } from 'fast-glob'
import { describe, expect, it } from 'vitest'

/**
 * DAR-UI-184. The core feature names are locked: Run (Sync, Lifecycle, Routine) · Audit · Pulse · Insight
 * (docs/superpowers/specs/2026-12-10-feature-names-design.md in the wrapper). What was "Automations" is a Routine and
 * what was "Queries" is an Insight, everywhere a person reads it. API methods, route names, ids and code identifiers
 * keep their old words; only visible text is checked.
 *
 * Visible text is: template text, static label-like attributes, string literals inside mustaches and bound
 * attributes, and script string literals that read as words (they hold a space or start with a capital). Kebab and
 * camel identifiers ('reconciliation-automations', automationId) never match.
 *
 * "Query" stays right for a NetSuite SuiteQL query, a Shopify or HotWax GraphQL query and a database source query,
 * so the insight check reads only the insight surfaces below, and the allowlist holds the mechanism uses there.
 */

export const FEATURE_WORD_ALLOWLIST: ReadonlyArray<{ file: string; pattern: RegExp; why: string }> = []

const ROUTINE_OLD = /\b[Aa]utomations?\b/
const INSIGHT_OLD = /\b[Qq]uer(y|ies)\b/

const INSIGHT_SURFACES = [
  'src/pages/settings/InsightsPage.vue',
  'src/pages/settings/InsightPage.vue',
  'src/pages/settings/TenantScriptsPage.vue',
  'src/pages/settings/TenantScriptPage.vue',
  'src/pages/HomePage.vue',
  'src/App.vue',
  'src/composables/useQuerySchedule.ts',
  'src/lib/scriptDeployment.ts',
  'src/components/settings/QueryDataPopup.vue',
  'src/components/settings/QueryFilePreview.vue',
]

/** Static attributes whose values are never read by a person. Every other static attribute may be (label, question, noun…). */
const NOT_TEXT_ATTRS = new Set(['class', 'id', 'key', 'name', 'type', 'href', 'to', 'src', 'role', 'for', 'ref', 'tag', 'lang', 'v-explain', 'labelledby', 'autocomplete', 'inputmode', 'icon'])
const STATIC_ATTR = /\s([a-zA-Z][\w-]*)="([^"]*)"/g
const BOUND_ATTR = /\s(?::|v-bind:|v-[a-z-]+=?)[a-zA-Z-]*="([^"]*)"/g
const TAG = /<(?:[^>"']|"[^"]*"|'[^']*')*>/g
const MUSTACHE = /\{\{([\s\S]*?)\}\}/g
const LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:\\'"`])\/\/[^\n]*/g, '$1')
}

/** Cmd+K and mascot aliases keep the old words on purpose: typing "automation" or "query" still finds the page. */
const ALIAS_LIST = /\baliases:\s*\[[^\]]*\]/g

function literals(code: string): string[] {
  // A template literal's ${...} is code (`Delete routine "${automation.value.automationName}"?`), not text.
  return [...stripComments(code).replace(ALIAS_LIST, ' ').matchAll(LITERAL)].map((m) =>
    m[0].startsWith('`') ? m[0].slice(1, -1).replace(/\$\{[^}]*\}/g, ' ') : m[0].slice(1, -1),
  )
}

const readsAsWords = (text: string) => /\s/.test(text.trim()) || /^[A-Z]/.test(text.trim())
/** A class list or a test id ('workflow-select-chip query-read__part', `query-group-${key}`): every token is an identifier. */
const identifiersOnly = (text: string) => text.trim().split(/\s+/).every((token) => /^[a-z0-9${}.]*[-_][a-z0-9${}.\-_]*$/.test(token))

function visibleTexts(file: string, source: string): string[] {
  if (!file.endsWith('.vue')) return literals(source).filter((t) => readsAsWords(t) && !identifiersOnly(t))
  const texts: string[] = []
  const template = source.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  for (const m of template.matchAll(STATIC_ATTR)) {
    const name = m[1] ?? ''
    if (NOT_TEXT_ATTRS.has(name) || name.endsWith('test-id') || name.endsWith('testid') || name.startsWith('v-') || name.startsWith('aria-labelledby')) continue
    texts.push(m[2] ?? '')
  }
  for (const m of template.matchAll(BOUND_ATTR)) texts.push(...literals(m[1] ?? '').filter(readsAsWords))
  for (const m of template.matchAll(MUSTACHE)) texts.push(...literals(m[1] ?? '').filter(readsAsWords))
  texts.push(...template.replace(TAG, '\n').replace(MUSTACHE, ' ').split('\n'))
  for (const script of source.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) texts.push(...literals(script[1] ?? '').filter(readsAsWords))
  return texts.map((t) => t.replace(/\s+/g, ' ').trim()).filter((t) => t && !identifiersOnly(t))
}

function hits(files: string[], word: RegExp): string[] {
  const out: string[] = []
  for (const file of files) {
    const source = readFileSync(file, 'utf8')
    for (const text of visibleTexts(file, source)) {
      if (!word.test(text)) continue
      if (FEATURE_WORD_ALLOWLIST.some((a) => a.file === file && a.pattern.test(text))) continue
      const at = source.indexOf(text.slice(0, 40))
      out.push(`${file}:${at < 0 ? '?' : source.slice(0, at).split('\n').length}  ${text.slice(0, 120)}`)
    }
  }
  return out
}

const sources = glob('src/**/*.{vue,ts}', { ignore: ['**/__tests__/**', 'src/lib/api/**', '**/generated/**', '**/*.d.ts'] }).sort()

describe('feature names are locked (DAR-UI-184)', () => {
  it('no visible text calls the routine feature an automation', () => {
    expect(hits(sources, ROUTINE_OLD), 'say Routine / Routines').toEqual([])
  })

  it('no visible text calls the insight feature a query', () => {
    const files = INSIGHT_SURFACES.filter((f) => sources.includes(f))
    expect(files.length, 'insight surfaces exist').toBeGreaterThan(4)
    const routerLabels = [...readFileSync('src/router/index.ts', 'utf8').matchAll(/staticPageLabel: '([^']*)'/g)]
      .map((m) => m[1] ?? '')
      .filter((label) => INSIGHT_OLD.test(label))
    expect([...hits(files, INSIGHT_OLD), ...routerLabels], 'say Insight / Insights').toEqual([])
  })
})
