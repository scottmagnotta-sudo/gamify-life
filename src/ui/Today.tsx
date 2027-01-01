import { useEffect, useState } from 'react'
import type { Goal } from '../types'
import { acceptStep, achieve, addSession, addTo, allGood, declineStep, finishStep, isYesNo, makeAvoid, saveGoal, saveDay, saveSettings, startTimer, stopTimer, yesValue } from '../actions'
import { db } from '../db'
import { saveFile } from '../backup'
import { addDays, formatDay } from '../logic/days'
import { levelFor, levelName, TOTAL, xpOf } from '../logic/game'
import { iconFor, winName } from '../logic/ideas'
import { stepOffer } from '../logic/pace'
import { isScheduled, isSessions, isWeekly, looksBackwards, sevenDayAverage } from '../logic/stats'
import { calmPace } from '../defaults'
import { voice } from '../voice'
import { Icon } from './icons'
import { num, plural, tone, useData, withUnit } from './shared'

/** Ticks each second while something is being timed. */
export function useClock(on: boolean) {
  const [, tick] = useState(0)
  useEffect(() => { if (!on) return; const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id) }, [on])
}
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

export function Today() {
  const { goals, events, settings, today, open, run, statsOf } = useData()
  const active = goals.filter((g) => g.status === 'active' && !g.achievedOn)
  const due = active.filter((g) => !isWeekly(g) && isScheduled(g, today))
  const left = due.filter((g) => { const r = statsOf(g).states.get(today); return !r || (r === 'open' && g.want !== 'atMost') })
  const quick = left.filter((g) => isYesNo(g) && !looksBackwards(g) && !statsOf(g).states.has(today))
  const won = active.filter((g) => statsOf(g).states.get(today) === 'win').length
  const xp = xpOf(events), level = levelFor(xp, settings.curve, TOTAL)
  const running = settings.bored.running
  useClock(!!running)
  const secondsLeft = running ? Math.max(0, settings.bored.minutes * 60 - (Date.now() - running.startedAt) / 1000) : 0

  return (
    <>
      <header>
        <div className="flex items-end justify-between gap-4">
          <h1 className="text-4xl leading-none">{formatDay(today, { weekday: 'long' })}</h1>
          <p className="shrink-0 text-right leading-tight"><span className="figure text-3xl">{level.level}</span> <span className="font-semibold">{levelName(settings.levelNames, level.level)}</span></p>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-well" role="progressbar" aria-label={`Level ${level.level}`} aria-valuemin={0} aria-valuemax={level.needed} aria-valuenow={level.into}>
          <div className="h-full rounded-full bg-chalk transition-[width] duration-500" style={{ width: `${(level.into / level.needed) * 100}%` }} />
        </div>
        <p className="mt-2 flex justify-between gap-3 text-haze"><span>{voice.toDo(left.length, won)}</span><span className="shrink-0">{(level.needed - level.into).toLocaleString()} XP to go</span></p>
      </header>

      {settings.offerOldCopy && <OldCopy />}

      <div className="mt-5 flex gap-2">
        {quick.length > 1 && <button className="key flex-1" onClick={() => run(`All good, ${quick.length} logged`, allGood(quick, today))}>All good today ({quick.length})</button>}
        <button className="key-quiet flex-1" onClick={() => open({ type: 'bored' })}>{running ? `${running.idea}: ${clock(secondsLeft)}` : 'I’m bored'}</button>
      </div>

      {active.length === 0 ? (
        <div className="mt-5 rounded-3xl bg-slab p-5">
          <h2 className="text-xl">Pick something to win at</h2>
          <p className="mt-1 mb-4 text-haze">You have no active trackers. Add one now, or restart one under Edit.</p>
          <button className="key" onClick={() => open({ type: 'add' })}>Add something</button>
        </div>
      ) : <ul className="mt-5 grid gap-2">{active.map((g) => <Row key={g.id} goal={g} />)}</ul>}
    </>
  )
}

