import { useState } from 'react'
import type { Quest, Reward } from '../types'
import { buyReward, claimUnlock } from '../actions'
import { newId } from '../db'
import { daysBetween } from '../logic/days'
import { balance, levelFor, levelName, questEnd, questProgress, TOTAL, xpOf } from '../logic/game'
import { Icon } from './icons'
import { QuestForm } from './Edit'
import { describe, plural, tone, useData } from './shared'

const Bar = ({ value, of, label }: { value: number; of: number; label: string }) => (
  <div className="mt-2 h-1.5 rounded-full bg-well" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={of} aria-valuenow={Math.min(value, of)}>
    <div className="h-full rounded-full" style={{ width: `${Math.min(100, (value / of) * 100)}%`, background: 'var(--tone, var(--color-chalk))' }} />
  </div>
)

export function Progress() {
  const data = useData()
  const { events, settings, goals, area, today, run } = data
  const [quest, setQuest] = useState<Quest>()
  const xp = xpOf(events), total = levelFor(xp, settings.curve, TOTAL), have = balance(events)
  const live = settings.quests.filter((q) => !q.doneOn)
  const unlocked = events.filter((e) => e.kind === 'quest' && e.unlock && !e.claimedOn)
  const badges = events.filter((e) => e.kind === 'badge').sort((a, b) => b.at - a.at || b.xp - a.xp)
  const [all, setAll] = useState(false)
  const buy = (r: Reward) => run(`Enjoy it: ${r.name}`, buyReward(r))

  return (
    <div className="grid gap-9">
      <section>
        <h1 className="text-4xl leading-none">{levelName(settings.levelNames, total.level)}</h1>
        <p className="mt-4 flex items-end gap-3"><span className="figure text-8xl leading-[.8]">{total.level}</span><span className="text-haze">Level<br />{xp.toLocaleString()} XP in all</span></p>
        <div className="mt-4"><Bar value={total.into} of={total.needed} label="Overall level" /></div>
        <ul className="mt-6 grid gap-2">
          {settings.areas.map((a) => {
            const l = levelFor(xpOf(events, a.id), settings.curve, a.id)
            return (
              <li key={a.id} className="flex items-center gap-4 rounded-2xl bg-slab p-4" style={tone(a)}>
                <span style={{ color: a.color }}><Icon name={a.icon} size={28} /></span>
                <span className="min-w-0 flex-1"><span className="flex justify-between gap-2"><span className="font-semibold break-words">{a.name}</span><span className="text-haze">{l.into} of {l.needed} XP</span></span><Bar value={l.into} of={l.needed} label={a.name} /></span>
                <span className="figure text-4xl leading-none" style={{ color: a.color }}>{l.level}</span>
              </li>
            )
          })}
        </ul>
      </section>

      <section>
        <h2 className="mb-3 text-xl">Quests</h2>
        <ul className="grid gap-2">
          {live.map((q) => {
            const done = questProgress(q, data, today), left = daysBetween(today, questEnd(q))
            const a = q.when.area ?? goals.find((g) => g.id === q.when.goalId)?.area
            return (
              <li key={q.id}><button className="w-full rounded-2xl bg-slab p-4 text-left" style={a ? tone(area(a)) : undefined} onClick={() => setQuest(q)}>
                <span className="flex justify-between gap-3"><span className="min-w-0 font-semibold break-words">{q.name}</span><span className="figure shrink-0 text-2xl leading-none">{done}/{q.when.count}</span></span>
                <span className="block text-haze">{describe(q.when, goals, area)}. {left > 0 ? `${plural(left, 'day')} left` : 'Time’s up. Run it again when you’re ready.'}</span>
                <Bar value={done} of={q.when.count} label={q.name} />
                {q.unlock && <span className="mt-2 block">Unlocks: {q.unlock}</span>}
              </button></li>
            )
          })}
        </ul>
        <button className="key-quiet mt-2 w-full" onClick={() => setQuest({ id: newId(), name: '', when: { kind: 'wins', count: 10 }, weeks: 2, startedOn: today, xp: 150 })}>Start a quest</button>
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between"><h2 className="text-xl">Rewards</h2><p><span className="figure text-2xl">{have.toLocaleString()}</span> XP to spend</p></div>
        <ul className="grid gap-2">
          {unlocked.map((e) => <li key={e.id} className="flex items-center gap-3 rounded-2xl border border-edge p-4"><span className="min-w-0 flex-1 break-words"><span className="font-semibold">{e.unlock}</span><span className="block text-haze">Unlocked by {e.title}</span></span><button className="key" onClick={() => run(`Enjoy it: ${e.unlock}`, claimUnlock(e))}>Use it</button></li>)}
          {settings.rewards.map((r) => <li key={r.id} className="flex items-center gap-3 rounded-2xl bg-slab p-4"><span className="min-w-0 flex-1 break-words"><span className="font-semibold">{r.name}</span><span className="block text-haze">{have >= r.cost ? `${r.cost.toLocaleString()} XP` : `${(r.cost - have).toLocaleString()} XP to go`}</span></span><button className="key" disabled={have < r.cost} onClick={() => buy(r)}>Buy</button></li>)}
        </ul>
        <p className="mt-2 text-haze">Spending never lowers your level.</p>
      </section>

      <section>
        <h2 className="mb-3 text-xl">Badges</h2>
        {badges.length === 0 && <p className="text-haze">Your first win earns your first badge.</p>}
        <ul className="grid grid-cols-3 gap-2">
          {(all ? badges : badges.slice(0, 9)).map((b) => (
            <li key={b.id} className="rounded-2xl bg-slab p-3 text-center"><span className="inline-block" style={{ color: b.area ? area(b.area).color : undefined }}><Icon name={b.icon ?? 'star'} size={34} /></span><span className="mt-1 block text-sm leading-tight break-words">{b.title}</span></li>
          ))}
        </ul>
        {badges.length > 9 && !all && <button className="key-quiet mt-2 w-full" onClick={() => setAll(true)}>Show all {badges.length}</button>}
      </section>
      {quest && <QuestForm key={quest.id} start={quest} onClose={() => setQuest(undefined)} />}
    </div>
  )
}
