import { useState, type ReactNode } from 'react'
import type { Area, Goal, Settings } from '../types'
import { act } from '../actions'
import { defaultSettings } from '../defaults'
import { db, newId } from '../db'
import { guess, isNegated, isQuit } from '../logic/ideas'
import { buildGoals, hasGoal, noAnswers, pickQuit, sameName, type Answers, type Big, type PickedHabit, type PickedQuit } from '../logic/quiz'
import { BIG, DAILIES, EXTRA_AREAS, HABITS, MEASURES, QUITS, quitName, type Quit } from '../library'
import { Icon } from './icons'
import { Field, Picks, Stepper, daysText, num, plural, tone, useData } from './shared'
import { DAY_ENDS, PaceRows } from './Edit'

/** Tap to pick. Nothing else opens, so a long list stays quick. */
function Chips({ title, color, items, picked, onToggle }: { title?: string; color?: string; items: string[]; picked: string[]; onToggle: (name: string) => void }) {
  if (!items.length) return null
  return (
    <section style={color ? tone({ color }) : undefined}>
      {title && <h2 className="mb-2.5 text-lg" style={color ? { color } : undefined}>{title}</h2>}
      <div role="group" aria-label={title ?? 'Ideas'} className="flex flex-wrap gap-2">
        {items.map((n) => <button key={n} type="button" className="pick" aria-pressed={picked.includes(n)} onClick={() => onToggle(n)}>{n}</button>)}
      </div>
    </section>
  )
}
function Own({ placeholder, onAdd }: { placeholder: string; onAdd: (name: string) => void }) {
  const [text, setText] = useState('')
  const add = () => { if (text.trim()) onAdd(text.trim()); setText('') }
  return (
    <form onSubmit={(e) => { e.preventDefault(); add() }}>
      <p className="mb-2 font-semibold">Not here? Add your own</p>
      <div className="flex gap-2"><input className="field" aria-label="Add your own" enterKeyHint="done" placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} onBlur={add} /><button className="key-quiet">Add</button></div>
    </form>
  )
}

