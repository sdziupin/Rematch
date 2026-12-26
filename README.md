<p align="center">
  <img src="./docs/screenshots/hero.png" alt="REMATCH: you vs. you" width="100%" />
</p>

<h1 align="center">REMATCH</h1>

<p align="center">
  Benchmark workouts where your last attempt is the opponent.<br/>
  Race your own recorded splits and see exactly where you won or lost it.<br/>
  iOS, Android and the web. Offline, no account.
</p>

<p align="center">
  <img alt="Expo SDK 57" src="https://img.shields.io/badge/Expo-SDK%2057-111113?style=flat-square&logo=expo&logoColor=white" />
  <img alt="React Native 0.86" src="https://img.shields.io/badge/React%20Native-0.86-111113?style=flat-square&logo=react&logoColor=white" />
  <img alt="TypeScript 6" src="https://img.shields.io/badge/TypeScript-6-111113?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-offline--first-111113?style=flat-square&logo=sqlite&logoColor=white" />
  <a href="./LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-111113?style=flat-square" /></a>
</p>

---

## The idea

Most workout apps record a result. REMATCH records a race.

Every movement and every round of a benchmark is a checkpoint. The next time you do that workout, your previous attempt runs alongside you on those same checkpoints, so you know whether you're ahead or behind while it still matters, not just at the end.

There's no leaderboard and no stranger to chase. Just you and the last version of you.

## Screens

<table>
  <tr>
    <td width="25%"><img src="./docs/screenshots/phone-today.png" alt="Today" /></td>
    <td width="25%"><img src="./docs/screenshots/phone-workout.png" alt="Workout detail" /></td>
    <td width="25%"><img src="./docs/screenshots/phone-active.png" alt="Live rematch" /></td>
    <td width="25%"><img src="./docs/screenshots/phone-result.png" alt="Result and splits" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Today</b><br/>Weekly goal, today's pick, recent bests</sub></td>
    <td align="center"><sub><b>Workout</b><br/>Size, scaling, history, opponent</sub></td>
    <td align="center"><sub><b>Live rematch</b><br/>Delta and race lanes from real splits</sub></td>
    <td align="center"><sub><b>Result</b><br/>Where you won or lost it</sub></td>
  </tr>
  <tr>
    <td><img src="./docs/screenshots/phone-library.png" alt="Workout library" /></td>
    <td><img src="./docs/screenshots/phone-exercise.png" alt="Exercise demo" /></td>
    <td><img src="./docs/screenshots/phone-progress.png" alt="Progress" /></td>
    <td><img src="./docs/screenshots/phone-program.png" alt="Program" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Workouts</b><br/>82 benchmarks, programs, your own</sub></td>
    <td align="center"><sub><b>Exercises</b><br/>118 animated demos with cues</sub></td>
    <td align="center"><sub><b>Progress</b><br/>Totals, calendar, muscle map</sub></td>
    <td align="center"><sub><b>Programs</b><br/>Multi-week plans that re-test</sub></td>
  </tr>
</table>

On wide screens the tab bar becomes a sidebar and every screen gets a two-column layout:

<p align="center">
  <img src="./docs/screenshots/desktop-active.png" alt="Live rematch on desktop" width="49%" />
  <img src="./docs/screenshots/desktop-today.png" alt="Today on desktop" width="49%" />
</p>
<p align="center">
  <img src="./docs/screenshots/desktop-workout.png" alt="Workout detail on desktop" width="49%" />
  <img src="./docs/screenshots/desktop-progress.png" alt="Progress on desktop" width="49%" />
</p>

## What's inside

