import { useRef, useState, type ReactNode } from 'react'
import type { Area, Badge, Condition, ConditionKind, Goal, Pace, Quest, Reward, Settings, SlipRule, State } from '../types'
import { act, deleteArea, saveSettings } from '../actions'
import { makeBackup, readBackup, restoreBackup, saveFile } from '../backup'
import { calmPace } from '../defaults'
import { db, newId } from '../db'
import { formatDay } from '../logic/days'
import { iconFor } from '../logic/ideas'
import { changeCurve } from '../logic/game'
import { isWeekly, targetOn } from '../logic/stats'
import { Icon } from './icons'
import { COLORS, Field, IconPicker, NumberField, Picks, Sheet, describe, daysText, num, plural, tone, useData } from './shared'

type Page = 'trackers' | 'areas' | 'xp' | 'streaks' | 'badges' | 'quests' | 'rewards' | 'bored' | 'settings'
const PAGES: [Page, string, string][] = [
  ['trackers', 'Trackers', 'Edit, reorder, pause or archive'], ['areas', 'Life areas', 'Names, icons, colors and order'],
  ['quests', 'Quests', 'Challenges over weeks, with something to unlock'], ['rewards', 'Rewards', 'Things you buy with XP'], ['badges', 'Badges', 'What earns one'],
  ['xp', 'XP and levels', 'What wins are worth, and level names'], ['streaks', 'Streaks and slips', 'What happens when you slip or forget'],
  ['bored', 'Boredom list', 'What to do instead'], ['settings', 'Settings and backup', 'Your data, day end and pace'],
]
export const DAY_ENDS: [number, string][] = [[0, 'Midnight'], [1, '1 AM'], [2, '2 AM'], [3, '3 AM'], [4, '4 AM'], [5, '5 AM'], [6, '6 AM']]

export function Edit() {
  const [page, setPage] = useState<Page>()
  const { open } = useData()
  const go = (p?: Page) => { setPage(p); scrollTo(0, 0) }
  if (!page) return (
    <>
      <h1 className="mb-6 text-4xl leading-none">Edit</h1>
      <ul className="grid gap-2">
        <li><button className="w-full rounded-2xl bg-slab p-4 text-left" onClick={() => { open({ type: 'ideas' }); scrollTo(0, 0) }}><span className="block font-semibold">Browse all ideas</span><span className="text-haze">The quiz’s full lists. Only adds, never changes what you have</span></button></li>
        {PAGES.map(([id, name, hint]) => <li key={id}><button className="w-full rounded-2xl bg-slab p-4 text-left" onClick={() => go(id)}><span className="block font-semibold">{name}</span><span className="text-haze">{hint}</span></button></li>)}
      </ul>
    </>
  )
  const Body = { trackers: Trackers, areas: Areas, xp: Xp, streaks: Streaks, badges: Badges, quests: Quests, rewards: Rewards, bored: Bored, settings: SettingsPage }[page]
  return (
    <>
      <button className="mb-2 min-h-11 pr-4 font-semibold text-haze underline" onClick={() => go()}>All of Edit</button>
      <h1 className="mb-6 text-4xl leading-none">{PAGES.find((p) => p[0] === page)![1]}</h1>
      <Body />
    </>
  )
}

/** A list where each line opens an editor, and lines can be moved. */
function Rows<T extends { id: string }>({ items, show, onOpen, onMove }: { items: T[]; show: (x: T) => { title: string; hint?: string; icon?: string; color?: string }; onOpen: (x: T) => void; onMove?: (from: number, to: number) => void }) {
  return (
    <ul className="grid gap-2">
      {items.map((x, i) => {
        const { title, hint, icon, color } = show(x)
        return (
          <li key={x.id} className="flex items-stretch rounded-2xl bg-slab" style={color ? tone({ color }) : undefined}>
            <button className="flex min-w-0 flex-1 items-center gap-3 p-4 text-left" onClick={() => onOpen(x)}>
              {icon && <span style={{ color: color ?? 'inherit' }}><Icon name={icon} /></span>}
              <span className="min-w-0"><span className="block font-semibold break-words">{title}</span>{hint && <span className="block text-haze break-words">{hint}</span>}</span>
            </button>
            {onMove && <>
              <button className="w-11 text-haze disabled:opacity-25" disabled={i === 0} aria-label={`Move ${title} up`} onClick={() => onMove(i, i - 1)}>↑</button>
              <button className="w-11 text-haze disabled:opacity-25" disabled={i === items.length - 1} aria-label={`Move ${title} down`} onClick={() => onMove(i, i + 1)}>↓</button>
            </>}
          </li>
        )
      })}
    </ul>
  )
}
const moved = <T,>(list: T[], from: number, to: number) => { const out = [...list]; out.splice(to, 0, ...out.splice(from, 1)); return out }
const upsert = <T extends { id: string }>(list: T[], x: T) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : [...list, x])

