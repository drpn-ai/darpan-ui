import { readFileSync } from 'node:fs'
import { sync as glob } from 'fast-glob'
import { describe, expect, it } from 'vitest'

/**
 * S99-120 (U16a's handoff): a popup that never takes focus hears its Esc only after the person tabs in, and closing it
 * drops focus onto the page. Every element with role="dialog" wears `v-dialog-focus` (directives/vDialogFocus.ts),
 * which moves focus in on open and back to the opener on close. The few below move focus themselves, to a control
 * that is the point of opening them; the directive would only fight that. A popup built on AppDialog or AppPopover
 * (DAR-UI-166) takes focus through them, so it counts as a dialog here and passes by construction.
 */
const OWN_FOCUS: Record<string, string> = {
  'src/components/audit/AuditPopover.vue': 'focuses its note field on open and hands focus back to its own trigger',
  'src/components/shell/CommandPalette.vue': 'focuses the search box on open and walks focus over the results',
  'src/components/shell/MascotWarningPopup.vue': 'focuses Dismiss on open and hands focus back to the mascot',
}

function templateOf(source: string): string {
  return source.match(/<template>([\s\S]*)<\/template>/)?.[1] ?? ''
}

function dialogTags(source: string): string[] {
  return Array.from(templateOf(source).matchAll(/<[a-zA-Z][^<>]*?role="dialog"[^<>]*>/g)).map((match) => match[0])
}

function usesSharedDialog(source: string): boolean {
  return /<App(?:Dialog|Popover)[\s>]/.test(templateOf(source))
}

describe('dialogs take focus', () => {
  const files = glob('src/**/*.vue').filter((file) => !file.includes('__tests__'))
  const withDialogs = files.filter((file) => {
    const source = readFileSync(file, 'utf-8')
    return dialogTags(source).length > 0 || usesSharedDialog(source)
  })

  it('sweeps the real dialogs', () => {
    expect(files.length, 'no components were swept — the glob is wrong').toBeGreaterThan(30)
    expect(withDialogs.length, 'no dialogs found — the matcher is wrong').toBeGreaterThan(15)
  })

  it('every role="dialog" wears v-dialog-focus, unless it moves focus itself', () => {
    const missing: string[] = []
    for (const file of withDialogs) {
      if (file in OWN_FOCUS) continue
      const source = readFileSync(file, 'utf-8')
      const tags = dialogTags(source)
      for (const tag of tags) if (!tag.includes('v-dialog-focus')) missing.push(`${file}: ${tag.slice(0, 80)}`)
      if (tags.length > 0 && !source.includes("import { vDialogFocus } from")) missing.push(`${file}: does not import vDialogFocus`)
    }
    expect(missing).toEqual([])
  })

  it('lists only popups that still have a dialog and still move focus themselves', () => {
    for (const file of Object.keys(OWN_FOCUS)) {
      const source = readFileSync(file, 'utf-8')
      expect(dialogTags(source).length, `${file} has no dialog any more`).toBeGreaterThan(0)
      expect(source, `${file} no longer focuses anything itself`).toMatch(/\.focus\(\)/)
    }
  })
})
