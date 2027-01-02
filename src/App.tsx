import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Entry, GameEvent } from './types'
import { readState, todayFor } from './db'
import { stats, type Stats } from './logic/stats'
import { DataContext, type AppData, type SheetState } from './ui/shared'
import { Quiz } from './ui/Quiz'
import { Today } from './ui/Today'
import { Progress } from './ui/Progress'
import { Logbook } from './ui/Logbook'
import { Edit } from './ui/Edit'
import { TrackerSheet } from './ui/TrackerSheet'
import { TrackerForm } from './ui/TrackerForm'
import { LogSheet } from './ui/LogSheet'
import { AddSheet } from './ui/AddSheet'
import { BoredSheet } from './ui/BoredSheet'
import { Celebrate } from './ui/Celebrate'

const TABS = [['today', 'Today'], ['progress', 'Progress'], ['logbook', 'Log'], ['edit', 'Edit']] as const
type Tab = (typeof TABS)[number][0]
const NO_AREA = { id: '', name: 'No area', color: '#b9bdc2', icon: 'star' }

export function App() {
  const [error, setError] = useState('')
  const data = useLiveQuery(() => readState().catch((e: Error) => { setError(e.message); return undefined }), [])
  const [tab, setTab] = useState<Tab>('today')
  const [sheet, open] = useState<SheetState | null>(null)
  const [note, setNote] = useState<{ text: string; actions: { label: string; do: () => void }[] } | null>(null)
  const [party, setParty] = useState<GameEvent[]>([])
  const timer = useRef(0)
  const toast = useCallback<AppData['toast']>((text, actions = []) => {
    clearTimeout(timer.current)
    setNote({ text, actions })
    timer.current = window.setTimeout(() => setNote(null), 6000)
  }, [])
  const run = useCallback<AppData['run']>(async (label, action, more) => {
    const { earned, undo } = await action
    const xp = earned.reduce((s, e) => s + e.xp, 0)
    // Small badges are mentioned in passing; only the big moments take over the screen.
    const small = earned.filter((e) => e.kind === 'badge' && e.xp < 25)
    const said = small.length ? `${label}. ${small.length === 1 ? `Badge: ${small[0].title}` : `${small.length} badges`}` : label
    toast(xp ? `+${xp} XP  ${said}` : said, [...(more ? [more] : []), { label: 'Undo', do: undo }])
    setParty(earned.filter((e) => ['quest', 'achieved', 'milestone'].includes(e.kind) || (e.kind === 'level' && !e.area) || (e.kind === 'badge' && e.xp >= 25)))
  }, [toast])

  // Notice when the day rolls over, including when the phone wakes up.
  const [, tick] = useState(0)
  useEffect(() => {
    const t = () => tick((n) => n + 1)
    const id = setInterval(t, 30000)
    document.addEventListener('visibilitychange', t)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', t) }
  }, [])

  const today = data && todayFor(data.settings)
  const ctx = useMemo(() => {
    if (!data || !today) return null
    const byGoal = new Map<string, Entry[]>()
    for (const e of data.entries) { const l = byGoal.get(e.goalId); if (l) l.push(e); else byGoal.set(e.goalId, [e]) }
    const cache = new Map<string, Stats>()
    const entriesOf: AppData['entriesOf'] = (g) => byGoal.get(g.id) ?? []
    return {
      ...data, today, open, toast, run, entriesOf,
      area: (id) => data.settings.areas.find((a) => a.id === id) ?? { ...NO_AREA, id },
      statsOf: (g) => {
        if (!cache.has(g.id)) cache.set(g.id, stats(g, entriesOf(g), data.events, data.settings, today))
        return cache.get(g.id)!
      },
    } satisfies AppData
  }, [data, today, toast, run])

  if (error) return (
    <main className="mx-auto max-w-lg p-6 pt-20">
      <h1 className="text-3xl">Your data couldn’t be opened</h1>
      <p className="mt-3 text-haze">Nothing was changed. If private browsing is on, open the app in a normal window or from your home screen. Details: {error}</p>
    </main>
  )
  if (!ctx) return null
  if (!ctx.settings.setUp) return <DataContext value={ctx}><Quiz /></DataContext>

  const close = () => open(null)
  if (sheet?.type === 'ideas') return <DataContext value={ctx}><Quiz onClose={() => { close(); scrollTo(0, 0) }} /></DataContext>
  return (
    <DataContext value={ctx}>
      <main className="mx-auto max-w-lg px-4 pb-40" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.25rem)' }}>
        {tab === 'today' && <Today />}
        {tab === 'progress' && <Progress />}
        {tab === 'logbook' && <Logbook />}
        {tab === 'edit' && <Edit />}
      </main>
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 z-20 mx-auto max-w-lg px-4" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 4.75rem)' }}>
        {note && !sheet && (
          <div className="pointer-events-auto flex min-h-14 items-center gap-1.5 rounded-2xl border border-edge bg-well p-1.5 pl-4 font-semibold">
            <span className="min-w-0 flex-1 break-words">{note.text}</span>
            {note.actions.map((a) => <button key={a.label} className="min-h-11 shrink-0 px-2.5 underline" onClick={() => { a.do(); setNote(null) }}>{a.label}</button>)}
          </div>
        )}
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-well bg-floor" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto flex max-w-lg items-center px-2">
          {TABS.map(([id, label]) => (
            <button key={id} onClick={() => { setTab(id); scrollTo(0, 0) }} aria-current={tab === id ? 'page' : undefined}
              className={`-mt-px min-h-16 flex-1 border-t-2 text-[.95rem] font-semibold ${tab === id ? 'border-chalk' : 'border-transparent text-haze'}`}>{label}</button>
          ))}
          <button className="key ml-1 !px-4" onClick={() => open({ type: 'add' })}>Add</button>
        </div>
      </nav>
      {sheet?.type === 'tracker' && <TrackerSheet key={sheet.goalId} {...sheet} onClose={close} />}
      {sheet?.type === 'log' && <LogSheet {...sheet} onClose={close} />}
      {sheet?.type === 'add' && <AddSheet onClose={close} />}
      {sheet?.type === 'edit' && <TrackerForm key={sheet.goal.id} start={sheet.goal} onClose={close} />}
      {sheet?.type === 'bored' && <BoredSheet onClose={close} />}
      {party.length > 0 && <Celebrate key={party[0].id} events={party} onDone={() => setParty([])} />}
    </DataContext>
  )
}
