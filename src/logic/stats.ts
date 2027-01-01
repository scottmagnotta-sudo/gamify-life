import type { DatedNumber, Day, Entry, GameEvent, GapRule, Goal, Result, Settings } from '../types'
import { isQuit } from './ideas'
import { addDays, BACKFILL_DAYS, daysBetween, weekOf } from './days'

export const WINDOW_DAYS = 45
export const WINDOW_WEEKS = 8

export function numberAt(history: DatedNumber[] | undefined, at: Day, fallback: number): number {
  if (!history?.length) return fallback
  const sorted = [...history].sort((a, b) => a.from.localeCompare(b.from))
  return (sorted.filter((h) => h.from <= at).at(-1) ?? sorted[0]).value
}
/** Sets the number from `from` onwards, dropping anything scheduled for later. */
export const setNumber = (history: DatedNumber[] | undefined, from: Day, value: number): DatedNumber[] =>
  [...(history ?? []).filter((h) => h.from < from), { from, value }]

/** Weekly targets change by whole weeks, daily ones by the day. */
export const targetFrom = (goal: Pick<Goal, 'per'>, day: Day) => (goal.per === 'week' ? weekOf(day) : day)
export const targetOn = (goal: Goal, day: Day) => numberAt(goal.targets, targetFrom(goal, day), goal.want === 'atMost' ? 0 : 1)

export const isPausedOn = (goal: Goal, d: Day) => goal.pauses.some((p) => p.from <= d && (!p.to || d < p.to))
/** Days off are never asked for or counted as unlogged. */
export const isScheduled = (goal: Goal, d: Day) => !goal.days || goal.days.includes(daysBetween(weekOf(d), d))
/** Reaching a weekly number: judged by the week. Everything else gets a result each day. */
export const isWeekly = (goal: Goal) => goal.per === 'week' && goal.want === 'atLeast'
/** Weekly goals counted in times can be logged more than once a day. */
export const isSessions = (goal: Goal) => isWeekly(goal) && goal.by !== 'total' && goal.logKind !== 'meal'

/** Saved as something to do, though its name says it's something to avoid. They are asked which is right. */
export const looksBackwards = (goal: Goal) =>
  goal.want !== 'atMost' && !goal.doing && !goal.trend && ['yesno', 'count', 'amount', 'timer'].includes(goal.kind) && isQuit(goal.name)

/** Decides one day's result. `before` is what the week already added up to, for weekly limits. */
export function judge(goal: Goal, day: Day, value: number, before = 0): Result {
  const target = targetOn(goal, day)
  if (goal.want === 'any' || isWeekly(goal)) return 'win'
  if (goal.want === 'atMost') {
    if (value > 0 && (goal.per === 'week' ? before : 0) + value > target) return 'slip'
    // Using some within a weekly limit holds the streak. Only a day without it adds to it.
    return value > 0 && goal.per === 'week' ? 'open' : 'win'
  }
  if (goal.kind === 'yesno') return value > 0 ? 'win' : 'slip'
  return value >= target ? 'win' : 'open'
}

const gapRuleOn = (goal: Goal, s: Pick<Settings, 'gapRules'>, d: Day) => {
  const at = (rules?: GapRule[]) => rules?.filter((r) => r.from <= d).sort((a, b) => a.from.localeCompare(b.from)).at(-1)
  return (at(goal.gapRules) ?? at(s.gapRules))?.onGap ?? 'pause'
}

export interface Stats {
  streak: number
  best: number
  /** Winning days, or completed weeks for weekly goals. */
  wins: number
  /** Days with nothing used, for money saved. */
  cleanDays: number
  states: Map<Day, Result>
  window: { wins: number; of: number }
  target: number
  /** This week's total for weekly goals and limits, otherwise today's value. */
  now: number
  hit: boolean
  extra: number
  sessions: number
}

/**
 * Reads results as they were stored, so changing a rule never changes an old day.
 * `events` supplies the completed weeks for weekly goals.
 */
