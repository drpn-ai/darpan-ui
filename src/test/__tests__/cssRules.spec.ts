import { describe, expect, it } from 'vitest'
import { declarationsFor, hasRule, parseCss, rootTokens } from '../cssRules'

describe('parseCss', () => {
  it('reads selector lists, declarations, media blocks and skips keyframes and comments', () => {
    const rules = parseCss(`
      /* a comment { with: braces; } */
      @import url('x.css');
      .a, .b:not(.c, .d) { color: red; color: blue; background: color-mix(in oklab, var(--x) 92%, white) }
      @media (max-width: 720px) { .a { color: green; } }
      @keyframes spin { from { opacity: 0 } to { opacity: 1 } }
    `)
    expect(rules).toEqual([
      { selectors: ['.a', '.b:not(.c, .d)'], media: null, declarations: { color: 'blue', background: 'color-mix(in oklab, var(--x) 92%, white)' } },
      { selectors: ['.a'], media: '@media (max-width: 720px)', declarations: { color: 'green' } },
    ])
  })
})

describe('declarationsFor (on the real stylesheet)', () => {
  it('reads one selector\'s declarations and throws for a selector no rule names', () => {
    expect(declarationsFor('src/style.css', '.app-soft-panel')).toMatchObject({ 'border-radius': 'var(--radius-md)' })
    expect(() => declarationsFor('src/style.css', '.no-such-rule-anywhere')).toThrow(/no rule/)
    expect(hasRule('src/style.css', '.no-such-rule-anywhere')).toBe(false)
  })

  it('reads a .vue file\'s style block', () => {
    expect(declarationsFor('src/components/workflow/WorkflowStepForm.vue', '.wizard-question-shell'))
      .toMatchObject({ '--workflow-form-answer-size': 'var(--workflow-answer-size)' })
  })

  it('reads the root tokens', () => {
    expect(Object.keys(rootTokens()).length).toBeGreaterThan(20)
  })
})
