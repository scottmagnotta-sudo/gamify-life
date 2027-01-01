import type { Day, Entry, GameEvent, Goal, Log, Pace, Settings, State, Step } from './types'
import { defaultSettings } from './defaults'
import { weekOf } from './logic/days'
import { newAwards } from './logic/game'
import { numberAt } from './logic/stats'

/** The shape data had before trackers became editable. Only used to read old data. */
export interface OldGoal {
  id: string; type: 'avoid' | 'daily' | 'do' | 'measure' | 'achieve'; name: string; area: string
  status: Goal['status']; startedOn: Day; order: number; pauses: Goal['pauses']
  limits?: { from: Day; value: number }[]; countUnit?: string; weeklySpend?: number; reason?: string
  days?: number[]; lastNight?: boolean; targets?: { from: Day; value: number }[]; aim?: number
  unit?: string; smooth?: boolean; milestones?: number[]; steps?: Step[]; achievedOn?: Day
  logKind?: Log['kind']; snoozedUntil?: Day
}
export type OldEntry = Omit<Entry, 'result' | 'slip' | 'checked'>
export interface OldState {
  goals: OldGoal[]; entries: OldEntry[]; logs: Log[]
  settings?: { setUp: boolean; dayEndHour: number; weightUnit?: 'lb' | 'kg'; pace: Record<string, Pace> }
}

export function upgradeGoal(o: OldGoal): Goal {
  const { id, name, area, status, startedOn, order, pauses, reason, weeklySpend, logKind, snoozedUntil } = o
  const base = { id, name, area, status, startedOn, order, pauses, reason, weeklySpend, logKind, snoozedUntil, targets: [] as Goal['targets'] }
  switch (o.type) {
    case 'avoid': {
      const targets = o.limits ?? [{ from: startedOn, value: 0 }]
      return targets.some((l) => l.value > 0)
        ? { ...base, kind: 'count', per: 'week', want: 'atMost', by: 'total', targets, unit: o.countUnit, difficulty: 'hard' }
        : { ...base, kind: 'yesno', per: 'day', want: 'atMost', targets, unit: o.countUnit, difficulty: 'hard' }
    }
    case 'daily': return { ...base, kind: 'yesno', per: 'day', want: 'atLeast', days: o.days, lastNight: o.lastNight, difficulty: 'medium' }
    case 'do': return { ...base, kind: 'yesno', per: 'week', want: 'atLeast', by: 'times', targets: o.targets ?? [], aim: o.aim, difficulty: 'medium' }
    case 'measure': return { ...base, kind: 'amount', per: 'day', want: 'any', days: [], trend: true, unit: o.unit, smooth: o.smooth, milestones: o.milestones, difficulty: 'easy' }
    case 'achieve': return { ...base, kind: 'steps', per: 'day', want: 'any', days: [], steps: o.steps ?? [], achievedOn: o.achievedOn, difficulty: 'hard' }
  }
}

/** Rebuilds old data in the new shape. Each old day keeps the result it had, and earns XP once at the starting values. */
export function migrate(old: OldState, today: Day): State {
  const s = old.settings
  const settings: Settings = structuredClone(defaultSettings)
  if (s) Object.assign(settings, { setUp: s.setUp, dayEndHour: s.dayEndHour, weightUnit: s.weightUnit ?? 'lb', pace: s.pace })
  const xpFor = (g: Goal) => settings.difficulties.find((d) => d.id === g.difficulty)!.xp
  const goals = old.goals.map(upgradeGoal)
  const entries: Entry[] = [], events: GameEvent[] = []

  for (const [i, g] of goals.entries()) {
    const was = old.goals[i]
    const mine = old.entries.filter((e) => e.goalId === g.id).sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at)
    const add = (id: string, kind: GameEvent['kind'], day: Day, at: number, title: string, xp: number, more: Partial<GameEvent> = {}) =>
      events.push({ id, kind, day, at, title, xp, goalId: g.id, area: g.area, ...more })

    let week = '', used = 0
    const perWeek = new Map<Day, OldEntry[]>()
    for (const e of mine) {
      const w = weekOf(e.day)
      if (w !== week) { week = w; used = 0 }
      used += e.value
      const slip = was.type === 'daily' ? e.value > 0 : was.type === 'avoid' && e.value > 0 && used > numberAt(was.limits, w, 0)
      entries.push({ ...e, value: was.type === 'daily' ? (slip ? 0 : 1) : e.value, result: slip ? 'slip' : 'win', slip: slip ? { onSlip: 'reset', dropBy: 3 } : undefined })
      if (!slip) add(`win:${e.id}`, 'win', e.day, e.at, g.name, xpFor(g))
      perWeek.set(w, [...(perWeek.get(w) ?? []), e])
    }
    if (was.type === 'do') for (const [w, list] of perWeek) {
      const target = numberAt(was.targets, w, 1)
      if (list.length >= target) add(`week:${g.id}:${w}`, 'week', w, list[target - 1].at, `${g.name}: week complete`, settings.xp.week, { adds: 7 })
    }
    for (const st of g.steps ?? []) if (st.doneOn) add(`step:${st.id}`, 'step', st.doneOn, Date.parse(st.doneOn + 'T12:00:00Z'), `${g.name}: ${st.title}`, settings.xp.step)
    if (g.achievedOn) add(`achieved:${g.id}`, 'achieved', g.achievedOn, Date.parse(g.achievedOn + 'T12:00:00Z'), g.name, settings.xp.achieved)
  }
  if (goals.length) settings.quests = [{ id: 'q-start', name: 'Two strong weeks', when: { kind: 'wins', count: 40 }, weeks: 2, startedOn: today, xp: 200, unlock: 'One reward of your choice' }]
  const state: State = { goals, entries, logs: old.logs, events, settings }
  return { ...state, events: settle(state, today) }
}

/** Adds everything earned, repeating because a badge's XP can complete a level and a level can complete a badge. */
export function settle(state: State, today: Day, at = Date.now()): GameEvent[] {
  let events = state.events
  for (let i = 0; i < 6; i++) {
    const made = newAwards({ ...state, events }, today, at)
    if (!made.length) break
    events = [...events, ...made]
  }
  return events
}
