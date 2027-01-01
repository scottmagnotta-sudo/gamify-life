import type { Day, ExerciseSet, Log } from '../types'

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const newestFirst = (a: Log, b: Log) => b.day.localeCompare(a.day) || b.at - a.at

/** The sets from the most recent workout that included this exercise. */
export function lastTime(logs: Log[], name: string): ExerciseSet[] | undefined {
  if (!name.trim()) return undefined
  for (const l of [...logs].sort(newestFirst)) {
    const x = l.exercises?.find((e) => same(e.name, name))
    if (x?.sets.length) return x.sets
  }
}

export interface LiftRecord { name: string; reps?: number; weight: number; day: Day }
/** Heaviest set for each exercise; more reps breaks a tie, and the first time it was done wins. */
export function personalBests(logs: Log[]): LiftRecord[] {
  const best = new Map<string, LiftRecord>()
  for (const l of [...logs].sort(newestFirst).reverse()) {
    for (const x of l.exercises ?? []) for (const s of x.sets) {
      if (!s.weight) continue
      const key = x.name.trim().toLowerCase(), b = best.get(key)
      if (!b || s.weight > b.weight || (s.weight === b.weight && (s.reps ?? 0) > (b.reps ?? 0)))
        best.set(key, { name: b?.name ?? x.name, reps: s.reps, weight: s.weight, day: l.day })
    }
  }
  return [...best.values()].sort((a, b) => b.day.localeCompare(a.day) || a.name.localeCompare(b.name))
}