function Trackers() {
  const { goals, area, open, today, run } = useData()
  const hint = (g: Goal) => {
    const t = num(targetOn(g, today)), u = g.unit ? ` ${g.unit}` : ''
    if (g.kind === 'steps') return `${g.steps?.filter((s) => s.doneOn).length ?? 0} of ${g.steps?.length ?? 0} steps done`
    if (isWeekly(g)) return `At least ${t}${u} a week${g.aim && g.aim > Number(t) ? `, building to ${g.aim}` : ''}`
    if (g.want === 'atMost' && g.kind !== 'yesno') return `Up to ${t}${u} a ${g.per}`
    return `${g.want === 'atLeast' && g.kind !== 'yesno' ? `${t}${u}, ` : ''}${daysText(g.days)}`
  }
  return <>
    {([['active', 'Active'], ['paused', 'Paused'], ['archived', 'Archived']] as const).map(([status, title]) => {
      const list = goals.filter((g) => g.status === status)
      return list.length > 0 && (
        <section key={status} className="mb-7">
          <h2 className="mb-3 text-xl">{title}</h2>
          <Rows items={list} show={(g) => ({ title: g.name, hint: hint(g), icon: g.icon ?? iconFor(g.name) ?? area(g.area).icon, color: area(g.area).color })} onOpen={(goal) => open({ type: 'edit', goal })}
            onMove={status === 'active' ? (a, b) => run('Order saved', act(async () => {
              const all = [...moved(list, a, b), ...goals.filter((g) => g.status !== 'active')]
              await db.goals.bulkPut(all.map((g, i) => ({ ...g, order: i + 1 })))
            })) : undefined} />
        </section>
      )
    })}
    <button className="key w-full" onClick={() => open({ type: 'add' })}>Add a tracker</button>
  </>
}

function Areas() {
  const { settings, goals, run } = useData()
  const [edit, setEdit] = useState<Area>()
  return <>
    <Rows items={settings.areas} show={(a) => ({ title: a.name, hint: plural(goals.filter((g) => g.area === a.id && g.status === 'active').length, 'tracker'), icon: a.icon, color: a.color })}
      onOpen={setEdit} onMove={(a, b) => run('Order saved', saveSettings((s) => ({ areas: moved(s.areas, a, b) })))} />
    <button className="key mt-4 w-full" onClick={() => setEdit({ id: newId(), name: '', color: COLORS.find((c) => !settings.areas.some((a) => a.color === c)) ?? COLORS[0], icon: 'star' })}>Add a life area</button>
    {edit && <AreaForm key={edit.id} start={edit} onClose={() => setEdit(undefined)} />}
  </>
}
function AreaForm({ start, onClose }: { start: Area; onClose: () => void }) {
  const { settings, goals, events, run } = useData()
  const [a, setA] = useState(start)
  const others = settings.areas.filter((x) => x.id !== a.id)
  const exists = others.length < settings.areas.length
  const used = goals.some((g) => g.area === a.id) || events.some((e) => e.area === a.id)
  const [moveTo, setMoveTo] = useState<string>()
  const [removing, setRemoving] = useState(false)
  return (
    <Sheet title={exists ? 'Edit life area' : 'New life area'} onClose={onClose} style={tone(a)}>
      <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); if (a.name.trim()) { onClose(); run('Saved', saveSettings((s) => ({ areas: upsert(s.areas, { ...a, name: a.name.trim() }) }))) } }}>
        <Field label="Name"><input className="field" value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} /></Field>
        <div><p className="mb-2 font-semibold">Color</p>
          <div className="grid grid-cols-6 gap-2" role="group" aria-label="Color">
            {COLORS.map((c) => <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={c === a.color} className="min-h-12 rounded-xl" style={{ background: c, boxShadow: c === a.color ? 'inset 0 0 0 3px #000, 0 0 0 2px #f3f2ef' : undefined }} onClick={() => setA({ ...a, color: c })} />)}
          </div>
          <label className="mt-3 flex items-center justify-between">Or any color<input type="color" className="h-12 w-24 rounded-xl bg-well" value={a.color} onChange={(e) => setA({ ...a, color: e.target.value })} /></label>
        </div>
        <div><p className="mb-2 font-semibold">Icon</p><IconPicker value={a.icon} onPick={(icon) => setA({ ...a, icon })} /></div>
        <button className="key w-full" disabled={!a.name.trim()}>Save</button>
      </form>
      {exists && others.length > 0 && (!removing ? <button className="key-quiet mt-3 w-full" onClick={() => (used ? setRemoving(true) : (onClose(), run(`${start.name} deleted`, deleteArea(start, others[0].id))))}>Delete this area</button> : (
        <div className="mt-5 grid gap-3 rounded-xl bg-well p-4">
          <p>Where should its trackers and XP go? Nothing you’ve earned is lost.</p>
          <Picks label="Move to" value={moveTo} onPick={setMoveTo} options={others.map((o) => [o.id, o.name])} />
          <button className="key" disabled={!moveTo} onClick={() => { onClose(); run(`${start.name} deleted`, deleteArea(start, moveTo!)) }}>Move and delete</button>
        </div>
      ))}
    </Sheet>
  )
}