export function stats(goal: Goal, entries: Entry[], events: GameEvent[], rules: Pick<Settings, 'gapRules'>, today: Day): Stats {
  const sorted = [...entries].sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at)
  const states = new Map<Day, Result>()
  for (const e of sorted) states.set(e.day, e.result)
  const thisWeek = weekOf(today)
  const inWeek = sorted.filter((e) => weekOf(e.day) === thisWeek)
  const target = targetOn(goal, today)
  const now = goal.per === 'week'
    ? inWeek.reduce((s, e) => s + (isWeekly(goal) && goal.by !== 'total' ? 1 : e.value), 0)
    : sorted.find((e) => e.day === today)?.value ?? 0
  const base = { states, target, now, sessions: sorted.length, cleanDays: goal.want === 'atMost' ? sorted.filter((e) => e.value === 0).length : 0 }

  let streak = 0, best = 0, wins = 0
  const window = { wins: 0, of: 0 }

  if (isWeekly(goal)) {
    const hits = new Map(events.filter((e) => e.kind === 'week' && e.goalId === goal.id).map((e) => [e.day, e.adds ?? 7]))
    const pausedIn = (w: Day) => Array.from({ length: 7 }, (_, i) => addDays(w, i)).some((d) => isPausedOn(goal, d))
    const first = [weekOf(goal.startedOn), ...hits.keys()].sort()[0]
    // A finished week stays open while its last days can still be backfilled.
    const settledBefore = weekOf(addDays(today, -BACKFILL_DAYS))
    for (let w = first; w <= [thisWeek, ...hits.keys()].sort().at(-1)!; w = addDays(w, 7)) {
      const adds = hits.get(w)
      if (adds !== undefined) { streak += adds; wins++; best = Math.max(best, streak) }
      else if (w < settledBefore && w > weekOf(goal.startedOn) && !pausedIn(w) && gapRuleOn(goal, rules, w) === 'reset') streak = 0
    }
    for (let i = 0; i < WINDOW_WEEKS; i++) {
      const w = addDays(thisWeek, -7 * i)
      if (w < first) break
      if (!hits.has(w) && (i === 0 || pausedIn(w))) continue
      window.of++
      if (hits.has(w)) window.wins++
    }
    return { ...base, streak, best, wins, window, hit: hits.has(thisWeek) || now >= target, extra: Math.max(0, now - target) }
  }

  const gapResets = (from: Day, to: Day) => {
    for (let d = from; d < to; d = addDays(d, 1)) {
      if (daysBetween(d, today) > BACKFILL_DAYS && isScheduled(goal, d) && !isPausedOn(goal, d) && gapRuleOn(goal, rules, d) === 'reset') return true
    }
    return false
  }
  let next = goal.startedOn
  for (const e of sorted) {
    if (e.result === 'open') continue
    if (e.day > next && gapResets(next, e.day)) streak = 0
    next = addDays(e.day, 1)
    if (e.result === 'win') { streak++; wins++; best = Math.max(best, streak) }
    else if (e.slip?.onSlip === 'drop') streak = Math.max(0, streak - e.slip.dropBy)
    else if (e.slip?.onSlip !== 'keep') streak = 0
  }
  if (gapResets(next, today)) streak = 0
  for (let i = 0; i < WINDOW_DAYS; i++) {
    const d = addDays(today, -i)
    if (d < goal.startedOn) break
    const s = states.get(d)
    // Today only joins the count once it's settled; paused days and days off never count against you.
    if ((!s || (s === 'open' && i === 0)) && (i === 0 || isPausedOn(goal, d) || !isScheduled(goal, d))) continue
    window.of++
    if (s === 'win') window.wins++
  }
  return { ...base, streak, best, wins, window, hit: states.get(today) === 'win', extra: 0 }
}

/** Average of the readings in the 7 days ending on the latest reading. */
export function sevenDayAverage(entries: Pick<Entry, 'day' | 'value'>[]): number | undefined {
  const last = [...entries].sort((a, b) => a.day.localeCompare(b.day)).at(-1)
  if (!last) return undefined
  const recent = entries.filter((e) => e.day <= last.day && daysBetween(e.day, last.day) < 7)
  return recent.reduce((sum, e) => sum + e.value, 0) / recent.length
}
