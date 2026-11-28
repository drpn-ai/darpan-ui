import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cssOf, parseCss } from '../test/cssRules'

/**
 * S99-121: a bordered list of equal rows is .static-row-list (style.css). A page frame that drew the same declarations
 * wears it instead. Only where the declarations already matched: the peak period's and the sync pair's row frames
 * (divs, so margin/padding/list-style were no-ops). Their rows are divs, outside the list's `> li + li` separator, so
 * each keeps its own. The tenant settings, peak periods, sync pairs, notifications and add-chat-space lists differ (no
 * overflow clip and/or no tile text size) and wait for a browser look.
 */
const FRAMES: readonly (readonly [string, string])[] = [
  ['src/pages/settings/TenantPeakPeriodPage.vue', 'peak-rows'],
  ['src/pages/settings/TenantSyncPairPage.vue', 'sync-pair-rows'],
]

describe('static row list', () => {
  it('frames the row lists that drew it themselves', () => {
    for (const [file, frame] of FRAMES) {
      const template = readFileSync(file, 'utf-8').match(/<template>([\s\S]*)<\/template>/)?.[1] ?? ''
      const uses = Array.from(template.matchAll(new RegExp(`class="${frame}[^"]*"`, 'g'))).map((m) => m[0])
      expect(uses.length, `${file}: no ${frame}`).toBeGreaterThan(0)
      for (const use of uses) expect(use, file).toContain('static-row-list')
      const own = parseCss(cssOf(file)).filter((rule) => rule.selectors.includes(`.${frame}`))
      expect(own.some((rule) => 'border' in rule.declarations), `${file} still draws its own frame`).toBe(false)
    }
  })
})
