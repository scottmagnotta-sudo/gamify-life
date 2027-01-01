/** A calendar day as 'YYYY-MM-DD'. Fixed when logged, so travel never rewrites history. */
export type Day = string

export interface Area { id: string; name: string; color: string; icon: string }

/** How something is logged. */
export type Kind = 'yesno' | 'count' | 'amount' | 'timer' | 'rating' | 'checklist' | 'journal' | 'steps'
export type LogKind = 'workout' | 'meal' | 'session'
/** win and slip are decided when logged and kept. open = something logged, target not reached (yet), or some used within a weekly limit. */
export type Result = 'win' | 'slip' | 'open'

/** A number that applies from `from` onwards. Earlier days keep the number they had. */
export interface DatedNumber { from: Day; value: number }
export interface Step { id: string; title: string; doneOn?: Day }

export interface SlipRule { onSlip: 'reset' | 'drop' | 'keep'; dropBy: number }
export interface GapRule { from: Day; onGap: 'pause' | 'reset' }

export interface Goal {
  id: string
  name: string
  area: string
  status: 'active' | 'paused' | 'archived'
  startedOn: Day
  order: number
  pauses: { from: Day; to?: Day }[]
  kind: Kind
  /** Judged each day, or on the whole week. */
  per: 'day' | 'week'
  /** What a win is: reach the target, stay within it, or just log it. */
  want: 'atLeast' | 'atMost' | 'any'
  /** Weekly goals: count the times it was logged, or add up the numbers. */
  by?: 'times' | 'total'
  targets: DatedNumber[]
  /** Weekly goals: what the target is building up to. */
  aim?: number
  /** Days it applies to, Monday = 0. Left out: every day. Empty: whenever, never asked for. */
  days?: number[]
  /** About the night before, so it is checked in the next morning. */
  lastNight?: boolean
  /** The name sounds like something to avoid, but they said doing it is the win. */
  doing?: boolean
  /** Id of a difficulty in settings; decides the XP. */
  difficulty: string
  /** Chosen icon. Left out: picked from the name, then the life area. */
  icon?: string
  unit?: string
  /** Rating: highest score. */
  max?: number
  items?: Step[]
  steps?: Step[]
  /** Steps: set when they say the whole goal is done, not when the listed steps run out. */
  achievedOn?: Day
  /** Show the latest number instead of a streak. */
  trend?: boolean
  smooth?: boolean
  milestones?: number[]
  weeklySpend?: number
  reason?: string
  logKind?: LogKind
  snoozedUntil?: Day
  timerStartedAt?: number
  /** Overrides the streak rules in settings for this tracker. */
  slipRule?: SlipRule
  gapRules?: GapRule[]
}

export interface Entry {
  id: string
  goalId: string
  day: Day
  at: number
  /** yes/no: 1 or 0. Avoiding: amount used. Checklist: items ticked. Otherwise the number logged. */
  value: number
  result: Result
  /** The slip rule in force when it was logged. */
  slip?: SlipRule
  trigger?: string
  note?: string
  checked?: string[]
}

export interface ExerciseSet { reps?: number; weight?: number }
export interface Exercise { name: string; sets: ExerciseSet[] }
export interface Log {
  id: string
  goalId: string
  entryId?: string
  day: Day
  at: number
  kind: LogKind
  title: string
  minutes?: number
  exercises?: Exercise[]
  note?: string
}

export type EventKind = 'win' | 'week' | 'step' | 'achieved' | 'milestone' | 'badge' | 'level' | 'quest' | 'bored' | 'reward'
/** Everything earned, and everything spent. XP and levels are the sum of these, so old wins keep their XP. */
export interface GameEvent {
  id: string
  kind: EventKind
  day: Day
  at: number
  title: string
  xp: number
  goalId?: string
  area?: string
  icon?: string
  /** week: days added to the streak. */
  adds?: number
  /** reward: XP spent from the balance. */
  spent?: number
  /** quest: what it unlocked, and whether it has been enjoyed. */
  unlock?: string
  claimedOn?: Day
}

export type ConditionKind = 'streak' | 'wins' | 'weeks' | 'xp' | 'level'
export interface Condition { kind: ConditionKind; count: number; goalId?: string; area?: string }
export interface Badge { id: string; name: string; icon: string; when: Condition; xp: number }
export interface Quest { id: string; name: string; when: Condition; weeks: number; startedOn: Day; xp: number; unlock?: string; doneOn?: Day }
export interface Reward { id: string; name: string; cost: number }
export interface Difficulty { id: string; name: string; xp: number }
/** Level needs `base` XP, and each one after needs `grow` more. Counted from the anchors, so a new curve never lowers a level. */
export interface Curve { base: number; grow: number; anchors: Record<string, { level: number; xp: number }> }

export interface Pace { gradual: boolean; intense: boolean }
export interface Settings {
  id: 'me'
  setUp: boolean
  dayEndHour: number
  weightUnit: 'lb' | 'kg'
  pace: Record<string, Pace>
  areas: Area[]
  difficulties: Difficulty[]
  xp: { week: number; step: number; achieved: number; milestone: number; bored: number }
  /** Days a completed week adds to a weekly goal's streak. */
  weekAdds: number
  curve: Curve
  levelNames: string[]
  slipRule: SlipRule
  gapRules: GapRule[]
  triggers: string[]
  blockers: string[]
  badges: Badge[]
  quests: Quest[]
  rewards: Reward[]
  bored: { minutes: number; ideas: string[]; running?: { idea: string; startedAt: number } }
  /** A pre-upgrade copy is waiting to be saved as a file. */
  offerOldCopy?: boolean
}
export interface State { goals: Goal[]; entries: Entry[]; logs: Log[]; events: GameEvent[]; settings: Settings }
