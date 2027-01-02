# Gamify Life

A personal app that turns daily habits and big goals into a game. One user, on an iPhone. Mobile-first web app, no backend.
This repository is public. Never put the user's answers, goals or habits in code, tests, comments or commits. They live in `PROFILE.md`, which is gitignored.

## Commands
- `npm install` once, then `npm run dev` to run it (http://localhost:5173)
- `npm test` runs the tests; `npm run build` type-checks and builds to `dist/`
- `npm run single` also makes `dist/gamify-life.html`, one file that opens with a double-click
- Pushing to `main` tests and publishes to GitHub Pages (`.github/workflows/deploy.yml`)

## How to work on it
- Build in phases, stop after each, and ask "What still doesn't feel like yours?" Plain English. Suggest extra features only at the end of a phase.
- 1 (done): editable areas, trackers and rules; XP, levels, badges, quests, rewards; one-tap Today; "I'm bored"; offline.
- 2: Edit mode for the home screen, themes, tone, celebration style, modes, charts, heatmap, a wall of wins. Comeback bonus XP for the first win after a slip or gap. After a slip, lead with the overall record, streak second. A bad-day minimum per goal that still counts (with modes). One or two planned passes a month on “do” goals, so a logged miss doesn’t reset the streak; never on avoid goals.
- 3: onboarding redo, whys, one-year vision, habit swaps, an if-then plan per goal (when, where, likely obstacle, what to do). 4: insights, suggestions, monthly reset, weekly review, backup reminder, app lock.
- Priorities: few taps, simple, adult look. Customizing stays under Edit; the daily check-in stays under 30 seconds.
- Voice (`src/voice.ts`): tough and data-driven about the next move, never about the person. Never shame.

## Decisions (all tested in `src/**/*.test.ts`)
- The past is never rewritten. Each entry stores its `result` and the slip rule in force; each `event` stores the XP it earned. Rules apply from when they change.
- XP and levels are sums of `events`. Spending on rewards only lowers the balance. Slips never remove XP or badges. Undo and "not logged" are the only ways to remove an entry's XP.
- A new level curve is anchored at the current level (`changeCurve`), so levels never drop.
- Days are `YYYY-MM-DD`, fixed when logged. A day ends at `dayEndHour` (default 3 AM) local time. Weeks start Monday. Today and the 2 days before can be changed.
- Targets and gap rules are dated histories, so earlier days keep theirs. An unlogged day pauses a streak by default; if set to reset, only once it can't be backfilled.
- `kind` is how it's logged; `per`, `want` and `by` define a win. These lock once something is logged. `days: []` means whenever.
- Weekly targets: finishing one creates a `week` event worth `weekAdds` streak days. Targets are minimums; extras count.
- Below a daily target is `open`, not a slip. Using some within a weekly limit is also `open`: it holds the streak, and only a day with none adds to it.
- A streak must never grow from doing something being avoided. `isQuit` (`src/logic/ideas.ts`) spots quitting words and named vices; `looksBackwards` trackers ask on Today and `makeAvoid` corrects them and their past days.
- `src/library.ts` holds every choice in the quiz and “Browse all ideas” (the same screens, reopened). Reopening only adds trackers and never touches existing ones. Keep it generic: it is public.

## Data
- `src/db.ts`: Dexie. Changing stored data needs a new version with an upgrade, a pre-upgrade copy in `safety`, and a test like `src/migrate.test.ts`. Old backups must still restore (`src/backup.ts`).
- Every write goes through `act()` in `src/actions.ts`, which awards what was earned and returns an exact undo.
- No analytics, network calls or outside fonts or services. `src/sw.js` keeps the app offline.

## Design
Black board, muted metal area colours, Archivo with narrow heavy numbers, small corners, line icons. A win sweeps the area's colour across the row. Tokens are in `src/index.css`.