/** The starting quiz. With `onClose` it runs again later, and only ever adds to what's there. */
export function Quiz({ onClose }: { onClose?: () => void }) {
  const { settings: initial, goals: existing, today, run } = useData()
  const more = !!onClose
  const [settings, setSettings] = useState<Settings>(initial)
  const [at, setAt] = useState(0)
  const [areas, setAreas] = useState<string[]>(more ? initial.areas.map((a) => a.id) : [])
  const [a, setA] = useState<Answers>(noAnswers)
  const [saving, setSaving] = useState(false)

  const offered: Area[] = [...initial.areas]
  for (const x of [...defaultSettings.areas, ...EXTRA_AREAS]) if (!offered.some((o) => o.id === x.id || sameName(o.name, x.name))) offered.push(x)
  const chosen = offered.filter((x) => areas.includes(x.id))
  const allAreas = offered.filter((x) => areas.includes(x.id) || initial.areas.some((i) => i.id === x.id))
  const areaOf = (id: string) => allAreas.find((x) => x.id === id) ?? chosen[0] ?? allAreas[0]
  /** The list's own id for an area, matched by name when the area was made by hand. */
  const listId = (x: Area) => [...defaultSettings.areas, ...EXTRA_AREAS].find((l) => l.id === x.id || sameName(l.name, x.name))?.id
  const fits = (id: string) => (areas.includes(id) ? id : areas[0])

  type Listed = { name: string; area: string }
  /** Ideas for one area, plus anything typed in, minus what's already being tracked. */
  const inArea = <T extends Listed>(list: T[], mine: T[], x: Area): T[] => {
    const ideas = list.filter((i) => i.area === listId(x)).map((i) => ({ ...i, area: x.id }))
    return [...ideas, ...mine.filter((m) => m.area === x.id && !ideas.some((i) => i.name === m.name))].filter((i) => !hasGoal(existing, i.name))
  }
  const flip = <T extends Listed>(mine: T[], item: T) => (mine.some((m) => m.name === item.name) ? mine.filter((m) => m.name !== item.name) : [...mine, item])
  const byArea = <T extends Listed>(list: T[], mine: T[], pick: (items: T[], name: string) => void) => chosen.map((x) => {
    const items = inArea(list, mine, x)
    return <Chips key={x.id} title={x.name} color={x.color} items={items.map((i) => i.name)} picked={mine.map((m) => m.name)} onToggle={(n) => pick(items, n)} />
  })

  const setQuit = (label: string, next: Partial<PickedQuit>) => setA((s) => ({ ...s, quits: s.quits.map((q) => (q.label === label ? { ...q, ...next } : q)) }))
  const setHabit = (name: string, next: Partial<PickedHabit>) => setA((s) => ({ ...s, habits: s.habits.map((h) => (h.name === name ? { ...h, ...next } : h)) }))
  const setBig = (name: string, step: string) => setA((s) => ({ ...s, big: s.big.map((b) => (b.name === name ? { ...b, step } : b)) }))
  const toggleQuit = (q: Quit) => setA((s) => ({ ...s, quits: s.quits.some((x) => x.label === q.label) ? s.quits.filter((x) => x.label !== q.label) : [...s.quits, pickQuit(q)] }))
  const isNew = (name: string) => !hasGoal(existing, name) && !a.quits.some((q) => sameName(q.label, name)) && ![...a.habits, ...a.dailies, ...a.measures, ...a.big].some((x) => sameName(x.name, name))
  const addQuit = (name: string) => {
    if (!isNew(name)) return
    const known = QUITS.find((q) => sameName(q.label, name))
    toggleQuit(known ?? { label: name, group: '', area: fits(guess(name).area), ...(isNegated(name) ? { no: name, less: name } : {}) })
  }
  /** Something to quit typed under habits is still something to quit. */
  const own = (add: (name: string, area: string) => void) => (name: string) => { if (isQuit(name)) addQuit(name); else if (isNew(name)) add(name, fits(guess(name).area)) }

  const quitsOffered = QUITS.filter((q) => !hasGoal(existing, quitName(q, true), quitName(q, false), q.label))
  const ownQuits = a.quits.filter((q) => !q.group)
  const careful = a.quits.some((q) => q.careful)
  const cutsDown = a.quits.some((q) => !q.stop)

  // Leaving an area out drops what was picked there, without losing it if the area is turned back on.
  const kept = <T extends Listed>(list: T[]) => list.filter((x) => areas.includes(x.area))
  const answers: Answers = { quits: a.quits.map((q) => ({ ...q, area: areaOf(q.area)?.id ?? q.area })), habits: kept(a.habits), dailies: kept(a.dailies), measures: kept(a.measures), big: kept(a.big) }
  const paced = allAreas.filter((x) => answers.habits.some((h) => h.area === x.id) || answers.quits.some((q) => q.area === x.id && !q.stop))
  const weighs = a.measures.some((m) => m.unit === 'lb') || a.habits.some((h) => h.log === 'workout')
  const count = (n: number) => (n ? `${n} picked.` : '')

  const steps: { title: string; hint?: string; body: ReactNode; ready?: boolean; show?: boolean }[] = [
    { title: more ? 'Where do you want more ideas?' : 'Which parts of life do you want to level up?', hint: more ? 'Turning one off only hides its ideas. Nothing you have changes.' : 'Pick as many as you like.', ready: areas.length > 0, body: (
      <div className="grid grid-cols-2 gap-3">
        {offered.map((x) => {
          const on = areas.includes(x.id)
          return (
            <button key={x.id} aria-pressed={on} style={tone(x)} data-won={on} className="slab grid min-h-24 content-between gap-2 justify-items-start text-left text-lg leading-tight font-semibold"
              onClick={() => setAreas(on ? areas.filter((i) => i !== x.id) : [...areas, x.id])}>
              <span style={{ color: 'var(--tone)' }}><Icon name={x.icon} size={26} /></span>{x.name}
            </button>
          )
        })}
      </div>
    ) },
    { title: 'Anything you want to quit or cut down?', hint: count(a.quits.length) || 'Tap any that fit, or skip this.', body: (
      <div className="grid gap-7">
        {[...new Set(QUITS.map((q) => q.group))].map((g) => {
          const items = quitsOffered.filter((q) => q.group === g)
          return <Chips key={g} title={g} items={items.map((q) => q.label)} picked={a.quits.map((q) => q.label)} onToggle={(n) => toggleQuit(items.find((q) => q.label === n)!)} />
        })}
        <Chips title="Yours" items={ownQuits.map((q) => q.label)} picked={ownQuits.map((q) => q.label)} onToggle={(n) => toggleQuit(ownQuits.find((q) => q.label === n)!)} />
        <Own placeholder="Anything else to quit" onAdd={addQuit} />
        {careful && <p className="text-haze">If you drink or use every day, especially alcohol, opioids or sedatives, talk to a doctor before stopping suddenly. Withdrawal from some of these can be dangerous.</p>}
      </div>
    ) },
    { title: 'What do you want to do more of?', hint: count(answers.habits.length) || 'Things for some days of the week, so rest days are fine.', body: (
      <div className="grid gap-7">
        {byArea<PickedHabit>(HABITS.map((h) => ({ ...h, days: 0 })), a.habits, (items, n) => setA({ ...a, habits: flip(a.habits, items.find((i) => i.name === n)!) }))}
        <Own placeholder="Something you’d do weekly" onAdd={own((name, area) => { const g = guess(name); setA({ ...a, habits: [...a.habits, { name, area, aim: g.form === 'weekly' ? g.target ?? 3 : 3, log: g.logKind, days: 0 }] }) })} />
      </div>
    ) },
    { title: 'Any daily habits?', hint: count(answers.dailies.length) || 'One tap each day.', body: (
      <div className="grid gap-7">
        {byArea(DAILIES, a.dailies, (items, n) => setA({ ...a, dailies: flip(a.dailies, items.find((i) => i.name === n)!) }))}
        <Own placeholder="Something you’d do every day" onAdd={own((name, area) => { const g = guess(name); setA({ ...a, dailies: [...a.dailies, { name, area, days: g.days, lastNight: g.lastNight }] }) })} />
      </div>
    ) },
    { title: 'Set your starting points', hint: 'These already work as they are. Change any that don’t fit.', show: a.quits.length + answers.habits.length > 0, body: (
      <div className="grid gap-3">
        {a.quits.map((q) => (
          <div key={q.label} className="grid gap-3 rounded-2xl bg-slab p-4" style={tone(areaOf(q.area))}>
            <p className="text-lg font-semibold break-words">{q.label}</p>
            <Picks label={`${q.label}: how`} value={q.stop} onPick={(stop) => setQuit(q.label, { stop })} options={[[true, 'Stop now'], [false, 'Cut down bit by bit']]} />
            {!q.stop && <div className="flex flex-wrap items-center justify-between gap-2"><span>{(q.unit ?? 'times')[0].toUpperCase() + (q.unit ?? 'times').slice(1)} in a normal week now</span><Stepper label={`${q.label} now`} min={1} value={q.amount} onChange={(amount) => setQuit(q.label, { amount })} /></div>}
            <input className="field" aria-label={`Why quit: ${q.label}`} placeholder="Your why (optional)" value={q.why} onChange={(e) => setQuit(q.label, { why: e.target.value })} />
          </div>
        ))}
        {answers.habits.map((h) => (
          <div key={h.name} className="grid gap-2 rounded-2xl bg-slab p-4" style={tone(areaOf(h.area))}>
            <p className="text-lg font-semibold break-words">{h.name}</p>
            <div className="flex flex-wrap items-center justify-between gap-2"><span>Days a week now</span><Stepper label={`${h.name} now`} max={7} value={h.days} onChange={(days) => setHabit(h.name, { days })} /></div>
            <div className="flex flex-wrap items-center justify-between gap-2"><span>Days a week to reach</span><Stepper label={`${h.name} goal`} min={1} max={7} value={h.aim} onChange={(aim) => setHabit(h.name, { aim })} /></div>
          </div>
        ))}
      </div>
    ) },
    { title: 'Any numbers to keep an eye on?', hint: count(answers.measures.length) || 'You type these in yourself, whenever you like.', body: (
      <div className="grid gap-7">
        {weighs && !more && <div><p className="mb-1.5 font-semibold">Weights in</p><Picks label="Weight unit" value={settings.weightUnit} onPick={(weightUnit) => setSettings({ ...settings, weightUnit })} options={[['lb', 'Pounds'], ['kg', 'Kilograms']]} /></div>}
        {byArea(MEASURES, a.measures, (items, n) => setA({ ...a, measures: flip(a.measures, items.find((i) => i.name === n)!) }))}
        <Own placeholder="Another number" onAdd={(name) => { if (isNew(name)) { const g = guess(name, false); setA({ ...a, measures: [...a.measures, { name, area: fits(g.area), unit: g.unit }] }) } }} />
      </div>
    ) },
    { title: 'What big things do you want to achieve?', hint: count(answers.big.length) || 'One or two is plenty. Each is done in small steps.', body: (
      <div className="grid gap-7">
        {answers.big.length > 0 && <div className="grid gap-4">{answers.big.map((b) => (
          <div key={b.name} style={tone(areaOf(b.area))}><Field label={`${b.name}: what’s the smallest first step?`}><input className="field" placeholder="Small enough for this week (optional)" value={b.step} onChange={(e) => setBig(b.name, e.target.value)} /></Field></div>
        ))}</div>}
        {byArea<Big>(BIG.map((b) => ({ ...b, step: '' })), a.big, (items, n) => setA({ ...a, big: flip(a.big, items.find((i) => i.name === n)!) }))}
        <Own placeholder="Your own big goal" onAdd={(name) => { if (isNew(name)) setA({ ...a, big: [...a.big, { name, area: fits(guess(name, false).area), step: '' }] }) }} />
      </div>
    ) },
    { title: 'How hard should it push you?', hint: `Gradual starts below your goal and offers a step up when you’re ready. You decide each time.${cutsDown ? ' Limits you’re cutting down shrink the same way.' : ''}`, show: !more && paced.length > 0, body: (
      <PaceRows areas={paced} pace={settings.pace} onChange={(pace) => setSettings({ ...settings, pace })} />
    ) },
    { title: 'When does your day really end?', hint: 'A check-in before then still counts for the day before.', show: !more, body: (
      <Picks label="Day ends" value={settings.dayEndHour} onPick={(dayEndHour) => setSettings({ ...settings, dayEndHour })} options={DAY_ENDS} />
    ) },
  ]
  const visible = steps.filter((s) => s.show !== false)
  const last = at >= visible.length
  const goals = last ? buildGoals(answers, settings, today, existing, newId) : []

  async function finish(list: Goal[]) {
    setSaving(true)
    const used = allAreas.filter((x) => initial.areas.some((i) => i.id === x.id) || list.some((g) => g.area === x.id) || (!more && areas.includes(x.id)))
    if (more) {
      onClose!()
      if (!list.length) return
      // Only adds: nothing that's already there is touched.
      return run(`${plural(list.length, 'tracker')} added`, act(async (s) => {
        await db.goals.bulkAdd(list)
        const added = used.filter((x) => !s.settings.areas.some((i) => i.id === x.id))
        if (added.length) await db.settings.put({ ...s.settings, areas: [...s.settings.areas, ...added] })
      }))
    }
    await db.transaction('rw', db.goals, db.settings, async () => {
      await db.goals.bulkAdd(list)
      await db.settings.put({
        ...settings, setUp: true, areas: used,
        quests: list.length ? [{ id: newId(), name: 'Two strong weeks', when: { kind: 'wins', count: 2 * 7 * Math.max(1, Math.min(4, list.length - 1)) }, weeks: 2, startedOn: today, xp: 200, unlock: 'One reward of your choice' }] : [],
      })
    })
    scrollTo(0, 0)
  }
  const go = (n: number) => { setAt(n); scrollTo(0, 0) }
  const step = visible[at]
  const about = (g: Goal) => {
    const t = g.targets[0]?.value
    if (g.kind === 'steps') return g.steps?.[0] ? `First step: ${g.steps[0].title}` : 'Add steps when you’re ready'
    if (g.want === 'atMost') return t ? `Up to ${num(t)} ${g.unit} a week to begin with` : 'One tap for each day without it'
    if (g.per === 'week') return t < g.aim! ? `At least ${t} a week, building to ${g.aim}` : `At least ${t} a week`
    return g.trend ? 'Add a number when you have one' : g.kind === 'rating' ? 'Score it from 1 to 5' : daysText(g.days)
  }
  const many = goals.filter((g) => !g.trend && g.kind !== 'steps').length

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 pb-32" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
      <div className="mb-7 flex gap-1.5" role="img" aria-label={last ? 'Quiz finished' : `Question ${at + 1} of ${visible.length}`}>
        {visible.map((_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i < at ? 'bg-chalk' : i === at ? 'bg-haze' : 'bg-slab'}`} />)}
      </div>
      {last ? <>
        <h1 className="text-3xl leading-tight">{goals.length ? (more ? 'Adding these' : 'Here’s where you start') : more ? 'Nothing picked' : 'You’re all set'}</h1>
        <p className="mt-2 mb-6 text-lg text-haze">
          {!goals.length ? (more ? 'Go back to pick something, or close this.' : 'Use the Add button to add your first goal.')
            : many > 8 ? `That’s ${many} things to check in on. Starting with 5 or 6 is easier to keep up. Go back to drop some, or pause them later under Edit.` : 'You can change any of this later under Edit.'}
        </p>
        <ul className="grid gap-3">
          {goals.map((g) => (
            <li key={g.order} className="rounded-2xl bg-slab p-4" style={tone(areaOf(g.area))}>
              <span className="flex items-baseline justify-between gap-3 text-lg font-semibold"><span className="min-w-0 break-words">{g.name}</span><span className="text-right text-sm" style={{ color: 'var(--tone)' }}>{areaOf(g.area).name}</span></span>
              <span className="text-haze">{about(g)}</span>
            </li>
          ))}
        </ul>
      </> : <>
        <h1 className="text-3xl leading-tight">{step.title}</h1>
        <p className="mt-2 mb-6 text-lg text-haze">{step.hint}</p>
        <div key={step.title}>{step.body}</div>
      </>}
      <div className="fixed inset-x-0 bottom-0 bg-floor" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto flex max-w-lg gap-3 px-5 pt-3 pb-5">
          {at > 0 ? <button className="key-quiet" onClick={() => go(at - 1)}>Back</button>
            : <button className="key-quiet" onClick={() => (more ? onClose!() : finish([]))}>{more ? 'Close' : 'Skip the quiz'}</button>}
          <button className="key flex-1" disabled={saving || (!last && step.ready === false)} onClick={() => (last ? finish(goals) : go(at + 1))}>{!last ? 'Next' : !more ? 'Start' : goals.length ? `Add ${goals.length}` : 'Close'}</button>
        </div>
      </div>
    </main>
  )
}
