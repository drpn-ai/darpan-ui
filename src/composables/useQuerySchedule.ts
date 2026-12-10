// DAR-BE-334, DAR-UI-126, DAR-OPS-029 U09. A query page's schedule: as saved, as the page stages it until Save, the
// popup's form over it, and the words its fact strip shows. One schedule per query on this page; the backend allows more.
// Scheduling needs tenant admin (it sends the tenant's data out); only the schedule's owner can send it by hand.
// DAR-BE-452: it runs at a time, after one of the tenant's audits, or after one of its run automations; a save sends
// exactly that one trigger, never a time beside an after-id.
import { computed, ref, type Ref } from 'vue'
import { scriptFacade } from '../lib/api/facade'
import { readQueryOnce } from '../lib/api/readCache'
import type { QueryScheduleOutcome, SaveTenantQuerySchedulePayload, TenantQuerySchedule } from '../lib/api/scriptTypes'
import type { TenantChatSpace } from '../lib/api/types'
import {
  badRecipient,
  cronFromTime,
  daysFromCron,
  daysWords,
  formatRecipients,
  isFailedStatus,
  isOn,
  parseRecipients,
  scheduleWords,
  sendsToWords,
  statusWords,
  timeFromCron,
  weekDays,
} from '../lib/scriptDeployment'
import { formatDateTime } from '../lib/utils/date'
import { SCHEDULE_WEEKDAY_OPTIONS } from './useCronExpression'

/**
 * DAR-UI-170. A query's schedules (no id: none, only the tenant's time zone), read through the cache. They seed what
 * the page stages until Save, so the page and the reread take one answer (readQueryOnce), never a second one over it.
 */
export function querySchedules(tenantQueryId: string) {
  return {
    key: `scripts.listTenantQuerySchedules:${tenantQueryId}`,
    fetch: (signal?: AbortSignal) => scriptFacade.listTenantQuerySchedules(tenantQueryId ? { tenantQueryId } : {}, signal),
  }
}

/** When a schedule runs: at a time (daily, or a stored cron), after an audit's run, or after an automation's run. */
export type ScheduleTrigger = 'time' | 'audit' | 'automation'

/** An audit or automation a schedule can follow, by name. */
export interface ScheduleTarget {
  id: string
  name: string
}

/** The schedule as the page holds it until Save. Only the trigger's own field is set; the others are blank. */
export interface StagedSchedule {
  trigger: ScheduleTrigger
  cronExpression: string | null
  afterAuditId: string
  afterAutomationId: string
  /** DAR-BE-463: with an after-run trigger, its days as "MON,SAT"; '' every run. */
  afterRunDay: string
  isActive: boolean
  emailTo: string
  emailCc: string
  chatSpaceId: string
}

type StagedTrigger = Pick<StagedSchedule, 'trigger' | 'cronExpression' | 'afterAuditId' | 'afterAutomationId' | 'afterRunDay'>

export interface ScheduleForm {
  when: ScheduleTrigger
  time: string
  afterAuditId: string
  afterAutomationId: string
  /** DAR-BE-463: the days it runs on, for every trigger; none is every day. */
  days: string[]
  /** One address per pill (DAR-UI-181). */
  emailTo: string[]
  emailCc: string[]
  chatSpaceId: string
  isActive: boolean
}

function triggerOf(current: TenantQuerySchedule): ScheduleTrigger {
  if (current.afterAutomationId) return 'automation'
  return current.afterAuditId ? 'audit' : 'time'
}

export function toStagedSchedule(current: TenantQuerySchedule | null): StagedSchedule | null {
  if (!current) return null
  const trigger = triggerOf(current)
  return { trigger, cronExpression: trigger === 'time' ? current.cronExpression : null,
    afterAuditId: trigger === 'audit' ? current.afterAuditId ?? '' : '',
    afterAutomationId: trigger === 'automation' ? current.afterAutomationId ?? '' : '',
    afterRunDay: trigger === 'time' ? '' : current.afterRunDay ?? '',
    isActive: isOn(current.isActive), emailTo: current.emailTo ?? '', emailCc: current.emailCc ?? '',
    chatSpaceId: current.chatSpaceId ?? '' }
}

export const WHEN_OPTIONS: { value: ScheduleTrigger; label: string }[] = [
  { value: 'time', label: 'At a time' },
  { value: 'audit', label: 'After an audit' },
  { value: 'automation', label: 'After a routine' },
]

/** DAR-BE-463. The weekdays any schedule may be held to: a time's go in its cron, an after-run's in afterRunDay. */
export const DAY_OPTIONS = SCHEDULE_WEEKDAY_OPTIONS.map((option) => ({ ...option }))

