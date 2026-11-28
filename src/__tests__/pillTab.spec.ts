import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cssOf, declarationsFor, parseCss } from '../test/cssRules'

/**
 * S99-116: the audit's filter pills and its detail/agent tabs drew the same pill twice (AuditReportPage, AuditColumns).
 * One `button.app-pill-tab` in style.css draws it; each keeps its own size and layout.
 */
const PILL = 'button.app-pill-tab'

describe('pill tab', () => {
  it('lives once in style.css, with its selected state', () => {
    expect(declarationsFor('src/style.css', PILL)).toMatchObject({
      border: '1px solid var(--border)',
      'border-radius': 'var(--radius-pill)',
      background: 'var(--surface)',
      'font-size': 'var(--type-label-size)',
    })
    for (const selected of [`${PILL}[aria-selected='true']`, `${PILL}[aria-pressed='true']`]) {
      expect(declarationsFor('src/style.css', selected), selected).toMatchObject({ background: 'var(--accent)', color: 'var(--accent-ink)' })
    }
  })

  it('comes after button:hover, so hovering a pill changes nothing (as when each page drew it scoped)', () => {
    const rules = parseCss(cssOf('src/style.css'))
    const hover = rules.findIndex((rule) => rule.media === null && rule.selectors.includes('button:hover'))
    const pill = rules.findIndex((rule) => rule.media === null && rule.selectors.includes(PILL))
    expect(hover).toBeGreaterThanOrEqual(0)
    expect(pill).toBeGreaterThan(hover)
  })

  it('is worn by both pills, and neither page draws its own', () => {
    for (const [file, pill] of [
      ['src/pages/reconciliation/AuditReportPage.vue', 'audit-filter'],
      ['src/components/audit/AuditColumns.vue', 'audit-detail-tab'],
    ] as const) {
      const template = readFileSync(file, 'utf-8').match(/<template>([\s\S]*)<\/template>/)?.[1] ?? ''
      expect(template, `${file}: ${pill} should wear app-pill-tab`).toMatch(new RegExp(`class="${pill} app-pill-tab"`))
      const own = parseCss(cssOf(file)).filter((rule) => rule.selectors.some((selector) => selector.startsWith(`.${pill}`)))
      expect(own.some((rule) => rule.declarations['border-radius'] === 'var(--radius-pill)'), `${file} still draws the pill`).toBe(false)
    }
  })
})