| | |
|---|---|
| **Checkpoint racing** | A split at every movement and round. The live delta compares you at the same checkpoint and flips the moment past-you reaches your next one first. |
| **Any opponent** | Race your best, your last attempt, or any finished attempt. |
| **Honest personal bests** | Kept separately for each workout version, size (full, ¾, ½, ¼) and scaling (RX, scaled, modified). Editing a workout creates a new version, so old results stay comparable. |
| **Every format** | For time, chippers, ladders and pyramids, AMRAP, EMOM (and every 2 or 3 minutes), intervals, Tabata, Death by, time caps and prescribed rest. Timed holds and rests run their own clocks. |
| **Scaling** | Swap any movement for its easier variant before or during a workout. The result is filed as scaled or modified automatically. |
| **Exercise library** | 118 movements, each demonstrated by an original anime-style hero in your accent colour, with coaching cues, common mistakes, a muscle map and easier or harder progressions. |
| **Programs** | Seven multi-week plans. Each opens and closes on the same benchmark, so the last session is a rematch against the person who started. |
| **Neck collection** | Strength, posture and mobility sessions that keep load off the neck, in their own tab: KEEL, MAST and BEACON with easier versions, warm-up and cool-down. |
| **Combat collection** | Strength built from fight moves, in its own tab: nine sessions from DOJO to KAIJU (horse stances, knuckle and explosive push-ups, uppercut squats, kicks, dumbbells and pull-ups), with a warm-up, a cool-down and the four-week FIGHT CAMP. |
| **Workout of the day** | On featured days Today shows the whole session on one card. One button starts the next part, and each result hands over to the one after it. |
| **Builder** | Make your own benchmarks in any format, ladders and pyramids included. They race, version and track bests like the built-in ones. |
| **Make it yours** | Four themes (Automatic, Graphite, Midnight for OLED, Daylight) and six accents, applied instantly. Choose who the Rematch button races, turn the live movement demos off, set the extra-rest step. |
| **Progress** | Weekly goal and streaks, an 18-week calendar, a 30-day muscle map, first, latest and best for every benchmark, and full history. |
| **Built for training** | Countdown beeps that mix with your music, an optional voice coach, haptics, keep-awake, big touch targets, pause and resume. Motion is short and purposeful (springs under your finger, rings that glide, a burst for a new best) and steps aside when the phone asks for reduced motion. |
| **Health sync** | Apple Health on iPhone, Health Connect on Android (so Google Fit, Fitbit and others see it too). Each finished workout is saved once with the right workout type, its pauses and an energy estimate from your weight; deleting a result removes it again. Recent sessions catch up on their own, and heart rate from your watch shows on every result. Opt-in from Profile. |
| **On iPhone** | Home and Lock Screen widgets for this week's goal and your last race. A Live Activity with the clock and the delta on the Lock Screen and in the Dynamic Island. Rest alerts when the phone is in your pocket, and training reminders on days the week still needs you. All opt-in from Profile. |
| **Web app** | Responsive layout, keyboard shortcuts, installable as a PWA, works offline after the first visit. |
| **Your data** | Sessions survive app kills and reloads. Export everything as one JSON file and restore it anywhere. |

## Content

**82 original benchmarks** (TEMPEST, EMBER, RIPTIDE, AVALANCHE, SUMMIT, VORTEX, ONYX, FLINT, ECHO, CAIRN and more), **6 warm-ups**, **6 cool-downs** and **8 programs**.

| Format | Benchmarks | Scored by |
|---|---:|---|
| For time | 41 | time |
| Chipper | 6 | time |
| Ladder and pyramid | 5 | time |
| Intervals | 11 | total reps |
| AMRAP | 5 | rounds + reps |
| EMOM, E2MOM, E3MOM | 7 | total reps |
| Tabata (8 × 20 s on / 10 s off per movement) | 4 | total reps |
| Death by (one more rep every minute until you miss one) | 3 | total reps |

Workouts are tagged by equipment (bodyweight, mat, pull-up bar, dumbbells, kettlebell, bench or box, jump rope, resistance band) and level (beginner to elite), so recommendations only suggest what you can actually do.

