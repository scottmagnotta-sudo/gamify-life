import { useState, type ReactNode } from 'react'
import type { LogKind, Settings } from '../types'
import { upgradeGoal, type OldGoal } from '../migrate'
import { calmPace } from '../defaults'
import { db, newId } from '../db'
import { weekOf } from '../logic/days'
import { DAILY_SUGGESTIONS, guess } from '../logic/ideas'
import { startingLimit, startingTarget } from '../logic/pace'
import { Icon } from './icons'
import { Field, Picks, Stepper, daysText, num, tone, useData } from './shared'
import { DAY_ENDS, PaceRows } from './Edit'

interface Quit { key: string; name: string; area: string; unit: string; stop: boolean; now: number; reason: string; meals?: boolean }
interface Habit { key: string; name: string; area: string; now: number; aim: number; log: LogKind | undefined }
const QUITS: Quit[] = [
  { key: 'smoking', name: 'No smoking', area: 'health', unit: 'cigarettes', stop: true, now: 70, reason: '' },
  { key: 'drugs', name: 'No drugs', area: 'health', unit: 'times', stop: true, now: 5, reason: '' },
  { key: 'junk', name: 'No junk food', area: 'health', unit: 'times', stop: true, now: 7, reason: '', meals: true },
]
const HABITS: Habit[] = [
  { key: 'gym', name: 'Gym', area: 'health', now: 0, aim: 4, log: 'workout' },
  { key: 'eat', name: 'Eat healthy', area: 'health', now: 0, aim: 5, log: 'meal' },
  { key: 'learn', name: 'Learning', area: 'mind', now: 0, aim: 4, log: 'session' },
  { key: 'date', name: 'Date night', area: 'relationship', now: 0, aim: 1, log: undefined },
]
const MEASURES = [
  { key: 'weight', name: 'Weight', area: 'health', smooth: true },
  { key: 'income', name: 'Income', area: 'wealth', smooth: false },
  { key: 'assets', name: 'Assets', area: 'wealth', smooth: false },
]

