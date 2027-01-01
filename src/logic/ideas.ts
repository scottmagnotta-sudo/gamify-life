import type { LogKind } from '../types'

export const WEEKDAYS = [0, 1, 2, 3, 4]
export type Form = 'daily' | 'weekly' | 'avoid' | 'limit' | 'count' | 'timer' | 'rating' | 'journal' | 'measure' | 'steps'

export interface Idea {
  form: Form
  area: string
  days?: number[]
  lastNight?: boolean
  logKind?: LogKind
  unit?: string
  smooth?: boolean
  target?: number
}

const AREAS: [RegExp, string][] = [
  [/\b(date|partner|wife|husband|fianc\w*|wedding|girlfriend|boyfriend|call (mom|dad|family)|family|friends?)\b/, 'relationship'],
  [/\b(income|assets|savings|net worth|debt|budget|spending|invest\w*|save|house|mortgage|money|pay off)\b|\$/, 'wealth'],
  [/\b(learn\w*|study\w*|practi[cs]e|course|skill|lessons?|read\w*|meditat\w*|journal\w*|pray\w*|gratitude|mood|write)\b/, 'mind'],
  [/\b(on time|work|office|shift|promot\w*|job|boss|career)\b/, 'career'],
]
const NEGATED = /\b(no|not|never|quit\w*|stop\w*|avoid\w*|without|less|don[’']?t|cut(ting)? (down|back|out)|giv(e|ing) up|stay(ing)? (off|away|clean)|get clean|sober|zero)\b|\w[- ]free\b/
const VICES = /\b(drugs?|weed|marijuana|cannabis|thc|edibles|cocaine|smok(e|ing)|cigarettes?|cigars?|vap(e|es|ing)|nicotine|tobacco|alcohol|beers?|wine|drinking(?! (more |enough )?water)|getting (high|drunk)|porn\w*|gambl\w*|junk( food)?|fast food|soda|candy|sugar|doom ?scroll\w*|bit(e|ing) my nails|nail biting|binge\w*)\b/
/** The name itself says it's about not doing something: "No smoking", "Quit vaping". */
export const isNegated = (name: string) => NEGATED.test(name.toLowerCase())
/** Something to avoid, even when only the thing is named: "Drugs" means fewer of them, never more. */
export const isQuit = (name: string) => isNegated(name) || (VICES.test(name.toLowerCase()) && !/^\s*(learn|read|study|write|talk|call)\b/i.test(name))
/** How a day without it reads in the list of wins. */
export const winName = (g: { name: string; want: string }) => (g.want === 'atMost' && !isNegated(g.name) ? `${g.name}: none` : g.name)

const FORMS: [RegExp, Omit<Idea, 'area'>][] = [
  [/\b(sleep|asleep|bed|bedtime|lights out)\b/, { form: 'daily', lastNight: true }],
  [/\b(gym|workouts?|work out|lift|lifting|run|running|swim|yoga|cardio|exercise)\b/, { form: 'weekly', logKind: 'workout' }],
  [/\b(journal\w*|gratitude|diary)\b/, { form: 'journal' }],
  [/\b(mood|energy|stress level|rate)\b/, { form: 'rating' }],
  [/\b(learn|learning|study|practi[cs]e|course|skill|lessons?)\b/, { form: 'weekly', logKind: 'session' }],
  [/\b(date|date night|call (mom|dad|family))\b/, { form: 'weekly' }],
  [/\b(on time|work|office|shift)\b/, { form: 'daily', days: WEEKDAYS }],
  [/\b(weight|weigh)\b/, { form: 'measure', unit: 'lb', smooth: true }],
  [/\b(income|assets|savings|net worth|debt)\b|\$/, { form: 'measure', unit: '$' }],
  [/\b(save (up )?for|pay off|house|mortgage|promot\w*|get a|become|launch|buy|finish|graduate|move to|plan (the|our) wedding)\b/, { form: 'steps' }],
]

/** A first guess at how to track something from what was typed. Every part of it can be changed. */
export function guess(text: string, quit = isQuit(text)): Idea {
  const t = text.toLowerCase()
  const work = /\bwork ?outs?\b/.test(t)
  const area = work ? 'health' : AREAS.find(([r]) => r.test(t))?.[1] ?? 'health'
  const minutes = t.match(/(\d+)\s*(min|minutes?|mins)\b/)
  const count = t.match(/(\d+)\s+(glasses|cups|pages|push-?ups|sit-?ups|squats|times|steps)\b/)
  const form = FORMS.find(([r]) => r.test(t))?.[1]
  if (quit) return { form: 'avoid', area }
  if (minutes) return { form: 'timer', area, target: Number(minutes[1]), unit: 'minutes' }
  if (count) return { form: 'count', area, target: Number(count[1]), unit: count[2] }
  const idea: Idea = { ...(form ?? { form: 'daily' }), area }
  return idea.form === 'daily' && /\b(weekdays?|workdays?)\b/.test(t) ? { ...idea, days: WEEKDAYS } : idea
}

const ICON_WORDS: [RegExp, string][] = [
  [/\b(sleep|asleep|bed|bedtime)\b/, 'moon'], [/\b(up by|wake|sunrise|morning)\b/, 'sun'], [/\b(smok\w*|vap\w*|cigar\w*|weed)\b/, 'flame'],
  [/\b(water|drink|alcohol|beer|wine)\b/, 'drop'], [/\b(food|eat\w*|junk|meal|diet|sugar|vitamins?)\b/, 'leaf'], [/\b(gym|workout|work out|lift\w*|run\w*|push-?ups)\b/, 'dumbbell'],
  [/\b(read\w*|pages|book|learn\w*|study\w*|course)\b/, 'book'], [/\b(journal|diary|write|writing)\b/, 'pen'], [/\b(date|partner|wedding|love)\b/, 'heart'],
  [/\b(friends?|family|call|mom|dad)\b/, 'people'], [/\b(on time|minutes|screen time)\b/, 'clock'], [/\b(weight|mood|rate)\b/, 'target'], [/\b(home|house|clean|dishes)\b/, 'home'],
  [/\b(guitar|piano|music|song)\b/, 'music'], [/\b(save|money|\$|income|budget|assets)\b/, 'coin'], [/\b(work|promot\w*|job)\b/, 'briefcase'],
]
export const iconFor = (name: string) => ICON_WORDS.find(([r]) => r.test(name.toLowerCase()))?.[1]

export const SUGGESTIONS = [
  'Asleep by 11 PM', 'Take my vitamins', 'No junk food', 'On time to work', 'Date night', 'Meditate 10 minutes',
  'Drink 8 glasses of water', 'Learn a new skill', 'Journal', 'Mood', 'Up by 7 AM',
]
export const DAILY_SUGGESTIONS = ['Take my vitamins', 'Asleep by 11 PM', 'Up by 7 AM', 'On time to work']
