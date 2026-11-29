import { computed, onMounted, ref, type Ref } from 'vue'
import { passwordRulesFor } from '../lib/passwordPolicy'
import type { PasswordResetRequestOutcome } from '../lib/api/types'
import { useAuthStore } from '../stores/auth'

/**
 * S99-125: LoginPage's forgot-password steps (DAR-BE-028, DAR-UI-084): username or email, the emailed code, the new
 * password twice, then the page's own sign-in with it. Moved from the page unchanged.
 */
export interface PasswordResetFlowDeps {
  localError: Ref<string | null>
  username: Ref<string>
  /** The page's one password sign-in, so a reset reaches two-factor and the after-sign-in steps like any other. */
  signIn: (who: string, typedPassword: string, refusedText: string) => Promise<void>
}

interface ResetForm {
  usernameOrEmail: string
  code: string
  newPassword: string
  newPasswordVerify: string
}

export interface ResetStep {
  name: keyof ResetForm
  label: string
  question: string
  type: 'text' | 'password'
  autocomplete: string
}

export function usePasswordResetFlow({ localError, username, signIn }: PasswordResetFlowDeps) {
  const authStore = useAuthStore()

  // The backend's one reply for every code failure (PasswordResetSupport.CODE_FAILURE_MESSAGE).
  const CODE_FAILURE_TEXT = "That code didn't work. Request a new one."

  // DAR-UI-084: the request says what happened, so the page says it too rather than leaving the person guessing.
  const RESET_REQUEST_TEXT: Record<Exclude<PasswordResetRequestOutcome, 'sent'>, string> = {
    noAccount: 'No account with that username or email.',
    locked: 'That account is locked. Ask your Darpan administrator.',
    noEmail: 'That account has no email on file. Ask your Darpan administrator to add one.',
    overLimit: "That's 3 codes this hour. Use the newest one in your inbox, or try again in an hour.",
    sendFailed: "The email didn't send. Try again in a few minutes.",
  }

  // DAR-BE-028 forgot password. Hidden where the environment cannot send mail (no SMTP configured), so nobody
  // is sent to wait for a code that never comes.
  const passwordResetAvailable = ref(false)
  const isResettingMode = ref(false)
  const resetStepIndex = ref(0)
  const isSubmittingReset = ref(false)
  const resetForm = ref<ResetForm>({ usernameOrEmail: '', code: '', newPassword: '', newPasswordVerify: '' })
  // The masked address the last code went to, for the code step's note.
  const resetSentTo = ref<string | null>(null)

  const resetSteps: readonly [ResetStep, ResetStep, ResetStep, ResetStep] = [
    { name: 'usernameOrEmail', label: 'Username or email', question: 'Username or email?', type: 'text', autocomplete: 'username' },
    { name: 'code', label: 'Reset code', question: 'Enter the code we emailed.', type: 'text', autocomplete: 'one-time-code' },
    { name: 'newPassword', label: 'New password', question: 'Enter your new password.', type: 'password', autocomplete: 'new-password' },
    { name: 'newPasswordVerify', label: 'Verify password', question: 'Enter it again.', type: 'password', autocomplete: 'new-password' },
  ]
  onMounted(async () => {
    passwordResetAvailable.value = await authStore.getPasswordResetAvailable()
  })

  const resetStep = computed(() => resetSteps[resetStepIndex.value] ?? resetSteps[0])
  const resetStepValue = computed({
    get(): string {
      return resetForm.value[resetStep.value.name]
    },
    set(value: string): void {
      resetForm.value = { ...resetForm.value, [resetStep.value.name]: value }
    },
  })
  const resetPasswordRules = computed(() => passwordRulesFor(resetForm.value.newPassword))
  const resetPrimaryLabel = computed(() => {
    if (resetStep.value.name === 'usernameOrEmail') return 'Send code'
    if (resetStepIndex.value < resetSteps.length - 1) return 'OK'
    return isSubmittingReset.value ? 'Resetting' : 'Reset'
  })
  const isResetStepBlocked = computed(() => {
    if (isSubmittingReset.value) return true
    if (resetStepValue.value.trim().length === 0) return true
    if (resetStep.value.name === 'code') return resetStepValue.value.length < 6
    if (resetStep.value.name === 'newPassword') return !resetPasswordRules.value.every((rule) => rule.met)
    return false
  })

  function enterResetMode(): void {
    localError.value = null
    resetForm.value = { usernameOrEmail: username.value.trim(), code: '', newPassword: '', newPasswordVerify: '' }
    resetSentTo.value = null
    resetStepIndex.value = 0
    isResettingMode.value = true
  }

  function leaveResetMode(): void {
    isResettingMode.value = false
    resetForm.value = { usernameOrEmail: '', code: '', newPassword: '', newPasswordVerify: '' }
    resetStepIndex.value = 0
  }

  function goBackResetStep(): void {
    localError.value = null
    if (resetStepIndex.value === 0) {
      leaveResetMode()
      return
    }
    resetStepIndex.value -= 1
  }

  async function resendResetCode(): Promise<void> {
    if (isSubmittingReset.value) return
    localError.value = null
    resetForm.value = { ...resetForm.value, code: '' }
    await requestResetCode(resetForm.value.usernameOrEmail.trim())
  }

  /** Ask for a code and show what happened. True when there is a code to enter: one was just sent, or the
   *  hourly limit says the newest one already in the inbox is the one to use. */
  async function requestResetCode(who: string): Promise<boolean> {
    const result = await authStore.requestPasswordReset(who)
    if (!result) {
      localError.value = authStore.error ?? RESET_REQUEST_TEXT.sendFailed
      return false
    }
    if (result.outcome === 'sent') {
      resetSentTo.value = result.emailAddressMasked
      return true
    }
    localError.value = RESET_REQUEST_TEXT[result.outcome]
    return result.outcome === 'overLimit'
  }

  async function submitResetStep(): Promise<void> {
    // One step at a time: every step awaits the backend (the request reply alone is held to 400ms), and a
    // second Enter or click in that window would advance twice and land on a later step with this one unanswered.
    if (isSubmittingReset.value) return
    isSubmittingReset.value = true
    try {
      await runResetStep()
    } finally {
      isSubmittingReset.value = false
    }
  }

  async function runResetStep(): Promise<void> {
    localError.value = null
    const stepName = resetStep.value.name
    const who = resetForm.value.usernameOrEmail.trim()
    if (stepName === 'usernameOrEmail') {
      if (await requestResetCode(who)) resetStepIndex.value += 1
      return
    }
    if (stepName === 'code') {
      if (!(await authStore.verifyPasswordResetCode(who, resetForm.value.code))) {
        localError.value = authStore.error ?? CODE_FAILURE_TEXT
        return
      }
      resetStepIndex.value += 1
      return
    }
    if (stepName === 'newPassword') {
      resetStepIndex.value += 1
      return
    }
    await submitPasswordReset(who)
  }

  async function submitPasswordReset(who: string): Promise<void> {
    if (resetForm.value.newPassword !== resetForm.value.newPasswordVerify) {
      localError.value = 'New passwords do not match.'
      return
    }
    const reset = await authStore.completePasswordReset({
      usernameOrEmail: who,
      code: resetForm.value.code,
      newPassword: resetForm.value.newPassword,
      newPasswordVerify: resetForm.value.newPasswordVerify,
    })
    if (!reset) {
      localError.value = authStore.error ?? 'Unable to reset the password.'
      // A dead code (expired, replaced, used up) is fixed on the code step, where Send a new code is; a refused
      // password is fixed on the step that chose it.
      const codeDied = authStore.error === CODE_FAILURE_TEXT
      if (codeDied) resetForm.value = { ...resetForm.value, code: '' }
      resetStepIndex.value = resetSteps.findIndex((step) => step.name === (codeDied ? 'code' : 'newPassword'))
      return
    }

    const nextPassword = resetForm.value.newPassword
    leaveResetMode()
    username.value = who
    await signIn(who, nextPassword, 'Password reset. Sign in with your new password.')
  }

  return {
    passwordResetAvailable,
    isResettingMode,
    resetSentTo,
    resetStep,
    resetStepValue,
    resetPasswordRules,
    resetPrimaryLabel,
    isResetStepBlocked,
    enterResetMode,
    goBackResetStep,
    resendResetCode,
    submitResetStep,
  }
}
