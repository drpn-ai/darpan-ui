import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cssOf, declarationsFor, parseCss } from '../test/cssRules'

/**
 * S99-138: the run flowchart's question node copied the rules board's field pill (its own comment said so). One
 * .app-field-pill in style.css draws the pill and its hover; each keeps its layout, size and selected/active states.
 */
describe('field pill', () => {
  it('lives once in style.css, with its hover', () => {
    expect(declarationsFor('src/style.css', '.app-field-pill')).toMatchObject({
      padding: 'var(--space-1-5) var(--space-2)',
      border: '1px solid color-mix(in oklab, var(--border) 80%, var(--text) 20%)',
      'border-radius': 'var(--radius-pill)',
      background: 'color-mix(in oklab, var(--surface-2) 88%, var(--surface))',
    })
    expect(declarationsFor('src/style.css', '.app-field-pill:hover').background).toBe('color-mix(in oklab, var(--surface-2) 80%, var(--text) 20%)')
  })

  it('is worn by the rules board field and the flowchart node, and neither draws its own', () => {
    for (const [file, pill] of [
      ['src/components/reconciliation/RuleSetBoard.vue', 'ruleset-field-item'],
      ['src/components/reconciliation/RunFlowchartBoard.vue', 'flowchart-node'],
    ] as const) {
      const template = readFileSync(file, 'utf-8').match(/<template>([\s\S]*)<\/template>/)?.[1] ?? ''
      expect(template, `${file}: ${pill} should wear app-field-pill`).toContain(`'${pill}', 'app-field-pill'`)
      const own = parseCss(cssOf(file)).filter((rule) => rule.selectors.includes(`.${pill}`))
      expect(own.some((rule) => 'border-radius' in rule.declarations || 'padding' in rule.declarations), `${file} still draws the pill`).toBe(false)
    }
  })
})
