import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cssOf, parseCss } from '../test/cssRules'

/**
 * S99-121: a bordered list of equal rows is .static-row-list (style.css). A page frame that drew the same declarations
 * wears it instead. First the peak period's and the sync pair's row frames (divs, so margin/padding/list-style were
 * no-ops; their rows are divs, outside the list's `> li + li` separator, so each keeps its own). Then the five lists
 * that lacked the tile text size and (all but Tenant Settings) the overflow clip: every row sets its own text size, so
 * the list's never reaches a word, and no row paints into the corners. Seen in the browser (2026-11-29): Tenant
 * Settings and peak periods, identical in every text size and box with the class on; sync pairs, the Notifications
 * Slack line and Add space's routes had no local data and are the same by their CSS.
 */
const FRAMES: readonly (readonly [string, string])[] = [
  ['src/pages/settings/TenantPeakPeriodPage.vue', 'peak-rows'],
  ['src/pages/settings/TenantSyncPairPage.vue', 'sync-pair-rows'],
  ['src/pages/settings/TenantSettingsPage.vue', 'tenant-settings-rows'],
  ['src/pages/settings/TenantPeakPeriodsPage.vue', 'peak-rows'],
  ['src/pages/settings/TenantSyncPairsPage.vue', 'pair-rows'],
  ['src/pages/settings/NotificationsPage.vue', 'notifications-rows'],
  ['src/components/settings/AddChatSpaceFlow.vue', 'add-chat-space-routes'],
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
