import { describe, expect, it } from 'vitest'
import type { Day, Entry, GameEvent, Goal, Settings } from '../types'
import { defaultSettings } from '../defaults'
import { addDays, canEdit, dayOf, daysBetween, weekOf } from './days'
import { guess, WEEKDAYS } from './ideas'
import { startingLimit, startingTarget, stepOffer } from './pace'
import { judge, numberAt, setNumber, sevenDayAverage, stats } from './stats'
import { changeCurve, levelFor, questProgress, balance } from './game'

const MON = '2027-01-04'
const goal = (g: Partial<Goal>): Goal => ({
  id: 'g', name: 'x', area: 'health', status: 'active', startedOn: MON, order: 0, pauses: [],
  kind: 'yesno', per: 'day', want: 'atLeast', targets: [], difficulty: 'medium', ...g,
})
const RESET = { onSlip: 'reset', dropBy: 3 } as const
let n = 0
/** Logs days in order, judging each as the app does. */
const log = (g: Goal, days: [Day, number][], slip: Entry['slip'] = RESET): Entry[] => {
  const out: Entry[] = []
  for (const [day, value] of [...days].sort((a, b) => a[0].localeCompare(b[0]))) {
    const before = out.filter((e) => weekOf(e.day) === weekOf(day)).reduce((s, e) => s + e.value, 0)
    const result = judge(g, day, value, before)
    out.push({ id: String(n++), goalId: g.id, day, at: n, value, result, slip: result === 'slip' ? slip : undefined })
  }
  return out
}
const run = (from: Day, count: number, value = 1): [Day, number][] => Array.from({ length: count }, (_, i) => [addDays(from, i), value])
const week = (w: Day, adds = 7): GameEvent => ({ id: w, kind: 'week', day: w, at: 0, title: '', xp: 50, adds, goalId: 'g', area: 'health' })
const see = (g: Goal, entries: Entry[], today: Day, events: GameEvent[] = [], rules: Pick<Settings, 'gapRules'> = defaultSettings) => stats(g, entries, events, rules, today)
const strict = { gapRules: [{ from: '2000-01-01', onGap: 'reset' as const }] }

describe('which day a moment belongs to', () => {
  it('counts 2:59 AM as the day before and 3:00 AM as the new day', () => {
    expect(dayOf(new Date('2027-01-05T07:59:00Z'), 3, 'America/New_York')).toBe('2027-01-04')
    expect(dayOf(new Date('2027-01-05T08:00:00Z'), 3, 'America/New_York')).toBe('2027-01-05')
  })
  it('handles midnight as the day end', () => {
    expect(dayOf(new Date('2027-01-05T05:00:00Z'), 0, 'America/New_York')).toBe('2027-01-05')
    expect(dayOf(new Date('2027-01-05T04:59:00Z'), 0, 'America/New_York')).toBe('2027-01-04')
  })
  it('uses the local day in each time zone', () => {
    const at = new Date('2027-01-05T12:00:00Z')
    expect(dayOf(at, 3, 'Asia/Tokyo')).toBe('2027-01-05')
    expect(dayOf(at, 3, 'Pacific/Honolulu')).toBe('2027-01-04')
  })
  it('is right on both sides of daylight saving changes', () => {
    expect(dayOf(new Date('2027-03-14T06:59:00Z'), 3, 'America/New_York')).toBe('2027-03-13')
    expect(dayOf(new Date('2027-03-14T07:00:00Z'), 3, 'America/New_York')).toBe('2027-03-14')
    expect(dayOf(new Date('2027-11-07T07:30:00Z'), 3, 'America/New_York')).toBe('2027-11-06')
    expect(dayOf(new Date('2027-11-07T08:00:00Z'), 3, 'America/New_York')).toBe('2027-11-07')
    expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2)
  })
  it('starts weeks on Monday, across new year', () => {
    expect([weekOf('2027-01-03'), weekOf('2027-01-04'), weekOf('2027-01-10')]).toEqual(['2026-12-28', MON, MON])
  })
  it('allows changes for today and two days back, never before the start', () => {
    const today = '2027-01-10'
    expect([today, '2027-01-08', '2027-01-07', '2027-01-11'].map((d) => canEdit(d, today, MON))).toEqual([true, true, false, false])
    expect(canEdit('2027-01-03', MON, MON)).toBe(false)
  })
})