export interface QueryScheduleOptions {
  timeZone: Ref<string>
  chatSpaces: Ref<TenantChatSpace[]>
  /** The tenant's audits and run automations a schedule can follow. */
  audits: Ref<ScheduleTarget[]>
  automations: Ref<ScheduleTarget[]>
  userId: () => string | null | undefined
}

export function useQuerySchedule(options: QueryScheduleOptions) {
  const savedSchedule = ref<TenantQuerySchedule | null>(null)
  const schedule = ref<StagedSchedule | null>(null)
  const scheduleForm = ref<ScheduleForm>({ when: 'time', time: '', afterAuditId: '', afterAutomationId: '', days: [], emailTo: [],
    emailCc: [], chatSpaceId: '', isActive: false })

  const isOwner = computed(() => Boolean(savedSchedule.value?.ownerUserId) && savedSchedule.value?.ownerUserId === options.userId())

  const chatSpaceOptions = computed(() => [
    { value: '', label: 'No chat' },
    ...options.chatSpaces.value
      .filter((space) => space.isActive !== 'N')
      .map((space) => ({ value: space.chatSpaceId, label: `${space.spaceName} · ${space.chatProviderLabel}` })),
  ])

  /** The choices, by name; a stored audit or automation no longer listed still shows, by the name saved with it. */
  function targetOptions(targets: ScheduleTarget[], storedId: string | null | undefined, storedName: string | null | undefined) {
    const listed = targets.map((target) => ({ value: target.id, label: target.name || target.id }))
    return storedId && !listed.some((option) => option.value === storedId)
      ? [...listed, { value: storedId, label: storedName || storedId }]
      : listed
  }
  const auditOptions = computed(() => targetOptions(options.audits.value, savedSchedule.value?.afterAuditId,
    savedSchedule.value?.afterAuditName))
  const automationOptions = computed(() => targetOptions(options.automations.value, savedSchedule.value?.afterAutomationId,
    savedSchedule.value?.afterAutomationName))

  function targetName(choices: { value: string; label: string }[], id: string): string {
    return choices.find((option) => option.value === id)?.label ?? id
  }

  /** "Daily at 7:00 AM", "Saturdays at 7:00 AM", "After Month close", "Saturdays after Month close". */
  function triggerWords(current: StagedSchedule): string {
    if (current.trigger === 'time') return scheduleWords(current.cronExpression)
    const target = current.trigger === 'audit' ? targetName(auditOptions.value, current.afterAuditId)
      : targetName(automationOptions.value, current.afterAutomationId)
    const days = daysWords(current.afterRunDay)
    return days ? `${days} after ${target}` : `After ${target}`
  }

  /** The popup's Save is live once its trigger is chosen (a stored cron with no daily time counts: it is kept). */
  const formReady = computed(() => typeof formTrigger(scheduleForm.value) !== 'string')

  /** The staged cron a blank time keeps: only a time trigger has one. */
  function storedCron(): string | null {
    return schedule.value?.trigger === 'time' ? schedule.value.cronExpression : null
  }

  function spaceName(chatSpaceId: string): string {
    return options.chatSpaces.value.find((space) => space.chatSpaceId === chatSpaceId)?.spaceName ?? chatSpaceId
  }

  const scheduleText = computed(() => {
    if (!schedule.value) return 'Not scheduled'
    return schedule.value.isActive ? triggerWords(schedule.value) : 'Off'
  })
  const sendsToText = computed(() => (schedule.value
    ? sendsToWords(parseRecipients(schedule.value.emailTo).length, schedule.value.chatSpaceId ? spaceName(schedule.value.chatSpaceId) : null)
    : '—'))
  const lastRunFailed = computed(() => isFailedStatus(savedSchedule.value?.lastRunStatus))
  const lastRunText = computed(() => {
    const current = savedSchedule.value
    if (!current?.lastRunDate) return 'Never'
    const when = formatDateTime(current.lastRunDate, { timeZone: options.timeZone.value })
    return `${when} · ${statusWords(current.lastRunStatus).toLowerCase()}`
  })

  /** Take the saved schedule as both what is saved and what is staged. */
  function adopt(saved: TenantQuerySchedule | null): void {
    savedSchedule.value = saved
    schedule.value = toStagedSchedule(saved)
  }

  /** The popup opens on what is staged, or on a 09:00 start when nothing is. An after-run schedule keeps 09:00
   *  ready behind At a time. */
  function fillForm(): void {
    const current = schedule.value
    scheduleForm.value = current
      ? { when: current.trigger,
          time: current.trigger === 'time' ? timeFromCron(current.cronExpression) ?? '' : '09:00',
          afterAuditId: current.afterAuditId, afterAutomationId: current.afterAutomationId,
          days: (current.trigger === 'time' ? daysFromCron(current.cronExpression) : current.afterRunDay).split(',').filter(Boolean),
          emailTo: parseRecipients(current.emailTo), emailCc: parseRecipients(current.emailCc), chatSpaceId: current.chatSpaceId,
          isActive: current.isActive }
      : { when: 'time', time: '09:00', afterAuditId: '', afterAutomationId: '', days: [], emailTo: [], emailCc: [], chatSpaceId: '',
          isActive: false }
  }

  /** The staged trigger from the popup, or the refusal to show. */
  function formTrigger(form: ScheduleForm): StagedTrigger | string {
    if (form.when === 'audit') {
      return form.afterAuditId
        ? { trigger: 'audit', cronExpression: null, afterAuditId: form.afterAuditId, afterAutomationId: '', afterRunDay: weekDays(form.days) }
        : 'Pick the audit it runs after.'
    }
    if (form.when === 'automation') {
      return form.afterAutomationId
        ? { trigger: 'automation', cronExpression: null, afterAuditId: '', afterAutomationId: form.afterAutomationId,
          afterRunDay: weekDays(form.days) }
        : 'Pick the routine it runs after.'
    }
    // A cron the popup does not write (not daily, not one weekday) shows no time; left untouched, it is kept as it is.
    const cronExpression = form.time ? cronFromTime(form.time, weekDays(form.days)) : storedCron()
    return cronExpression
      ? { trigger: 'time', cronExpression, afterAuditId: '', afterAutomationId: '', afterRunDay: '' }
      : 'Pick the time it runs.'
  }

  /** Stage what the popup holds. Returns the refusal to show, or null once it is staged. */
  function stageForm(): string | null {
    const form = scheduleForm.value
    const to = form.emailTo
    const cc = form.emailCc
    const bad = badRecipient([...to, ...cc])
    if (bad) return `${bad} is not an email address.`
    if (!to.length && !form.chatSpaceId) return 'Send it somewhere: an email address or a chat space.'
    const trigger = formTrigger(form)
    if (typeof trigger === 'string') return trigger
    schedule.value = { ...trigger, isActive: form.isActive, emailTo: formatRecipients(to), emailCc: formatRecipients(cc),
      chatSpaceId: form.chatSpaceId }
    return null
  }

  function setActive(on: boolean): void {
    if (schedule.value) schedule.value.isActive = on
  }

  /** After the query saved: save the staged schedule when it changed, else read it back (saving a scheduled query's
   *  script makes the saver its owner, so the owner line must be read again). */
  async function persist(tenantQueryId: string, canSchedule: boolean): Promise<void> {
    const staged = schedule.value
    if (staged && canSchedule && JSON.stringify(staged) !== JSON.stringify(toStagedSchedule(savedSchedule.value))) {
      const out = await scriptFacade.saveTenantQuerySchedule({
        scheduleId: savedSchedule.value?.scheduleId,
        tenantQueryId,
        ...triggerPayload(staged),
        isActive: staged.isActive,
        emailTo: staged.emailTo || undefined,
        emailCc: staged.emailCc || undefined,
        chatSpaceId: staged.chatSpaceId || undefined,
      })
      adopt(out.schedule)
    } else if (savedSchedule.value) {
      await reread(tenantQueryId)
    }
  }

  /** Exactly one trigger: the backend refuses a time beside an after-id. */
  function triggerPayload(staged: StagedSchedule): Partial<SaveTenantQuerySchedulePayload> {
    const day = staged.afterRunDay ? { afterRunDay: staged.afterRunDay } : {}
    if (staged.trigger === 'audit') return { afterAuditId: staged.afterAuditId, ...day }
    if (staged.trigger === 'automation') return { afterAutomationId: staged.afterAutomationId, ...day }
    // a time held to a day (DAR-BE-463) goes as its weekly cron; dailyAt is every day
    const time = daysFromCron(staged.cronExpression) ? null : timeFromCron(staged.cronExpression)
    return time ? { dailyAt: time } : { cronExpression: staged.cronExpression ?? undefined }
  }

  async function reread(tenantQueryId: string): Promise<void> {
    // Only ever after a save: the write dropped every cached copy, so this is the network's answer.
    const listed = await readQueryOnce(querySchedules(tenantQueryId))
    savedSchedule.value = (listed.schedules ?? [])[0] ?? savedSchedule.value
  }

  /** What the saved schedule would send (send false), or send it now (owner only; then reread for its last run). */
  async function runSaved(send: boolean): Promise<QueryScheduleOutcome | null> {
    const current = savedSchedule.value
    if (!current || (send && !isOwner.value)) return null
    return (await scriptFacade.runTenantQuerySchedule({ scheduleId: current.scheduleId, send })).outcome
  }

  return {
    savedSchedule, schedule, scheduleForm, formReady, isOwner, chatSpaceOptions, auditOptions, automationOptions,
    scheduleText, sendsToText, lastRunFailed, lastRunText, adopt, fillForm, stageForm, setActive, persist,
    reread, runSaved,
  }
}