function Xp() {
  const { settings, events, run } = useData()
  const [d, setD] = useState(settings.difficulties)
  const [xp, setXp] = useState(settings.xp)
  const [curve, setCurve] = useState({ base: settings.curve.base, grow: settings.curve.grow })
  const [names, setNames] = useState(settings.levelNames.join('\n'))
  const card = 'grid gap-3 rounded-2xl bg-slab p-4'
  return (
    <form className="grid gap-7" onSubmit={(e) => {
      e.preventDefault()
      const changed = curve.base !== settings.curve.base || curve.grow !== settings.curve.grow
      run('Saved. Applies from now on.', saveSettings((s) => ({
        difficulties: d.map((x) => ({ ...x, name: x.name.trim() || 'Unnamed' })), xp, levelNames: names.split('\n').map((n) => n.trim()).filter(Boolean),
        curve: changed ? changeCurve(s, events, curve.base, curve.grow) : s.curve,
      })))
    }}>
      <section><h2 className="mb-3 text-xl">XP for each win</h2><div className={card}>
        {d.map((x, i) => (
          <div key={x.id} className="flex items-center gap-2">
            <input className="field" aria-label="Difficulty name" value={x.name} onChange={(e) => setD(d.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} />
            <input className="field !w-24 text-right" inputMode="numeric" aria-label={`XP for ${x.name}`} value={x.xp} onChange={(e) => setD(d.map((y, j) => (j === i ? { ...y, xp: Math.min(100000, parseInt(e.target.value.replace(/\D/g, '') || '0', 10)) } : y)))} />
            {d.length > 1 && <button type="button" className="min-h-11 px-1 underline" aria-label={`Remove ${x.name}`} onClick={() => setD(d.filter((_, j) => j !== i))}>Remove</button>}
          </div>
        ))}
        <button type="button" className="key-quiet" onClick={() => setD([...d, { id: newId(), name: '', xp: 60 }])}>Add a difficulty</button>
      </div></section>
      <section><h2 className="mb-3 text-xl">XP for the rest</h2><div className={card}>
        <NumberField label="Finishing a week’s target" value={xp.week} onChange={(week) => setXp({ ...xp, week })} />
        <NumberField label="A step in a big goal" value={xp.step} onChange={(step) => setXp({ ...xp, step })} />
        <NumberField label="Achieving a big goal" value={xp.achieved} onChange={(achieved) => setXp({ ...xp, achieved })} />
        <NumberField label="Reaching a milestone" value={xp.milestone} onChange={(milestone) => setXp({ ...xp, milestone })} />
        <NumberField label="Beating boredom" value={xp.bored} onChange={(bored) => setXp({ ...xp, bored })} />
      </div></section>
      <section><h2 className="mb-3 text-xl">Levels</h2><div className={card}>
        <NumberField label="XP for the first level" min={1} value={curve.base} onChange={(base) => setCurve({ ...curve, base })} />
        <NumberField label="Extra XP for each one after" value={curve.grow} onChange={(grow) => setCurve({ ...curve, grow })} />
        <Field label="Level names" hint="One on each line, starting at level 1. The last one is used from there up."><textarea className="field" rows={10} value={names} onChange={(e) => setNames(e.target.value)} /></Field>
      </div></section>
      <p className="text-haze">Changes count from now on. XP and levels you’ve earned stay as they are.</p>
      <button className="key w-full">Save changes</button>
    </form>
  )
}

export function SlipPicks({ value, onChange }: { value: SlipRule; onChange: (r: SlipRule) => void }) {
  return (
    <div className="grid gap-2">
      <Picks stack label="When you slip" value={value.onSlip} onPick={(onSlip) => onChange({ ...value, onSlip })} options={[['reset', 'Streak starts over'], ['drop', 'Streak loses a few days'], ['keep', 'Streak stays, slip is noted']]} />
      {value.onSlip === 'drop' && <NumberField label="Days lost" min={1} value={value.dropBy} onChange={(n) => onChange({ ...value, dropBy: Math.round(n) })} />}
    </div>
  )
}
function Streaks() {
  const { settings, today, run } = useData()
  const [slipRule, setSlip] = useState(settings.slipRule)
  const was = settings.gapRules.at(-1)?.onGap ?? 'pause'
  const [gap, setGap] = useState(was)
  const [adds, setAdds] = useState(settings.weekAdds)
  const [triggers, setTriggers] = useState(settings.triggers.join('\n'))
  const [blockers, setBlockers] = useState(settings.blockers.join('\n'))
  const lines = (t: string) => [...new Set(t.split('\n').map((x) => x.trim()).filter(Boolean))]
  return (
    <form className="grid gap-7" onSubmit={(e) => {
      e.preventDefault()
      run('Saved. Applies from now on.', saveSettings((s) => ({
        slipRule, weekAdds: Math.round(adds), triggers: lines(triggers), blockers: lines(blockers),
        gapRules: gap === was ? s.gapRules : [...s.gapRules.filter((r) => r.from !== today), { from: today, onGap: gap }],
      })))
    }}>
      <section><h2 className="mb-3 text-xl">When you slip</h2><SlipPicks value={slipRule} onChange={setSlip} /></section>
      <section><h2 className="mb-3 text-xl">When a day isn’t logged</h2><Picks stack label="Not logged" value={gap} onPick={setGap} options={[['pause', 'Streak pauses and waits'], ['reset', 'Streak starts over']]} /><p className="mt-2 text-haze">You always have two days to go back and fill it in. Rest days never count.</p></section>
      <section><h2 className="mb-3 text-xl">Weekly targets</h2><NumberField label="Streak days for a full week" min={1} value={adds} onChange={setAdds} /></section>
      <section className="grid gap-4"><h2 className="text-xl">Reasons to pick from</h2>
        <Field label="What set off a slip" hint="One on each line."><textarea className="field" rows={7} value={triggers} onChange={(e) => setTriggers(e.target.value)} /></Field>
        <Field label="What got in the way of a habit" hint="One on each line."><textarea className="field" rows={7} value={blockers} onChange={(e) => setBlockers(e.target.value)} /></Field>
      </section>
      <p className="text-haze">Changes count from now on. Past streaks and slips stay as they were. Trackers can have their own slip rule.</p>
      <button className="key w-full">Save changes</button>
    </form>
  )
}

const KIND_NAMES: Record<ConditionKind, string> = { streak: 'Streak days', wins: 'Wins', weeks: 'Full weeks', xp: 'XP earned', level: 'Level' }
function ConditionForm({ value: c, kinds, onChange }: { value: Condition; kinds: ConditionKind[]; onChange: (c: Condition) => void }) {
  const { goals, settings } = useData()
  const list = goals.filter((g) => g.status !== 'archived' && (c.kind !== 'weeks' || isWeekly(g)) && (c.kind !== 'streak' || (g.kind !== 'steps' && !g.trend)))
  return (
    <div className="grid gap-3">
      <Picks label="What counts" value={c.kind} onPick={(kind) => onChange({ kind, count: c.count, area: c.area })} options={kinds.map((k) => [k, KIND_NAMES[k]])} />
      <NumberField label="How many" min={1} value={c.count} onChange={(n) => onChange({ ...c, count: Math.max(1, Math.round(n)) })} />
      <label className="block"><span className="mb-1.5 block">Counting</span>
        <select className="field" value={c.goalId ? `g${c.goalId}` : c.area ? `a${c.area}` : ''} onChange={(e) => { const v = e.target.value; onChange({ kind: c.kind, count: c.count, goalId: v[0] === 'g' ? v.slice(1) : undefined, area: v[0] === 'a' ? v.slice(1) : undefined }) }}>
          <option value="">{c.kind === 'streak' ? 'Any tracker' : 'Everything'}</option>
          <optgroup label="Life areas">{settings.areas.map((a) => <option key={a.id} value={`a${a.id}`}>{a.name}</option>)}</optgroup>
          {c.kind !== 'level' && <optgroup label="Trackers">{list.map((g) => <option key={g.id} value={`g${g.id}`}>{g.name}</option>)}</optgroup>}
        </select>
      </label>
    </div>
  )
}

function Badges() {
  const { settings, goals, area } = useData()
  const [edit, setEdit] = useState<Badge>()
  return <>
    <Rows items={settings.badges} show={(b) => ({ title: b.name, hint: `${describe(b.when, goals, area)}, +${b.xp} XP`, icon: b.icon })} onOpen={setEdit} />
    <button className="key mt-4 w-full" onClick={() => setEdit({ id: newId(), name: '', icon: 'star', when: { kind: 'wins', count: 50 }, xp: 50 })}>Create a badge</button>
    {edit && <BadgeForm key={edit.id} start={edit} onClose={() => setEdit(undefined)} />}
  </>
}
function BadgeForm({ start, onClose }: { start: Badge; onClose: () => void }) {
  const { settings, run } = useData()
  const [b, setB] = useState(start)
  return (
    <Sheet title={settings.badges.some((x) => x.id === b.id) ? 'Edit badge' : 'New badge'} onClose={onClose}>
      <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); if (b.name.trim()) { onClose(); run('Badge saved', saveSettings((s) => ({ badges: upsert(s.badges, { ...b, name: b.name.trim() }) }))) } }}>
        <Field label="Name"><input className="field" value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} /></Field>
        <div><p className="mb-2 font-semibold">Earned by</p><ConditionForm value={b.when} kinds={['streak', 'wins', 'weeks', 'xp', 'level']} onChange={(when) => setB({ ...b, when })} /></div>
        <NumberField label="Bonus XP" value={b.xp} onChange={(xp) => setB({ ...b, xp })} />
        <div><p className="mb-2 font-semibold">Icon</p><IconPicker value={b.icon} onPick={(icon) => setB({ ...b, icon })} /></div>
        <button className="key w-full" disabled={!b.name.trim()}>Save badge</button>
      </form>
      {settings.badges.some((x) => x.id === b.id) && <button className="key-quiet mt-3 w-full" onClick={() => { onClose(); run('Badge removed. Ones you’ve earned stay.', saveSettings((s) => ({ badges: s.badges.filter((x) => x.id !== b.id) }))) }}>Stop awarding it</button>}
    </Sheet>
  )
}

