// DAR-BE-459: this browser's device token. Each completed sign-in's reply carries one and the next sign-in sends it back,
// so the server can tell a browser it has seen from a new one and email the person only for the new one. Not a
// credential. localStorage on purpose: one per browser, kept across tab close and restarts, shared by every account
// here, never cleared on sign-out or account switch. Blocked storage or a value of another shape reads as no token.

const STORAGE_KEY = 'darpan.deviceToken'
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/

const isDeviceToken = (value: unknown): value is string => typeof value === 'string' && TOKEN_SHAPE.test(value)

export function readDeviceToken(): string | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return isDeviceToken(stored) ? stored : null
  } catch {
    return null
  }
}

/** Keeps a sign-in reply's token; anything that is not one leaves the kept token as it is. */
export function keepDeviceToken(value: unknown): void {
  if (!isDeviceToken(value)) return
  try {
    window.localStorage.setItem(STORAGE_KEY, value)
  } catch {
    // Not kept: the next sign-in reads as a new device.
  }
}

/** A sign-in call's payload with the kept token, or the payload as it is when none is kept. */
export function withDeviceToken<P extends object>(payload: P): P & { deviceToken?: string } {
  const deviceToken = readDeviceToken()
  return deviceToken ? { ...payload, deviceToken } : payload
}
