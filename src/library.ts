import type { Area, LogKind } from './types'
import { WEEKDAYS } from './logic/ideas'

/** Every choice offered by the starting quiz and "Browse all ideas". General ideas for anyone; nothing here is personal. */
export const EXTRA_AREAS: Area[] = [
  { id: 'home', name: 'Home', color: '#b8977a', icon: 'home' },
  { id: 'family', name: 'Family and friends', color: '#b48ac9', icon: 'people' },
  { id: 'learning', name: 'Learning', color: '#5fb0b8', icon: 'book' },
  { id: 'creativity', name: 'Creativity', color: '#8f93d6', icon: 'music' },
  { id: 'faith', name: 'Faith and meaning', color: '#9fae5b', icon: 'sun' },
  { id: 'fun', name: 'Fun and adventure', color: '#d96a6a', icon: 'mountain' },
]

export interface Quit {
  label: string; group: string; area: string
  /** What is counted when cutting down, and how many a normal week has. */
  unit?: string; now?: number
  no?: string; less?: string
  /** Stopping suddenly can be dangerous, so the quiz says to talk to a doctor. */
  careful?: boolean
  meals?: boolean
}
const quits = (group: string, area: string, list: (string | Omit<Quit, 'group' | 'area'> & { area?: string })[]): Quit[] =>
  list.map((q) => ({ group, area, ...(typeof q === 'string' ? { label: q } : q) }))
export const QUITS: Quit[] = [
  ...quits('Substances', 'health', [
    { label: 'Smoking', unit: 'cigarettes', now: 70 }, 'Vaping', { label: 'Nicotine pouches', unit: 'pouches', now: 35 }, { label: 'Drinking', unit: 'drinks', now: 10, careful: true },
    'Weed', { label: 'Drugs', careful: true }, { label: 'Too much caffeine', no: 'No extra caffeine', less: 'Less caffeine', unit: 'cups', now: 20 }, { label: 'Energy drinks', unit: 'cans', now: 7 },
  ]),
  ...quits('Food', 'health', [
    { label: 'Junk food', meals: true }, { label: 'Fast food', meals: true }, { label: 'Soda', unit: 'drinks', now: 10 }, 'Sweets', 'Late-night snacking', 'Mindless eating', { label: 'Skipping meals' },
    { label: 'Eating out', area: 'wealth' },
  ]),
  ...quits('Screens', 'mind', [
    'Doomscrolling', { label: 'Social media', unit: 'hours', now: 14 }, { label: 'Phone in bed', area: 'health' }, { label: 'Binge-watching', unit: 'hours', now: 14 }, { label: 'Too much gaming', no: 'No gaming', less: 'Less gaming', unit: 'hours', now: 14 },
    'Porn', { label: 'Phone during meals', area: 'relationship' }, 'Checking the news',
  ]),
  ...quits('Sleep and body', 'health', ['Staying up late', { label: 'Hitting snooze' }, 'Oversleeping', 'Nail biting', { label: 'Sitting all day', no: 'No all-day sitting' }, { label: 'Skipping workouts' }]),
  ...quits('Money', 'wealth', ['Impulse buying', 'Online shopping', 'Gambling', { label: 'Delivery apps' }, { label: 'Buy now, pay later', no: 'No buy now, pay later', less: 'Less buy now, pay later' }]),
  ...quits('Mindset and people', 'mind', [
    'Procrastinating', 'Negative self-talk', 'Overthinking', 'Complaining', 'Swearing', { label: 'Comparing myself to others' }, { label: 'Losing my temper', area: 'relationship' }, { label: 'Gossiping', area: 'relationship' },
    { label: 'Canceling plans', area: 'relationship' }, { label: 'Saying yes to everything', no: 'No automatic yes', less: 'Less automatic yes' }, { label: 'Being late', area: 'career' }, { label: 'Working late', area: 'career' }, { label: 'Work email at night', area: 'career' },
  ]),
]
const inWords = (label: string) => label[0].toLowerCase() + label.slice(1)
export const quitName = (q: Pick<Quit, 'label' | 'no' | 'less'>, stop: boolean) =>
  stop ? q.no ?? `No ${inWords(q.label)}` : q.less ?? `Less ${inWords(q.label)}`