| Program | Length |
|---|---|
| FIRST REMATCH | 3 weeks, 3 sessions a week |
| ENGINE | 4 weeks, 3 sessions a week |
| MIDLINE | 3 weeks, 3 sessions a week |
| LOADED | 4 weeks, 3 sessions a week (dumbbells) |
| ASCENT | 4 weeks, 3 sessions a week (pull-up bar) |
| GAUNTLET | 4 weeks, 4 sessions a week |
| FURNACE | 3 weeks, 3 sessions a week (Tabata, Death by, pyramids) |
| FIGHT CAMP | 4 weeks, 3 sessions a week (fight moves, no equipment) |

## Design

REMATCH is quiet and precise. The interface stays out of the way so the clock and the delta can do the talking. It ships dark (Graphite); Midnight is true black for OLED, Daylight is warm paper white with soft shadows instead of hairlines, and Automatic follows the phone. Six accents (Volt, Mint, Aqua, Orchid, Flamingo, Mono) each have a dark-ground and a deeper light-ground value, so text in the accent stays above 4.5:1.

Graphite tokens:

| Token | Value | Role |
|---|---|---|
| `background` | `#09090B` | Canvas |
| `surface` / `surfaceRaised` | `#111113` / `#18181B` | Cards, controls |
| `border` | `#1F1F23` | Hairlines |
| `text` / `textSecondary` / `textMuted` | `#F4F4F1` / `#A1A1A8` / `#6A6A72` | Type |
| `accent` | `#D6F45B` | The one signal colour: primary actions, "you", ahead |
| `behind` | `#FF7A59` | Behind, lost time |
| `pb` | `#F3C766` | Personal bests |
| `rest` | `#8BA8FF` | Rest periods |

- **Type.** Inter Tight for names and numbers, Inter for everything else. All figures are tabular so clocks and splits never jitter.
- **One accent.** Selected chips invert to white instead of turning green, which keeps the signal colour for actions and race state.
- **No emoji.** Each workout gets its own colour and a monogram, so it looks the same on every platform.
- **The hero.** Every demo is drawn in code, frame by frame: a bald, deadpan hero with ink contours, cel shading, a cape that follows the movement and a few manga effects. The suit takes your accent colour. No images or video.
- **The mark.** A solid disc (you) just ahead of an outlined one (past you). `npm run generate:icons` renders it into every app and web icon.

Tokens live in [`src/theme`](./src/theme). `colors` is a live palette: `makeStyles` sheets rebuild once per theme change, so switching theme or accent re-tints every screen without a reload. Every screen builds on the kit in [`src/components/ui.tsx`](./src/components/ui.tsx) and the motion primitives in [`src/components/motion.tsx`](./src/components/motion.tsx).

## How the race works

The workout engine ([`src/engine/workoutEngine.ts`](./src/engine/workoutEngine.ts)) is a pure, deterministic state machine. Every transition takes elapsed **active** time and returns the next state plus the events it produced. Timed transitions land on their exact boundary, not on the tick that noticed them, so a late timer or a backgrounded phone never stretches an interval.

```text
session
├── version + size + scaling
├── timer (pauses never count)
├── round / movement / reps, rest, EMOM window, time cap
├── checkpoints: r{round}-e{movement}, round-{n}  (+ cumulative reps)
├── event log
└── opponent session
```

There are two kinds of race:

- **Pace** (for time, AMRAP): who reached each checkpoint first.
  ```text
  Round 1    you 02:03    past you 02:08    −5.0 sec
  Round 2    you 04:21    past you 04:17    +4.0 sec
  ```
- **Volume** (intervals, EMOM): the clock is fixed, so the race compares reps banked at the same checkpoint.

The opponent never moves at a smooth, invented pace. The race UI only moves on recorded checkpoint telemetry.

## Architecture

