import type { Area, Day, Entry, GameEvent, Goal, Reward, Settings, State } from './types'
import { db, newId, readState, tables, todayFor } from './db'
import { addDays, weekOf } from './logic/days'
import { winName } from './logic/ideas'
import type { StepOffer } from './logic/pace'
import { isSessions, isWeekly, judge, sevenDayAverage, setNumber, targetOn } from './logic/stats'
import { settle } from './migrate'

export interface Outcome {
  /** Everything newly earned by this action. */
  earned: GameEvent[]
  undo: () => Promise<void>
}

const dayId = (goalId: string, day: Day) => `${goalId}:${day}`
type Rows = { id: string }[]
const changed = (a: Rows, b: Rows) => {
  const was = new Map(a.map((x) => [x.id, x])), is = new Set(b.map((x) => x.id))
  return { restore: a.filter((x) => !is.has(x.id) || JSON.stringify(b.find((y) => y.id === x.id)) !== JSON.stringify(x)), remove: b.filter((x) => !was.has(x.id)).map((x) => x.id) }
}

/** Runs a change, records what it earned, and hands back a way to undo exactly that change. */
export async function act(change: (s: State, today: Day) => Promise<unknown>): Promise<Outcome> {
  return db.transaction('rw', tables, async () => {
    const before = await readState()
    const today = todayFor(before.settings)
    await change(before, today)
    const mid = await readState()
    const events = settle(mid, today)
    const added = events.slice(mid.events.length)
    if (added.length) {
      await db.events.bulkPut(added)
      const done = new Set(added.filter((e) => e.kind === 'quest').map((e) => e.id.slice(6)))
      if (done.size) await db.settings.put({ ...mid.settings, quests: mid.settings.quests.map((q) => (done.has(q.id) ? { ...q, doneOn: today } : q)) })
    }
    const had = new Set(before.events.map((e) => e.id))
    const after = await readState()
    const diffs = [
      [db.goals, changed(before.goals, after.goals)], [db.entries, changed(before.entries, after.entries)],
      [db.logs, changed(before.logs, after.logs)], [db.events, changed(before.events, after.events)],
      [db.settings, changed([before.settings], [after.settings])],
    ] as const
    return {
      earned: events.filter((e) => !had.has(e.id)),
      undo: () => db.transaction('rw', tables, async () => {
        for (const [table, d] of diffs) {
          await table.bulkDelete(d.remove)
          await (table as typeof db.goals).bulkPut(d.restore as Goal[])
        }
      }),
    }
  })
}

const xpFor = (s: Settings, g: Goal) => s.difficulties.find((d) => d.id === g.difficulty)?.xp ?? s.difficulties[0]?.xp ?? 10

/** Brings the XP for a goal's week in line after a change on `day`. XP already earned keeps its value. */
async function record(goal: Goal, day: Day, s: Settings, removing = false) {
  const week = weekOf(day)
  const mine = (await db.entries.where('goalId').equals(goal.id).toArray())
    .filter((e) => weekOf(e.day) === week).sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at)

  // A weekly limit is a running total, so later days in the week may change too. Earlier ones never do.
  if (goal.per === 'week' && goal.want === 'atMost') {
    let used = 0
    for (const e of mine) {
      if (e.day >= day) {
        const r = judge(goal, e.day, e.value, used)
        // A day won under an older rule keeps its win.
        if (!(r === 'open' && e.result === 'win' && e.day !== day)) e.result = r
        e.slip = e.result === 'slip' ? e.slip ?? goal.slipRule ?? s.slipRule : undefined
        await db.entries.put(e)
      }
      used += e.value
    }
  }
  for (const e of mine) {
    const id = `win:${e.id}`
    if (e.result !== 'win') await db.events.delete(id)
    else if (!(await db.events.get(id))) await db.events.put({ id, kind: 'win', day: e.day, at: e.at, title: winName(goal), xp: xpFor(s, goal), goalId: goal.id, area: goal.area })
  }
  if (isWeekly(goal)) {
    const id = `week:${goal.id}:${week}`
    const total = goal.by === 'total' ? mine.reduce((n, e) => n + e.value, 0) : mine.length
    const have = await db.events.get(id)
    if (total >= targetOn(goal, day)) {
      if (!have) await db.events.put({ id, kind: 'week', day: week, at: Date.now(), title: `${goal.name}: week complete`, xp: s.xp.week, adds: s.weekAdds, goalId: goal.id, area: goal.area })
    } else if (have && removing) await db.events.delete(id)
  }
  if (goal.trend && goal.milestones?.length) {
    const all = (await db.entries.where('goalId').equals(goal.id).toArray()).sort((a, b) => a.day.localeCompare(b.day))
    const now = goal.smooth ? sevenDayAverage(all) : all.at(-1)?.value, first = all[0]?.value
    if (now !== undefined && all.length > 1) for (const m of goal.milestones) {
      const id = `milestone:${goal.id}:${m}`
      if (m !== first && (m > first ? now >= m : now <= m) && !(await db.events.get(id)))
        await db.events.put({ id, kind: 'milestone', day, at: Date.now(), title: `${goal.name} reached ${m}${goal.unit ? ` ${goal.unit}` : ''}`, xp: s.xp.milestone, goalId: goal.id, area: goal.area })
    }
  }
}