/** Done some days of the week. */
export interface Habit { name: string; area: string; aim: number; log?: LogKind }
const habits = (area: string, list: [string, number, LogKind?][]): Habit[] => list.map(([name, aim, log]) => ({ name, area, aim, log }))
export const HABITS: Habit[] = [
  ...habits('health', [['Gym', 4, 'workout'], ['Run', 3, 'workout'], ['Long walk', 4], ['Home workout', 3, 'workout'], ['Bike ride', 2, 'workout'], ['Swim', 2, 'workout'], ['Yoga', 2, 'workout'], ['Play a sport', 1, 'workout'], ['Martial arts', 2, 'workout'],
    ['Eat healthy', 5, 'meal'], ['Cook at home', 4, 'meal'], ['Meal prep', 1], ['Alcohol-free night', 5], ['Eight hours of sleep', 5]]),
  ...habits('mind', [['Meditation session', 4], ['Long read', 4, 'session'], ['Therapy', 1], ['Time in nature', 2], ['Digital detox evening', 2], ['Write in my journal', 3], ['Do nothing for a while', 2], ['Puzzle or chess', 2]]),
  ...habits('relationship', [['Date night', 1], ['Quality time, no phones', 3], ['Do something thoughtful', 2], ['Real talk', 1], ['Try something new together', 1], ['Go on a first date', 1], ['Cook together', 1]]),
  ...habits('career', [['Deep work block', 5, 'session'], ['Work on a new skill', 3, 'session'], ['Side project', 3, 'session'], ['Network with someone', 1], ['Apply for jobs', 3], ['Weekly review', 1], ['Ask for feedback', 1], ['Portfolio work', 1, 'session']]),
  ...habits('wealth', [['Budget check-in', 1], ['No-spend day', 3], ['Move money to savings', 1], ['Side income work', 2, 'session'], ['Bring lunch from home', 4], ['Learn about investing', 1, 'session'], ['Sell something I don’t use', 1]]),
  ...habits('home', [['Deep clean one room', 1], ['Laundry, start to finish', 1], ['Clear one drawer or shelf', 1], ['Grocery run with a list', 1], ['Fix something', 1], ['Yard or plant care', 2]]),
  ...habits('family', [['Call a parent', 1], ['See friends', 1], ['Family dinner', 3], ['Play with the kids', 5], ['Reach out to someone I miss', 1], ['Game night', 1]]),
  ...habits('learning', [['Study session', 4, 'session'], ['Language practice', 4, 'session'], ['Online course', 3, 'session'], ['Coding practice', 3, 'session'], ['Watch a documentary', 1]]),
  ...habits('creativity', [['Play an instrument', 4, 'session'], ['Draw or paint', 3, 'session'], ['Write', 3, 'session'], ['Take photos', 2], ['Make music', 2, 'session'], ['Craft or build something', 1, 'session']]),
  ...habits('faith', [['Go to a service', 1], ['Volunteer', 1], ['Read scripture', 4], ['Time to reflect', 2]]),
  ...habits('fun', [['Hobby time', 2], ['Go somewhere new', 1], ['Hike', 1, 'workout'], ['See live music or a show', 1], ['Something just for me', 1]]),
]

/** One tap each day. */
export interface Daily { name: string; area: string; days?: number[]; lastNight?: boolean }
const dailies = (area: string, list: (string | Omit<Daily, 'area'>)[]): Daily[] => list.map((d) => ({ area, ...(typeof d === 'string' ? { name: d } : d) }))
export const DAILIES: Daily[] = [
  ...dailies('health', [
    { name: 'Asleep by 11 PM', lastNight: true }, { name: 'Asleep by midnight', lastNight: true }, 'Up by 7 AM', 'Take my vitamins', 'Take my medication', 'Drink enough water', 'Hit my steps', 'Hit my protein', 'Eat vegetables', 'Eat breakfast',
    'Stretch', 'Get sunlight', 'Skincare', 'Floss', { name: 'Screens off before bed', lastNight: true },
  ]),
  ...dailies('mind', ['Meditate', 'Read a few pages', 'Write down one good thing', 'Plan tomorrow', 'Five minutes of breathing', 'Get outside', 'Phone away for the first 30 minutes']),
  ...dailies('relationship', ['Say one thing I appreciate', 'Ten minutes of real conversation', 'Put my phone away at dinner', 'Kiss hello and goodbye']),
  ...dailies('career', [
    { name: 'On time to work', days: WEEKDAYS }, { name: 'Hardest task first', days: WEEKDAYS }, { name: 'Plan the workday', days: WEEKDAYS }, { name: 'Clear my inbox', days: WEEKDAYS }, { name: 'Take a real lunch break', days: WEEKDAYS }, { name: 'Log off on time', days: WEEKDAYS },
  ]),
  ...dailies('wealth', ['Check my accounts', 'Write down what I spent', 'Stay on budget', 'Make coffee at home']),
  ...dailies('home', ['Make the bed', 'Dishes done', 'Ten-minute tidy', 'Water the plants', 'Walk the dog']),
  ...dailies('family', ['Text a friend', 'Read to the kids', 'Check in on someone']),
  ...dailies('learning', ['Learn ten new words', 'Review my notes', 'Learn one new thing']),
  ...dailies('creativity', ['Practice for fifteen minutes', 'Write a page', 'Sketch something']),
  ...dailies('faith', ['Pray', 'Gratitude', 'One kind act']),
  ...dailies('fun', ['Laugh at something', 'Do one thing just for fun']),
]

