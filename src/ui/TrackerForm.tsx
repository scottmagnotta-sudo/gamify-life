import { useState } from 'react'
import type { Goal, Kind, LogKind, SlipRule } from '../types'
import { saveGoal, setStatus } from '../actions'
import { newId } from '../db'
import { blankGoal } from '../logic/create'
import { iconFor, isQuit } from '../logic/ideas'
import { numberAt, setNumber, targetFrom } from '../logic/stats'
import { SlipPicks } from './Edit'
import { DayPicker, Field, IconPicker, NumberField, Picks, Sheet, parseNum, tone, useData } from './shared'

const KINDS: [Kind, string][] = [
  ['yesno', 'Yes or no'], ['count', 'Count'], ['amount', 'Amount'], ['timer', 'Timer'], ['rating', 'Rating'], ['checklist', 'Checklist'], ['journal', 'Journal'], ['steps', 'Big goal'],
]
const NUMERIC: Kind[] = ['count', 'amount', 'timer']

/** Builds a tracker from scratch, or edits one. */
export function TrackerForm({ start, onClose }: { start: Goal; onClose: () => void }) {
  const { goals, entriesOf, today, settings, area, run, open } = useData()
  const saved = goals.find((g) => g.id === start.id)
  const locked = !!saved && entriesOf(saved).length > 0
  const [g, setG] = useState<Goal>(start)
  const set = (patch: Partial<Goal>) => setG((x) => ({ ...x, ...patch }))
  const [target, setTarget] = useState(numberAt(start.targets, targetFrom(start, today), start.want === 'atMost' ? 0 : 1))
  const [daysMode, setDaysMode] = useState<'every' | 'some' | 'any'>(!start.days ? 'every' : start.days.length ? 'some' : 'any')
  const [days, setDays] = useState(start.days?.length ? start.days : [0, 1, 2, 3, 4])
  const [newItem, setNewItem] = useState('')
  const [milestones, setMilestones] = useState(start.milestones?.join('; ') ?? '')
  const [spend, setSpend] = useState(start.weeklySpend?.toString() ?? '')
  const [more, setMore] = useState(!!start.reason)

  const listKey = g.kind === 'steps' ? 'steps' : 'items'
  const list = g[listKey] ?? []
  const withNew = newItem.trim() ? [...list, { id: newId(), title: newItem.trim() }] : list
  const numeric = NUMERIC.includes(g.kind)
  const weekly = g.per === 'week'
  const canWeek = numeric || (g.kind === 'yesno' && g.want === 'atLeast')
  const hasTarget = (numeric && g.want !== 'any') || (g.kind === 'yesno' && weekly) || (g.kind === 'rating' && g.want === 'atLeast') || g.kind === 'checklist'
  const ready = !!g.name.trim() && !(daysMode === 'some' && !days.length) && !(g.kind === 'checklist' && !withNew.length)

  function pickKind(kind: Kind) {
    // Something being avoided stays that way when how it's logged changes.
    const avoid = (g.want === 'atMost' || (isQuit(g.name) && !g.doing)) && (kind === 'yesno' || NUMERIC.includes(kind))
    set({ kind, per: 'day', by: undefined, trend: undefined, want: avoid ? 'atMost' : kind === 'rating' || kind === 'journal' || kind === 'steps' ? 'any' : 'atLeast', max: kind === 'rating' ? 5 : undefined, unit: kind === 'timer' ? 'minutes' : undefined, logKind: undefined })
    setTarget(avoid ? 0 : kind === 'timer' ? 10 : kind === 'count' ? 5 : 1)
    if (kind === 'steps') setDaysMode('any'); else if (g.kind === 'steps') setDaysMode('every')
  }
  function save() {
    const next: Goal = { ...g, name: g.name.trim(), unit: g.unit?.trim() || undefined, reason: g.reason?.trim() || undefined }
    if (g.want !== 'atMost' && isQuit(next.name)) next.doing = true
    next.by = weekly ? (g.kind === 'yesno' ? 'times' : 'total') : undefined
    const value = g.kind === 'checklist' ? Math.min(target, withNew.length) : g.want === 'atMost' && g.kind === 'yesno' ? 0 : target
    const from = targetFrom(next, today)
    // Only from now on: earlier days keep the target they were judged by.
    if (hasTarget || g.want === 'atMost') { if (!next.targets.length || value !== numberAt(next.targets, from, NaN)) next.targets = setNumber(next.targets, from, value) }
    else next.targets = []
    if (weekly && g.want === 'atLeast') next.aim = Math.max(g.aim ?? target, target); else next.aim = undefined
    next.days = weekly && g.want === 'atLeast' ? undefined : daysMode === 'every' ? undefined : daysMode === 'any' ? [] : days.length === 7 ? undefined : days
    if (g.kind === 'steps') { next.steps = withNew; if (withNew.some((s) => !s.doneOn)) next.achievedOn = undefined } else if (g.kind === 'checklist') next.items = withNew
    next.milestones = g.trend ? milestones.split(/[;\n]/).map(parseNum).filter((n) => n !== undefined) : undefined
    next.weeklySpend = g.want === 'atMost' ? parseNum(spend) || undefined : undefined
    onClose()
    run(saved ? 'Changes saved' : `${next.name} added`, saveGoal(next))
  }
  const status = (s: Goal['status'], label: string) => { onClose(); run(label, setStatus(saved!, s)) }
  const section = 'grid gap-2.5'

  return (
    <Sheet title={saved ? 'Edit tracker' : 'New tracker'} onClose={onClose} style={tone(area(g.area))}>
      <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); if (ready) save() }}>
        <Field label="Name"><input className="field" value={g.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <div className={section}><p className="font-semibold">Life area</p><Picks label="Life area" value={g.area} onPick={(a) => set({ area: a })} options={settings.areas.map((a) => [a.id, a.name])} /></div>

        {locked ? (
          <div className="rounded-xl bg-well p-4">
            <p>How it’s measured stays fixed once you’ve logged something, so your history stays true.</p>
            <button type="button" className="mt-1 min-h-11 underline" onClick={() => open({ type: 'edit', goal: { ...g, ...blankGoal(newId(), g.area, today, goals), name: `${g.name} 2`, kind: g.kind, per: g.per, want: g.want, targets: [], achievedOn: undefined, steps: undefined } })}>Make a copy to change that</button>
          </div>
        ) : <>
          <div className={section}><p className="font-semibold">What do you log?</p><Picks label="What you log" value={g.kind} onPick={pickKind} options={KINDS} /></div>
          {(g.kind === 'yesno' || numeric || g.kind === 'rating') && (
            <div className={section}><p className="font-semibold">What’s a win?</p>
              <Picks label="What a win is" value={g.want} onPick={(want) => set({ want, doing: want !== 'atMost' || undefined, per: g.kind === 'yesno' && want === 'atMost' ? 'day' : g.per, difficulty: want === 'atMost' ? 'hard' : g.difficulty })}
                options={g.kind === 'yesno' ? [['atLeast', 'Doing it'], ['atMost', 'Avoiding it']] : g.kind === 'rating' ? [['any', 'Any rating'], ['atLeast', 'A high enough score']] : [['atLeast', 'Reaching a target'], ['atMost', 'Staying under a limit'], ['any', 'Just logging it']]} />
            </div>
          )}
          {g.want !== 'atMost' && isQuit(g.name) && (g.kind === 'yesno' || numeric) && (
            <div className="rounded-xl bg-well p-4"><p>As it stands, each day you do this counts as a win.</p><button type="button" className="mt-1 min-h-11 underline" onClick={() => { set({ want: 'atMost', per: 'day', trend: undefined, doing: undefined, difficulty: 'hard' }); setTarget(0) }}>Make not doing it the win</button></div>
          )}
          {canWeek && g.want !== 'any' && <div className={section}><p className="font-semibold">Judged</p><Picks label="Judged" value={g.per} onPick={(per) => set({ per })} options={[['day', 'Each day'], ['week', 'Across the week']]} /></div>}
          {g.kind === 'rating' && <NumberField label="Highest score" min={2} value={g.max ?? 5} onChange={(n) => set({ max: Math.min(10, Math.round(n)) })} />}
        </>}

        {(hasTarget || (g.want === 'atMost' && numeric)) && (
          <div className={section}>
            <NumberField label={g.want === 'atMost' ? `Limit per ${g.per}` : g.kind === 'checklist' ? 'Items needed for a win' : g.kind === 'yesno' ? 'Times a week' : `Target per ${g.per}`} min={g.want === 'atMost' ? 0 : 1} value={target} onChange={setTarget} unit={g.unit} />
            {weekly && g.want === 'atLeast' && <NumberField label="Building up to" min={1} value={Math.max(g.aim ?? target, target)} onChange={(aim) => set({ aim })} />}
            {saved && <p className="text-sm text-haze">{weekly ? 'A new number counts from this week.' : 'A new number counts from today.'} Past wins stay as they are.</p>}
          </div>
        )}
        {numeric && <Field label="Unit"><input className="field" value={g.unit ?? ''} placeholder="pages, lb, $" onChange={(e) => set({ unit: e.target.value })} /></Field>}

        {(g.kind === 'checklist' || g.kind === 'steps') && (
          <div className={section}>
            <p className="font-semibold">{g.kind === 'steps' ? 'Steps' : 'Items'}</p>
            {list.map((s) => (
              <div key={s.id} className="flex items-center gap-2">
                {g.kind === 'steps' && <input type="checkbox" className="size-7 shrink-0 accent-chalk" aria-label={`Done: ${s.title}`} checked={!!s.doneOn} onChange={(e) => set({ steps: list.map((x) => (x.id === s.id ? { ...x, doneOn: e.target.checked ? today : undefined } : x)) })} />}
                <input className="field" aria-label="Name" value={s.title} onChange={(e) => set({ [listKey]: list.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)) })} />
                <button type="button" className="min-h-11 px-1 underline" aria-label={`Remove ${s.title}`} onClick={() => set({ [listKey]: list.filter((x) => x.id !== s.id) })}>Remove</button>
              </div>
            ))}
            <div className="flex gap-2">
              <input className="field" aria-label="New one" placeholder={g.kind === 'steps' ? 'A step small enough for this week' : 'Add an item'} value={newItem} onChange={(e) => setNewItem(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); set({ [listKey]: withNew }); setNewItem('') } }} />
              <button type="button" className="key-quiet" onClick={() => { set({ [listKey]: withNew }); setNewItem('') }}>Add</button>
            </div>
          </div>
        )}

        {g.kind !== 'steps' && !(weekly && g.want === 'atLeast') && (
          <div className={section}>
            <p className="font-semibold">Which days?</p>
            <Picks label="Which days" value={daysMode} onPick={setDaysMode} options={[['every', 'Every day'], ['some', 'Certain days'], ['any', 'Whenever']]} />
            {daysMode === 'some' && <DayPicker days={days} onChange={setDays} />}
            <p className="text-sm text-haze">Days you leave out are rest days. They never count against you.</p>
          </div>
        )}
        <div className={section}><p className="font-semibold">Difficulty</p><Picks label="Difficulty" value={g.difficulty} onPick={(d) => set({ difficulty: d })} options={settings.difficulties.map((d) => [d.id, `${d.name}, ${d.xp} XP`])} /></div>

        {!more ? <button type="button" className="key-quiet" onClick={() => setMore(true)}>More options</button> : <>
          <Field label="Your why" hint="In your own words, for the hard moments."><textarea className="field" rows={2} value={g.reason ?? ''} onChange={(e) => set({ reason: e.target.value })} /></Field>
          <div className={section}><p className="font-semibold">Icon</p><IconPicker value={g.icon ?? iconFor(g.name) ?? area(g.area).icon} onPick={(icon) => set({ icon })} /></div>
          {g.kind !== 'steps' && g.kind !== 'journal' && <div className={section}><p className="font-semibold">Record details with it?</p><Picks label="Details" value={g.logKind ?? 'none'} onPick={(k) => set({ logKind: k === 'none' ? undefined : (k as LogKind) })} options={[['none', 'No'], ['workout', 'Workouts'], ['meal', 'Meals'], ['session', 'Time and notes']]} /></div>}
          {g.kind === 'yesno' && g.want === 'atLeast' && !weekly && <div className={section}><p className="font-semibold">Check in</p><Picks label="Check in" value={!!g.lastNight} onPick={(v) => set({ lastNight: v || undefined })} options={[[false, 'The same day'], [true, 'The next morning']]} /></div>}
          {g.kind === 'amount' && g.want === 'any' && <>
            <div className={section}><p className="font-semibold">Show on Today</p><Picks label="Show" value={!g.trend ? 'streak' : g.smooth ? 'smooth' : 'latest'} onPick={(v) => set({ trend: v !== 'streak' || undefined, smooth: v === 'smooth' || undefined })} options={[['streak', 'Streak'], ['latest', 'Latest number'], ['smooth', '7-day average']]} /></div>
            {g.trend && <Field label="Milestones" hint="In the order you’ll reach them, with semicolons between."><input className="field" value={milestones} placeholder="195; 190; 185" onChange={(e) => setMilestones(e.target.value)} /></Field>}
          </>}
          {g.want === 'atMost' && <Field label="What you used to spend on it each week, in dollars"><input className="field" inputMode="decimal" value={spend} onChange={(e) => setSpend(e.target.value)} /></Field>}
          {g.kind !== 'steps' && !g.trend && !(weekly && g.want === 'atLeast') && (
            <div className={section}>
              <p className="font-semibold">When you slip on this one</p>
              <Picks label="Slip rule" value={!!g.slipRule} onPick={(own) => set({ slipRule: own ? { ...settings.slipRule } : undefined })} options={[[false, 'Use my usual rule'], [true, 'Its own rule']]} />
              {g.slipRule && <SlipPicks value={g.slipRule} onChange={(slipRule: SlipRule) => set({ slipRule })} />}
            </div>
          )}
        </>}
        <button className="key w-full" disabled={!ready}>{saved ? 'Save changes' : 'Add tracker'}</button>
      </form>
      {saved && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {saved.status === 'active' ? <button className="key-quiet" onClick={() => status('paused', `${saved.name} paused. Streak safe.`)}>Pause</button>
            : <button className="key-quiet" onClick={() => status('active', `${saved.name} is back on Today`)}>Restart</button>}
          {saved.status !== 'archived' && <button className="key-quiet" onClick={() => status('archived', `${saved.name} archived`)}>Archive</button>}
        </div>
      )}
    </Sheet>
  )
}
