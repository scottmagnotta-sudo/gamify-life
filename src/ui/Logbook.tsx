import { useState, type ReactNode } from 'react'
import type { GameEvent, LogKind } from '../types'
import { relativeDay } from '../logic/days'
import { personalBests } from '../logic/records'
import { LOG_NAMES, Picks, num, plural, tone, useData } from './shared'

type Show = 'wins' | 'journal' | LogKind

export function Logbook() {
  const { goals, entries, logs, events, settings, today, open, area } = useData()
  const [show, setShow] = useState<Show>('wins')
  const [count, setCount] = useState(60)
  const kinds = (['workout', 'meal', 'session'] as const).filter((k) => logs.some((l) => l.kind === k) || goals.some((g) => g.logKind === k && g.status === 'active'))
  const notes = entries.filter((e) => e.note).sort((a, b) => b.day.localeCompare(a.day) || b.at - a.at)
  const options: [Show, string][] = [['wins', 'Wins'], ...(notes.length ? [['journal', 'Notes'] as [Show, string]] : []), ...kinds.map((k): [Show, string] => [k, LOG_NAMES[k].many])]
  const wins = events.filter((e) => e.kind !== 'reward').sort((a, b) => b.day.localeCompare(a.day) || b.at - a.at)
  const shown = logs.filter((l) => l.kind === show).sort((a, b) => b.day.localeCompare(a.day) || b.at - a.at)
  const bests = show === 'workout' ? personalBests(logs) : []
  const minutes = shown.reduce((s, l) => s + (l.minutes ?? 0), 0)
  const goalOf = (id?: string) => goals.find((g) => g.id === id)

  /** Splits a sorted list under a heading for each day. */
  const byDay = <T extends { day: string; id: string }>(list: T[], line: (x: T) => ReactNode) =>
    [...new Set(list.map((x) => x.day))].map((d) => (
      <section key={d} className="mb-5"><h3 className="mb-2 text-haze">{relativeDay(d, today)}</h3><ul className="grid gap-1.5">{list.filter((x) => x.day === d).map((x) => <li key={x.id}>{line(x)}</li>)}</ul></section>
    ))

  return (
    <>
      <h1 className="mb-5 text-4xl leading-none">Log</h1>
      {options.length > 1 && <div className="mb-6"><Picks label="Show" value={show} onPick={setShow} options={options} /></div>}

      {show === 'wins' && <>
        <p className="mb-5 text-haze">{wins.length ? `${plural(events.filter((e) => e.kind === 'win').length, 'win')} so far. Every one stays here.` : 'Your wins will be listed here, and they never go away.'}</p>
        {byDay(wins.slice(0, count), (e: GameEvent) => (
          <div className="flex items-baseline gap-3 rounded-xl bg-slab px-4 py-2.5" style={e.area ? tone(area(e.area)) : undefined}>
            <span className={`min-w-0 flex-1 break-words ${e.kind === 'win' ? '' : 'font-semibold'}`} style={e.kind === 'win' ? undefined : { color: 'var(--tone)' }}>{e.kind === 'badge' ? 'Badge, ' : e.kind === 'quest' ? 'Quest complete: ' : e.kind === 'achieved' ? 'Achieved: ' : ''}{e.title}</span>
            {e.xp > 0 && <span className="figure shrink-0 text-xl" style={{ color: 'var(--tone)' }}>+{e.xp}</span>}
          </div>
        ))}
        {wins.length > count && <button className="key-quiet w-full" onClick={() => setCount(count + 100)}>Show older wins</button>}
      </>}

      {show === 'journal' && byDay(notes, (e) => (
        <button className="w-full rounded-2xl bg-slab p-4 text-left" style={goalOf(e.goalId) && tone(area(goalOf(e.goalId)!.area))} onClick={() => open({ type: 'tracker', goalId: e.goalId })}>
          <span className="block text-sm font-semibold" style={{ color: 'var(--tone)' }}>{goalOf(e.goalId)?.name}{e.trigger ? `, ${e.trigger.toLowerCase()}` : ''}</span><span className="block whitespace-pre-wrap break-words">{e.note}</span>
        </button>
      ))}

      {show !== 'wins' && show !== 'journal' && <>
        {bests.length > 0 && (
          <section className="mb-8"><h2 className="mb-3 text-xl">Heaviest lifts</h2><ul className="grid gap-1.5">
            {bests.map((b) => <li key={b.name} className="flex items-baseline justify-between gap-3 rounded-xl bg-slab px-4 py-3"><span className="min-w-0 break-words">{b.name}<span className="block text-sm text-haze">{relativeDay(b.day, today)}</span></span><span className="figure shrink-0 text-2xl">{num(b.weight, 2)} {settings.weightUnit}{b.reps ? ` × ${b.reps}` : ''}</span></li>)}
          </ul></section>
        )}
        <p className="mb-4 text-haze">{shown.length ? `${plural(shown.length, 'record')}${minutes ? `, ${num(minutes, 0)} minutes` : ''}` : 'Log a tracker on Today, then tap Details to record more.'}</p>
        {byDay(shown, (l) => (
          <button className="w-full rounded-2xl bg-slab p-4 text-left" onClick={() => open({ type: 'log', goalId: l.goalId, day: l.day, logId: l.id })}>
            <span className="block font-semibold break-words">{l.title}</span>
            {l.minutes !== undefined && <span className="block text-haze">{num(l.minutes)} minutes</span>}
            {l.exercises?.map((x, i) => <span key={i} className="mt-1 block break-words"><b>{x.name}</b> {x.sets.map((s) => `${s.reps ?? '?'}${s.weight ? ` × ${s.weight}` : ''}`).join(', ')}</span>)}
            {l.note && <span className="mt-1 block break-words text-haze">{l.note}</span>}
          </button>
        ))}
      </>}
    </>
  )
}
