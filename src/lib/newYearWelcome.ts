/**
 * DAR-UI-182. The New Year welcome: confetti and Tara's "Happy {year}!" once per person, on their first visit of the year
 * between 1 and 15 January (occasions.ts), remembered on their account (UserPreference `darpan.seen.newYear<year>`),
 * not in the browser, so a second device or a cleared browser never plays it again. No backend, no confetti: any
 * failure to read means "do not play".
 */
import { todaysMoment } from './occasions'

export const WELCOME_MS = 4000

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
export async function shouldWelcome(now: Date, read: () => Promise<string | null>): Promise<boolean> {
  if (todaysMoment(now) !== 'new-year-confetti') return false
  try {
    return (await read()) === null
  } catch {
    return false
  }
}