describe('daily streaks', () => {
  const g = goal({})
  it('pause on days not logged, however many', () => {
    expect(see(g, log(g, [...run(MON, 5), ...run('2027-01-20', 2)]), '2027-01-21').streak).toBe(7)
  })
  it('reset on a miss, keeping best and totals', () => {
    const s = see(g, log(g, [...run(MON, 10), ['2027-01-14', 0], ...run('2027-01-15', 2)]), '2027-01-16')
    expect(s).toMatchObject({ streak: 2, best: 10, wins: 12, window: { wins: 12, of: 13 } })
  })
  it('a backfilled miss only resets what came before it', () => {
    const s = see(g, log(g, [...run(MON, 3), ['2027-01-08', 1], ['2027-01-07', 0]]), '2027-01-08')
    expect([s.streak, s.best]).toEqual([1, 3])
  })
  it('count wins out of the last 45 days', () => {
    const s = see(g, log(g, [...run(MON, 20), ['2027-01-24', 0], ...run('2027-01-25', 40)]), addDays('2027-01-25', 39))
    expect(s.window).toEqual({ wins: 44, of: 45 })
  })
  it('leave an unlogged today, paused days and days off out of that count', () => {
    const p = goal({ pauses: [{ from: '2027-01-06', to: '2027-01-08' }] })
    expect(see(p, log(p, run(MON, 2)), '2027-01-09').window).toEqual({ wins: 2, of: 3 })
    const work = goal({ days: WEEKDAYS })
    expect(see(work, log(work, [...run(MON, 5), ['2027-01-11', 1]]), '2027-01-11')).toMatchObject({ streak: 6, window: { wins: 6, of: 6 } })
  })
})

describe('rules you can change', () => {
  const g = goal({})
  it('a slip can cost a few days, or nothing', () => {
    const drop = log(g, [...run(MON, 5), ['2027-01-09', 0]], { onSlip: 'drop', dropBy: 3 })
    expect(see(g, drop, '2027-01-09')).toMatchObject({ streak: 2, best: 5 })
    const keep = log(g, [...run(MON, 5), ['2027-01-09', 0]], { onSlip: 'keep', dropBy: 3 })
    expect(see(g, keep, '2027-01-09').streak).toBe(5)
  })
  it('an unlogged day can end a streak, but only once it can no longer be backfilled', () => {
    const e = log(g, run(MON, 3))
    expect(see(g, e, '2027-01-09', [], strict).streak).toBe(3)
    expect(see(g, e, '2027-01-10', [], strict).streak).toBe(0)
    expect(see(g, e, '2027-01-10', [], strict).best).toBe(3)
  })
  it('a stricter rule does not reach back before it was set', () => {
    const later = { gapRules: [...defaultSettings.gapRules, { from: '2027-01-15', onGap: 'reset' as const }] }
    const e = log(g, [...run(MON, 3), ...run('2027-01-12', 9)])
    expect(see(g, e, '2027-01-20', [], later).streak).toBe(12)
  })
  it('a tracker can have its own rule, and days off never break a streak', () => {
    const own = goal({ gapRules: [{ from: MON, onGap: 'pause' }] })
    expect(see(own, log(own, run(MON, 3)), '2027-01-20', [], strict).streak).toBe(3)
    const work = goal({ days: WEEKDAYS })
    expect(see(work, log(work, [...run(MON, 5), ...run('2027-01-11', 5)]), '2027-01-16', [], strict).streak).toBe(10)
  })
  it('a new target leaves earlier days as they were', () => {
    const water = goal({ kind: 'count', targets: [{ from: MON, value: 6 }] })
    const e = log(water, [[MON, 6]])
    const harder = { ...water, targets: setNumber(water.targets, '2027-01-05', 8) }
    expect(judge(harder, '2027-01-05', 6)).toBe('open')
    expect(see(harder, e, '2027-01-05')).toMatchObject({ streak: 1, target: 8 })
    expect([numberAt(harder.targets, MON, 0), numberAt(harder.targets, '2027-02-01', 0)]).toEqual([6, 8])
  })
})