/** Numbers typed in now and then. `rate`: a score from 1 to 5 each day instead. */
export interface Measure { name: string; area: string; unit?: string; smooth?: boolean; rate?: boolean }
const measures = (area: string, list: (string | Omit<Measure, 'area'>)[]): Measure[] => list.map((m) => ({ area, ...(typeof m === 'string' ? { name: m } : m) }))
export const MEASURES: Measure[] = [
  ...measures('health', [
    { name: 'Weight', unit: 'lb', smooth: true }, { name: 'Body fat', unit: '%', smooth: true }, { name: 'Waist', unit: 'inches' }, { name: 'Hours slept', unit: 'hours', smooth: true }, { name: 'Steps', unit: 'steps', smooth: true },
    { name: 'Resting heart rate', unit: 'bpm', smooth: true }, { name: 'Calories', unit: 'cal', smooth: true }, { name: 'Best bench press', unit: 'lb' }, { name: 'Best squat', unit: 'lb' }, { name: 'Energy', rate: true },
  ]),
  ...measures('mind', [{ name: 'Mood', rate: true }, { name: 'Stress', rate: true }, { name: 'Focus', rate: true }, { name: 'Screen time', unit: 'hours', smooth: true }, { name: 'Books finished', unit: 'books' }]),
  ...measures('relationship', [{ name: 'How connected we feel', rate: true }, { name: 'Hours together', unit: 'hours' }]),
  ...measures('career', [{ name: 'Salary', unit: '$' }, { name: 'Hours worked', unit: 'hours' }, { name: 'Applications sent', unit: 'applications' }, { name: 'Sales', unit: '$' }, { name: 'How work felt', rate: true }]),
  ...measures('wealth', [
    { name: 'Income', unit: '$' }, { name: 'Assets', unit: '$' }, { name: 'Net worth', unit: '$' }, { name: 'Savings', unit: '$' }, { name: 'Debt', unit: '$' }, { name: 'Investments', unit: '$' }, { name: 'Monthly spending', unit: '$' }, { name: 'Credit score', unit: 'points' },
  ]),
  ...measures('home', [{ name: 'House fund', unit: '$' }, { name: 'How home feels', rate: true }]),
  ...measures('family', [{ name: 'Friends seen this month', unit: 'people' }]),
  ...measures('learning', [{ name: 'Study hours', unit: 'hours' }, { name: 'Test score', unit: 'points' }]),
  ...measures('creativity', [{ name: 'Word count', unit: 'words' }, { name: 'Pieces finished', unit: 'pieces' }]),
  ...measures('faith', [{ name: 'Sense of purpose', rate: true }]),
  ...measures('fun', [{ name: 'How fun today was', rate: true }, { name: 'Places visited', unit: 'places' }]),
]

export const BIG: { name: string; area: string }[] = Object.entries({
  health: ['Lose weight', 'Build muscle', 'Run a 5K', 'Run a half marathon', 'Fix my sleep', 'Get a full check-up', 'Do my first pull-up'],
  mind: ['Feel calmer day to day', 'Start therapy', 'Read 20 books this year', 'Find a hobby I love'],
  relationship: ['Find a partner', 'Plan a trip together', 'Communicate better', 'Move in together'],
  career: ['Get promoted', 'Ask for a raise', 'Change jobs', 'Change careers', 'Start a business', 'Get certified'],
  wealth: ['Pay off my debt', 'Build an emergency fund', 'Start investing', 'Buy a home', 'Buy a car', 'Save for a trip'],
  home: ['Declutter the whole place', 'Redo a room', 'Move somewhere better'],
  family: ['Make new friends', 'Mend a relationship', 'Host something', 'Be a more present parent'],
  learning: ['Learn a language', 'Finish a degree', 'Finish a course', 'Learn to code'],
  creativity: ['Write a book', 'Learn a song start to finish', 'Put my work out there', 'Record something'],
  faith: ['Find a community', 'Work out what matters to me'],
  fun: ['Take a big trip', 'Try ten new things this year', 'Learn to cook five great meals'],
}).flatMap(([area, names]) => names.map((name) => ({ name, area })))
