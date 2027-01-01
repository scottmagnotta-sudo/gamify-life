import type { Result } from './types'
import type { Stats } from './logic/stats'

/** Tough and data-driven. Hard on the next move, never on the person. */
export const voice = {
  slip: (s: Stats) => s.window.of > 1 ? `${s.window.wins} of the last ${s.window.of}. One slip. The next one counts.` : 'Logged. The next one counts.',
  held: 'Logged. Inside your limit, so the streak holds. Days with none grow it.',
  toDo: (left: number, won: number) => left === 0 ? (won ? `Everything logged. ${won} won today.` : 'Nothing due today.') : `${left} to log.${won ? ` ${won} won so far.` : ' Go.'}`,
  bored: 'Bored? Pick one and move.',
  boredDone: 'Boredom beaten. Next.',
  status: (r: Result) => (r === 'win' ? 'Won' : r === 'slip' ? 'Slipped' : 'Started'),
}
