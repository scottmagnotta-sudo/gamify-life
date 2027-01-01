import { useState } from 'react'
import type { Day, Entry, Goal } from '../types'
import { addSession, isYesNo, removeEntry, saveDay, type DayInput } from '../actions'
import { addDays, canEdit, formatDay, relativeDay } from '../logic/days'
import { winName } from '../logic/ideas'
import { db } from '../db'
import { isScheduled, isSessions, isWeekly } from '../logic/stats'
import { voice } from '../voice'
import { Field, LOG_NAMES, Picks, Sheet, Stepper, num, parseNum, plural, tone, useData, withUnit } from './shared'

/** Everything about one tracker: fix a day, see the numbers, record details, or edit it. */
export function TrackerSheet({ goalId, day: startDay, onClose }: { goalId: string; day?: Day; onClose: () => void }) {
  const { goals, today, area, statsOf, entriesOf, open, events } = useData()
  const [day, setDay] = useState(startDay ?? today)
  const goal = goals.find((g) => g.id === goalId)
  if (!goal) return null
  const s = statsOf(goal), entries = entriesOf(goal)
  const saved = goal.weeklySpend ? Math.floor((goal.weeklySpend / 7) * s.cleanDays) : 0
  const xp = events.reduce((n, e) => n + (e.goalId === goal.id ? e.xp : 0), 0)
  const facts = [
    goal.kind !== 'steps' && !goal.trend && (goal.want === 'atMost' && (goal.per === 'week' || !s.target) ? `${plural(s.streak, 'day')} without it, best ${s.best}` : `${plural(s.streak, 'day')} streak, best ${s.best}`),
    s.window.of > 1 && !goal.trend && (isWeekly(goal) ? `Hit ${s.window.wins} of the last ${plural(s.window.of, 'week')}` : `Won ${s.window.wins} of the last ${plural(s.window.of, 'day')}`),
    !goal.trend && s.wins > 0 && (isWeekly(goal) ? `${plural(s.sessions, 'log')} in total` : `${plural(s.wins, 'win')} in total`),
    xp > 0 && `${xp.toLocaleString()} XP earned`,
    saved > 0 && `About $${saved.toLocaleString()} saved`,
  ].filter(Boolean)

  return (
    <Sheet title={goal.name} onClose={onClose} style={tone(area(goal.area))}>
      {goal.kind !== 'steps' && <>
        <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Day">
          {Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => {
            const editable = canEdit(d, today, goal.startedOn), r = s.states.get(d)
            return (
              <button key={d} disabled={!editable} aria-pressed={d === day} onClick={() => setDay(d)} aria-label={`${formatDay(d, { weekday: 'long' })}, ${r ? voice.status(r).toLowerCase() : 'not logged'}`}
                className={`flex min-h-13 flex-col items-center justify-center gap-1.5 rounded-xl px-1 text-sm font-semibold ${d === day ? 'bg-edge' : ''} ${editable ? '' : 'text-haze opacity-60'}`}>
                <span>{formatDay(d, { weekday: 'narrow' })}</span>
                <span aria-hidden className="bar" data-s={r ?? (!isScheduled(goal, d) && !isWeekly(goal) ? 'off' : editable ? 'edit' : 'none')} />
              </button>
            )
          })}
        </div>
        <h3 className="mt-5 mb-3 text-lg">{goal.lastNight ? `The night before ${relativeDay(day, today).toLowerCase()}` : relativeDay(day, today)}</h3>
        <DayForm key={day + (entries.find((e) => e.day === day)?.at ?? '')} goal={goal} day={day} here={entries.filter((e) => e.day === day)} onClose={onClose} />
      </>}
      {goal.logKind && goal.kind !== 'steps' && !isSessions(goal) && <button className="key-quiet mt-3 w-full" onClick={() => open({ type: 'log', goalId, day })}>{LOG_NAMES[goal.logKind].add}</button>}
      {facts.length > 0 && <ul className="mt-6 grid gap-1 border-t border-edge pt-4">{facts.map((f) => <li key={String(f)}>{f}</li>)}</ul>}
      {goal.reason && <p className="mt-4 border-l-2 pl-3 text-lg" style={{ borderColor: 'var(--tone)' }}>{goal.reason}</p>}
      <button className="key-quiet mt-6 w-full" onClick={() => open({ type: 'edit', goal })}>Edit this tracker</button>
    </Sheet>
  )
}

