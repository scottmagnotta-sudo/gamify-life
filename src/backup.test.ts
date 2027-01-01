import { describe, expect, it } from 'vitest'
import { readBackup as read } from './backup'
const readBackup = (t: string) => read(t, '2027-01-10').state

const good = {
  app: 'gamify-life', version: 1, exportedAt: '', logs: [],
  goals: [{ id: 'g', type: 'avoid', name: 'x', area: 'health', startedOn: '2027-01-04', pauses: [] }],
  entries: [{ id: 'e', goalId: 'g', day: '2027-01-04', at: 1, value: 0 }],
  settings: { id: 'me', dayEndHour: 3, pace: {} },
}
describe('reading a backup', () => {
  it('accepts a good file', () => expect(readBackup(JSON.stringify(good)).goals).toHaveLength(1))
  it.each([
    ['not json', 'nope'],
    ['another app', JSON.stringify({ ...good, app: 'x' })],
    ['a newer version', JSON.stringify({ ...good, version: 3 })],
    ['a bad day', JSON.stringify({ ...good, entries: [{ ...good.entries[0], day: 'Monday' }] })],
    ['an entry with no goal', JSON.stringify({ ...good, entries: [{ ...good.entries[0], goalId: 'z' }] })],
    ['missing parts', JSON.stringify({ ...good, logs: undefined })],
  ])('rejects %s', (_, text) => expect(() => readBackup(text)).toThrow())
})