function Quests() {
  const { settings, goals, area, today } = useData()
  const [edit, setEdit] = useState<Quest>()
  return <>
    <Rows items={settings.quests} show={(q) => ({ title: q.name, hint: `${q.doneOn ? 'Complete. ' : ''}${describe(q.when, goals, area)} in ${plural(q.weeks, 'week')}${q.unlock ? `, unlocks ${q.unlock}` : ''}` })} onOpen={setEdit} />
    {settings.quests.length === 0 && <p className="text-haze">A quest is a challenge with an end date. For example, 10 wins on No junk food in 2 weeks unlocks a night out.</p>}
    <button className="key mt-4 w-full" onClick={() => setEdit({ id: newId(), name: '', when: { kind: 'wins', count: 10 }, weeks: 2, startedOn: today, xp: 150 })}>Create a quest</button>
    {edit && <QuestForm key={edit.id} start={edit} onClose={() => setEdit(undefined)} />}
  </>
}
export function QuestForm({ start, onClose }: { start: Quest; onClose: () => void }) {
  const { settings, run, today } = useData()
  const [q, setQ] = useState(start)
  const exists = settings.quests.some((x) => x.id === q.id)
  const put = (x: Quest, label: string) => { onClose(); run(label, saveSettings((s) => ({ quests: upsert(s.quests, { ...x, name: x.name.trim(), unlock: x.unlock?.trim() || undefined }) }))) }
  return (
    <Sheet title={exists ? 'Edit quest' : 'New quest'} onClose={onClose}>
      <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); if (q.name.trim()) put(q, 'Quest saved') }}>
        <Field label="Name"><input className="field" value={q.name} placeholder="Clear evenings" onChange={(e) => setQ({ ...q, name: e.target.value })} /></Field>
        <div><p className="mb-2 font-semibold">If I get</p><ConditionForm value={q.when} kinds={['wins', 'weeks', 'xp']} onChange={(when) => setQ({ ...q, when })} /></div>
        <NumberField label="Within" min={1} value={q.weeks} unit="weeks" onChange={(n) => setQ({ ...q, weeks: Math.max(1, Math.round(n)) })} />
        <Field label="Then I unlock" hint="Optional. Anything you like."><input className="field" value={q.unlock ?? ''} placeholder="A night out" onChange={(e) => setQ({ ...q, unlock: e.target.value })} /></Field>
        <NumberField label="Bonus XP" value={q.xp} onChange={(xp) => setQ({ ...q, xp })} />
        <button className="key w-full" disabled={!q.name.trim()}>{exists ? 'Save quest' : 'Start quest'}</button>
      </form>
      {exists && <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="key-quiet" onClick={() => put({ ...q, id: newId(), startedOn: today, doneOn: undefined }, 'Quest started again')}>Run it again</button>
        <button className="key-quiet" onClick={() => { onClose(); run('Quest removed', saveSettings((s) => ({ quests: s.quests.filter((x) => x.id !== q.id) }))) }}>Remove</button>
      </div>}
    </Sheet>
  )
}

