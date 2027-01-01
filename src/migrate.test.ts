import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Goal } from './types'
import { addDays } from './logic/days'
import { stats } from './logic/stats'
import type { OldState } from './migrate'

/** A realistic old database: a slip, a gap, a limit that was lowered, extra gym days, a pause and a finished step. */
const MON = '2027-01-04'
const base = { status: 'active' as const, startedOn: MON, order: 1, pauses: [] }
const at = Date.parse('2027-01-04T17:00:00Z')
const days = (goalId: string, from: string, n: number, value = 0) => Array.from({ length: n }, (_, i) => ({ id: `${goalId}:${addDays(from, i)}`, goalId, day: addDays(from, i), at: at + i * 864e5, value }))
const old: OldState = {
  settings: { setUp: true, dayEndHour: 2, weightUnit: 'kg', pace: { health: { gradual: true, intense: true } } },
  goals: [
    { ...base, id: 'smoke', type: 'avoid', name: 'No smoking', area: 'health', limits: [{ from: MON, value: 0 }], reason: 'My lungs' },
    { ...base, id: 'cut', type: 'avoid', name: 'Less junk', area: 'health', limits: [{ from: MON, value: 5 }, { from: '2027-01-11', value: 2 }], countUnit: 'times' },
    { ...base, id: 'vit', type: 'daily', name: 'Vitamins', area: 'health', days: [0, 1, 2, 3, 4], pauses: [{ from: '2027-01-12', to: '2027-01-14' }] },
    { ...base, id: 'gym', type: 'do', name: 'Gym', area: 'health', targets: [{ from: MON, value: 2 }, { from: '2027-01-11', value: 3 }], aim: 4, logKind: 'workout' },
    { ...base, id: 'kg', type: 'measure', name: 'Weight', area: 'health', unit: 'kg', smooth: true, milestones: [80] },
    { ...base, id: 'job', type: 'achieve', name: 'Promotion', area: 'career', steps: [{ id: 's1', title: 'Ask', doneOn: '2027-01-06' }, { id: 's2', title: 'Plan' }] },
  ],
  entries: [
    ...days('smoke', MON, 6), { ...days('smoke', '2027-01-10', 1, 1)[0], trigger: 'Boredom', note: 'late one' }, ...days('smoke', '2027-01-13', 4),
    ...days('cut', MON, 2, 2), ...days('cut', '2027-01-11', 1, 2), ...days('cut', '2027-01-12', 1, 1), ...days('cut', '2027-01-13', 2),
    ...days('vit', MON, 4), ...days('vit', '2027-01-08', 1, 1), ...days('vit', '2027-01-11', 1),
    ...[MON, '2027-01-05', '2027-01-09', '2027-01-11', '2027-01-12'].map((day, i) => ({ id: `g${i}`, goalId: 'gym', day, at, value: 1 })),
    ...days('kg', MON, 3, 84),
  ],
  logs: [{ id: 'l1', goalId: 'gym', entryId: 'g0', day: MON, at, kind: 'workout', title: 'Push day', exercises: [{ name: 'Bench', sets: [{ reps: 8, weight: 60 }] }] }],
}
/** What the old version showed on 2027-01-16, taken from its own code. */
const SHOWED = {
  smoke: { streak: 4, best: 6, wins: 10, window: { wins: 10, of: 13 } },
  cut: { streak: 2, best: 3, wins: 5, window: { wins: 5, of: 12 } },
  vit: { streak: 1, best: 4, wins: 5, window: { wins: 5, of: 8 } },
  gym: { streak: 7, best: 7, wins: 1, sessions: 5, now: 2, target: 3 },
}

async function openOld() {
  await Dexie.delete('gamify-life')
  const v1 = new Dexie('gamify-life')
  v1.version(1).stores({ goals: 'id', entries: 'id, goalId, day', logs: 'id, goalId, entryId, day', settings: 'id' })
  await v1.table('goals').bulkAdd(old.goals)
  await v1.table('entries').bulkAdd(old.entries)
  await v1.table('logs').bulkAdd(old.logs)
  await v1.table('settings').add({ id: 'me', askDetails: true, ...old.settings })
  v1.close()
}
const load = async () => { vi.resetModules(); return { ...(await import('./db')), ...(await import('./actions')), ...(await import('./backup')) } }