function DayForm({ goal, day, here, onClose }: { goal: Goal; day: Day; here: Entry[]; onClose: () => void }) {
  const { run, settings, open, toast, statsOf } = useData()
  const now: Entry | undefined = here[0]
  const avoid = goal.want === 'atMost'
  const yesNo = isYesNo(goal)
  const numbers = avoid && goal.kind !== 'yesno'
  const good = now && (avoid ? now.value === 0 : now.value > 0)
  const [yes, setYes] = useState<boolean | undefined>(now && !!good)
  const [amount, setAmount] = useState(now?.value || 1)
  const [text, setText] = useState(now ? String(now.value) : '')
  const [trigger, setTrigger] = useState(now?.trigger)
  const [note, setNote] = useState(now?.note ?? '')
  const [checked, setChecked] = useState(now?.checked ?? [])

  const save = async (input: DayInput) => {
    onClose()
    const o = saveDay(goal, day, { ...input, note: input.note?.trim() || undefined })
    await run(input.value === 0 ? winName(goal) : goal.name, o)
  }
  const clear = now && <button type="button" className="key-quiet mt-2 w-full" onClick={() => { onClose(); run(`${goal.name}: not logged`, removeEntry(goal, now)) }}>Set back to not logged</button>

  if (isSessions(goal)) return (
    <>
      {here.length > 0 && (
        <ul className="mb-3 grid gap-2">
          {here.map((e, i) => (
            <li key={e.id} className="flex items-center gap-2 rounded-xl bg-well p-1.5 pl-4">
              <span className="flex-1">Number {i + 1}</span>
              {goal.logKind && <button className="min-h-11 px-2 underline" onClick={() => open({ type: 'log', goalId: goal.id, day, entryId: e.id })}>Details</button>}
              <button className="min-h-11 px-2 underline" onClick={() => run('Removed', removeEntry(goal, e))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <button className="key w-full" onClick={() => { onClose(); run(goal.name, addSession(goal, day)) }}>{here.length ? 'Add another' : 'Add one'}</button>
    </>
  )

  if (yesNo) return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <button className="pick !min-h-14 text-center" aria-pressed={yes === true} onClick={() => save({ value: avoid ? 0 : 1 })}>{avoid ? 'None' : 'Done'}</button>
        <button className="pick !min-h-14 text-center" aria-pressed={yes === false} onClick={() => setYes(false)}>{numbers ? 'I had some' : avoid ? 'I slipped' : 'Missed it'}</button>
      </div>
      {yes === false && (
        <div className="mt-5 grid gap-5">
          {numbers && <div><p className="mb-2 font-semibold">How many{goal.unit ? ` ${goal.unit}` : ''}?</p><Stepper label="Amount" min={1} max={9999} value={amount} onChange={setAmount} /></div>}
          <div>
            <p className="mb-2 font-semibold">{avoid ? 'What set it off?' : 'What got in the way?'} <span className="font-normal text-haze">Optional</span></p>
            <Picks label="Reason" value={trigger} onPick={(t) => setTrigger(t === trigger ? undefined : t)} options={(avoid ? settings.triggers : settings.blockers).map((t) => [t, t])} />
          </div>
          <Field label="Anything worth remembering?"><textarea className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <button className="key w-full" onClick={async () => {
            onClose()
            const o = await saveDay(goal, day, { value: avoid ? (numbers ? amount : 1) : 0, trigger, note: note.trim() || undefined })
            const s = statsOf(goal)
            const held = (await db.entries.get(`${goal.id}:${day}`))?.result === 'open'
            if (held) toast(voice.held, [{ label: 'Undo', do: o.undo }])
            else if (o.earned.length) run(goal.name, Promise.resolve(o))
            else toast(voice.slip({ ...s, window: { wins: s.window.wins - (now?.result === 'win' ? 1 : 0), of: s.window.of + (now ? 0 : 1) } }), [{ label: 'Undo', do: o.undo }])
          }}>Save</button>
        </div>
      )}
      {clear}
    </>
  )

  if (goal.kind === 'rating') return (
    <>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(goal.max ?? 5, 5)}, 1fr)` }}>
        {Array.from({ length: goal.max ?? 5 }, (_, i) => i + 1).map((v) => <button key={v} className="pick figure !min-h-14 !px-0 text-center text-2xl" aria-pressed={now?.value === v} onClick={() => save({ value: v, note: now?.note })}>{v}</button>)}
      </div>
      {clear}
    </>
  )
  if (goal.kind === 'checklist') return (
    <>
      <ul className="grid gap-2">
        {goal.items?.map((it) => {
          const on = checked.includes(it.id)
          return <li key={it.id}><button className="pick w-full !min-h-13" aria-pressed={on} onClick={() => {
            const next = on ? checked.filter((x) => x !== it.id) : [...checked, it.id]
            setChecked(next)
            const o = saveDay(goal, day, { value: next.length, checked: next })
            o.then((r) => { if (r.earned.length) run(goal.name, o) })
          }}>{on ? '✓ ' : ''}{it.title}</button></li>
        })}
      </ul>
      {clear}
    </>
  )
  if (goal.kind === 'journal') return (
    <>
      <textarea className="field" rows={5} aria-label="Entry" placeholder="Write whatever’s on your mind" value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="key mt-3 w-full" disabled={!note.trim()} onClick={() => save({ value: 1, note })}>Save</button>
      {clear}
    </>
  )
  const value = parseNum(text)
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (value !== undefined) save({ value }) }}>
      <div className="flex gap-2">
        <input className="field" inputMode="decimal" aria-label={goal.name} placeholder={goal.unit ?? (goal.kind === 'timer' ? 'minutes' : 'Number')} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="key" disabled={value === undefined}>Save</button>
      </div>
      {goal.want === 'atLeast' && <p className="mt-2 text-haze">{isWeekly(goal) ? `${num(statsOf(goal).now)} so far this week, target ${num(statsOf(goal).target)}` : `Target ${withUnit(statsOf(goal).target, goal.unit)}`}</p>}
      {clear}
    </form>
  )
}
