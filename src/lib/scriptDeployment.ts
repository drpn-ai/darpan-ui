// DAR-BE-167, DAR-BE-334. Query schedule helpers: the daily-time <-> Quartz cron mapping the schedule popup edits, the
// words for a run's status (moqui-jexl's statuses), and the email recipient list.
import type { QueryRunStatus } from './api/scriptTypes'

/** Once a day ("0 30 9 * * ?"), or on some weekdays ("0 30 9 ? * MON,SAT", DAR-BE-463). */
const DAY = '(?:MON|TUE|WED|THU|FRI|SAT|SUN)'
const TIME_CRON = new RegExp(`^0 (\\d{1,2}) (\\d{1,2}) (?:\\* \\* \\?|\\? \\* (${DAY}(?:,${DAY})*))$`)
const DAY_NAMES: Record<string, string> = { MON: 'Monday', TUE: 'Tuesday', WED: 'Wednesday', THU: 'Thursday', FRI: 'Friday',
  SAT: 'Saturday', SUN: 'Sunday' }
const WEEK = Object.keys(DAY_NAMES)

/** DAR-BE-463. ["SAT", "MON"] -> ["MON", "SAT"]: week order, once each. */
export function inWeekOrder(days: string[]): string[] {
  return WEEK.filter((day) => days.includes(day))
}

/** DAR-BE-463. ["SAT", "MON"] -> "MON,SAT"; '' for none or all seven (every day). */
export function weekDays(days: string[]): string {
  const week = inWeekOrder(days)
  return week.length === WEEK.length ? '' : week.join(',')
}

/** DAR-BE-463. "MON,WED,FRI" -> "Mondays, Wednesdays and Fridays"; '' for none. */
export function daysWords(days: string): string {
  const names = days.split(',').filter((day) => DAY_NAMES[day]).map((day) => `${DAY_NAMES[day]}s`)
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? ''
}

/** "09:30" -> "0 30 9 * * ?" (every day at that time), on days "MON,SAT" -> "0 30 9 ? * MON,SAT"; null for anything that is not HH:MM. */
export function cronFromTime(time: string, days = ''): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim())
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) return null
  return days ? `0 ${minute} ${hour} ? * ${days}` : `0 ${minute} ${hour} * * ?`
}

/** "0 30 9 ? * MON,SAT" -> "MON,SAT"; '' for every day or a cron the popup does not write. */
export function daysFromCron(cron: string | null | undefined): string {
  return weekDays((TIME_CRON.exec((cron ?? '').trim())?.[3] ?? '').split(','))
}

/** "0 30 9 * * ?" or "0 30 9 ? * MON,SAT" -> "09:30"; null when the cron is neither. */
export function timeFromCron(cron: string | null | undefined): string | null {
  const match = TIME_CRON.exec((cron ?? '').trim())
  if (!match) return null
  const minute = Number(match[1])
  const hour = Number(match[2])
  if (hour > 23 || minute > 59) return null
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

const STATUS_WORDS: Record<QueryRunStatus, string> = {
  OK: 'Sent',
  NOTHING_TO_SEND: 'Nothing to send',
  PREVIEW: 'Preview',
  HELD: 'Held',
  DISABLED: 'Insights are switched off',
  OWNER_LOST: 'Owner can no longer send it',
  READ_ERROR: 'Read failed',
  READ_NOT_ALLOWED: 'Read not allowed',
  READ_TOO_LARGE: 'Read too large',
  SCRIPT_ERROR: 'Script error',
  RESULT_INVALID: 'Result not usable',
  DELIVERY_PARTIAL: 'Partly delivered',
  DELIVERY_FAILED: 'Not delivered',
  STUCK: 'Stuck',
  SCRIPT_MISSING: 'Insight missing',
  NO_INPUT: 'No input',
  WAITING: 'Waiting',
  EXPIRED: 'Skipped (waited too long)',
}

export function statusWords(status: string | null | undefined): string {
  return (status && STATUS_WORDS[status as QueryRunStatus]) || status || ''
}

// Outcomes that mean the scheduled run did not send what it should have.
const FAILED_STATUSES: ReadonlySet<string> = new Set([
  'OWNER_LOST', 'READ_ERROR', 'READ_NOT_ALLOWED', 'READ_TOO_LARGE', 'SCRIPT_ERROR', 'RESULT_INVALID', 'DELIVERY_PARTIAL',
  'DELIVERY_FAILED', 'STUCK', 'SCRIPT_MISSING', 'NO_INPUT', 'EXPIRED',
])

export function isFailedStatus(status: string | null | undefined): boolean {
  return Boolean(status && FAILED_STATUSES.has(status))
}

/** "a@x.com; b@y.com,  c@z.com" -> ["a@x.com", "b@y.com", "c@z.com"] (commas, semicolons, spaces or new lines). */
/** What separates the addresses of a stored or pasted recipient list. */
export const RECIPIENT_SEPARATORS = /[\s,;]+/

export function parseRecipients(text: string | null | undefined): string[] {
  return (text ?? '').split(RECIPIENT_SEPARATORS).map((part) => part.trim()).filter(Boolean)
}

/** The list the backend stores: comma-separated, no duplicates (case-insensitive). */
export function formatRecipients(addresses: readonly string[]): string {
  const seen = new Set<string>()
  return addresses.filter((address) => {
    const key = address.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).join(', ')
}

/** An address that is not name@domain.tld; null when every one looks like an address. */
export function badRecipient(addresses: readonly string[]): string | null {
  return addresses.find((address) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) ?? null
}

/** "07:30" -> "7:30 AM": how a schedule reads back everywhere else in the product (scripts, audit settings). */
export function twelveHourTime(time: string): string {
  const [hourText, minute] = time.split(':')
  const hour = Number(hourText)
  return `${hour % 12 === 0 ? 12 : hour % 12}:${minute} ${hour >= 12 ? 'PM' : 'AM'}`
}

/** "0 0 7 * * ?" -> "Daily at 7:00 AM", "0 0 7 ? * MON,SAT" -> "Mondays and Saturdays at 7:00 AM"; any other cron reads as itself. */
export function scheduleWords(cron: string | null | undefined): string {
  const time = timeFromCron(cron)
  if (!time) return `Cron ${cron ?? ''}`.trim()
  const days = daysWords(daysFromCron(cron))
  return days ? `${days} at ${twelveHourTime(time)}` : `Daily at ${twelveHourTime(time)}`
}

/** "2 addresses · #ops-daily": where a schedule sends; "nowhere" when it names neither. */
export function sendsToWords(recipientCount: number | null | undefined, chatSpaceName: string | null | undefined): string {
  const count = recipientCount ?? 0
  const parts = [
    ...(count > 0 ? [`${count} address${count === 1 ? '' : 'es'}`] : []),
    ...(chatSpaceName ? [chatSpaceName] : []),
  ]
  return parts.join(' · ') || 'nowhere'
}

export function isOn(value: boolean | string | null | undefined): boolean {
  return value === true || value === 'Y'
}