function Rewards() {
  const { settings, run } = useData()
  const [edit, setEdit] = useState<Reward>()
  const exists = edit && settings.rewards.some((r) => r.id === edit.id)
  return <>
    <Rows items={settings.rewards} show={(r) => ({ title: r.name, hint: `${r.cost.toLocaleString()} XP` })} onOpen={setEdit} />
    <button className="key mt-4 w-full" onClick={() => setEdit({ id: newId(), name: '', cost: 500 })}>Add a reward</button>
    {edit && (
      <Sheet title={exists ? 'Edit reward' : 'New reward'} onClose={() => setEdit(undefined)}>
        <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); if (edit.name.trim()) { setEdit(undefined); run('Reward saved', saveSettings((s) => ({ rewards: upsert(s.rewards, { ...edit, name: edit.name.trim() }) }))) } }}>
          <Field label="Name"><input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <NumberField label="Cost" unit="XP" value={edit.cost} onChange={(cost) => setEdit({ ...edit, cost })} />
          <button className="key w-full" disabled={!edit.name.trim()}>Save reward</button>
        </form>
        {exists && <button className="key-quiet mt-3 w-full" onClick={() => { setEdit(undefined); run('Reward removed', saveSettings((s) => ({ rewards: s.rewards.filter((r) => r.id !== edit.id) }))) }}>Remove</button>}
      </Sheet>
    )}
  </>
}

