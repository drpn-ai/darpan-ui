import { readFileSync } from 'node:fs'
import { sync as glob } from 'fast-glob'
import { describe, expect, it } from 'vitest'

/**
 * DAR-UI-170. Pages read through the cache (Aditi 2026-11-30: "App should be caching lists like these by practice").
 *
 * A page, composable or loader that reads from the API (a facade's list…, get… or search… call) draws through the
 * DAR-UI-051 read cache: `cachedRead` (the last copy at once, then the fresh answer), `useSettingsPagedList` with a
 * `cacheKey`, `readQueryOnce` (an edit draft's single answer) or `readAccountMeta` (account metadata). The cache is
 * cleared on every write, tenant switch, sign-in and sign-out, so nothing a user changed is shown in its old form
 * (docs/ui/page-surface-playbook.md, "Reads").
 *
 * The sweep is per file: a file that reads must use one of those. Fresh-only reads are listed below with their
 * reason; keep the list short. Every page DAR-UI-051 left fresh by accident was found by this check.
 */

// Genuine fresh-only reads, each with its reason.
const ALLOWED: Readonly<Record<string, string>> = {
  'src/pages/LoginPage.vue': 'sign-in: no session to scope a cache by',
  'src/pages/CliLoginPage.vue': 'CLI sign-in approval: a one-time request, always asked live',
  'src/composables/useTwoFactorSettings.ts': 'two-factor state is security state, always asked live',
  'src/pages/reconciliation/ReconciliationRunStartingPage.vue': 'a run just started: its live state, polled',
  'src/pages/reconciliation/ReconciliationCreateFlowPage.vue': 'create wizard: a fresh answer would undo typing',
  'src/pages/reconciliation/RunFlowchartCreatePage.vue': 'create wizard: a fresh answer would undo typing',
  'src/pages/reconciliation/ReconciliationAutomationWorkflowPage.vue': 'edit form: a fresh answer would undo typing',
  'src/pages/reconciliation/NetSuiteQueryWorkflowPage.vue': 'edit form: a fresh answer would undo typing',
  'src/pages/reconciliation/AuditRunStartPage.vue': 'play wizard: a fresh answer would undo choices',
  'src/pages/settings/RunsSettingsWorkflowPage.vue': 'edit form: a fresh answer would undo typing',
  'src/pages/settings/ShopifyAuthWorkflowPage.vue': 'edit form: a fresh answer would undo typing',
  'src/pages/jsonschema/JsonSchemaEditorPage.vue': 'edit form: a fresh answer would undo typing',
  'src/pages/jsonschema/JsonSchemaWizardPage.vue': 'create wizard: a fresh answer would undo typing',
  'src/pages/settings/NetSuiteAuthWorkflowPage.vue': 'edit form: a fresh answer would undo typing',
  'src/pages/settings/OmsRestSourceWorkflowPage.vue': 'edit form: a fresh answer would undo typing',
  'src/pages/settings/SftpServerWorkflowPage.vue': 'edit form: a fresh answer would undo typing',
  'src/lib/runRegistration.ts': 'a run just registered: its live state',
  'src/lib/syncPulseView.ts': 'the loader behind queries.ts pulsesView; pages read it through cachedRead',
  'src/lib/nsAccountLabel.ts': 'account names read inside cached queries (queries.ts lifecycleChart), never on its own',
  'src/composables/useCommandPalette.ts': 'Cmd+K: SFTP rows asked when the palette opens, beside the cached page list',
  'src/composables/useRunResultDifferences.ts': 'paging and filtering a result; its first draw is cached by ReconciliationRunResultPage',
  'src/composables/useRunResultDownloads.ts': 'a download, asked when clicked',
}

const READ_CALL = /\b\w*Facade\.(?:list|get|search)[A-Z]\w*\(/
// A settings list passes its cacheKey to useSettingsPagedList (or a list component that hands it on).
const CACHED = /\b(?:cachedRead|readQueryOnce|readAccountMeta)\(|\bcacheKey\s*:/

function sources(): string[] {
  return glob(['src/pages/**/*.vue', 'src/composables/**/*.ts', 'src/lib/**/*.ts'], {
    ignore: ['**/__tests__/**', '**/*.spec.ts', 'src/lib/api/**'],
  }).sort()
}

describe('pages read through the cache (DAR-UI-170)', () => {
  it('every file that reads from the API draws through the read cache, or is listed with its reason', () => {
    const uncached = sources().filter((file) => {
      const text = readFileSync(file, 'utf8')
      return READ_CALL.test(text) && !CACHED.test(text) && !(file in ALLOWED)
    })
    expect(uncached, 'reads with no cache: use cachedRead (docs/ui/page-surface-playbook.md, "Reads")').toEqual([])
  })

  it('every allowed file still reads, so the list never keeps a stale entry', () => {
    const stale = Object.keys(ALLOWED).filter((file) => {
      try {
        return !READ_CALL.test(readFileSync(file, 'utf8'))
      } catch {
        return true
      }
    })
    expect(stale).toEqual([])
  })
})