function OldCopy() {
  const { toast } = useData()
  return (
    <div className="mt-5 rounded-3xl border border-edge p-4">
      <p className="font-semibold">Your data has moved to the new version.</p>
      <p className="mt-1 text-haze">A copy from before the upgrade is ready to save, just in case.</p>
      <div className="mt-3 flex gap-2">
        <button className="key" onClick={async () => {
          const copy = await db.safety.get('before-v2')
          if (copy && await saveFile(copy.json, 'life-backup-before-upgrade.json')) { await saveSettings({ offerOldCopy: false }); toast('Copy saved') }
        }}>Save the copy</button>
        <button className="key-quiet" onClick={() => saveSettings({ offerOldCopy: false })}>Not needed</button>
      </div>
    </div>
  )
}

function Row({ goal }: { goal: Goal }) {
  const { today, area, statsOf, entriesOf, settings, open, run } = useData()
  const a = area(goal.area), s = statsOf(goal), entries = entriesOf(goal)
  const result = s.states.get(today)
  const nextStep = goal.steps?.find((x) => !x.doneOn)
  const steps = goal.kind === 'steps'
  const wonStep = steps && goal.steps?.some((x) => x.doneOn === today)
  const won = result === 'win' || !!wonStep
  const timing = goal.kind === 'timer' && goal.timerStartedAt
  useClock(!!timing)
  const details = () => open({ type: 'tracker', goalId: goal.id })
  const offer = stepOffer(goal, entries, today, settings.pace[goal.area] ?? calmPace)
  const counting = goal.kind === 'count' && goal.want !== 'atMost'

  async function tap() {
    if (steps) {
      if (nextStep) return run(nextStep.title, finishStep(goal, nextStep.id))
      return goal.steps?.length ? details() : open({ type: 'edit', goal })
    }
    if (isSessions(goal)) {
      const o = addSession(goal, today)
      return run(goal.name, o, goal.logKind && { label: 'Details', do: async () => open({ type: 'log', goalId: goal.id, day: today, entryId: (await o).entryId }) })
    }
    if (goal.kind === 'timer' && goal.want !== 'atMost') {
      if (!timing) return void startTimer(goal)
      const o = stopTimer(goal, today)
      return run(`${goal.name}, ${plural((await o).minutes, 'minute')}`, o)
    }
    if (counting) {
      const o = await addTo(goal, today, 1)
      return o.earned.length ? run(goal.name, Promise.resolve(o)) : undefined
    }
    if (isYesNo(goal) && !result) {
      const log = goal.logKind && { label: 'Details', do: () => open({ type: 'log' as const, goalId: goal.id, day: today }) }
      return run(winName(goal), saveDay(goal, today, { value: yesValue(goal) }), log || undefined)
    }
    details()
  }

  const goalText = isWeekly(goal) ? `${num(s.now)} of ${num(s.target)}${goal.unit ? ` ${goal.unit}` : ''} this week${s.extra ? `, ${num(s.extra)} extra` : ''}`
    : goal.want === 'atMost' && goal.per === 'week' ? `${num(s.now)} of ${num(s.target)} ${goal.unit ?? ''} used this week`
    : steps ? (nextStep ? nextStep.title : goal.steps?.length ? 'All steps done. Add the next one, or call it.' : 'Add the first small step')
    : goal.trend ? (entries.length ? `Last ${withUnit([...entries].sort((x, y) => x.day.localeCompare(y.day)).at(-1)!.value, goal.unit)}` : 'Add your first number')
    : !isScheduled(goal, today) && !result ? (goal.days?.length ? 'Day off' : 'Whenever you like')
    : ['count', 'amount', 'timer', 'checklist', 'rating'].includes(goal.kind) && goal.want === 'atLeast' ? `${num(s.now)} of ${num(s.target)}${goal.unit ? ` ${goal.unit}` : ''}`
    : goal.want === 'atMost' ? (!result ? 'Tap if you had none' : result === 'slip' && s.window.of < 2 ? 'Slipped today' : s.target > 0 ? `Limit ${num(s.target)}${goal.unit ? ` ${goal.unit}` : ''} a day` : s.window.of > 1 ? `${s.window.wins} of the last ${s.window.of} days without it` : 'None today')
    : s.window.of > 1 ? `${s.window.wins} of the last ${s.window.of}` : goal.lastNight ? 'Last night' : a.name
  const big = steps ? (goal.steps?.length ? `${goal.steps.filter((x) => x.doneOn).length}/${goal.steps.length}` : '')
    : goal.trend ? (entries.length ? num((goal.smooth ? sevenDayAverage(entries) : [...entries].sort((x, y) => x.day.localeCompare(y.day)).at(-1)!.value)!) : '') : s.streak
  const face = timing ? clock((Date.now() - goal.timerStartedAt!) / 1000)
    : result === 'slip' ? '–'
    : goal.want === 'atMost' && result === 'open' ? num(entries.find((e) => e.day === today)?.value ?? 0)
    : isWeekly(goal) || (counting && !won) ? `${num(s.now, 0)}/${num(s.target, 0)}`
    : won && !(steps && nextStep) ? '✓' : null
  const does = steps ? (nextStep ? 'finish this step' : 'open') : timing ? 'stop the timer' : isSessions(goal) || counting ? 'add one' : goal.kind === 'timer' && goal.want !== 'atMost' ? 'start the timer' : isYesNo(goal) && !result ? (goal.want === 'atMost' ? 'none today' : 'done') : 'open'

  return (
    <li className="slab !p-0" data-won={won} style={tone(a)}>
      <div className="flex items-stretch">
        <button className="check" data-on={won} data-live={!!timing} aria-label={`${goal.name}: ${does}`} onClick={tap}>
          {face ? <span className={face.length > 4 ? 'figure text-lg' : 'figure text-2xl'}>{face}</span> : <Icon name={goal.icon ?? iconFor(goal.name) ?? a.icon} size={26} />}
        </button>
        <button className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-4 text-left" aria-label={`${goal.name}: details`} onClick={details}>
          <span className="min-w-0 flex-1">
            <span className="block leading-snug font-semibold break-words">{goal.name}</span>
            <span className="sub block text-[.9rem] leading-snug break-words">{goalText}</span>
            {!steps && !goal.trend && (
              <span aria-hidden className="mt-2 grid max-w-44 grid-cols-7 gap-1">
                {Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => <span key={d} className="bar !h-1" data-s={s.states.get(d) ?? (isScheduled(goal, d) || isWeekly(goal) ? 'none' : 'off')} style={d < goal.startedOn ? { opacity: 0.35 } : undefined} />)}
              </span>
            )}
          </span>
          {big !== '' && <span className="figure shrink-0 text-4xl leading-none" aria-label={goal.trend || steps ? undefined : goal.want === 'atMost' && !s.target ? `${big} days without it` : `${big} day streak`}>{big}</span>}
        </button>
      </div>
      {steps && !nextStep && !!goal.steps?.length && (
        <div className="flex gap-2 px-3 pb-3"><button className="key flex-1" onClick={() => run(goal.name, achieve(goal))}>I achieved it</button><button className="key-quiet" onClick={() => open({ type: 'edit', goal })}>Add a step</button></div>
      )}
      {looksBackwards(goal) && (
        <div className="px-3 pb-3">
          <p className="font-semibold">{entries.length ? 'This sounds like something to avoid, but each tick counts as doing it. What did your ticks mean?' : 'This sounds like something to avoid. Count the days without it?'}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {entries.length ? <>
              <button className="key" onClick={() => run(`${goal.name}: fixed`, makeAvoid(goal, false))}>I didn’t do it</button>
              <button className="key" onClick={() => run(`${goal.name}: fixed`, makeAvoid(goal, true))}>I did it</button>
            </> : <button className="key" onClick={() => run(`${goal.name}: fixed`, makeAvoid(goal, false))}>Yes</button>}
            <button className="key-quiet" onClick={() => run('Left as it is', saveGoal({ ...goal, doing: true }))}>Leave it</button>
          </div>
        </div>
      )}
      {offer && (
        <div className="px-3 pb-3">
          <p className="font-semibold">{goal.want === 'atLeast' ? `You’re hitting ${num(offer.from)} a week. Go to ${num(offer.to)} from Monday?` : offer.to === 0 ? 'You’re ready for zero. Start Monday?' : `You’re holding at ${num(offer.from)} a week. Down to ${num(offer.to)} from Monday?`}</p>
          <div className="mt-2 flex gap-2"><button className="key" onClick={() => acceptStep(goal, offer)}>Step up</button><button className="key-quiet" onClick={() => declineStep(goal, today)}>Not now</button></div>
        </div>
      )}
    </li>
  )
}
