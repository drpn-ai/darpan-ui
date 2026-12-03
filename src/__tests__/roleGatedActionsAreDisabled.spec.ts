import { readFileSync } from 'node:fs'
import { sync as glob } from 'fast-glob'
import { describe, expect, it } from 'vitest'

/**
 * DAR-UI-173. An action the role can't take is disabled, never removed (Aditi 2026-12-03).
 *
 * A role flag goes in `:disabled`, never in `v-if` / `v-show` / `v-else-if` on the action, and the action then names
 * the access it asks for (`data-needs="run|edit|tenant-admin"`, or `needs` on AppActionLink) so the mascot can say what
 * is missing (docs/ui/page-surface-playbook.md, "Shared controls"). A role flag may still hide a whole section or an
 * editor whose entry action is the disabled one: those are wrappers, not the action tags swept here.
 *
 * The sweep reads each component's <template> and looks at the opening tag of every action: <button>, <RouterLink>,
 * <router-link>, <a>, <AppActionLink>, <AppSaveAction>, <AppCancelAction>.
 */

// Genuine exceptions only, each with its reason. Keep it as short as possible.
const ALLOWED: ReadonlyArray<string> = [
  // canApprove here is "this sign-in code is yours to approve", not a tenant role.
  'src/pages/CliLoginPage.vue',
]

const ROLE_FLAG = /\b(canRunActiveTenantReconciliation|canEditTenantSettings|canEditActiveTenantData|canManageConnections|canScheduleQueries|canManageApiKeys|canManageConfigSharing|canEditRunEmail|canRunAutomation|canResolve|canApprove|canEdit|isTenantAdmin)\b/

// Attribute values may hold `>` (`v-if="a > b"`), so quoted strings are consumed whole.
const ATTRS = `(?:[^>"']|"[^"]*"|'[^']*')*`
const ACTION_TAG = new RegExp(`<(button|RouterLink|router-link|a|AppActionLink|AppSaveAction|AppCancelAction)\\b(${ATTRS})>`, 'g')
const HIDING = /\sv-(?:if|show|else-if)="([^"]*)"/
const DISABLING = /\s:disabled="([^"]*)"/
const NAMES_ACCESS = /\s(?:data-needs|needs|:data-needs|:needs)="/

function templateOf(source: string): { body: string; offset: number } | null {
  const start = source.indexOf('<template')
  const end = source.lastIndexOf('</template>')
  if (start < 0 || end < start) return null
  return { body: source.slice(start, end), offset: start }
}

function lineAt(source: string, index: number): number {
  return source.slice(0, index).split('\n').length
}

/** `hidden`: a role flag removes the action. `unnamed`: a role flag disables it but it names no access. */
function findRoleGating(file: string, source: string): { hidden: string[]; unnamed: string[] } {
  const template = templateOf(source)
  const hidden: string[] = []
  const unnamed: string[] = []
  if (!template) return { hidden, unnamed }
  for (const match of template.body.matchAll(ACTION_TAG)) {
    const attrs = match[2] ?? ''
    const where = `${file}:${lineAt(source, template.offset + (match.index ?? 0))} <${match[1]}>`
    const hiding = attrs.match(HIDING)?.[1] ?? ''
    if (ROLE_FLAG.test(hiding)) hidden.push(`${where} v-if="${hiding}"`)
    const disabling = attrs.match(DISABLING)?.[1] ?? ''
    if (ROLE_FLAG.test(disabling) && !NAMES_ACCESS.test(attrs)) unnamed.push(`${where} :disabled="${disabling}"`)
  }
  return { hidden, unnamed }
}

describe('role-gated actions are disabled, not removed', () => {
  it('flags an action hidden by a role flag, and a role-disabled action that names no access', () => {
    const sample = `<template>
  <button v-if="canEdit && draft" type="button" @click="a > b && go()">Save</button>
  <RouterLink v-if="canManageConnections" :to="x" aria-label="Edit"><AppIcon name="edit" /></RouterLink>
  <button v-if="draft" :disabled="!canEdit" type="button">Delete</button>
  <button v-if="draft" :disabled="!canEdit" data-needs="edit" type="button">Delete</button>
  <AppActionLink :to="x" :disabled="!canRunActiveTenantReconciliation" needs="run">Open</AppActionLink>
  <section v-if="canManageApiKeys"><h2>Keys</h2></section>
  <button v-if="loading" type="button">Wait</button>
  <button :disabled="!canEditable" type="button">Not a role flag</button>
</template>`
    expect(findRoleGating('Sample.vue', sample)).toEqual({
      hidden: ['Sample.vue:2 <button> v-if="canEdit && draft"', 'Sample.vue:3 <RouterLink> v-if="canManageConnections"'],
      unnamed: ['Sample.vue:4 <button> :disabled="!canEdit"'],
    })
  })

  it('has no action hidden by a role flag, and every role-disabled action names its access, in any component', () => {
    const files = glob(['src/**/*.vue'], { ignore: ['**/__tests__/**', '**/.claude/**'] })
    expect(files.length, 'nothing was swept — the glob is wrong').toBeGreaterThan(30)

    const allowed = (hit: string) => ALLOWED.some((prefix) => hit.startsWith(prefix))
    const results = files.map((file) => findRoleGating(file, readFileSync(file, 'utf-8')))
    const hidden = results.flatMap((r) => r.hidden).filter((hit) => !allowed(hit))
    const unnamed = results.flatMap((r) => r.unnamed).filter((hit) => !allowed(hit))

    expect(hidden, `actions hidden by a role flag (put it in :disabled, add data-needs):\n${hidden.join('\n')}`).toEqual([])
    expect(unnamed, `role-disabled actions with no data-needs / needs:\n${unnamed.join('\n')}`).toEqual([])
  })
})
