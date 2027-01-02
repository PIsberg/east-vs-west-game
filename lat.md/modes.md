# Modes

Ways to play besides one battle against the computer. Each has a pure file for its rules, and App
holds the running one.

## Special operations

Battles with an order of their own. Nobody commands the East: a script sends it in waves and says
when the order is carried out or lost.

In the code: `operations.ts`, App's `mission`, engine prop `operation`.

A base-HP battle without a CPU commander. Every `LOOK_TICKS` ticks `lookAtOp` shows the director the
field and puts its answer on it (`field`, the `free` way through `spawnUnit`, with `unit.tag` for
whom the script asks after). Local play only, so `opRef` is not in the checksum. In one,
`matchDecided()` is true once `opRef.current.over` is set, the East's base cannot be damaged, the
underdog income is off, and once the last wave is in and nobody but men in houses is left of it,
they come out (`opRef.sortie`), or the battle would never end. A breakthrough refund is per
purchase, here and in every other battle: each man brings back his share of the squad's price, or an
open field prints money (smoke26). Waves come behind `barrage(EAST, OUTPOST)`, or lining up at their
edge wins everything; `shells: false` where the player has to go there. **Measure a change with
`node scripts/op-harness.cjs`** (the computer plays West through `?op=<id>&auto=hard`, `--crowd=2,3`
tries other numbers): normal should win the early ones and lose the last. smoke53.

