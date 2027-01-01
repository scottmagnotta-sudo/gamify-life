import type { Day, Settings, State } from './types'
import { db, readState, tables } from './db'
import { defaultSettings } from './defaults'
import { migrate, type OldState } from './migrate'

const isDay = (d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
const isObj = (o: unknown): o is Record<string, unknown> => typeof o === 'object' && o !== null
const isText = (x: unknown): x is string => typeof x === 'string'
const all = (list: unknown, ok: (x: Record<string, unknown>) => boolean) => Array.isArray(list) && list.every((x) => isObj(x) && isText(x.id) && ok(x))

const NOT_OURS = 'That file isn’t a backup from this app. Choose the .json file you saved.'
const DAMAGED = 'That backup is damaged, so nothing was changed. Try an older one.'

/** Reads a backup file, old or new, or throws a message that can be shown as is. Nothing is saved here. */
export function readBackup(text: string, today: Day): { state: State; exportedAt?: string } {
  let data: unknown
  try { data = JSON.parse(text) } catch { throw new Error(NOT_OURS) }
  if (!isObj(data) || data.app !== 'gamify-life') throw new Error(NOT_OURS)
  if (data.version !== 1 && data.version !== 2) throw new Error('That backup was made by a newer version of the app. Update the app, then try again.')
  const { goals, entries, logs, events, settings } = data
  const ids = new Set(Array.isArray(goals) ? goals.map((g) => isObj(g) && g.id) : [])
  const dated = (x: Record<string, unknown>) => ids.has(x.goalId as string) && isDay(x.day)
  const common =
    all(goals, (g) => isText(g.name) && isText(g.area) && isDay(g.startedOn) && Array.isArray(g.pauses)) &&
    all(entries, (x) => dated(x) && Number.isFinite(x.value)) &&
    all(logs, (x) => dated(x) && isText(x.title)) &&
    isObj(settings) && isObj(settings.pace) && Number.isFinite(settings.dayEndHour)
  if (!common) throw new Error(DAMAGED)
  const exportedAt = isText(data.exportedAt) ? data.exportedAt : undefined

  if (data.version === 1) {
    if (!all(goals, (g) => ['avoid', 'daily', 'do', 'measure', 'achieve'].includes(g.type as string))) throw new Error(DAMAGED)
    return { state: migrate(data as unknown as OldState, today), exportedAt }
  }
  const ok =
    all(goals, (g) => ['yesno', 'count', 'amount', 'timer', 'rating', 'checklist', 'journal', 'steps'].includes(g.kind as string) && Array.isArray(g.targets)) &&
    all(entries, (x) => ['win', 'slip', 'open'].includes(x.result as string)) &&
    all(events, (x) => isDay(x.day) && isText(x.title) && Number.isFinite(x.xp)) &&
    all(settings.areas, (a) => isText(a.name) && isText(a.color)) && (settings.areas as unknown[]).length > 0
  if (!ok) throw new Error(DAMAGED)
  const s = settings as unknown as Settings
  return { state: { ...(data as unknown as State), settings: { ...defaultSettings, ...s } }, exportedAt }
}

export async function makeBackup(): Promise<string> {
  return JSON.stringify({ app: 'gamify-life', version: 2, exportedAt: new Date().toISOString(), ...(await readState()) }, null, 1)
}

/** Replaces everything in one go: if any part fails, the old data stays. */
export async function restoreBackup(s: State) {
  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map((t) => t.clear()))
    await db.goals.bulkAdd(s.goals)
    await db.entries.bulkAdd(s.entries)
    await db.logs.bulkAdd(s.logs)
    await db.events.bulkAdd(s.events)
    await db.settings.put({ ...s.settings, id: 'me' })
  })
}

/** On iPhone this opens the share sheet (Save to Files); elsewhere it downloads. Returns false if cancelled. */
export async function saveFile(json: string, name: string): Promise<boolean> {
  const file = new File([json], name, { type: 'application/json' })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true } catch (err) {
      if ((err as Error).name === 'AbortError') return false
    }
  }
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return true
}