export type DayInput = Pick<Entry, 'value'> & Partial<Pick<Entry, 'trigger' | 'note' | 'checked'>>

async function putDay(goal: Goal, day: Day, input: DayInput, s: Settings) {
  const id = dayId(goal.id, day)
  const old = await db.entries.get(id)
  const result = judge(goal, day, input.value)
  await db.entries.put({ id, goalId: goal.id, day, at: old?.at ?? Date.now(), ...input, result, slip: result === 'slip' ? goal.slipRule ?? s.slipRule : undefined })
  await record(goal, day, s, true)
}
/** One value per day. Logging again replaces it. */
export const saveDay = (goal: Goal, day: Day, input: DayInput) => act((s) => putDay(goal, day, input, s.settings))

/** For goals logged more than once a day. */
export const addSession = (goal: Goal, day: Day, value = 1) => {
  const id = newId()
  return act(async (s) => {
    await db.entries.add({ id, goalId: goal.id, day, at: Date.now(), value, result: 'win' })
    await record(goal, day, s.settings)
  }).then((o) => ({ ...o, entryId: id }))
}
export const removeEntry = (goal: Goal, e: Entry) => act(async (s) => {
  await db.entries.delete(e.id)
  await db.events.delete(`win:${e.id}`)
  await db.logs.where('entryId').equals(e.id).delete()
  await record(goal, e.day, s.settings, true)
})

/** The value that counts as a win for a plain yes: done for a habit, none used for something avoided. */
export const yesValue = (goal: Goal) => (goal.want === 'atMost' ? 0 : 1)
export const isYesNo = (goal: Goal) => goal.want === 'atMost' || goal.kind === 'yesno'

/** Adds to today's number, for counts and timers. */
export async function addTo(goal: Goal, day: Day, amount: number): Promise<Outcome> {
  if (isSessions(goal)) return addSession(goal, day, amount)
  const old = await db.entries.get(dayId(goal.id, day))
  return saveDay(goal, day, { value: Math.round(((old?.value ?? 0) + amount) * 100) / 100, note: old?.note })
}
export const allGood = (goals: Goal[], day: Day) => act(async (s) => {
  for (const g of goals) await putDay(g, day, { value: yesValue(g) }, s.settings)
})

export const startTimer = (goal: Goal) => db.goals.update(goal.id, { timerStartedAt: Date.now() })
export async function stopTimer(goal: Goal, day: Day): Promise<Outcome & { minutes: number }> {
  const minutes = Math.max(1, Math.round((Date.now() - (goal.timerStartedAt ?? Date.now())) / 60000))
  await db.goals.update(goal.id, { timerStartedAt: undefined })
  return { ...(await addTo({ ...goal, timerStartedAt: undefined }, day, minutes)), minutes }
}

export const finishStep = (goal: Goal, stepId: string) => act(async (s, today) => {
  const step = goal.steps!.find((x) => x.id === stepId)!
  await db.goals.put({ ...goal, steps: goal.steps!.map((x) => (x.id === stepId ? { ...x, doneOn: today } : x)) })
  await db.events.put({ id: `step:${stepId}`, kind: 'step', day: today, at: Date.now(), title: `${goal.name}: ${step.title}`, xp: s.settings.xp.step, goalId: goal.id, area: goal.area })
})
export const achieve = (goal: Goal) => act(async (s, today) => {
  await db.goals.put({ ...goal, achievedOn: today })
  await db.events.put({ id: `achieved:${goal.id}`, kind: 'achieved', day: today, at: Date.now(), title: goal.name, xp: s.settings.xp.achieved, goalId: goal.id, area: goal.area })
})

/** Saves an edited tracker. Steps ticked or unticked in the editor gain or lose their XP. */
export const saveGoal = (goal: Goal) => act(async (s, today) => {
  await db.goals.put(goal)
  for (const st of goal.steps ?? []) {
    const id = `step:${st.id}`
    if (!st.doneOn) await db.events.delete(id)
    else if (!(await db.events.get(id))) await db.events.put({ id, kind: 'step', day: today, at: Date.now(), title: `${goal.name}: ${st.title}`, xp: s.settings.xp.step, goalId: goal.id, area: goal.area })
  }
})
/**
 * Turns a tracker that was set up as "do it" into "avoid it", and corrects the days already logged.
 * `did`: what a tick meant. True: they did the thing. False: they stayed away from it.
 */
