import type { Day } from '../types'

export const BACKFILL_DAYS = 2

const toUtc = (d: Day) => Date.parse(d + 'T00:00:00Z')
const fromUtc = (ms: number): Day => new Date(ms).toISOString().slice(0, 10)

export const addDays = (d: Day, n: number): Day => fromUtc(toUtc(d) + n * 86400000)
export const daysBetween = (a: Day, b: Day) => Math.round((toUtc(b) - toUtc(a)) / 86400000)

/**
 * The day a moment belongs to, where the person is. Before `dayEndHour` it is still the day before.
 * Works from the wall clock, so daylight saving changes can't shift it.
 */
export function dayOf(at: Date, dayEndHour: number, timeZone?: string): Day {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone, calendar: 'gregory', numberingSystem: 'latn', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
    }).formatToParts(at).map((p) => [p.type, p.value]),
  )
  const day = `${parts.year}-${parts.month}-${parts.day}`
  return Number(parts.hour) < dayEndHour ? addDays(day, -1) : day
}

/** The Monday of the week containing `d`. */
export function weekOf(d: Day): Day {
  return addDays(d, -((new Date(toUtc(d)).getUTCDay() + 6) % 7))
}

/** Check-ins can be added or changed for today and the two days before it. */
export function canEdit(day: Day, today: Day, startedOn: Day): boolean {
  const ago = daysBetween(day, today)
  return ago >= 0 && ago <= BACKFILL_DAYS && day >= startedOn
}

export function formatDay(d: Day, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(undefined, { ...opts, timeZone: 'UTC' }).format(toUtc(d))
}

export function relativeDay(d: Day, today: Day): string {
  const ago = daysBetween(d, today)
  if (ago === 0) return 'Today'
  if (ago === 1) return 'Yesterday'
  return formatDay(d, { weekday: 'long', month: 'short', day: 'numeric' })
}
