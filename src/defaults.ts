import type { Badge, Settings } from './types'

const streakBadge = (days: number, name: string, icon: string, xp: number): Badge =>
  ({ id: `streak-${days}`, name, icon, when: { kind: 'streak', count: days }, xp })

/** The starting point. Everything here can be changed in the app under Edit. */
export const defaultSettings: Settings = {
  id: 'me', setUp: false, dayEndHour: 3, weightUnit: 'lb', pace: {},
  areas: [
    { id: 'health', name: 'Health', color: '#e0744c', icon: 'dumbbell' },
    { id: 'mind', name: 'Mind', color: '#7fa9cf', icon: 'bolt' },
    { id: 'relationship', name: 'Relationship', color: '#c98aa0', icon: 'heart' },
    { id: 'career', name: 'Career', color: '#6fb39a', icon: 'briefcase' },
    { id: 'wealth', name: 'Wealth', color: '#d3a94a', icon: 'coin' },
  ],
  difficulties: [{ id: 'easy', name: 'Easy', xp: 10 }, { id: 'medium', name: 'Medium', xp: 20 }, { id: 'hard', name: 'Hard', xp: 40 }],
  xp: { week: 50, step: 30, achieved: 500, milestone: 100, bored: 25 },
  weekAdds: 7,
  curve: { base: 100, grow: 50, anchors: {} },
  levelNames: ['Starter', 'Moving', 'Steady', 'Contender', 'Regular', 'Disciplined', 'Hard to stop', 'Relentless', 'Locked in', 'Unbreakable'],
  slipRule: { onSlip: 'reset', dropBy: 3 },
  gapRules: [{ from: '2000-01-01', onGap: 'pause' }],
  triggers: ['Boredom', 'Stress', 'Tired', 'Social', 'Hungry', 'Upset', 'Habit'],
  blockers: ['Forgot', 'No motivation', 'Distracted', 'Tired', 'Busy', 'Sick', 'Away'],
  badges: [
    streakBadge(1, 'First day', 'flag', 5), streakBadge(3, 'Three in', 'bolt', 10), streakBadge(7, 'Full week', 'sun', 25),
    streakBadge(14, 'Two weeks', 'target', 50), streakBadge(30, 'One month', 'flame', 100), streakBadge(60, 'Two months', 'drop', 150),
    streakBadge(90, 'Ninety days', 'mountain', 250), streakBadge(180, 'Half a year', 'moon', 500), streakBadge(365, 'One year', 'star', 1000),
  ],
  quests: [],
  rewards: [{ id: 'r-lazy', name: 'Lazy evening, no guilt', cost: 300 }, { id: 'r-date', name: 'Date night', cost: 500 }, { id: 'r-gear', name: 'New gym gear', cost: 1500 }],
  bored: {
    minutes: 10,
    ideas: ['20 push-ups', 'Walk around the block', 'Read two pages', 'Text your partner something nice', 'Tidy one surface', 'Big glass of water and a stretch', 'Prep tomorrow’s lunch', 'Hot shower'],
  },
}
export const calmPace = { gradual: true, intense: false }