export const makeAvoid = (goal: Goal, did: boolean) => act(async (s) => {
  const { aim: _, by: __, doing: ___, timerStartedAt: ____, ...rest } = goal
  const next: Goal = { ...rest, per: 'day', want: 'atMost', targets: [{ from: goal.startedOn, value: 0 }], difficulty: s.settings.difficulties.some((d) => d.id === 'hard') ? 'hard' : goal.difficulty }
  await db.goals.put(next)
  const mine = s.entries.filter((e) => e.goalId === goal.id).sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at)
  const xp = new Map<Day, number>()
  for (const e of s.events) if (e.goalId === goal.id) {
    if (e.kind === 'win') xp.set(e.day, Math.max(xp.get(e.day) ?? 0, e.xp))
    // Wins, weeks and badges earned by doing the thing were never real. The ones for staying away are kept.
    if (e.kind === 'win' || (did && (e.kind === 'week' || e.kind === 'badge'))) await db.events.delete(e.id)
  }
  await db.entries.bulkDelete(mine.map((e) => e.id))
  for (const day of new Set(mine.map((e) => e.day))) {
    const here = mine.filter((e) => e.day === day), id = dayId(goal.id, day)
    const total = here.reduce((n, e) => n + e.value, 0)
    const value = did ? total : goal.kind === 'yesno' && total === 0 ? 1 : 0
    const result = judge(next, day, value)
    await db.entries.put({ ...here[0], ...here.find((e) => e.note), id, value, result, slip: result === 'slip' ? next.slipRule ?? s.settings.slipRule : undefined })
    for (const e of here) await db.logs.where('entryId').equals(e.id).modify({ entryId: id })
    if (result === 'win') await db.events.put({ id: `win:${id}`, kind: 'win', day, at: here[0].at, title: winName(next), xp: xp.get(day) ?? xpFor(s.settings, next), goalId: goal.id, area: goal.area })
  }
})
export const setStatus = (goal: Goal, status: Goal['status']) => act(async (_, today) => {
  let pauses = goal.pauses
  if (goal.status === 'active' && status !== 'active') pauses = [...pauses, { from: today }]
  if (goal.status !== 'active' && status === 'active') pauses = pauses.map((p) => (p.to ? p : { ...p, to: today }))
  await db.goals.put({ ...goal, status, pauses, timerStartedAt: undefined })
})
export const acceptStep = (goal: Goal, offer: StepOffer) => db.goals.put({ ...goal, targets: setNumber(goal.targets, offer.startsOn, offer.to) })
export const declineStep = (goal: Goal, today: Day) => db.goals.put({ ...goal, snoozedUntil: addDays(weekOf(today), 14) })

/** Merges a change into settings inside the transaction, so two quick edits can't overwrite each other. */
export const saveSettings = (patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)) =>
  act(async (s) => db.settings.put({ ...s.settings, ...(typeof patch === 'function' ? patch(s.settings) : patch), id: 'me' }))

/** Moves an area's trackers and XP to another area, then removes it. Nothing earned is lost. */
export const deleteArea = (area: Area, moveTo: string) => act(async (s) => {
  await db.goals.filter((g) => g.area === area.id).modify({ area: moveTo })
  await db.events.filter((e) => e.area === area.id).modify({ area: moveTo })
  const swap = <T extends { when: { area?: string } }>(x: T): T => (x.when.area === area.id ? { ...x, when: { ...x.when, area: moveTo } } : x)
  await db.settings.put({ ...s.settings, areas: s.settings.areas.filter((a) => a.id !== area.id), badges: s.settings.badges.map(swap), quests: s.settings.quests.map(swap) })
})

export const buyReward = (r: Reward) => act(async (_, today) =>
  db.events.put({ id: `reward:${newId()}`, kind: 'reward', day: today, at: Date.now(), title: r.name, xp: 0, spent: r.cost }))
export const claimUnlock = (e: GameEvent) => act(async (_, today) => db.events.put({ ...e, claimedOn: today }))

export const startBored = (idea: string) => saveSettings((s) => ({ bored: { ...s.bored, running: { idea, startedAt: Date.now() } } }))
export const stopBored = (won: boolean) => act(async (s, today) => {
  const { running, ...bored } = s.settings.bored
  await db.settings.put({ ...s.settings, bored })
  if (won && running) await db.events.put({ id: `bored:${running.startedAt}`, kind: 'bored', day: today, at: Date.now(), title: `Beat boredom: ${running.idea}`, xp: s.settings.xp.bored, area: undefined })
})
