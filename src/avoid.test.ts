import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Goal } from './types'
import { addSession, allGood, makeAvoid, removeEntry, saveDay, saveGoal } from './actions'
import { readBackup, restoreBackup } from './backup'
import { db, readState, tables, todayFor } from './db'
import { defaultSettings } from './defaults'
import { blankGoal, fromIdea } from './logic/create'
import { addDays, weekOf } from './logic/days'
import { guess, isQuit, winName } from './logic/ideas'
import { looksBackwards, stats } from './logic/stats'

const today = todayFor(defaultSettings)
const ago = (n: number) => addDays(today, -n)
const make = (name: string, extra: Partial<Goal> = {}): Goal => ({ ...fromIdea({ ...blankGoal('q', 'health', ago(20), []), name }, guess(name), defaultSettings), ...extra })
const see = async () => { const s = await readState(); return stats(s.goals[0], s.entries, s.events, s.settings, today) }
const xp = async () => (await db.events.toArray()).filter((e) => e.kind === 'win').length

beforeEach(async () => { await Promise.all([...tables, db.safety].map((t) => t.clear())) })

describe('a streak never grows from the thing being avoided', () => {
  it.each(['No drugs', 'Drugs', 'drug-free', 'Stop doing drugs', 'Smoking', 'Smoke cigars', 'Quitting vaping', 'Stay sober', 'Don’t drink alcohol', 'Cut down on sugar', 'Junk food', 'Gambling 10 minutes'])('%s is set up as avoiding', async (name) => {
    expect(make(name)).toMatchObject({ want: 'atMost', targets: [{ value: 0 }] })
    await db.goals.put(make(name))
    await saveDay(make(name), ago(1), { value: 0 })
    expect((await see()).streak).toBe(1)
    await saveDay(make(name), today, { value: 1 })
    expect(await see()).toMatchObject({ streak: 0, wins: 1 })
  })
  it.each(['Gym', 'Take my vitamins', 'Drink 8 glasses of water', 'Drinking more water', 'Learn about wine', 'Journal', 'On time to work', 'Asleep by 11 PM'])('%s is still something to do', (name) => {
    expect(isQuit(name)).toBe(false)
  })
  it('counts a clean day from "All good today"', async () => {
    const g = make('Drugs')
    await db.goals.put(g)
    await allGood([g], today)
    expect((await db.entries.toArray())[0]).toMatchObject({ value: 0, result: 'win' })
    expect((await db.events.get('win:q:' + today))!.title).toBe('Drugs: none')
    expect(winName(make('No drugs'))).toBe('No drugs')
  })
  it('holds the streak when some is used inside a weekly limit, and resets it above', async () => {
    const g = make('Cut down', { kind: 'count', per: 'week', by: 'total', targets: [{ from: '2000-01-03', value: 3 }] })
    await db.goals.put(g)
    const w = addDays(weekOf(today), -7)
    await saveDay(g, w, { value: 0 })
    await saveDay(g, addDays(w, 1), { value: 2 })
    expect(await see()).toMatchObject({ streak: 1, wins: 1 })
    expect(await xp()).toBe(1)
    await saveDay(g, addDays(w, 2), { value: 2 })
    expect((await see()).streak).toBe(0)
  })
  it('keeps a limit day that was already won when another day is fixed', async () => {
    const g = make('Cut down', { kind: 'count', per: 'week', by: 'total', targets: [{ from: '2000-01-03', value: 9 }] })
    await db.goals.put(g)
    const w = addDays(weekOf(today), -7), day = addDays(w, 2)
    await db.entries.put({ id: `q:${day}`, goalId: 'q', day, at: 1, value: 2, result: 'win' })
    await saveDay(g, w, { value: 1 })
    expect((await db.entries.get(`q:${day}`))!.result).toBe('win')
  })
})

describe('trackers already saved the wrong way round', () => {
  const wrong = (extra: Partial<Goal> = {}): Goal => ({ ...blankGoal('q', 'health', ago(20), []), name: 'Drugs', ...extra })
  it('are noticed, unless they said it is right', () => {
    expect(looksBackwards(wrong())).toBe(true)
    expect(looksBackwards(wrong({ doing: true }))).toBe(false)
    expect(looksBackwards(wrong({ name: 'Gym' }))).toBe(false)
    expect(looksBackwards(make('Drugs'))).toBe(false)
  })
  it('turn ticks into clean days, keeping streak and XP', async () => {
    const g = wrong()
    await saveGoal(g)
    for (const n of [5, 4, 3, 2]) await saveDay(g, ago(n), { value: 1 })
    await saveDay(g, ago(1), { value: 0 })
    await saveDay(g, today, { value: 1 })
    const before = await see(), earned = (await db.events.toArray()).reduce((n, e) => n + e.xp, 0)
    await makeAvoid(g, false)
    expect(await see()).toMatchObject({ streak: before.streak, best: before.best, wins: before.wins })
    expect((await db.events.toArray()).reduce((n, e) => n + e.xp, 0)).toBe(earned)
    expect((await db.entries.get(`q:${ago(1)}`))).toMatchObject({ value: 1, result: 'slip' })
  })
  it('turn ticks into slips when they meant doing it, and can be undone', async () => {
    const g = wrong()
    await saveGoal(g)
    for (const n of [4, 3, 2]) await saveDay(g, ago(n), { value: 1 })
    await saveDay(g, ago(1), { value: 0 })
    const before = await readState()
    const { undo } = await makeAvoid(g, true)
    expect(await see()).toMatchObject({ streak: 1, best: 1, wins: 1 })
    expect(await db.events.get('badge:streak-3:q')).toBeUndefined()
    await undo()
    expect(await readState()).toEqual(before)
  })
  it('merge several logs a day from a times-a-week tracker', async () => {
    const g = wrong({ per: 'week', by: 'times', targets: [{ from: '2000-01-03', value: 2 }] })
    await saveGoal(g)
    await addSession(g, ago(1)); await addSession(g, ago(1))
    await makeAvoid(g, true)
    expect(await db.entries.toArray()).toMatchObject([{ id: `q:${ago(1)}`, value: 2, result: 'slip' }])
    expect((await db.events.toArray()).filter((e) => e.kind === 'win' || e.kind === 'week')).toEqual([])
    const s = await readState()
    await removeEntry(s.goals[0], s.entries[0])
    expect(await db.entries.count()).toBe(0)
  })
  it('are noticed in restored backups, old and new', async () => {
    const old = { app: 'gamify-life', version: 1, goals: [{ id: 'q', type: 'daily', name: 'Drugs', area: 'health', status: 'active', order: 1, startedOn: ago(5), pauses: [] }], entries: [], logs: [], settings: { setUp: true, pace: {}, dayEndHour: 3 } }
    await restoreBackup(readBackup(JSON.stringify(old), today).state)
    expect(looksBackwards((await readState()).goals[0])).toBe(true)
    const now = { app: 'gamify-life', version: 2, ...(await readState()) }
    expect(looksBackwards(readBackup(JSON.stringify(now), today).state.goals[0])).toBe(true)
  })
})