```mermaid
flowchart TB
    UI["Expo Router screens (iOS · Android · web)"] --> STORE["Zustand: active workout + settings"]
    UI --> SVC["Services: sessions, stats, programs, backup, recommendations"]
    STORE --> ENGINE["Workout engine (pure)"]
    ENGINE --> EVENTS["Checkpoints + events"]
    EVENTS --> RACE["Rematch comparator"]
    RACE --> UI
    SVC --> ORM["Drizzle ORM (sqlite-proxy)"]
    ORM --> QUEUE["Serialized async driver"]
    QUEUE --> SQLITE[("expo-sqlite: native SQLite / OPFS on web")]
    CONTENT["Bundled content"] --> SYNC["Versioned content sync"]
    SYNC --> ORM
    ANIM["Pose engine + motions"] --> UI
```

- **Local first.** Nothing between Start and Finish depends on a network.
- **History stays honest.** A workout's identity is its exact structure and scoring. A structural change creates a new version; old results keep their own bests.
- **The timer is domain logic.** Pauses are accumulated explicitly and every transition is computed from active time.
- **Async everywhere.** Drizzle runs through `sqlite-proxy` on expo-sqlite's async API (the sync API busy-waits on the web). All statements share one serialized queue, and transactions hold it.
- **Content reaches existing installs.** On start, bundled content is diffed against the database: new workouts are added, metadata refreshed, changed workouts versioned.

### Stack

React Native 0.86 and React 19 on Expo SDK 57, Expo Router, TypeScript 6, Zustand, expo-sqlite with Drizzle ORM, react-native-svg for animations and charts, expo-audio, expo-speech, expo-haptics and expo-keep-awake for cues, expo-notifications, expo-widgets with @expo/ui for widgets and the Live Activity, and a small local Expo module for health data: Swift for HealthKit, Kotlin for Health Connect (`androidx.health.connect:connect-client`, which needs Android 8.0+; `plugins/withHealthConnect.js` sets minSdk 26). Tests run on Node's test runner via `tsx` against real SQLite (`node:sqlite`).

## Getting started

```bash
git clone https://github.com/sdziupin/Rematch.git
cd Rematch
npm ci

npm start          # then press i (iOS), a (Android) or w (web)
npm run web        # straight to the browser
```

### Web build

```bash
npm run build:web  # static export to dist/
npm run serve:web  # http://localhost:8080 with SPA fallback
```

`dist/` works on any static host with a fallback to `index.html`. Serve it from the domain root so `/sw.js` can cache it for offline use. Data lives in the browser's origin-private file system and can be open in one tab at a time; a second tab offers to take over.

### iOS → TestFlight

Every push to `main` (or a manual run of **iOS → TestFlight** in Actions) runs the checks, prebuilds the native project on `macos-26`, signs it and uploads it to TestFlight. Build numbers come from the run number; bump `version` in `app.json` for a new release. Pull requests only run the checks. A manual run with **upload** unticked archives and exports without uploading. While archiving, `scripts/ios-dsyms.sh` downloads the debug symbols of React Native's prebuilt frameworks into the archive, so crashes inside them can be symbolicated.

The build has two signed targets, each with its own App Store profile, signed manually with the Apple Distribution certificate. CI gets the profiles itself through the App Store Connect API (`scripts/ios-profiles.mjs`): it registers missing App IDs, enables their capabilities, and reuses each profile while it's valid or regenerates it when it isn't.

| Target | Bundle ID | Capabilities | Profile (name) |
|---|---|---|---|
| App | `com.sdziupin.rematch` | HealthKit, App Groups (`group.com.sdziupin.rematch`), Push Notifications | `REMATCH AppStore` |
| Widgets and Live Activity | `com.sdziupin.rematch.widgets` | App Groups (`group.com.sdziupin.rematch`) | `REMATCH Widgets AppStore` |

