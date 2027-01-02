import { useState } from 'react'
import { saveGoal } from '../actions'
import { newId } from '../db'
import { blankGoal, fromIdea } from '../logic/create'
import { guess, isQuit, SUGGESTIONS, WEEKDAYS, type Form, type Idea } from '../logic/ideas'
import { numberAt } from '../logic/stats'
import { DayPicker, Field, Picks, Sheet, Stepper, tone, useData } from './shared'

type Choice = 'every' | 'weekdays' | 'some' | Exclude<Form, 'daily' | 'avoid'>
const CHOICES: [Choice, string][] = [
  ['every', 'Every day'], ['weekdays', 'Weekdays'], ['some', 'Certain days'], ['weekly', 'Times a week'],
  ['count', 'Count it'], ['timer', 'Time it'], ['rating', 'Rate it'], ['journal', 'Write it'], ['measure', 'Track a number'], ['steps', 'Big goal, in steps'],
]

const AVOID_CHOICES: [Choice, string][] = [
  ['every', 'Every day'], ['weekdays', 'Weekdays'], ['some', 'Certain days'], ['limit', 'Under a weekly limit'], ['steps', 'Big goal, in steps'],
]

/** One box to type in. The rest is filled in from the words, and can be changed before adding. */
export function AddSheet({ onClose }: { onClose: () => void }) {
  const { goals, settings, today, run, open, area } = useData()
  const [id] = useState(newId)
  const [text, setText] = useState('')
  const [avoidPick, setAvoid] = useState<boolean>()
  const [picked, setPicked] = useState<Choice>()
  const [areaPick, setArea] = useState<string>()
  const [days, setDays] = useState([0, 2, 4])
  const [target, setTarget] = useState<number>()
  const [unit, setUnit] = useState<string>()
  const [step, setStep] = useState('')

  const name = text.trim()
  const avoid = avoidPick ?? isQuit(text)
  const idea = guess(text, avoid)
  const choice: Choice = picked ?? (idea.form === 'daily' || idea.form === 'avoid' ? (idea.days ? 'weekdays' : 'every') : idea.form)
  const daily = choice === 'every' || choice === 'weekdays' || choice === 'some'
  const form: Form = daily ? (avoid ? 'avoid' : 'daily') : choice
  const areaId = areaPick ?? (settings.areas.some((a) => a.id === idea.area) ? idea.area : settings.areas[0].id)
  const shownTarget = target ?? idea.target ?? { weekly: 3, count: 8, timer: 10, limit: 5 }[form as string] ?? 1
  const final: Idea = {
    ...idea, form, area: areaId, target: shownTarget, unit: unit ?? idea.unit, logKind: form === 'weekly' ? idea.logKind : undefined, lastNight: daily ? idea.lastNight : undefined,
    days: choice === 'weekdays' ? WEEKDAYS : choice === 'some' && days.length < 7 ? days : undefined,
  }
  const goal = fromIdea({ ...blankGoal(id, areaId, today, goals), name, doing: (!avoid && isQuit(name)) || undefined }, final, settings, step.trim() ? { id: id + 's', title: step.trim() } : undefined)
  const start = numberAt(goal.targets, today, 0)
  const ideas = SUGGESTIONS.filter((s) => !goals.some((g) => g.name === s && g.status !== 'archived'))
  const ready = !!name && !(choice === 'some' && !days.length)

  return (
    <Sheet title="Add something" onClose={onClose} style={name ? tone(area(areaId)) : undefined}>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); if (ready) { onClose(); run(`${name} added`, saveGoal(goal)) } }}>
        <Field label="What do you want to do, or stop doing?">
          <input className="field text-lg" value={text} placeholder="Take my vitamins" enterKeyHint="done" onChange={(e) => setText(e.target.value)} />
        </Field>
        {!name ? <>
          <div>
            <p className="mb-2 text-haze">Or start from one of these</p>
            <Picks label="Ideas" value={undefined} onPick={setText} options={ideas.map((s) => [s, s])} />
          </div>
          <button type="button" className="key" onClick={() => open({ type: 'ideas' })}>Browse all ideas</button>
          <button type="button" className="key-quiet" onClick={() => open({ type: 'edit', goal: blankGoal(id, settings.areas[0].id, today, goals) })}>Build one from scratch</button>
        </> : <>
          <div>
            <p className="mb-2 font-semibold">What’s a win?</p>
            <Picks label="What a win is" value={avoid} onPick={(v) => { setAvoid(v); setPicked(undefined); setTarget(undefined) }} options={[[false, 'Doing it'], [true, 'Not doing it']]} />
            {avoid && choice !== 'steps' && <p className="mt-2 text-haze">{choice === 'limit' ? 'Days with none grow the streak. Days inside your limit hold it.' : 'Each day without it grows the streak. Doing it is a slip.'}</p>}
          </div>
          <div>
            <p className="mb-2 font-semibold">How do you want to track it?</p>
            <Picks label="How to track it" value={choice} onPick={(c) => { setPicked(c); setTarget(undefined) }} options={avoid ? AVOID_CHOICES : CHOICES} />
          </div>
          {choice === 'some' && <DayPicker days={days} onChange={setDays} />}
          {daily && idea.lastNight && <p className="text-haze">You’ll check this in each morning, for the night before.</p>}
          {(form === 'weekly' || form === 'limit' || form === 'count' || form === 'timer') && (
            <div>
              <p className="mb-2 font-semibold">{form === 'weekly' ? 'Times a week to aim for' : form === 'limit' ? 'The most you’d allow in a week' : form === 'timer' ? 'Minutes a day' : 'How many a day'}</p>
              <Stepper label="Target" min={1} max={9999} value={shownTarget} onChange={setTarget} />
              {form === 'weekly' && start < shownTarget && <p className="mt-2 text-haze">You’ll start at {start} a week and build up. More always counts.</p>}
            </div>
          )}
          {(form === 'measure' || form === 'count' || form === 'limit') && <Field label="Unit"><input className="field" value={unit ?? idea.unit ?? ''} placeholder={form === 'count' ? 'glasses' : form === 'limit' ? 'times' : 'lb, $, hours'} onChange={(e) => setUnit(e.target.value)} /></Field>}
          {form === 'steps' && <Field label="What’s the smallest first step?"><input className="field" value={step} onChange={(e) => setStep(e.target.value)} /></Field>}
          <div>
            <p className="mb-2 font-semibold">Life area</p>
            <Picks label="Life area" value={areaId} onPick={setArea} options={settings.areas.map((a) => [a.id, a.name])} />
          </div>
          <button className="key w-full" disabled={!ready}>Add to Today</button>
          <button type="button" className="key-quiet" onClick={() => open({ type: 'edit', goal })}>More options</button>
        </>}
      </form>
    </Sheet>
  )
}
