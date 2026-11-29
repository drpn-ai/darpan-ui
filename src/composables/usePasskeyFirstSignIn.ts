import { onBeforeUnmount, onMounted, watch, type ComputedRef, type Ref } from 'vue'
import { useAuthStore, type PasskeyFirstBeginOutcome } from '../stores/auth'
import { conditionalMediationAvailable, getPasskeyAssertion } from '../lib/passkeys'
import { keepAccount, passkeyKeptFor, type keptAccount } from '../lib/passkeyHint'

/**
 * S99-125: LoginPage's passkey-first sign-in (DAR-UI-120/132, D16): the passkey step's prompt, the options begun ahead
 * for Safari, and the username field's passkey autofill. The page's shared sign-in state comes in; what the page and
 * its template call goes out. Moved from the page unchanged.
 */
export interface PasskeyFirstSignInDeps {
  loading: Ref<boolean>
  localError: Ref<string | null>
  username: Ref<string>
  signInStep: Ref<'welcome' | 'username' | 'passkey' | 'password'>
  passkeysOffered: boolean
  kept: ReturnType<typeof keptAccount>
  welcomeByPasskey: boolean
  showsUsernameStep: ComputedRef<boolean>
  isSignInForm: ComputedRef<boolean>
  focusPasswordField: () => Promise<void>
  leaveSignIn: () => Promise<void>
}