describe('upgrading an existing database', () => {
  beforeEach(async () => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-16T12:00:00') }); await openOld() })

  it('keeps streaks, bests, totals, notes, details and settings', async () => {
    const { readState } = await load()
    const s = await readState()
    for (const [id, want] of Object.entries(SHOWED)) {
      const g = s.goals.find((x) => x.id === id)!
      expect(stats(g, s.entries.filter((e) => e.goalId === id), s.events, s.settings, '2027-01-16'), id).toMatchObject(want)
    }
    expect(s.entries).toHaveLength(old.entries.length)
    expect(s.entries.find((e) => e.id === 'smoke:2027-01-10')).toMatchObject({ result: 'slip', trigger: 'Boredom', note: 'late one' })
    expect(s.logs).toEqual(old.logs)
    expect(s.settings).toMatchObject({ setUp: true, dayEndHour: 2, weightUnit: 'kg', offerOldCopy: true })
    expect(s.goals.find((g) => g.id === 'smoke')!.reason).toBe('My lungs')
    expect(s.goals.find((g) => g.id === 'job')!.steps![0].doneOn).toBe('2027-01-06')
  })
  it('gives past wins their XP and badges once', async () => {
    const { readState } = await load()
    const { events } = await readState()
    const count = (kind: string) => events.filter((e) => e.kind === kind).length
    expect(count('win')).toBe(10 + 5 + 5 + 5 + 3)
    expect([count('week'), count('step')]).toEqual([1, 1])
    expect(events.some((e) => e.id === 'badge:streak-3:smoke')).toBe(true)
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length)
  })
  it('keeps a copy from before the upgrade that restores to the same thing', async () => {
    const { db, readState, readBackup, makeBackup } = await load()
    const s = await readState()
    const copy = readBackup((await db.safety.get('before-v2'))!.json, '2027-01-16').state
    expect(copy.goals).toEqual(s.goals)
    expect(copy.entries.length).toBe(s.entries.length)
    expect(copy.events.map((e) => e.id).sort()).toEqual(s.events.map((e) => e.id).sort())
    expect(readBackup(await makeBackup(), '2027-01-16').state.events).toHaveLength(s.events.length)
  })
})

describe('changes in the app', () => {
  beforeEach(async () => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-16T12:00:00') }); await openOld() })
  const find = (goals: Goal[], id: string) => goals.find((g) => g.id === id)!

  it('completes a week, then undo puts everything back', async () => {
    const { readState, addSession } = await load()
    const before = await readState()
    const o = await addSession(find(before.goals, 'gym'), '2027-01-16')
    expect(o.earned.map((e) => e.kind)).toEqual(expect.arrayContaining(['win', 'week', 'badge']))
    await o.undo()
    expect(await readState()).toEqual(before)
  })
  it('new XP values apply to new wins only', async () => {
    const { readState, saveSettings, saveDay } = await load()
    const s = await readState()
    const xpBefore = s.events.filter((e) => e.goalId === 'smoke' && e.kind === 'win').map((e) => e.xp)
    await saveSettings({ difficulties: s.settings.difficulties.map((d) => ({ ...d, xp: 99 })) })
    await saveDay(find(s.goals, 'smoke'), '2027-01-15', { value: 0 })
    await saveDay(find(s.goals, 'vit'), '2027-01-15', { value: 1 })
    const after = (await readState()).events
    expect(after.filter((e) => e.goalId === 'smoke' && e.kind === 'win').map((e) => e.xp)).toEqual(xpBefore)
    expect(after.find((e) => e.id === 'win:vit:2027-01-15')!.xp).toBe(99)
  })
  it('a slip takes no XP or badges, and uses the rule in force', async () => {
    const { readState, saveSettings, saveDay } = await load()
    await saveSettings({ slipRule: { onSlip: 'drop', dropBy: 1 } })
    const s = await readState()
    await saveDay(find(s.goals, 'vit'), '2027-01-15', { value: 0, trigger: 'Forgot' })
    const after = await readState()
    expect(after.events).toEqual(s.events)
    expect(after.entries.find((e) => e.id === 'vit:2027-01-15')!.slip).toEqual({ onSlip: 'drop', dropBy: 1 })
    expect(after.entries.find((e) => e.id === 'smoke:2027-01-10')!.slip!.onSlip).toBe('reset')
  })
  it('lowering a weekly target mid-week cannot undo or rewrite a finished week', async () => {
    const { readState, saveGoal, removeEntry } = await load()
    const s = await readState()
    const gym = { ...find(s.goals, 'gym'), targets: [{ from: MON, value: 9 }] }
    await saveGoal(gym)
    expect((await readState()).events.filter((e) => e.kind === 'week')).toHaveLength(1)
    await removeEntry(gym, s.entries.find((e) => e.id === 'g4')!)
    expect((await readState()).events.filter((e) => e.kind === 'week')).toHaveLength(1)
  })
  it('deleting an area moves its trackers and XP', async () => {
    const { readState, deleteArea } = await load()
    const s = await readState()
    const xp = s.events.filter((e) => e.area === 'health').reduce((a, e) => a + e.xp, 0)
    await deleteArea(s.settings.areas.find((a) => a.id === 'health')!, 'mind')
    const after = await readState()
    expect(after.goals.some((g) => g.area === 'health')).toBe(false)
    expect(after.events.filter((e) => e.area === 'mind').reduce((a, e) => a + e.xp, 0)).toBeGreaterThanOrEqual(xp)
  })
  it('finishing a quest pays once and unlocks its reward', async () => {
    const { readState, saveSettings, saveDay } = await load()
    await saveSettings({ quests: [{ id: 'q', name: 'One win', when: { kind: 'wins', count: 1, goalId: 'vit' }, weeks: 1, startedOn: '2027-01-15', xp: 70, unlock: 'Movie' }] })
    const vit = find((await readState()).goals, 'vit')
    const o = await saveDay(vit, '2027-01-15', { value: 1 })
    expect(o.earned.find((e) => e.kind === 'quest')).toMatchObject({ xp: 70, unlock: 'Movie' })
    expect((await readState()).settings.quests[0].doneOn).toBe('2027-01-16')
    expect((await saveDay(vit, '2027-01-16', { value: 1 })).earned.some((e) => e.kind === 'quest')).toBe(false)
  })
})
