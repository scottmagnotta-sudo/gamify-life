import { useMemo, useState } from 'react'
import type { Day, Exercise, Log } from '../types'
import { db, newId } from '../db'
import { relativeDay } from '../logic/days'
import { lastTime } from '../logic/records'
import { Field, LOG_NAMES, Sheet, parseNum, tone, useData } from './shared'

interface Draft { name: string; sets: { reps: string; weight: string }[] }
const blankSet = { reps: '', weight: '' }
const TITLES = { workout: ['What did you train?', 'Push day'], meal: ['What did you eat?', 'Chicken, rice and salad'], session: ['What did you work on?', 'Chapter 4 of my course'] }
const DEFAULT_TITLES = { workout: 'Workout', meal: 'Meal', session: 'Session' }

export function LogSheet({ goalId, day, entryId, logId, onClose }: { goalId: string; day: Day; entryId?: string; logId?: string; onClose: () => void }) {
  const { goals, logs, settings, today, toast, area } = useData()
  const goal = goals.find((g) => g.id === goalId)!
  const old = logs.find((l) => (logId ? l.id === logId : entryId && l.entryId === entryId))
  const kind = old?.kind ?? goal.logKind ?? 'session'
  const [title, setTitle] = useState(old?.title ?? '')
  const [minutes, setMinutes] = useState(old?.minutes?.toString() ?? '')
  const [note, setNote] = useState(old?.note ?? '')
  const [drafts, setDrafts] = useState<Draft[]>(old?.exercises?.map((x) => ({
    name: x.name, sets: x.sets.map((s) => ({ reps: s.reps?.toString() ?? '', weight: s.weight?.toString() ?? '' })),
  })) ?? [])
  const names = useMemo(() => [...new Set(logs.flatMap((l) => l.exercises?.map((x) => x.name) ?? []))].sort(), [logs])
  const change = (i: number, d: Draft) => setDrafts(drafts.map((x, j) => (j === i ? d : x)))
  const [label, example] = TITLES[kind]

  async function save() {
    const exercises: Exercise[] = drafts.filter((d) => d.name.trim()).map((d) => ({
      name: d.name.trim(),
      sets: d.sets.map((s) => ({ reps: parseNum(s.reps), weight: parseNum(s.weight) })).filter((s) => s.reps !== undefined || s.weight !== undefined),
    }))
    const log: Log = {
      id: old?.id ?? newId(), goalId, entryId: old?.entryId ?? entryId, day, at: old?.at ?? Date.now(), kind,
      title: title.trim() || DEFAULT_TITLES[kind], minutes: parseNum(minutes),
      exercises: exercises.length ? exercises : undefined, note: note.trim() || undefined,
    }
    await db.logs.put(log)
    onClose()
    toast(`Saved to your logbook`)
  }

  return (
    <Sheet title={old ? `Edit ${LOG_NAMES[kind].one}` : LOG_NAMES[kind].add} onClose={onClose} style={tone(area(goal.area))}>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); save() }}>
        <p className="-mt-3 text-haze">{goal.name}, {relativeDay(day, today).toLowerCase()}</p>
        <Field label={label}><input className="field" value={title} placeholder={example} onChange={(e) => setTitle(e.target.value)} /></Field>
        {kind !== 'meal' && <Field label="Minutes"><input className="field" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></Field>}
        {kind === 'workout' && (
          <div className="grid gap-3">
            <datalist id="exercise-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
            {drafts.map((d, i) => {
              const last = lastTime(logs.filter((l) => l.id !== old?.id), d.name)
              return (
                <fieldset key={i} className="rounded-2xl bg-floor p-3">
                  <legend className="sr-only">Exercise {i + 1}</legend>
                  <div className="flex gap-2">
                    <input className="field" list="exercise-names" aria-label="Exercise name" placeholder="Bench press" value={d.name} onChange={(e) => change(i, { ...d, name: e.target.value })} />
                    <button type="button" className="key-quiet" aria-label={`Remove exercise ${d.name}`} onClick={() => setDrafts(drafts.filter((_, j) => j !== i))}>Remove</button>
                  </div>
                  {last && <p className="mt-2 text-sm text-haze">Last time: {last.map((s) => `${s.reps ?? '?'}${s.weight ? ` × ${s.weight} ${settings.weightUnit}` : ''}`).join(', ')}</p>}
                  {d.sets.map((s, k) => (
                    <div key={k} className="mt-2 grid grid-cols-[3rem_1fr_1fr] items-center gap-2">
                      <span className="text-sm text-haze">Set {k + 1}</span>
                      {(['reps', 'weight'] as const).map((f) => (
                        <input key={f} className="field" inputMode="decimal" aria-label={`Set ${k + 1} ${f}`} placeholder={f === 'reps' ? 'Reps' : settings.weightUnit}
                          value={s[f]} onChange={(e) => change(i, { ...d, sets: d.sets.map((x, m) => (m === k ? { ...x, [f]: e.target.value } : x)) })} />
                      ))}
                    </div>
                  ))}
                  <button type="button" className="key-quiet mt-2 w-full" onClick={() => change(i, { ...d, sets: [...d.sets, { ...(d.sets.at(-1) ?? blankSet) }] })}>Add a set</button>
                </fieldset>
              )
            })}
            <button type="button" className="key-quiet" onClick={() => setDrafts([...drafts, { name: '', sets: [{ ...blankSet }] }])}>Add an exercise</button>
          </div>
        )}
        <Field label="Notes"><textarea className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <button className="key w-full">Save details</button>
      </form>
      {old
        ? <button className="key-quiet mt-3 w-full" onClick={async () => { await db.logs.delete(old.id); onClose(); toast('Details removed', [{ label: 'Undo', do: () => db.logs.put(old) }]) }}>Remove these details</button>
        : null}
    </Sheet>
  )
}
