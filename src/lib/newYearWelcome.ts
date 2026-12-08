/**
 * DAR-UI-182. The New Year welcome: confetti and Tara's "Happy {year}!" once per person, on their first visit of the year
 * between 1 and 15 January (occasions.ts), remembered on their account (UserPreference `darpan.seen.newYear<year>`),
 * not in the browser, so a second device or a cleared browser never plays it again. No backend, no confetti: any
 * failure to read, or a read slower than READ_LIMIT_MS, means "do not play".
 */
import { todaysMoment } from './occasions'

export const WELCOME_MS = 4000

/** How long the seen read may take (DAR-UI-182 review). Later than this the person is already at work: no welcome. */
export const READ_LIMIT_MS = 5000

/** How long Tara's bubble and the top notice must stay clear before the welcome starts: a page's own first warnings go first. */
export const QUIET_MS = 1000

export function seenKey(year: number): string {
  return `darpan.seen.newYear${year}`
}

/** The year being welcomed: this one in January, the coming one when previewed in December. */
export function welcomeYear(now: Date): number {
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear()
}

/**
 * True only inside the window and only when the account has no seen flag for the year. Decided once, with the date the
 * page was opened on: a tab left open over midnight on 31 December plays nothing until it is reloaded.
 */
export async function shouldWelcome(now: Date, read: (signal: AbortSignal) => Promise<string | null>): Promise<boolean> {
  if (todaysMoment(now) !== 'new-year-confetti') return false
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<false>((resolve) => {
    timer = setTimeout(() => {
      controller.abort()
      resolve(false)
    }, READ_LIMIT_MS)
  })
  try {
    return await Promise.race([read(controller.signal).then((value) => value === null), late])
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}