describe('every kind of tracker', () => {
  it('counts, amounts, timers, ratings and checklists win at the target and stay open below it', () => {
    for (const kind of ['count', 'amount', 'timer', 'rating', 'checklist'] as const) {
      const g = goal({ kind, targets: [{ from: MON, value: 4 }] })
      expect([judge(g, MON, 3), judge(g, MON, 4), judge(g, MON, 9)]).toEqual(['open', 'win', 'win'])
    }
  })
  it('an open day neither adds to nor ends a streak', () => {
    const g = goal({ kind: 'count', targets: [{ from: MON, value: 4 }] })
    expect(see(g, log(g, [[MON, 4], ['2027-01-05', 2], ['2027-01-06', 4]]), '2027-01-06')).toMatchObject({ streak: 2, window: { wins: 2, of: 3 } })
  })
  it('a daily limit slips when passed', () => {
    const g = goal({ kind: 'timer', want: 'atMost', targets: [{ from: MON, value: 60 }] })
    expect([judge(g, MON, 0), judge(g, MON, 60), judge(g, MON, 61)]).toEqual(['win', 'win', 'slip'])
  })
  it('a journal wins by being written', () => expect(judge(goal({ kind: 'journal', want: 'any' }), MON, 1)).toBe('win'))
})

describe('weekly limits', () => {
  const g = goal({ kind: 'count', per: 'week', want: 'atMost', by: 'total', targets: [{ from: MON, value: 5 }] })
  it('hold the streak within the limit, win on days with none, and slip once over it', () => {
    const e = log(g, [['2027-01-04', 3], ['2027-01-05', 2], ['2027-01-06', 0], ['2027-01-07', 1], ['2027-01-08', 0]])
    expect(e.map((x) => x.result)).toEqual(['open', 'open', 'win', 'slip', 'win'])
    expect(see(g, e, '2027-01-08')).toMatchObject({ streak: 1, best: 1, now: 6, cleanDays: 2 })
  })
  it('start fresh each Monday', () => {
    expect(see(g, log(g, [['2027-01-10', 5], ['2027-01-11', 5]]), '2027-01-11')).toMatchObject({ streak: 0, best: 0, now: 5 })
  })
})

describe('weekly targets', () => {
  const gym = goal({ per: 'week', by: 'times', targets: [{ from: MON, value: 4 }], aim: 4 })
  it('add their days when the week is complete, and count extras', () => {
    expect(see(gym, log(gym, run(MON, 3)), '2027-01-06')).toMatchObject({ streak: 0, hit: false, now: 3 })
    expect(see(gym, log(gym, run(MON, 6)), '2027-01-09', [week(MON)])).toMatchObject({ streak: 7, extra: 2, hit: true })
  })
  it('a short week pauses the streak', () => {
    const s = see(gym, [], '2027-01-24', [week(MON), week('2027-01-18')])
    expect(s).toMatchObject({ streak: 14, wins: 2, window: { wins: 2, of: 3 } })
  })
  it('with the strict rule a short week ends it, once backfilling is over', () => {
    const ev = [week(MON), week('2027-01-11')]
    expect(see(gym, [], '2027-01-26', ev, strict).streak).toBe(14)
    expect(see(gym, [], '2027-01-27', ev, strict)).toMatchObject({ streak: 0, best: 14 })
  })
  it('weeks keep the days they were worth when completed', () => {
    expect(see(gym, [], '2027-01-17', [week(MON, 7), week('2027-01-11', 5)]).streak).toBe(12)
  })
  it('totals add up the numbers', () => {
    const pages = goal({ kind: 'amount', per: 'week', by: 'total', targets: [{ from: MON, value: 100 }] })
    expect(see(pages, log(pages, [[MON, 30], ['2027-01-05', 45]]), '2027-01-05')).toMatchObject({ now: 75, hit: false })
  })
})

describe('levels, quests and balance', () => {
  const s = defaultSettings
  it('each level costs a bit more', () => {
    expect(levelFor(99, s.curve, 'total')).toEqual({ level: 1, into: 99, needed: 100 })
    expect(levelFor(100, s.curve, 'total').level).toBe(2)
    expect(levelFor(250, s.curve, 'total').level).toBe(3)
  })
  it('changing the curve never lowers or raises the level you are on', () => {
    const ev = [{ ...week(MON), xp: 1000 }]
    const before = levelFor(1000, s.curve, 'total')
    for (const [base, grow] of [[1000, 500], [5, 0], [100, 50]]) {
      const after = levelFor(1000, changeCurve(s, ev, base, grow), 'total')
      expect(after.level).toBe(before.level)
    }
    expect(levelFor(5000, changeCurve(s, ev, 1000, 0), 'total').level).toBe(before.level + 4)
  })
  it('spending XP lowers the balance and nothing else', () => {
    const ev: GameEvent[] = [{ ...week(MON), xp: 500 }, { ...week(MON), id: 'r', kind: 'reward', xp: 0, spent: 300 }]
    expect([balance(ev), ev.reduce((a, e) => a + e.xp, 0)]).toEqual([200, 500])
  })
  it('a quest only counts wins inside its weeks', () => {
    const win = (day: Day): GameEvent => ({ ...week(day), id: day, kind: 'win' })
    const q = { id: 'q', name: '', when: { kind: 'wins' as const, count: 3, goalId: 'g' }, weeks: 1, startedOn: MON, xp: 0 }
    const events = ['2027-01-03', MON, '2027-01-10', '2027-01-11'].map(win)
    expect(questProgress(q, { goals: [], entries: [], logs: [], events, settings: s }, '2027-01-11')).toBe(2)
  })
})

