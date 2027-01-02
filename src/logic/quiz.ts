import type { Day, Goal, Settings } from '../types'
import { calmPace } from '../defaults'
import { quitName, type Daily, type Habit, type Measure, type Quit } from '../library'
import { blankGoal, fromIdea } from './create'
import { weekOf } from './days'
import { isQuit } from './ideas'
import { startingLimit, startingTarget } from './pace'

export interface PickedQuit extends Quit { stop: boolean; amount: number; why: string }
export interface PickedHabit extends Habit { days: number }
export interface Big { name: string; area: string; step: string }
export interface Answers { quits: PickedQuit[]; habits: PickedHabit[]; dailies: Daily[]; measures: Measure[]; big: Big[] }
export const noAnswers: Answers = { quits: [], habits: [], dailies: [], measures: [], big: [] }

export const pickQuit = (q: Quit): PickedQuit => ({ ...q, stop: true, amount: q.now ?? 5, why: '' })
export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** Already on Today, paused or in progress, so there's no need to offer it again. Archived ones can come back. */
export const hasGoal = (goals: Goal[], ...names: string[]) => goals.some((g) => g.status !== 'archived' && names.some((n) => sameName(n, g.name)))

/** Turns what was picked into trackers, after any that already exist. */
export function buildGoals(a: Answers, s: Pick<Settings, 'pace' | 'weightUnit'>, today: Day, goals: Goal[], id: () => string): Goal[] {
  const pace = (area: string) => s.pace[area] ?? calmPace
  const week = weekOf(today)
  const make = (name: string, area: string) => ({ ...blankGoal(id(), area, today, goals), name })
  const list: Goal[] = [
    ...a.quits.map((q): Goal => {
      const g = fromIdea(make(quitName(q, q.stop), q.area), q.stop ? { form: 'avoid', area: q.area } : { form: 'limit', area: q.area, unit: q.unit ?? 'times' }, s)
      return { ...g, targets: q.stop ? g.targets : [{ from: week, value: startingLimit(q.amount, pace(q.area)) }], reason: q.why.trim() || undefined, logKind: q.meals && !a.habits.some((h) => h.log === 'meal') ? 'meal' : undefined }
    }),
    ...a.habits.map((h): Goal => ({
      ...fromIdea(make(h.name, h.area), { form: 'weekly', area: h.area, target: h.aim, logKind: h.log }, s), targets: [{ from: week, value: startingTarget(h.days, h.aim, pace(h.area)) }],
    })),
    ...a.dailies.map((d) => fromIdea(make(d.name, d.area), { form: 'daily', ...d }, s)),
    ...a.measures.map((m) => fromIdea(make(m.name, m.area), { form: m.rate ? 'rating' : 'measure', area: m.area, unit: m.unit, smooth: m.smooth }, s)),
    ...a.big.map((b) => { const g = make(b.name, b.area); return fromIdea(g, { form: 'steps', area: b.area }, s, b.step.trim() ? { id: g.id + 's', title: b.step.trim() } : undefined) }),
  ]
  const order = Math.max(0, ...goals.map((g) => g.order))
  // "Alcohol-free night" sounds like something to avoid, but it was picked as something to do.
  return list.map((g, i) => ({ ...g, order: order + i + 1, doing: (g.want !== 'atMost' && isQuit(g.name)) || undefined }))
}