function Bored() {
  const { settings, run } = useData()
  const [ideas, setIdeas] = useState(settings.bored.ideas.join('\n'))
  const [minutes, setMinutes] = useState(settings.bored.minutes)
  return (
    <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); run('Saved', saveSettings((s) => ({ bored: { ...s.bored, minutes, ideas: ideas.split('\n').map((x) => x.trim()).filter(Boolean) } }))) }}>
      <Field label="Quick things to do instead" hint="One on each line. Keep them easy enough to start on a bad night."><textarea className="field" rows={12} value={ideas} onChange={(e) => setIdeas(e.target.value)} /></Field>
      <NumberField label="Timer" unit="minutes" min={1} value={minutes} onChange={setMinutes} />
      <button className="key w-full">Save changes</button>
    </form>
  )
}

export function PaceRows({ pace, areas, onChange }: { pace: Settings['pace']; areas: Area[]; onChange: (p: Settings['pace']) => void }) {
  return (
    <div className="grid gap-5">
      {areas.map((a) => {
        const p = pace[a.id] ?? calmPace
        const set = (next: Partial<Pace>) => onChange({ ...pace, [a.id]: { ...p, ...next } })
        return (
          <div key={a.id} style={tone(a)}>
            <h3 className="mb-2" style={{ color: 'var(--tone)' }}>{a.name}</h3>
            <div className="grid gap-2">
              <Picks label={`${a.name} pace`} value={p.gradual} onPick={(gradual) => set({ gradual })} options={[[true, 'Build up gradually'], [false, 'Full target now']]} />
              {p.gradual && <Picks label={`${a.name} intensity`} value={p.intense} onPick={(intense) => set({ intense })} options={[[false, 'Easy'], [true, 'Intense']]} />}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function SettingsPage() {
  const { settings, today, toast, run } = useData()
  const file = useRef<HTMLInputElement>(null)
  const [found, setFound] = useState<{ state: State; exportedAt?: string } | null>(null)
  const [problem, setProblem] = useState('')
  const part = (title: string, body: ReactNode) => <section><h2 className="mb-3 text-xl">{title}</h2>{body}</section>
  return (
    <div className="grid gap-8">
      {part('Backup', <>
        <p className="mb-3 text-haze">Your data is only on this device. Save a copy somewhere safe, such as iCloud Drive.</p>
        <button className="key w-full" onClick={async () => { if (await saveFile(await makeBackup(), `life-backup-${today}.json`)) toast('Backup saved') }}>Save a backup</button>
        <button className="key-quiet mt-2 w-full" onClick={() => file.current!.click()}>Restore from a backup</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          setFound(null); setProblem('')
          try { setFound(readBackup(await f.text(), today)) } catch (err) { setProblem((err as Error).message) }
        }} />
        {problem && <p role="alert" className="mt-3 rounded-xl bg-slab p-4">{problem}</p>}
        {found && (
          <div role="alert" className="mt-3 rounded-xl bg-slab p-4">
            <p>This backup has {plural(found.state.goals.length, 'tracker')} and {plural(found.state.entries.length, 'check-in')}{found.exportedAt && `, saved ${formatDay(found.exportedAt.slice(0, 10), { month: 'long', day: 'numeric', year: 'numeric' })}`}. Restoring replaces everything in the app now.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="key" onClick={async () => { await restoreBackup(found.state); setFound(null); toast('Backup restored') }}>Replace and restore</button>
              <button className="key-quiet" onClick={() => setFound(null)}>Cancel</button>
            </div>
          </div>
        )}
        {<OldCopyLink />}
      </>)}
      {part('When does your day end?', <Picks label="Day ends" value={settings.dayEndHour} onPick={(dayEndHour) => run('Saved', saveSettings({ dayEndHour }))} options={DAY_ENDS} />)}
      {part('Weights in', <Picks label="Weight unit" value={settings.weightUnit} onPick={(weightUnit) => run('Saved', saveSettings({ weightUnit }))} options={[['lb', 'Pounds'], ['kg', 'Kilograms']]} />)}
      {part('Pace', <>
        <p className="mb-4 text-haze">Easy offers a step up after two good weeks, intense after one.</p>
        <PaceRows areas={settings.areas} pace={settings.pace} onChange={(pace) => saveSettings({ pace })} />
      </>)}
    </div>
  )
}
function OldCopyLink() {
  const { toast } = useData()
  return <button className="mt-2 min-h-11 text-haze underline" onClick={async () => {
    const copy = await db.safety.get('before-v2')
    if (!copy) toast('There is no pre-upgrade copy on this device')
    else if (await saveFile(copy.json, 'life-backup-before-upgrade.json')) toast('Copy saved')
  }}>Save the copy from before the upgrade</button>
}