`operations.ts` is pure: ten missions (`OPERATIONS`: ground, funds, waves, `judge`, and with
`landmarks` the map's landmark, with `guard` one to look after, which the East's guns are on from
the start and the West's cannot harm), the director `direct(op, run, sight, rnd)` (which wave is
due, how the order stands), `muster` (who stands where) and the log (`ewv-operations`). A new
mission is one entry; `crowd` is the one dial for how hard it is. Four of the ten bring
[[battle-systems#The bosses]], two are about [[battle-systems#The landmarks]].

`components/Operations.tsx` has `OperationsCard` (menu), `OperationsBoard` and `OperationResult`
(end screen, in the `debrief` prop). What the player sees during one is `OrderPanel` in
`BattleHud.tsx`, fed by `GameState.op`.

## Endless

A special operation without a last wave: how far one gets is the score.

**Endless** is one of them with `endless: true`: the wave is the score (`GameState.op.wave`,
`BattleReport.op.wave`), War Cards are on and dealt by the script to the West alone (`Wave.hand` →
`dealHands`), and `fileReport` counts it as neither won nor lost. `--ops=endless:DESERT` measures
it. smoke54.

`endless.ts` is pure: an `Operation` without a last wave for the same director
(`endless(map, seed)`), the wave table `endlessWave(seed, n)` (a function of nothing else, which is
why the panel can announce the next one), `findOperation` (what `?op=` and `ewv-rematch` name) and
the record per map (`ewv-endless`). A new kind of wave is one entry in `KINDS`. A boss comes every
fifth wave, and every third deals the player a hand of [[battle-systems#War Cards]].

## The Long March

A run of special operations on a road map, with one army that has to last.

**The Long March** is a chain of them with `march: true`: `lineNow` is what is left of the
headquarters, `lineMin` where the column falls back (`WOUND` below what it had; the engine holds it
there and `lost` ends the battle, so the building stands and `fought` puts the march back on the
road), `cards` are the West's alone and in play from tick 1 (so one-off cards such as the War Chest
work in every battle), `army` walks in through `arrive`. At the end `column()` lists everybody who
can march on, whoever rides, sits in a house or crossed the far edge (`aheadRef`) included, and it
goes out in `BattleReport.op.march`. A breakthrough pays the West nothing there. **Measure a change
with `node scripts/march-harness.cjs --wise`** (the computer plays whole marches; `--crowd=` tries
other strengths). When the computer plays West, `BattleReport.won` is the East's view: ask the
winner. smoke57.

`march.ts` is pure: the road map (`route(seed)`), the state (`March`, saved in `ewv-march` after
every step) and the functions that move it on (`enlist`, `goTo`, `fought`, `take`, `decide`), a
battle on the way as an `Operation` (`battleOf`), who can march and where they stand (`canMarch`,
`best`, `camp`). A new event is one entry in `EVENTS`, a new hardship one in `TWISTS` plus the line
in `battleOf` that does it, a new oath one in `OATHS` plus the place that asks `sworn(m, …)`; ask
`lineOf(m)` for what the headquarters can hold, never `LINE`. Exposed as `window.__ewMarch`.

A battle costs `WOUND` points at most; then `lineMin` is reached and the column falls back to where
the road forks. Between battles nothing runs; App keeps the state.

`components/March.tsx` has `MarchCard` (menu), `MarchBoard` (road map, spoils, events, the army) and
`MarchResult` (end screen).

## The Daily Operation

One battle a day, the same for everybody, derived from the UTC day number.

In the code: `dailyOp.ts`.

App holds the running one in `daily` and derives what the engine gets from it at render time
(`effMapType`, `effGameMode`, `effCpu`, `effAsym`, `banned`), so the player's saved menu settings
are never written. **UI that describes the running battle must read the `eff*` values, not the menu
state.** The engine gets it through generic props: `matchSeed`, `startCards` (war gear both sides
hold from tick 1), `briefing` (opening headline), `moneyMultByTeam`, `bannedUnits`. `rematchAs` is
what Rematch leaves in `ewv-rematch` (`daily`, `bootcamp`, `op:<id>` with `op:endless:<map>`,
`challenge:<id>` or `1`). `window.__ewDaily(ms)` returns any day's battle; smoke34.

`dailyOp.ts` is pure: `dailyOp(nowMs)` derives the whole battle from the UTC day number, plus star
rating, the day's log (`ewv-daily`) and the share text. A new twist is one entry in `GEAR` or
`RULES` (adding one reshuffles every later day).

`components/DailyOperation.tsx` has `DailyCard` (menu) and `DailyResult` (end screen, above the
debrief).

## Boot Camp

Lessons on fixed ground, with a sergeant and no computer commander.

In the code: `bootCamp.ts`, App's `drill`.

Fixed ground (`DRILL_SEED`), no computer commander, cards, train or counter-offensives.
`GameState.score` is the engine's own object and is counted in place, so whoever wants to compare
with "before" has to copy it. Passing goes through `graduate()`, not `fileReport`: it is no battle.
smoke43 plays it with a real mouse.

`bootCamp.ts` is pure: `step(drill, sight)` looks at the HUD snapshot and says how the drill goes on
and which enemies to send. A new lesson is one entry in `LESSONS`.

`components/BootCamp.tsx` has the sergeant, the `Spotlight` (rings a HUD element by selector, or a
field position through `__ewCam.onScreen`) and the graduation. App's `drill` flag hands the engine
**no CPU team** plus `localTeam` West, and buys the enemies through `spawnQueue`; the engine knows
nothing of it.

## Challenges

Preset missions with a handicap, a time limit or a banned arsenal.

In the code: `CHALLENGES` in App.tsx.

Preset missions with modifiers — `moneyMult` (handicap applies at GameCanvas MOUNT, so
`startChallenge` bumps `gameKey`), `maxDurSec` (win duration checked in `onChallengeWon`),
`infantryOnly` (guard in `handleSpawnRequest` + disabled buttons). Completions persist in
`ewv-challenges`; badges render on the splash. New missions are new array entries.

## Grand Campaign

A war over 14 territories: armies move one step at a time, and contested ground is fought for in a
real battle.

In the code: `campaign.ts`, board UI in App, save `ewv-campaign`.

Player is WEST vs one named commander for the whole war. One-step army moves; contested ground arms
a `pendingBattle` the 3D battle decides (map from territory terrain, always basehp,
`moneyMultByTeam` from strength difference, `bannedUnits` roster locks from held bonuses —
harbor→gunboat/cruise, airbase→air strikes, silo→nuke). Losers bleed strength and retreat or die;
reinforcement every other round; win by taking the enemy capital or breaking every army.
Handicaps/locks resolve at launch so board changes can't leak into a running fight; a mid-battle
quit resumes into the fight.

`campaign.ts` is pure: 14-territory graph, army moves, enemy turn heuristic, battle handoff
settings, `ewv-campaign` persistence. App owns the screens; battles launch through generic
GameCanvas props (`onGameOver`, `moneyMultByTeam`, `bannedUnits`).

## Service record and history

Ranks, medals and the last battles, kept across matches.

In the code: `career.ts`.

At game over the engine builds a `BattleReport` from its refs and passes it to `onGameOver`; it is
null when no single human fought (hotseat, spectate). App files it against the CPU level (or
`'human'` online) and shows the debrief. smoke33. Tests that look at the end screen must block the
CrazyGames SDK: on localhost it covers the page with a stand-in ad.

`career.ts` is pure: ranks, medal rules, `fileReport(before, report, foe)`; saved in `ewv-career`. A
new medal is one entry in `MEDAL_RULES` (and the count in the README).

`components/ServiceRecord.tsx` has `ServiceCard` (menu) and `DebriefCard` (end screen, handed to
GameCanvas as the `debrief` prop).

In the code: `ewv-history`, written in the gameOver effect.

Feeds the splash's Recent Battles panel; the same effect records challenge completions and closes
the score timeline (`scoreHistoryRef` → `TimelineGraph` on the victory screen).
