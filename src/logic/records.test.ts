import { expect, it } from 'vitest'
import type { Log } from '../types'
import { lastTime, personalBests } from './records'

const w = (day: string, name: string, sets: [number, number][]): Log => ({
  id: day + name, goalId: 'g', day, at: 0, kind: 'workout', title: '', exercises: [{ name, sets: sets.map(([reps, weight]) => ({ reps, weight })) }],
})
const logs = [w('2027-01-06', 'bench press ', [[5, 145]]), w('2027-01-04', 'Bench press', [[8, 135], [3, 145]]), w('2027-01-08', 'Bench press', [[10, 115]])]

it('finds the last sets for an exercise, ignoring case and spaces', () => {
  expect(lastTime(logs, 'BENCH PRESS')).toEqual([{ reps: 10, weight: 115 }])
  expect(lastTime(logs, '')).toBeUndefined()
})
it('keeps the heaviest set, with reps breaking ties', () => {
  expect(personalBests(logs)).toEqual([{ name: 'Bench press', reps: 5, weight: 145, day: '2027-01-06' }])
})
