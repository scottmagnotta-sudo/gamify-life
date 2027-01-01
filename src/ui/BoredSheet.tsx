import { useMemo, useState } from 'react'
import { startBored, stopBored } from '../actions'
import { voice } from '../voice'
import { clock, useClock } from './Today'
import { Sheet, tone, useData } from './shared'

/** One tap picks something to do. The timer keeps going if the app is closed. */
export function BoredSheet({ onClose }: { onClose: () => void }) {
  const { settings, goals, area, run } = useData()
  const { running, ideas, minutes } = settings.bored
  const [round, setRound] = useState(0)
  const shown = useMemo(() => [...ideas].map((i) => [Math.random(), i] as const).sort((a, b) => a[0] - b[0]).slice(0, 4).map((x) => x[1]), [round, ideas])
  useClock(!!running)
  const why = goals.filter((g) => g.status === 'active' && g.want === 'atMost' && g.reason)

  if (!running) return (
    <Sheet title={voice.bored} onClose={onClose}>
      <ul className="grid gap-2">
        {shown.map((i) => <li key={i}><button className="pick w-full !min-h-15 text-lg" onClick={() => startBored(i)}>{i}</button></li>)}
      </ul>
      {ideas.length === 0 && <p className="text-haze">Your list is empty. Add ideas under Edit, then Boredom list.</p>}
      {ideas.length > 4 && <button className="key-quiet mt-3 w-full" onClick={() => setRound(round + 1)}>Show others</button>}
    </Sheet>
  )
  const left = minutes * 60 - (Date.now() - running.startedAt) / 1000
  return (
    <Sheet title={running.idea} onClose={onClose}>
      <p className="figure py-4 text-center text-8xl leading-none" role="timer">{clock(Math.max(0, left))}</p>
      {why.map((g) => <p key={g.id} className="mt-3 border-l-2 pl-3 text-lg" style={{ ...tone(area(g.area)), borderColor: 'var(--tone)' }}>{g.reason}</p>)}
      <button className="key mt-6 w-full" onClick={() => { onClose(); run(voice.boredDone, stopBored(true)) }}>{left > 0 ? 'Done, I’m past it' : 'I got through it'}</button>
      <button className="key-quiet mt-2 w-full" onClick={() => { stopBored(false); onClose() }}>Stop without logging</button>
    </Sheet>
  )
}