describe('pace', () => {
  const easy = { gradual: true, intense: false }, intense = { gradual: true, intense: true }, full = { gradual: false, intense: false }
  it('picks starting points between now and the aim', () => {
    expect([startingTarget(0, 4, easy), startingTarget(0, 4, intense), startingTarget(0, 4, full), startingTarget(6, 4, intense)]).toEqual([2, 3, 4, 4])
    expect([startingLimit(70, easy), startingLimit(70, intense), startingLimit(1, easy)]).toEqual([63, 52, 0])
  })
  const gym = goal({ per: 'week', by: 'times', targets: [{ from: MON, value: 2 }], aim: 4 })
  const two = log(gym, [...run(MON, 2), ...run('2027-01-11', 3)]), t = '2027-01-19'
  it('offers a step up after two good weeks, or one at the intense pace', () => {
    expect(stepOffer(gym, two, t, easy)).toEqual({ from: 2, to: 3, startsOn: '2027-01-25' })
    expect(stepOffer(gym, log(gym, run(MON, 2)), '2027-01-12', easy)).toBeNull()
    expect(stepOffer(gym, log(gym, run(MON, 2)), '2027-01-12', intense)?.to).toBe(3)
  })
  it('stays quiet when snoozed, scheduled, at the aim, or on a full pace', () => {
    expect(stepOffer({ ...gym, snoozedUntil: '2027-02-01' }, two, t, easy)).toBeNull()
    expect(stepOffer({ ...gym, targets: [...gym.targets, { from: '2027-01-25', value: 3 }] }, two, t, easy)).toBeNull()
    expect(stepOffer({ ...gym, aim: 2 }, two, t, easy)).toBeNull()
    expect(stepOffer(gym, two, t, full)).toBeNull()
  })
  it('shrinks a limit, only with enough logged days', () => {
    const cut = goal({ kind: 'count', per: 'week', want: 'atMost', by: 'total', targets: [{ from: MON, value: 10 }] })
    expect(stepOffer(cut, log(cut, run(MON, 14)), '2027-01-18', easy)?.to).toBe(8)
    expect(stepOffer(cut, log(cut, run(MON, 4)), '2027-01-18', easy)).toBeNull()
  })
})

it('seven day average uses readings up to the latest', () => {
  const at = (day: Day, value: number) => ({ day, value })
  expect(sevenDayAverage([])).toBeUndefined()
  expect(sevenDayAverage([at('2027-01-04', 300), at('2027-01-11', 200), at('2027-01-12', 202)])).toBe(201)
})

describe('guessing how to track something', () => {
  it.each([
    ['sleep by 11pm', { form: 'daily', area: 'health', lastNight: true }],
    ['taking my vitamins', { form: 'daily', area: 'health' }],
    ['showing up to work on time', { form: 'daily', area: 'career', days: WEEKDAYS }],
    ['learning a new skill', { form: 'weekly', area: 'mind' }],
    ['work out', { form: 'weekly', area: 'health', logKind: 'workout' }],
    ['No alcohol', { form: 'avoid' }],
    ['date night', { form: 'weekly', area: 'relationship' }],
    ['Net worth', { form: 'measure', unit: '$' }],
    ['Save for a house', { form: 'steps', area: 'wealth' }],
    ['drink 8 glasses of water', { form: 'count', target: 8 }],
    ['meditate 10 minutes', { form: 'timer', target: 10, area: 'mind' }],
  ])('%s', (text, want) => expect(guess(text)).toMatchObject(want))
})