Secrets: `IOS_DIST_P12_BASE64`, `IOS_DIST_P12_PASSWORD` (Apple Distribution certificate, expires 2027-10-09), `ASC_KEY_P8_BASE64`, `ASC_KEY_ID`, `ASC_ISSUER_ID` (App Store Connect API key with the Admin role, used for profiles and the upload). App Groups are the one thing the API can't assign: if the profile step reports a missing App Group, tick `group.com.sdziupin.rematch` under the App ID's App Groups on developer.apple.com and re-run.

### Checks

```bash
npm test           # 592 tests: engine, race, scoring, stats, DB lifecycle, migrations, backup, content, animations, Health, widgets, reminders
npm run typecheck
```

### Scripts

| Command | What it does |
|---|---|
| `npm run screenshots` | Races TEMPEST twice in a fresh browser and captures every screen in `docs/screenshots/` (needs `serve:web` running). `--appearance light --accent aqua` shoots another look, `--phone-only` skips desktop |
| `npm run generate:icons` | Renders the brand mark into the app, splash, adaptive and web icons |
| `npm run generate:sounds` | Re-synthesises the cue sounds in `assets/sounds/` |
| `npm run motion-sheet -- out.html --only burpee,pull-up` | Renders exercise animations as a contact sheet. `--accent aqua --appearance light` shows another look, `--thumbs` the small stills used in lists |

Both Playwright scripts accept `CHROMIUM_PATH` to use an existing Chromium.

### Keyboard (web)

| Key | During a workout |
|---|---|
| `Space` / `Enter` | Next movement · skip rest · resume |
| `↑` `+` / `↓` `−` | Count reps |
| `P` / `Esc` | Pause or resume |

## Project structure

```text
app/                 Expo Router screens
  (tabs)/            Today, Workouts, Exercises, Progress, Profile
  workout/           Detail, live workout, recovery, result
  exercise/ program/ opponent/  builder.tsx  challenge.tsx  onboarding.tsx
src/
  animation/         Skeleton and pose solver, the drawn hero (figure, cape, gear, effects), motions for every exercise
  components/        UI kit, charts, race UI, dialogs, wordmark
  content/           Exercises, workouts, programs (+ validation tests)
  db/                Schema, migrations, async driver, content sync
  domain/            Timer, rematch comparator, scoring, stats, scaling, Health and widget data
  engine/            Deterministic workout state machine
  services/          Sessions, stats, programs, backup, cues, recommendations, Health, notifications, theme
  store/             Zustand stores
  theme/             Themes, accents, type and spacing tokens, theme store
  widgets/           iOS widget and Live Activity layouts (expo-widgets)
modules/
  rematch-health/    Local Expo module: HealthKit (Swift) and Health Connect (Kotlin): access, saving, deleting, weight, heart rate
plugins/             Expo config plugin for Health Connect (minSdk)
public/              Web shell: manifest, icons, service worker
assets/              App icons and cue sounds
docs/screenshots/    README images (generated)
scripts/             Web server, screenshots, icons, sounds, motion sheet
```

## Guarantees

Enforced by tests:

- Paused time never leaks into active time.
- Timed steps, rests and EMOM windows end on their exact boundaries.
- Race comparison uses checkpoint telemetry, ordered by position in the workout.
- RX and scaled results never share a best, and a session can only move down the scaling ladder.
- Abandoned or time-capped attempts never set a best; deleting a best promotes the next one.
- Existing installs upgrade in place without losing bests.
- A backup restores onto any install, even one that numbered workout versions differently.
- The 31 original workout structures never change (snapshot test).

## Acknowledgements

Several feature ideas (exercise library with demos, body map, programs, rest timer, heatmap, backup export, keyboard-driven web UI) were inspired by [openGym](https://github.com/DuarteSantos8/openGym). No code, data or media was copied. REMATCH's animations, sounds, content and code are original.

## License

[MIT](./LICENSE)

<br/>

<p align="center">
  <img src="./docs/readme/mark.svg" alt="" width="40" /><br/>
  <sub>Your best competition already knows all your excuses.</sub>
</p>
