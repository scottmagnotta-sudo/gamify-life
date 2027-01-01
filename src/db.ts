import Dexie, { type Table } from 'dexie'
import type { Entry, GameEvent, Goal, Log, Settings, State } from './types'
import { defaultSettings } from './defaults'
import { dayOf } from './logic/days'
import { migrate, type OldState } from './migrate'

/** The copy taken before an upgrade changes anything. Same format as an old backup file. */
export interface SafetyCopy { id: string; at: number; json: string }

class LifeDb extends Dexie {
  goals!: Table<Goal, string>
  entries!: Table<Entry, string>
  logs!: Table<Log, string>
  events!: Table<GameEvent, string>
  settings!: Table<Settings, string>
  safety!: Table<SafetyCopy, string>
  constructor() {
    super('gamify-life')
    this.version(1).stores({ goals: 'id', entries: 'id, goalId, day', logs: 'id, goalId, entryId, day', settings: 'id' })
    this.version(2).stores({ goals: 'id', entries: 'id, goalId, day', logs: 'id, goalId, entryId, day', settings: 'id', events: 'id, goalId, day, kind', safety: 'id' })
      .upgrade(async (tx) => {
        // All of this is one transaction: if anything fails, the old data is left exactly as it was.
        const [goals, entries, logs, all] = await Promise.all(['goals', 'entries', 'logs', 'settings'].map((t) => tx.table(t).toArray()))
        const old = { goals, entries, logs, settings: all[0] } as OldState
        const at = Date.now()
        await tx.table('safety').put({ id: 'before-v2', at, json: JSON.stringify({ app: 'gamify-life', version: 1, exportedAt: new Date(at).toISOString(), ...old }, null, 1) })
        const next = migrate(old, dayOf(new Date(at), old.settings?.dayEndHour ?? 3))
        await Promise.all(['goals', 'entries', 'settings'].map((t) => tx.table(t).clear()))
        await tx.table('goals').bulkPut(next.goals)
        await tx.table('entries').bulkPut(next.entries)
        await tx.table('events').bulkPut(next.events)
        await tx.table('settings').put({ ...next.settings, offerOldCopy: goals.length > 0 })
      })
  }
}
export const db = new LifeDb()
export const tables = [db.goals, db.entries, db.logs, db.events, db.settings]

export async function readState(): Promise<State> {
  const [goals, entries, logs, events, settings] = await Promise.all([
    db.goals.toArray(), db.entries.toArray(), db.logs.toArray(), db.events.toArray(), db.settings.get('me'),
  ])
  return { goals: goals.sort((a, b) => a.order - b.order), entries, logs, events, settings: { ...defaultSettings, ...settings } }
}

/** crypto.randomUUID needs https, so it is missing when testing over plain Wi-Fi. */
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')
export const todayFor = (s: Settings) => dayOf(new Date(), s.dayEndHour)
