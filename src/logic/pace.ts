import type { Day, Entry, Goal, Pace } from '../types'
import { addDays, weekOf } from './days'
import { numberAt } from './stats'

/** Where a weekly target starts, given how often they do it now and what they're aiming for. */
export function startingTarget(now: number, aim: number, pace: Pace): number {
  if (!pace.gradual) return aim
  const start = pace.intense ? Math.max(now + 1, Math.ceil(aim * 0.75)) : Math.max(now, Math.round(aim * 0.5))
  return Math.min(aim, Math.max(1, start))
}
/** Where a shrinking weekly limit starts, given how much they have now. */
export const startingLimit = (now: number, pace: Pace) => Math.max(0, Math.floor(now * (pace.intense ? 0.75 : 0.9)))

export interface StepOffer { from: number; to: number; startsOn: Day }

/** Easy pace offers a step after two good weeks at the current level, intense after one. Weekly goals only. */
export function stepOffer(goal: Goal, entries: Entry[], today: Day, pace: Pace): StepOffer | null {
  if (goal.per !== 'week' || goal.status !== 'active' || !goal.targets.length) return null
  const up = goal.want === 'atLeast'
  // A shrinking limit always continues; a weekly target only grows for a gradual pace.
  if (up && !pace.gradual) return null
  const now = weekOf(today), startsOn = addDays(now, 7)
  if (goal.snoozedUntil && now < goal.snoozedUntil) return null
  if (goal.targets.some((h) => h.from > now)) return null
  const current = numberAt(goal.targets, now, 0)
  if (up ? current >= (goal.aim ?? current) : current <= 0) return null
  const since = goal.targets.map((h) => h.from).sort().at(-1)!

  for (let i = 1; i <= (pace.intense ? 1 : 2); i++) {
    const w = addDays(now, -7 * i)
    if (w < since) return null
    const inWeek = entries.filter((e) => weekOf(e.day) === w)
    const total = inWeek.reduce((s, e) => s + e.value, 0)
    if (!(up ? (goal.by === 'total' ? total : inWeek.length) >= current : inWeek.length >= 5 && total <= current)) return null
  }
  const to = up
    ? Math.min(goal.aim!, goal.by === 'total' ? Math.ceil(current * 1.15) : current + 1)
    : Math.max(0, Math.min(current - 1, Math.floor(current * (pace.intense ? 0.65 : 0.8))))
  return { from: current, to, startsOn }
}