export function Quiz() {
  const { settings: initial, today, area } = useData()
  const paceOf = (a: string) => settings.pace[a] ?? calmPace
  const [settings, setSettings] = useState<Settings>(initial)
  const [at, setAt] = useState(0)
  const [areas, setAreas] = useState<string[]>([])
  const [quits, setQuits] = useState<Quit[]>([])
  const [habits, setHabits] = useState<Habit[]>([])
  const [dailies, setDailies] = useState<string[]>([])
  const [measures, setMeasures] = useState<string[]>([])
  const [big, setBig] = useState({ name: '', area: 'career', step: '' })
  const [saving, setSaving] = useState(false)

  const toggle = <T extends { key: string }>(list: T[], item: T) => list.some((x) => x.key === item.key) ? list.filter((x) => x.key !== item.key) : [...list, item]
  const edit = <T extends { key: string }>(list: T[], key: string, next: Partial<T>) => list.map((x) => (x.key === key ? { ...x, ...next } : x))
  const inArea = <T extends { area: string }>(list: T[]) => list.filter((x) => areas.includes(x.area))
  const cutsDown = quits.some((q) => !q.stop)
  const paced = settings.areas.filter((a) => habits.some((h) => h.area === a.id) || quits.some((q) => q.area === a.id && !q.stop))

  const myDailies = DAILY_SUGGESTIONS.filter((d) => areas.includes(guess(d).area))

  const steps: { title: string; hint?: string; body: ReactNode; ready?: boolean; show?: boolean }[] = [
    { title: 'Which parts of life do you want to level up?', hint: 'Pick as many as you like.', ready: areas.length > 0, body: (
      <div className="grid grid-cols-2 gap-4">
        {settings.areas.map(({ id: a, name, icon }) => {
          const on = areas.includes(a)
          return (
            <button key={a} aria-pressed={on} style={tone(area(a))} data-won={on} className="slab grid min-h-28 content-between justify-items-start text-left text-xl font-semibold"
              onClick={() => setAreas(on ? areas.filter((x) => x !== a) : [...areas, a])}>
              <span style={{ color: 'var(--tone)' }}><Icon name={icon} size={30} /></span>{name}
            </button>
          )
        })}
      </div>
    ) },
    { title: 'Anything you want to quit or cut down?', hint: 'Skip this if not. You can add your own later.', show: areas.includes('health'), body: (
      <div className="grid gap-4" style={tone(area('health'))}>
        {QUITS.map((q) => {
          const mine = quits.find((x) => x.key === q.key)
          const set = (n: Partial<Quit>) => setQuits(edit(quits, q.key, n))
          return (
            <div key={q.key} className="rounded-3xl bg-slab p-2">
              <button className="pick w-full !min-h-14 text-lg" aria-pressed={!!mine} onClick={() => setQuits(toggle(quits, q))}>{{ smoking: 'Smoking', drugs: 'Drugs', junk: 'Junk food' }[q.key]}</button>
              {mine && (
                <div className="grid gap-4 px-1 pt-4 pb-2">
                  <Picks stack label="How" value={mine.stop} onPick={(stop) => set({ stop })} options={[[true, 'Stop now'], [false, 'Cut down bit by bit']]} />
                  {!mine.stop && <div><p className="mb-1.5 font-semibold">{q.unit === 'times' ? 'Times' : 'Cigarettes'} in a normal week now</p><Stepper label="Amount now" min={1} value={mine.now} onChange={(now) => set({ now })} /></div>}
                  <Field label="Why does this matter to you?" hint="Optional. You’ll be glad of it in a hard moment."><textarea className="field" rows={2} value={mine.reason} onChange={(e) => set({ reason: e.target.value })} /></Field>
                  {q.key === 'drugs' && <p className="text-sm text-haze">If you use every day, especially alcohol, opioids or sedatives, talk to a doctor before stopping suddenly. Withdrawal from some of these can be dangerous.</p>}
                </div>
              )}
            </div>
          )
        })}
      </div>
    ) },
    { title: 'What do you want to do more of?', hint: 'Targets are weekly, so rest days are fine and extra days are welcome.', show: inArea(HABITS).length > 0, body: (
      <div className="grid gap-4">
        {inArea(HABITS).map((h) => {
          const mine = habits.find((x) => x.key === h.key)
          const set = (n: Partial<Habit>) => setHabits(edit(habits, h.key, n))
          return (
            <div key={h.key} className="rounded-3xl bg-slab p-2" style={tone(area(h.area))}>
              <button className="pick w-full !min-h-14 text-lg" aria-pressed={!!mine} onClick={() => setHabits(toggle(habits, h))}>{h.name}</button>
              {mine && (
                <div className="grid gap-4 px-1 pt-4 pb-2">
                  <div><p className="mb-1.5 font-semibold">Days a week you do it now</p><Stepper label="Now" max={7} value={mine.now} onChange={(now) => set({ now })} /></div>
                  <div><p className="mb-1.5 font-semibold">Days a week you’d love to reach</p><Stepper label="Aim" min={1} max={7} value={mine.aim} onChange={(aim) => set({ aim })} /></div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    ) },
    { title: 'Any daily habits?', hint: 'One tap each day. You can add anything else later with the Add button.', show: myDailies.length > 0, body: (
      <div className="grid gap-2">
        {myDailies.map((d) => (
          <button key={d} style={tone(area(guess(d).area))} className="pick !min-h-14 text-lg" aria-pressed={dailies.includes(d)}
            onClick={() => setDailies(dailies.includes(d) ? dailies.filter((x) => x !== d) : [...dailies, d])}>{d}</button>
        ))}
      </div>
    ) },
    { title: 'Any numbers to keep an eye on?', hint: 'You’ll type these in yourself, whenever you like.', show: inArea(MEASURES).length > 0, body: (
      <div className="grid gap-3">
        {inArea(MEASURES).map((m) => (
          <button key={m.key} style={tone(area(m.area))} className="pick !min-h-14 text-lg" aria-pressed={measures.includes(m.key)}
            onClick={() => setMeasures(measures.includes(m.key) ? measures.filter((k) => k !== m.key) : [...measures, m.key])}>{m.name}</button>
        ))}
        {measures.includes('weight') || habits.some((h) => h.log === 'workout')
          ? <div className="mt-3"><p className="mb-1.5 font-semibold">Weights in</p><Picks label="Weight unit" value={settings.weightUnit} onPick={(weightUnit) => setSettings({ ...settings, weightUnit })} options={[['lb', 'Pounds'], ['kg', 'Kilograms']]} /></div> : null}
      </div>
    ) },
    { title: 'What’s one big thing you want to achieve?', hint: 'Skip this if nothing comes to mind.', body: (
      <div className="grid gap-5" style={tone(area(big.area))}>
        <Field label="Big goal"><input className="field" placeholder="Get promoted" value={big.name} onChange={(e) => setBig({ ...big, name: e.target.value })} /></Field>
        {big.name.trim() && <>
          <Picks label="Life area" value={big.area} onPick={(area) => setBig({ ...big, area })} options={settings.areas.map((a) => [a.id, a.name])} />
          <Field label="What’s the smallest first step?"><input className="field" placeholder="Ask my manager what they’d need to see" value={big.step} onChange={(e) => setBig({ ...big, step: e.target.value })} /></Field>
        </>}
      </div>
    ) },
    { title: 'How hard should it push you?', hint: `Gradual starts below your goal and offers a step up when you’re ready. You decide each time.${cutsDown ? ' Limits you’re cutting down shrink the same way.' : ''}`, show: paced.length > 0, body: (
      <PaceRows areas={paced} pace={settings.pace} onChange={(pace) => setSettings({ ...settings, pace })} />
    ) },
    { title: 'When does your day really end?', body: (
      <div className="grid gap-7">
        <div><Picks label="Day ends" value={settings.dayEndHour} onPick={(dayEndHour) => setSettings({ ...settings, dayEndHour })} options={DAY_ENDS} /><p className="mt-2 text-haze">A check-in before then still counts for the day before.</p></div>
      </div>
    ) },
  ]
  const visible = steps.filter((s) => s.show !== false)
  const goals = buildGoals()
  const last = at >= visible.length

  function buildGoals(): OldGoal[] {
    let order = 0
    const week = weekOf(today)
    const base = (): Omit<OldGoal, 'type' | 'name' | 'area'> => ({ id: newId(), status: 'active' as const, startedOn: today, order: ++order, pauses: [] })
    const useQuits = areas.includes('health') ? quits : []
    return [
      ...useQuits.map((q): OldGoal => ({ ...base(), type: 'avoid', name: q.stop ? q.name : { smoking: 'Smoke less', drugs: 'Cut down drugs', junk: 'Less junk food' }[q.key]!, area: q.area,
        limits: [{ from: week, value: q.stop ? 0 : startingLimit(q.now, paceOf(q.area)) }],
        countUnit: q.unit, reason: q.reason.trim() || undefined, logKind: q.meals && !habits.some((h) => h.log === 'meal') ? 'meal' : undefined })),
      ...inArea(habits).map((h): OldGoal => ({ ...base(), type: 'do', name: h.name, area: h.area, aim: Math.max(h.aim, 1), logKind: h.log,
        targets: [{ from: week, value: startingTarget(h.now, h.aim, paceOf(h.area)) }] })),
      ...myDailies.filter((d) => dailies.includes(d)).map((name): OldGoal => {
        const { area, days, lastNight } = guess(name)
        return { ...base(), type: 'daily', name, area, days, lastNight }
      }),
      ...inArea(MEASURES).filter((m) => measures.includes(m.key)).map((m): OldGoal => ({ ...base(), type: 'measure', name: m.name, area: m.area, smooth: m.smooth, unit: m.key === 'weight' ? settings.weightUnit : '$', milestones: [] })),
      ...(big.name.trim() ? [{ ...base(), type: 'achieve' as const, name: big.name.trim(), area: big.area, steps: big.step.trim() ? [{ id: newId(), title: big.step.trim() }] : [] }] : []),
    ]
  }
  async function finish(list: OldGoal[]) {
    setSaving(true)
    await db.transaction('rw', db.goals, db.settings, async () => {
      await db.goals.bulkAdd(list.map(upgradeGoal))
      await db.settings.put({
        ...settings, setUp: true,
        quests: list.length ? [{ id: newId(), name: 'Two strong weeks', when: { kind: 'wins', count: 2 * 7 * Math.max(1, Math.min(4, list.length - 1)) }, weeks: 2, startedOn: today, xp: 200, unlock: 'One reward of your choice' }] : [],
      })
    })
    scrollTo(0, 0)
  }
  const go = (n: number) => { setAt(n); scrollTo(0, 0) }
  const step = visible[at]

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 pb-32" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
      <div className="mb-7 flex gap-1.5" role="img" aria-label={last ? 'Quiz finished' : `Question ${at + 1} of ${visible.length}`}>
        {visible.map((_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i < at ? 'bg-chalk' : i === at ? 'bg-haze' : 'bg-slab'}`} />)}
      </div>
      {last ? <>
        <h1 className="text-3xl leading-tight">{goals.length ? 'Here’s where you start' : 'You’re all set'}</h1>
        <p className="mt-2 mb-6 text-lg text-haze">{goals.length ? 'You can change any of this later under Edit.' : 'Use the Add button to add your first goal.'}</p>
        <ul className="grid gap-3">
          {goals.map((g) => (
            <li key={g.order} className="rounded-2xl bg-slab p-4" style={tone(area(g.area))}>
              <span className="flex items-baseline justify-between gap-3 text-lg font-semibold"><span className="min-w-0 break-words">{g.name}</span><span className="text-sm" style={{ color: 'var(--tone)' }}>{area(g.area).name}</span></span>
              <span className="text-haze">
                {g.type === 'do' && (g.targets![0].value < g.aim! ? `At least ${g.targets![0].value} a week, building to ${g.aim}` : `At least ${g.targets![0].value} a week`)}
                {g.type === 'avoid' && (g.limits![0].value ? `Up to ${num(g.limits![0].value)} ${g.countUnit} a week to begin with` : 'One tap each day')}
                {g.type === 'daily' && daysText(g.days)}
                {g.type === 'measure' && 'Add a number when you have one'}
                {g.type === 'achieve' && (g.steps![0] ? `First step: ${g.steps![0].title}` : 'Add steps when you’re ready')}
              </span>
            </li>
          ))}
        </ul>
      </> : <>
        <h1 className="text-3xl leading-tight">{step.title}</h1>
        <p className="mt-2 mb-6 text-lg text-haze">{step.hint}</p>
        {step.body}
      </>}
      <div className="fixed inset-x-0 bottom-0 bg-floor" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto flex max-w-lg gap-3 px-5 pt-3 pb-5">
          {at > 0 ? <button className="key-quiet" onClick={() => go(at - 1)}>Back</button>
            : <button className="key-quiet" onClick={() => finish([])}>Skip the quiz</button>}
          <button className="key flex-1" disabled={saving || (!last && step.ready === false)} onClick={() => (last ? finish(goals) : go(at + 1))}>{last ? 'Start' : 'Next'}</button>
        </div>
      </div>
    </main>
  )
}
