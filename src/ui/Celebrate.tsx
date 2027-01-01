import { useEffect } from 'react'
import type { GameEvent } from '../types'
import { useData } from './shared'

const RANK = ['achieved', 'quest', 'level', 'milestone', 'badge']
const WORDS: Partial<Record<GameEvent['kind'], string>> = { achieved: 'Goal achieved', quest: 'Quest complete', level: 'Level up', milestone: 'Milestone', badge: 'Badge earned' }

/** Shows the biggest thing earned. Goes away by itself, so it never costs a tap. */
export function Celebrate({ events, onDone }: { events: GameEvent[]; onDone: () => void }) {
  const { area } = useData()
  useEffect(() => { const t = setTimeout(onDone, 2800); return () => clearTimeout(t) }, [onDone])
  const sorted = [...events].sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || b.xp - a.xp)
  const top = sorted[0], rest = sorted.slice(1, 4)
  const color = top.area ? area(top.area).color : '#f3f2ef'
  return (
    <button className="party fixed inset-0 z-30 grid w-full place-items-center p-6 text-left text-ink" style={{ background: color }} onClick={onDone} aria-label="Close">
      <span role="status" className="party-text block w-full max-w-lg">
        <span className="block text-xl font-semibold">{WORDS[top.kind]}</span>
        <span className="figure mt-2 block text-7xl leading-[.9] break-words">{top.title}</span>
        {top.xp > 0 && <span className="mt-4 block text-2xl font-semibold">+{top.xp} XP</span>}
        {top.unlock && <span className="mt-2 block text-xl">You unlocked: {top.unlock}</span>}
        {rest.map((e) => <span key={e.id} className="mt-3 block font-semibold">{WORDS[e.kind]}: {e.title}</span>)}
        {sorted.length > 4 && <span className="mt-3 block">And {sorted.length - 4} more</span>}
      </span>
    </button>
  )
}