export function usePasskeyFirstSignIn(deps: PasskeyFirstSignInDeps) {
  const { loading, localError, username, signInStep, passkeysOffered, kept, welcomeByPasskey, showsUsernameStep, isSignInForm, focusPasswordField, leaveSignIn } = deps
  const authStore = useAuthStore()

  /** DAR-UI-132: the passkey is not on this device (an empty sheet, a closed one, a refusal): straight to the password,
   *  with nothing said. Its link still offers the passkey again. */
  function passkeyUnavailable(): void {
    localError.value = null
    signInStep.value = 'password'
    void focusPasswordField()
  }

  // The open passkey prompt, so leaving its step closes it.
  let passkeyPrompt: AbortController | null = null

  function leavePasskeyPrompt(): void {
    if (!passkeyPrompt) return
    passkeyPrompt.abort()
    passkeyPrompt = null
    loading.value = false
  }

  // DAR-UI-132: Safari opens the passkey prompt only inside a click, and a click that first waits on begin#PasskeyFirstSignIn
  // has spent it. So options are begun ahead where the note says a passkey proved that name here (as Welcome back shows,
  // and as the username field is left holding that name), held, and begun again before their 300 s run out. The options
  // name no account (D16: discoverable-only), so one set serves any name; begins are rate-limited (10 a minute an
  // address), so a set held or on its way is not begun again.
  const PREBEGIN_MARGIN_MS = 30_000
  type HeldOptions = { pending: Promise<PasskeyFirstBeginOutcome>; begun: PasskeyFirstBeginOutcome | null }
  let prebegun: HeldOptions | null = null
  let prebeginRenewal: ReturnType<typeof setTimeout> | null = null

  function prebegin(): void {
    if (!passkeysOffered || prebegun) return
    const pending = authStore.beginPasskeyFirstSignIn()
    const held: HeldOptions = { pending, begun: null }
    prebegun = held
    void pending.then((begun) => {
      if (prebegun !== held) return
      if (begun.outcome !== 'begun') {
        prebegun = null
        return
      }
      held.begun = begun
      const lifeMs = (begun.expiresInSeconds ?? 300) * 1000
      prebeginRenewal = setTimeout(() => {
        dropPrebegun()
        prebegin()
      }, Math.max(0, lifeMs - PREBEGIN_MARGIN_MS))
    })
  }

  /** The options begun ahead, taken (each challenge is used once): in hand, on their way, or null. */
  function takePrebegun(): HeldOptions | null {
    const held = prebegun
    dropPrebegun()
    return held
  }

  function dropPrebegun(): void {
    if (prebeginRenewal !== null) clearTimeout(prebeginRenewal)
    prebeginRenewal = null
    prebegun = null
  }

  function prebeginTyped(): void {
    if (passkeyKeptFor(username.value)) prebegin()
  }

  /** The browser's passkey prompt over this site's passkeys (D16: discoverable-only; the browser lists what it holds).
   *  The password is never read. From the passkey step any way it fails goes to the password quietly; from the password
   *  step's link a failure says why. Either way the note now says password: the passkey did not prove them here. */
  async function signInWithPasskey(): Promise<void> {
    if (loading.value) return
    // One WebAuthn request at a time: the autofill's waiting one goes first.
    stopAutofill()
    const who = username.value
    const step = signInStep.value
    const fromPasskeyStep = step === 'passkey'
    const controller = new AbortController()
    passkeyPrompt = controller
    // Left by Back or Use password instead while it ran: however it ends is not said.
    const left = () => controller.signal.aborted || signInStep.value !== step
    loading.value = true
    localError.value = null
    try {
      // Options in hand open the prompt with no wait between the click and it.
      const held = takePrebegun()
      const begun = held?.begun ?? (await (held?.pending ?? authStore.beginPasskeyFirstSignIn()))
      if (left()) return
      if (begun.outcome !== 'begun') {
        // Nothing was asked of the passkey, so the note stays.
        if (fromPasskeyStep) passkeyUnavailable()
        else localError.value = begun.message
        return
      }
      const asserted = await getPasskeyAssertion(begun.publicKeyOptions, controller.signal)
      if (left()) return
      if (asserted.outcome !== 'ok') {
        keepAccount(who, 'password')
        if (fromPasskeyStep) passkeyUnavailable()
        else if (asserted.outcome === 'failed') localError.value = asserted.message
        return
      }
      await finishPasskeySignIn(begun.challengeToken, asserted.json, who, fromPasskeyStep)
    } finally {
      if (passkeyPrompt === controller) {
        passkeyPrompt = null
        loading.value = false
      }
    }
  }

  /** Every passkey-first sign-in ends here. `typed` is the username on the card when the prompt opened; the autofill has
   *  none. True when signed in. */
  async function finishPasskeySignIn(challengeToken: string, assertion: string, typed: string | null, fromPasskeyStep = false): Promise<boolean> {
    const finished = await authStore.finishPasskeyFirstSignIn(challengeToken, assertion)
    if (finished.outcome === 'signedIn') {
      const who = authStore.username || typed
      if (who) keepAccount(who, 'passkey')
      // No password was typed, so the steps that need one (a recovery email) are not asked here.
      await leaveSignIn()
      return true
    }
    if (typed && finished.reason === 'PASSWORD_CHANGE_REQUIRED') {
      // The password leads to setting a new one.
      localError.value = finished.message
      signInStep.value = 'password'
      await focusPasswordField()
      return false
    }
    if (typed && finished.reason === 'PASSKEY_REFUSED') {
      // Not that account's passkey (or not one at all): the password, here and next time.
      keepAccount(typed, 'password')
      if (fromPasskeyStep) {
        passkeyUnavailable()
        return false
      }
    }
    localError.value = finished.message
    return false
  }

  // The username field's autofill offers this site's passkeys while the username step shows (conditional mediation).
  // Challenges live 300 s, so a fresh one is begun before then. Begins are rate-limited and the browser may say no: any
  // failure here just leaves the autofill without passkeys, and says nothing.
  const AUTOFILL_RENEW_MS = 270_000
  let autofill: AbortController | null = null
  let autofillRenewal: ReturnType<typeof setTimeout> | null = null

  function stopAutofill(): void {
    if (autofillRenewal !== null) clearTimeout(autofillRenewal)
    autofillRenewal = null
    autofill?.abort()
    autofill = null
  }

  async function startAutofill(): Promise<void> {
    stopAutofill()
    if (!passkeysOffered) return
    const controller = new AbortController()
    autofill = controller
    if (!(await conditionalMediationAvailable()) || controller.signal.aborted) return
    autofillRenewal = setTimeout(() => { void startAutofill() }, AUTOFILL_RENEW_MS)
    const begun = await authStore.beginPasskeyFirstSignIn()
    if (begun.outcome !== 'begun' || controller.signal.aborted) return
    const asserted = await getPasskeyAssertion(begun.publicKeyOptions, controller.signal, 'conditional')
    if (asserted.outcome !== 'ok' || controller.signal.aborted) return
    stopAutofill()
    loading.value = true
    let signedIn = false
    try {
      signedIn = await finishPasskeySignIn(begun.challengeToken, asserted.json, null)
    } finally {
      loading.value = false
    }
    // Refused: that challenge is spent, so the autofill gets a fresh one.
    if (!signedIn && showsUsernameStep.value && autofill === null) void startAutofill()
  }

  watch(showsUsernameStep, (shown) => {
    if (shown) void startAutofill()
    else stopAutofill()
  })
  // Options begun ahead serve only the first card and the username step; leaving them drops what is held.
  watch(
    () => isSignInForm.value && (signInStep.value === 'welcome' || signInStep.value === 'username'),
    (shown) => {
      if (!shown) dropPrebegun()
    },
  )
  onMounted(() => {
    if (showsUsernameStep.value) void startAutofill()
    if (signInStep.value === 'welcome' && kept && welcomeByPasskey) prebegin()
  })
  onBeforeUnmount(() => {
    stopAutofill()
    leavePasskeyPrompt()
    dropPrebegun()
  })

  return { signInWithPasskey, prebeginTyped, stopAutofill, leavePasskeyPrompt }
}
