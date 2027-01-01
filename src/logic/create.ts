import type { Day, Goal, Pace, Settings, Step } from '../types'
import { calmPace } from '../defaults'
import type { Idea } from './ideas'
import { startingTarget } from './pace'
import { targetFrom } from './stats'

export const blankGoal = (id: string, area: string, today: Day, goals: Goal[]): Goal => ({
  id, name: '', area, status: 'active', startedOn: today, order: Math.max(0, ...goals.map((g) => g.order)) + 1, pauses: [],
  kind: 'yesno', per: 'day', want: 'atLeast', targets: [], difficulty: 'medium',
})

/** Turns a guess into a full tracker. */
export function fromIdea(base: Goal, idea: Idea, s: Pick<Settings, 'pace' | 'weightUnit'>, firstStep?: Step): Goal {
  const g: Goal = { ...base, logKind: idea.logKind, unit: idea.unit }
  const from = (x: Pick<Goal, 'per'>, value: number) => [{ from: targetFrom(x, base.startedOn), value }]
  switch (idea.form) {
    case 'daily': return { ...g, days: idea.days, lastNight: idea.lastNight }
    case 'weekly': {
      const aim = idea.target ?? 3, pace: Pace = s.pace[base.area] ?? calmPace
      return { ...g, per: 'week', by: 'times', aim, targets: from({ per: 'week' }, startingTarget(0, aim, pace)) }
    }
    case 'avoid': return { ...g, want: 'atMost', days: idea.days, targets: from(g, 0), difficulty: 'hard' }
    case 'limit': return { ...g, kind: 'count', per: 'week', want: 'atMost', by: 'total', targets: from({ per: 'week' }, idea.target ?? 5), unit: idea.unit ?? 'times', difficulty: 'hard' }
    case 'count': return { ...g, kind: 'count', targets: from(g, idea.target ?? 1) }
    case 'timer': return { ...g, kind: 'timer', targets: from(g, idea.target ?? 10), unit: 'minutes' }
    case 'rating': return { ...g, kind: 'rating', want: 'any', max: 5, difficulty: 'easy' }
    case 'journal': return { ...g, kind: 'journal', want: 'any' }
    case 'measure': return { ...g, kind: 'amount', want: 'any', days: [], trend: true, smooth: idea.smooth, unit: idea.unit === 'lb' ? s.weightUnit : idea.unit, milestones: [], difficulty: 'easy' }
    case 'steps': return { ...g, kind: 'steps', want: 'any', days: [], steps: firstStep ? [firstStep] : [], difficulty: 'hard' }
  }
}
