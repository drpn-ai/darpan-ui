import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cssOf, declarationsFor, parseCss } from '../test/cssRules'

/**
 * S99-115 (CSS half): a line that reads as plain text and turns into its editor on a press. ConclusionLine's
 * .conclusion-line and the conclusions editor's .concl-part each drew the same frame and hover tint. .app-plain-row in
 * style.css draws it; button.app-plain-row adds the press (cursor, tint, and a border that stays transparent on hover,
 * as each scoped rule outranked button:hover).
 */
describe('plain row', () => {
  it('lives once in style.css', () => {
    expect(declarationsFor('src/style.css', '.app-plain-row')).toMatchObject({
      padding: 'var(--space-1-5) var(--space-2)',
      border: '1px solid transparent',
      'border-radius': 'var(--radius-sm)',
      background: 'transparent',
      'text-align': 'left',
    })
    expect(declarationsFor('src/style.css', 'button.app-plain-row:hover:not(:disabled)'))
      .toMatchObject({ 'border-color': 'transparent', background: 'color-mix(in oklab, var(--text) 5%, transparent)' })
  })

  it('is worn by the conclusion line and every conclusion part, and neither file draws the frame', () => {
    for (const [file, cls, uses] of [
      ['src/components/reconciliation/ConclusionLine.vue', 'conclusion-line', 1],
      ['src/components/reconciliation/ConclusionPart.vue', 'concl-part', 2],
      ['src/pages/reconciliation/ReconciliationConclusionsEditorPage.vue', 'concl-part', 1],
    ] as const) {
      const template = readFileSync(file, 'utf-8').match(/<template>([\s\S]*)<\/template>/)?.[1] ?? ''
      const worn = Array.from(template.matchAll(new RegExp(`class="${cls}( [^"]*)?"`, 'g'))).map((m) => m[0])
      expect(worn.length, `${file}: ${cls}`).toBe(uses)
      for (const tag of worn) expect(tag, file).toContain('app-plain-row')
      const own = parseCss(cssOf(file)).filter((rule) => rule.selectors.some((s) => s === `.${cls}` || s.startsWith(`button.${cls}`)))
      expect(own.some((rule) => 'border' in rule.declarations || 'background' in rule.declarations), `${file} still draws the frame`).toBe(false)
    }
  })
})
