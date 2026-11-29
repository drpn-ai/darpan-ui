import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * S99-125: LoginPage held six flows in one script. The passkey-first sign-in (its prompt, the options begun ahead, the
 * username field's autofill) and the forgot-password steps live in their own composables; the page keeps the sign-in
 * steps, the forced change and the after-sign-in steps, and every anchor (mascotRouteAnchors reads the page). The
 * behaviour is pinned by LoginPage.spec, LoginPagePasskey.spec and LoginPageTwoFactor.spec, unchanged.
 */
const PAGE = 'src/pages/LoginPage.vue'
const FLOWS = {
  'src/composables/usePasskeyFirstSignIn.ts': ['signInWithPasskey', 'finishPasskeySignIn', 'startAutofill', 'prebegin'],
  'src/composables/usePasswordResetFlow.ts': ['runResetStep', 'submitPasswordReset', 'requestResetCode', 'enterResetMode'],
} as const

describe('LoginPage split', () => {
  const page = readFileSync(PAGE, 'utf-8')

  for (const [file, functions] of Object.entries(FLOWS)) {
    const name = file.split('/').pop()!.replace('.ts', '')
    it(`${name} owns its flow; the page only calls it`, () => {
      const source = readFileSync(file, 'utf-8')
      expect(page).toContain(`${name}(`)
      for (const fn of functions) {
        expect(source, `${file} should define ${fn}`).toMatch(new RegExp(`function ${fn}\\b`))
        expect(page, `${PAGE} still defines ${fn}`).not.toMatch(new RegExp(`function ${fn}\\b`))
      }
      expect(source, `${file} renders nothing, so it names no anchor`).not.toMatch(/testid|test-id|TestId/)
    })
  }
})
