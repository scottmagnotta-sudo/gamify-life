import type { Condition, Curve, Day, GameEvent, Quest, Settings, State } from '../types'
import { addDays } from './days'
import { winName } from './ideas'
import { stats } from './stats'

export const TOTAL = 'total'
export interface Level { level: number; into: number; needed: number }

/** Works up from the anchor, so changing the curve only affects levels still to come. */
export function levelFor(xp: number, curve: Curve, who: string): Level {
  const anchor = curve.anchors[who] ?? { level: 1, xp: 0 }
  let level = anchor.level, into = Math.max(0, xp - anchor.xp)
  const cost = (n: number) => Math.max(1, curve.base + (n - 1) * curve.grow)
  while (into >= cost(level) && level < 9999) { into -= cost(level); level++ }
  return { level, into, needed: cost(level) }
}
export const levelName = (names: string[], level: number) => names[Math.min(level, names.length) - 1] ?? ''

export const xpOf = (events: GameEvent[], area?: string) =>
  events.reduce((s, e) => s + (!area || e.area === area ? e.xp : 0), 0)
export const balance = (events: GameEvent[]) => Math.max(0, events.reduce((s, e) => s + e.xp - (e.spent ?? 0), 0))

/** A new curve starts from the levels already reached. */
export function changeCurve(s: Settings, events: GameEvent[], base: number, grow: number): Curve {
  const anchors: Curve['anchors'] = {}
  for (const who of [TOTAL, ...s.areas.map((a) => a.id)]) {
    const xp = xpOf(events, who === TOTAL ? undefined : who), l = levelFor(xp, s.curve, who)
    anchors[who] = { level: l.level, xp: xp - Math.min(l.into, Math.max(1, base + (l.level - 1) * grow) - 1) }
  }
  return { base, grow, anchors }
}

/** How far along a condition is, counting only from `from` to `to` when given. */
export function progress(c: Condition, state: State, today: Day, from?: Day, to?: Day): number {
  const { events, goals, settings } = state
  const matches = (e: GameEvent) =>
    (!c.goalId || e.goalId === c.goalId) && (!c.area || e.area === c.area) && (!from || e.day >= from) && (!to || e.day < to)
  switch (c.kind) {
    case 'wins': return events.filter((e) => (e.kind === 'win' || e.kind === 'step' || e.kind === 'bored') && matches(e)).length
    case 'weeks': return events.filter((e) => e.kind === 'week' && matches(e)).length
    case 'xp': return events.filter((e) => e.kind !== 'quest' && matches(e)).reduce((s, e) => s + e.xp, 0)
    case 'level': return levelFor(xpOf(events, c.area), settings.curve, c.area ?? TOTAL).level
    case 'streak': return Math.max(0, ...goals.filter((g) => g.kind !== 'steps' && !g.trend && (!c.goalId || g.id === c.goalId) && (!c.area || g.area === c.area))
      .map((g) => stats(g, state.entries.filter((e) => e.goalId === g.id), events, settings, today).best))
  }
}
export const questEnd = (q: Quest) => addDays(q.startedOn, q.weeks * 7)
export const questProgress = (q: Quest, state: State, today: Day) => progress(q.when, state, today, q.startedOn, questEnd(q))

/** Badges, quests and level-ups that have been earned but not recorded yet. Nothing is ever taken back here. */
export function newAwards(state: State, today: Day, at: number): GameEvent[] {
  const { settings, goals } = state
  const have = new Set(state.events.map((e) => e.id))
  const made: GameEvent[] = []
  const award = (e: Omit<GameEvent, 'day' | 'at'>) => { if (!have.has(e.id)) { have.add(e.id); made.push({ ...e, day: today, at }) } }
  for (const b of settings.badges) {
    if (b.when.kind === 'streak' && !b.when.goalId) {
      // One badge design, earned separately on every tracker.
      for (const g of goals) {
        if (b.when.area && g.area !== b.when.area) continue
        const id = `badge:${b.id}:${g.id}`
        if (!have.has(id) && progress({ ...b.when, goalId: g.id }, state, today) >= b.when.count)
          award({ id, kind: 'badge', title: `${b.name}: ${winName(g)}`, icon: b.icon, xp: b.xp, area: g.area, goalId: g.id })
      }
    } else {
      const id = `badge:${b.id}`
      if (!have.has(id) && progress(b.when, state, today) >= b.when.count)
        award({ id, kind: 'badge', title: b.name, icon: b.icon, xp: b.xp, area: b.when.area ?? goals.find((g) => g.id === b.when.goalId)?.area, goalId: b.when.goalId })
    }
  }
  for (const q of settings.quests) {
    if (!q.doneOn && questProgress(q, state, today) >= q.when.count)
      award({ id: `quest:${q.id}`, kind: 'quest', title: q.name, xp: q.xp, area: q.when.area ?? goals.find((g) => g.id === q.when.goalId)?.area, unlock: q.unlock })
  }
  for (const who of [TOTAL, ...settings.areas.map((a) => a.id)]) {
    const area = settings.areas.find((a) => a.id === who)
    const { level } = levelFor(xpOf(state.events, area?.id), settings.curve, who)
    if (level > 1) award({ id: `level:${who}:${level}`, kind: 'level', title: area ? `${area.name} level ${level}` : `Level ${level}: ${levelName(settings.levelNames, level)}`, xp: 0, area: area?.id })
  }
  return made
}
