import { describe, expect, it } from 'vitest'
import { defaultSettings } from '../defaults'
import { BIG, DAILIES, EXTRA_AREAS, HABITS, MEASURES, QUITS, quitName } from '../library'
import { ICONS } from '../ui/icons'
import { blankGoal } from './create'
import { isQuit } from './ideas'
import { buildGoals, hasGoal, noAnswers, pickQuit, type Answers } from './quiz'
import { looksBackwards } from './stats'

const today = '2027-01-06'
let n = 0
const build = (a: Partial<Answers>, goals = [] as ReturnType<typeof blankGoal>[], s = defaultSettings) => buildGoals({ ...noAnswers, ...a }, s, today, goals, () => `n${n++}`)
const everything: Answers = {
  quits: QUITS.map(pickQuit), habits: HABITS.map((h) => ({ ...h, days: 0 })), dailies: DAILIES, measures: MEASURES, big: BIG.map((b) => ({ ...b, step: 'First' })),
}

describe('the quiz lists', () => {
  const areas = [...defaultSettings.areas, ...EXTRA_AREAS]
  it('have real areas, icons and no repeated names', () => {
    for (const x of [...QUITS, ...HABITS, ...DAILIES, ...MEASURES, ...BIG]) expect(areas.map((a) => a.id)).toContain(x.area)
    for (const a of areas) expect(Object.keys(ICONS)).toContain(a.icon)
    const names = [...QUITS.flatMap((q) => [quitName(q, true), quitName(q, false)]), ...[...HABITS, ...DAILIES, ...MEASURES, ...BIG].map((x) => x.name)].map((x) => x.toLowerCase())
    expect(names.filter((x, i) => names.indexOf(x) !== i)).toEqual([])
  })
  it('offer something in every area', () => {
    for (const a of areas) for (const list of [HABITS, DAILIES, MEASURES, BIG]) expect(list.some((x) => x.area === a.id), a.id).toBe(true)
  })
  it('never count a quit the wrong way, stopping or cutting down', () => {
    for (const q of QUITS) for (const stop of [true, false]) {
      const [g] = build({ quits: [{ ...pickQuit(q), stop }] })
      expect(isQuit(g.name), g.name).toBe(true)
      expect(g).toMatchObject({ want: 'atMost', per: stop ? 'day' : 'week' })
    }
  })
  it('never ask whether something picked as a habit is backwards', () => {
    expect(build(everything).filter(looksBackwards).map((g) => g.name)).toEqual([])
  })
})
describe('building from answers', () => {
  it('starts limits and weekly targets gently', () => {
    const [cut, gym] = build({ quits: [{ ...pickQuit(QUITS.find((q) => q.label === 'Drinking')!), stop: false }], habits: [{ ...HABITS[0], days: 1 }] })
    expect(cut).toMatchObject({ name: 'Less drinking', kind: 'count', unit: 'drinks', by: 'total', targets: [{ from: '2027-01-04', value: 9 }] })
    expect(gym).toMatchObject({ per: 'week', by: 'times', aim: 4, logKind: 'workout', targets: [{ from: '2027-01-04', value: 2 }] })
  })
  it('keeps days, mornings, units and steps', () => {
    const find = (name: string) => build(everything, [], { ...defaultSettings, weightUnit: 'kg' }).find((g) => g.name === name)
    expect(find('On time to work')!.days).toEqual([0, 1, 2, 3, 4])
    expect(find('Asleep by 11 PM')!.lastNight).toBe(true)
    expect(find('Weight')).toMatchObject({ unit: 'kg', trend: true, smooth: true })
    expect(find('Mood')).toMatchObject({ kind: 'rating', max: 5 })
    expect(find('Run a 5K')!.steps).toMatchObject([{ title: 'First' }])
  })
  it('adds after existing trackers, and knows what is already there', () => {
    const old = [{ ...blankGoal('a', 'health', today, []), name: 'Gym', order: 7 }]
    expect(build({ dailies: DAILIES.slice(0, 2) }, old).map((g) => g.order)).toEqual([8, 9])
    expect(hasGoal(old, 'gym')).toBe(true)
    expect(hasGoal([{ ...old[0], status: 'archived' }], 'gym')).toBe(false)
  })
})
