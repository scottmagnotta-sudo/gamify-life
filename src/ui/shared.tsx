import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Area, Condition, Day, Entry, Goal, LogKind, State } from '../types'
import type { Outcome } from '../actions'
import type { Stats } from '../logic/stats'
import { Icon, ICONS } from './icons'

export type SheetState =
  | { type: 'tracker'; goalId: string; day?: Day }
  | { type: 'log'; goalId: string; day: Day; entryId?: string; logId?: string }
  | { type: 'add' }
  | { type: 'edit'; goal: Goal }
  | { type: 'bored' }
  | { type: 'ideas' }

export interface AppData extends State {
  today: Day
  area: (id: string) => Area
  entriesOf: (g: Goal) => Entry[]
  statsOf: (g: Goal) => Stats
  open: (s: SheetState | null) => void
  toast: (text: string, actions?: { label: string; do: () => void }[]) => void
  /** Runs an action, then says what it earned and offers undo. */
  run: (label: string, action: Promise<Outcome>, more?: { label: string; do: () => void }) => Promise<void>
}
export const DataContext = createContext<AppData>(null!)
export const useData = () => useContext(DataContext)

export const LOG_NAMES: Record<LogKind, { one: string; many: string; add: string }> = {
  workout: { one: 'workout', many: 'Workouts', add: 'Record a workout' },
  meal: { one: 'meal', many: 'Meals', add: 'Record a meal' },
  session: { one: 'session', many: 'Sessions', add: 'Record a session' },
}
export const tone = (a: Pick<Area, 'color'>) => ({ '--tone': a.color }) as CSSProperties
export const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : many}`
export const num = (n: number, digits = 1) => n.toLocaleString(undefined, { maximumFractionDigits: digits })
export const parseNum = (s: string) => { const n = parseFloat(s.replace(/,/g, '')); return Number.isFinite(n) && n >= 0 ? n : undefined }

export function Sheet({ title, onClose, children, style }: { title: string; onClose: () => void; children: ReactNode; style?: CSSProperties }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = '' }
  }, [])
  return (
    <dialog ref={ref} className="sheet" style={style} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === ref.current) onClose() }}>
      <div className="p-5">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="min-w-0 pt-1 break-words text-2xl leading-tight" tabIndex={-1} autoFocus style={{ outline: 'none' }}>{title}</h2>
          <button className="key-quiet !min-h-11 shrink-0" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="block">
    <span className="mb-1.5 block font-semibold">{label}</span>
    {children}
    {hint && <span className="mt-1.5 block text-sm text-haze">{hint}</span>}
  </label>
)

export function Picks<T extends string | number | boolean>({ label, options, value, onPick, stack }: {
  label: string; options: [T, string][]; value: T | undefined; onPick: (v: T) => void; stack?: boolean
}) {
  return (
    <div role="group" aria-label={label} className={stack ? 'grid gap-2' : 'flex flex-wrap gap-2'}>
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" className="pick" aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>
      ))}
    </div>
  )
}

export function Stepper({ label, value, onChange, min = 0, max = 999 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  // While typing, keep the raw text so the box can be empty for a moment.
  const [draft, setDraft] = useState<string | null>(null)
  const set = (n: number) => { setDraft(null); onChange(Math.min(max, Math.max(min, n))) }
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" className="key-quiet !min-w-13 text-2xl" aria-label={`Less: ${label}`} onClick={() => set(value - 1)}>−</button>
      <input className="field !w-20 !px-1 text-center figure text-2xl" inputMode="numeric" aria-label={label} value={draft ?? value}
        onFocus={(e) => e.target.select()} onBlur={() => setDraft(null)}
        onChange={(e) => { const t = e.target.value.replace(/\D/g, ''); if (t) set(Number(t)); setDraft(t) }} />
      <button type="button" className="key-quiet !min-w-13 text-2xl" aria-label={`More: ${label}`} onClick={() => set(value + 1)}>+</button>
    </div>
  )
}

export const withUnit = (n: number, unit?: string) => (unit === '$' ? `$${num(n, 2)}` : `${num(n)}${unit ? ` ${unit}` : ''}`)

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const daysText = (days?: number[]) =>
  !days || days.length === 7 ? 'Every day' : days.join() === '0,1,2,3,4' ? 'Weekdays' : days.map((d) => DAY_NAMES[d]).join(', ')

export const DayPicker = ({ days, onChange }: { days: number[]; onChange: (d: number[]) => void }) => (
  <div role="group" aria-label="Days" className="grid grid-cols-7 gap-1.5">
    {DAY_NAMES.map((n, d) => (
      <button key={n} type="button" className="pick !px-0 text-center text-sm" aria-pressed={days.includes(d)}
        onClick={() => onChange(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort())}>{n}</button>
    ))}
  </div>
)

export function NumberField({ label, value, onChange, unit, min = 0 }: { label: string; value: number; onChange: (n: number) => void; unit?: string; min?: number }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className="flex items-center justify-between gap-3">
      <span className="min-w-0">{label}</span>
      <span className="flex shrink-0 items-center gap-2">
        <input className="field !w-24 text-right" inputMode="decimal" value={draft ?? value} onFocus={(e) => e.target.select()} onBlur={() => setDraft(null)}
          onChange={(e) => { setDraft(e.target.value); const n = parseNum(e.target.value); if (n !== undefined) onChange(Math.max(min, n)) }} />
        {unit && <span className="text-haze">{unit}</span>}
      </span>
    </label>
  )
}

export const COLORS = ['#e0744c', '#d3a94a', '#9fae5b', '#6fb39a', '#5fb0b8', '#7fa9cf', '#8f93d6', '#b48ac9', '#c98aa0', '#d96a6a', '#b8977a', '#b9bdc2']
export const IconPicker = ({ value, onPick }: { value: string; onPick: (i: string) => void }) => (
  <div>
    <div role="group" aria-label="Icon" className="grid grid-cols-7 gap-1.5">
      {Object.keys(ICONS).map((i) => (
        <button key={i} type="button" className="pick grid place-items-center !px-0" aria-label={i} aria-pressed={i === value} onClick={() => onPick(i)}><Icon name={i} /></button>
      ))}
    </div>
    <input className="field mt-2" aria-label="Or type an emoji" placeholder="Or type an emoji" value={ICONS[value] ? '' : value}
      onChange={(e) => onPick([...e.target.value].slice(0, 4).join('') || 'star')} />
  </div>
)

export function describe(c: Condition, goals: Goal[], area: (id: string) => Area): string {
  const g = goals.find((x) => x.id === c.goalId)
  const on = g ? ` on ${g.name}` : c.area ? ` in ${area(c.area).name}` : ''
  switch (c.kind) {
    case 'streak': return `${c.count}-day streak${on || ' on any tracker'}`
    case 'wins': return `${plural(c.count, 'win')}${on}`
    case 'weeks': return `${plural(c.count, 'full week')}${on}`
    case 'xp': return `${c.count.toLocaleString()} XP earned${on}`
    case 'level': return `Level ${c.count}${on}`
  }
}
