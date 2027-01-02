# Harness

How to set up, run, build, check and measure. What the tests cover and how to write one is in [TESTING.md](TESTING.md).

## Setup

Node 24 or newer. CI uses 26. No API keys, no environment variables.

```bash
npm install
npm install --no-save puppeteer-core    # before any test, harness or studio
```

`puppeteer-core` is left out of `package.json` on purpose, and every plain `npm install` removes it again. Tests, harnesses and studios also need Edge at its usual Windows path.

## Run and build

```bash
npm run dev          # http://localhost:3000/east-vs-west-game/
npm run build        # into dist/
npm run preview      # serves dist/
npm run docs:check   # the documents, as CI checks them
```

`vite.config.ts` sets `base: '/east-vs-west-game/'` for GitHub Pages (live at https://pisberg.github.io/east-vs-west-game/). `npm run build:mobile` builds with relative paths for the apps.

## Before you commit

1. `npx tsc --noEmit`. **Always.** `vite build` strips types without looking at them, so a missing import passes the build and crashes at runtime (white screen). The codebase typechecks clean, and CI holds every pull request to it.
2. The e2e tests that cover what you touched ([TESTING.md](TESTING.md#what-is-covered)).
3. `npm run docs:check`.
4. A model, a paint or `UNIT_SHEET` changed: `node scripts/unit-portraits.cjs` takes the buy panel's pictures again.

## Frozen builds

Long runs want a build that does not change under them: on the dev server an edit reloads the pages in mid-measurement.

```bash
npx vite build --outDir <dir>
npx vite preview --outDir <dir> --port 3100
```

Give the harness or the suite `--url=http://localhost:3100/east-vs-west-game/`. To compare two builds, serve both (the second one with `--bypass-lock`, see [Known traps](#known-traps)) and use the same seeds.

## Measuring the game

A change to a number in `constants.ts` or to how the computer plays is measured before and after. Each script's header has its options and how many runs it takes to tell a difference from chance.

| Script | Question it answers |
|---|---|
| `scripts/match-harness.cjs` | How did whole matches go: score, lead changes, when it was settled, trains, forces, landmarks, depots. `--units` adds every unit's value destroyed per dollar |
| `scripts/balance-harness.cjs` | The same value per dollar, from one real-time match per map |
| `scripts/duel-matrix.cjs` | Who beats whom for the same money, on a bare plain. It also checks the `beats`/`fears` tips of the buy panel |
| `scripts/card-harness.cjs` | What a War Card is worth |
| `scripts/op-harness.cjs` | How hard the special operations and Endless are |
| `scripts/march-harness.cjs` | How far the computer gets on the Long March |
| `scripts/strategy-harness.cjs` | Whether a plan is worth something: a script commands the West |

- **Unit stats.** Healthy is 0.5 to 1.5 of value destroyed per dollar; Anti-Air runs hotter by design, because hard counters trade up. Then run `duel-matrix.cjs` and correct the tips it names.
- **Same seed, same match.** `match-harness.cjs` plays through `__ewDebug.fastForward(ticks)` (the tick called in a loop, no waiting for frames; refused online), about 30 s a match. Compare two builds on the same `--seeds`.
- **One seed deals the same trains, weather and drops on every map**, so its seven maps are not seven independent battles. Before you call something a bias for one side, repeat it on fresh seeds (`--from=15`).
- **Duels belong on a bare plain.** On real ground the same riflemen beat each other 12:0, depending on who had the hill. Whole matches even that out (60 of them: West 28).
- **Give a rule to one side only** with `--query=`: `assaults=EAST`, `depots=WEST`, `upgrades=WEST`, `obstacles=WEST`, or `west=normal&east=hard` for two levels. Then the other way round.
- **Rules that are off in a battle between two computers**, so that the baselines stay: forces, landmarks, depots, cards, upgrades. `?spectate` takes each by name (`&forces`).
- Two computers in `?spectate` catch up by the clock, so a slow headless run still simulates at full speed. `?spectate&map=X&speed=N&mode=basehp` is what `balance-harness.cjs` opens.

## Looking at the game

| Script | Picture |
|---|---|
| `scripts/unit-studio.cjs` | One unit in the real scene: standing, moving, shooting, close and from the player's height. `node scripts/unit-studio.cjs TANK out.png` |
| `scripts/terrain-studio.cjs` | What stands on the field and what the war does to it. `node scripts/terrain-studio.cjs trees out.jpg --map=WINTER` |
| `scripts/unit-portraits.cjs` | Takes the buy panel's pictures anew (`public/units.webp`, about 2 minutes) |

All three want the dev server.

## Dependencies

- **three is held below 0.188**, because `postprocessing` 6.39.6 declares `three >=0.168 <0.188`. When that range opens up, read the 187 to 188 notes first: ambient and hemisphere lights start to reflect off standard materials, and this scene has no environment map, so expect the picture to change. Look at every map and run smoke27 again.
- `@types/three` follows three's minor version. TypeScript keeps its `~`, because its minor versions break things.
- **Capacitor majors go through `npx cap migrate`**, and the native files must have LF line endings while it runs: its text replacements look for `\n`, and with a Windows checkout they silently match nothing. It also needs a symlink for iOS, which Windows refuses without Developer Mode; then it stops before the Android half. Read the whole diff afterwards.
- `vite.config.ts` marks `n8ao` as free of side effects, or 44 kB of ambient occlusion nobody switches on would ship.
- **`@lat.md/core`** checks `lat.md/`. It is the small half of the `lat.md` package, without its web server and its embedding model. The `overrides` in `package.json` lift three packages below it past published advisories (katex, minimatch, toml); drop them when `npm audit` stays quiet without.

## The mobile apps

Android and iOS are the same game in a Capacitor shell. `npm run cap:sync` builds and copies it into both projects; on Windows without Developer Mode it does Android and then stops at a symlink, so run `npx cap sync android` there.

The workflow only runs on pushes to `main`. After touching `android/`, `ios/` or a Capacitor version, start it on the branch: `gh workflow run mobile-build.yml --ref <branch>`. The iOS job needs the `xcode-27` runner.

## What CI runs

| Workflow | On | What |
|---|---|---|
| `.github/workflows/docs.yml` | pull requests, `main` | `lat-core check`, then `scripts/check-docs.cjs` and its self-test |
| `.github/workflows/typecheck.yml` | pull requests, `main` | `npx tsc --noEmit` |
| `.github/workflows/codeql.yml` | pull requests, `main`, weekly | Static analysis |
| `.github/workflows/dependency-review.yml` | pull requests | New dependencies with known holes |
| `.github/workflows/deploy.yml` | `main` | Builds and publishes to GitHub Pages: **a merge is live at once** |
| `.github/workflows/mobile-build.yml` | `main`, by hand | Both apps |
| `.github/workflows/scorecards.yml` | `main`, weekly | Supply-chain score |

No job builds or plays the game for a pull request.

## The documents

`lat-core check` follows the links in `lat.md/` and the `// @lat:` comments in the source. `scripts/check-docs.cjs` looks after the rest: the size of `CLAUDE.md`, every section, file and heading the root documents name, one row per test in `TESTING.md`, every map, mode and unit in `CAPABILITIES.md`, a pointer in every source file, and the table in `ARCHITECTURE.md`, which `node scripts/check-docs.cjs --write` renews. Neither knows whether a sentence is true.

## Known traps

- **Two previews at once.** Vite lets one preview run per project. The second stops with "Found another Vite preview process for this project" unless it gets `--bypass-lock`. On Windows the server can outlive the shell it was started in; the message names its PID.
- **`lat-core` takes up to ten seconds to start** on Windows. To read a section, open the file.
- **`lat-core check` says "No init version recorded".** That is about its agent hooks, which this repo does not use. It is not an error.
- **Line endings.** The repo holds LF, a Windows checkout CRLF. A script that edits a file by text has to cope with both.
