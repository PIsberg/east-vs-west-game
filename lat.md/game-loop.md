# Game loop

The mutable sim runs in one `requestAnimationFrame` loop, decoupled from React's render cycle, and
hands a snapshot to the HUD.

## The tick loop

`tick()` in `components/GameCanvas.tsx` is the heartbeat, running at `GAME_TEMPO` (1.25) sim ticks
per frame of a 60 Hz screen.

Fractional ticks carry across frames, so the whole sim plays ~25% faster than one-tick-per-frame
with relative balance untouched. A faster screen gets the same 75 ticks a second in smaller steps
(`runFrame` scales frames shorter than `FAST_FRAME_MS` by the frame's own time stamp; until December
2026 a 144 Hz screen ran the war at 2.4 times the pace), a slower machine gets a slower battle, not
a jerky one. Online it is the same: both count frames, lockstep makes the faster machine wait, and
so the slower one sets the pace for both, down to `ONLINE_MIN_PACE` (until January 2027 online went
by the clock and felt sped up on any machine below 60 fps; smoke84 turns both peers' clocks by
hand). Only spectate and a backgrounded online tab catch up on wall-clock time. **Pacing is tuned
via `GAME_TEMPO`, never via `UNIT_CONFIG` speeds** (those are tuned relative to each other). The 2×
speed toggle multiplies on top; smoke21 asserts the measured tick rate so a lost multiplier can't
slip through.

Each tick: consume the spawn queue ([[game-loop#From order to unit]]) → move/target/fire every unit
(breakthroughs score here) → check match point ([[game-loop#Match point]]) → resolve projectiles
([[combat#The single projectile resolver]]) → run the occupiable-buildings pass
([[map-system#Occupiable buildings]]) → snapshot state out via `onGameStateChange`. The loop never
touches `useState` directly, see [[dual-state#The useRef/useState split]].

## From order to unit

The panel only asks. The sim is the shop: it knows the price, the purse and where a unit may stand.

1. `App.tsx` greys out what you cannot afford and pushes purchase orders to `spawnQueue` (React
   state).
2. `GameCanvas` consumes `spawnQueue` each frame and spawns units into `unitsRef`. **The sim is the
   shop**: `execInput` looks up the price, checks the purse and the placement (`canPlace`), and
   forms the rifle squad. A command never carries its own cost.
3. The `tick()` loop updates refs → passes snapshot to `onGameStateChange` → React HUD re-renders.
4. `GameScene` receives the snapshot and renders 3D meshes via R3F.

## Behind the menu

The sim is held while the menu is up (`held` prop): the scene mounts and warms, no tick runs, and
`__ewDebug` does not exist until the player deploys.

It used to tick behind the splash, so the CPU built an army while you read the menu (smoke29). The
same mount serves the battle, so **nothing that the menu decides may be worked out in a `useRef`
initializer**: map and mode go through the terrain effect (its deps are `[mapType, gameMode]`), or a
battle for the flags has no flags and it rains on the Moon (smoke65).

## How a match ends

First team to 100 points (`WIN_SCORE`) wins; units score by reaching the far edge. The end comes in
two steps.

`gameOver` stops the sim and calls `onGameOver` at once (the record, the challenge, the daily). Then
the losing headquarters goes up for `FINALE_MS` (`FinaleCam`, and a loop in GameCanvas that is all
that still moves particles), and only `ended` brings the end screen, the fanfare and `onEnded`
(campaign, adverts). A test that ends a match waits for `[data-testid=end-screen]`. smoke47.

`matchDecided()` reads the win condition straight from the refs. `gameOver` is React state and lags
behind a loop of ticks, so a caller that runs many in one go (`fastForward`) asks the former.

**A unit that breaks through sets `unit.scored`** and skips the death pass: it is not a loss, a
kill, a wreck or a bounty.

Four win modes (`GameMode`): `points`, `basehp`, `flags` for the nine flags, `ctf` for
[[battle-systems#Capture the Flag]]. Until December 2026 `'ctf'` was the id of the nine flags, and
`ewv-prefs` without a `v` still means that.

## Match point

The first time a side reaches `MATCH_POINT_FRAC` (0.85) of a win, measured by `winProgress` so
points and base-HP modes compare, the tick announces it and hands the *other* side a free last-stand
rally (`LAST_STAND_MS`).

**Match point / last stand** (`matchPointRef`, `winProgress`, `MATCH_POINT_FRAC`/`LAST_STAND_MS` in
constants): right after the breakthrough loop (the only place score/base HP move) the tick checks
each side's 0..1 progress to a win; the first time a side reaches 0.85 it is announced
(`'matchpoint'` event, `GameState.matchPoint` drives a 5s sim-time banner in App) and the
*defender's* `rallyRef.until` is extended by 12s, free (money and `readyAt` untouched, so it reuses
every rally multiplier and the RALLYING chip). Once per side per match; flag battles excluded. The
march's tension flag is "either side at match point" (points mode used to test `min(score) >= 90`,
i.e. both sides, so it almost never played). `__ewDebug.matchPoint/rallyUntil/setScore` back
smoke24.

Both lockstep peers fire it on the same tick, because it reads sim state only.

## Counter-offensives

Each quarter of a win the foe gains launches the trailing side's reserves, free, and late
breakthroughs count double, then triple.

The rules are pure functions in `counterOffensive.ts`: when a side's reserves go in (`counterDue`),
what they are, and what a late breakthrough counts for (`escalationAt`). They exist because the
first big fight used to decide every match.

**Counter-offensive and escalation** (`counterOffensive.ts`, `counterAttack` in GameCanvas,
`counterRules` prop, off in challenges and flag battles): in the same block as match point, each 25%
of a win the foe gains launches the trailing side's reserves (barrage on enemies in its own half,
then a battle group arriving together under a free rally surge), and breakthroughs count ×2 after
3:00 and ×3 after 6:00. A CPU commander attacks for `COUNTER_PUSH_TICKS` whatever its stance logic
says. **Measure any change to it with `match-harness.cjs`**: a doorstep defence bonus was tried and
only made stalemates, four counter-offensives a side made matches 12 minutes long, and a ×5 stage
made the ending a coin flip. The barrage sets `sparesWorks` on its missiles so it does not break the
bridges the reserves need. `counterRef` is in the checksum; `__ewDebug.counter`, smoke37.

## Weather

Rain, snow, fog and storm come and go, each with combat penalties, and a storm brings lightning
strikes.

The NEXT weather is pre-rolled into `nextWeatherRef` and surfaced as `GameState.weatherNext` so the
HUD forecasts it. What each map allows is in [[map-system#Winter's frozen river]], what one sees of
it in [[scenery#Sky, light and rain]].

## Capture points and income

The mid-map flag pays +50% income, two flank posts (`flankCapsRef`) +12% each, and a side can buy
more.

The posts are placed point-symmetric about mid-field; normal/hard CPUs bias spawn lanes toward posts
they don't hold. A capture-income counterweight returns 40% of the bonus gap to the side holding
fewer points, or triple-holds snowball. Spawning is lane-biased (`SpawnLane`).

Team commands (`runCommand` in `GameCanvas.tsx`, `commandQueue` prop mirrors `spawnQueue`): economy
upgrades (3 levels × +25% income, cost 250/500/750) and the rally horn ($150, +45% reload speed &
+25% move speed for 8s, 50s cooldown) — both surfaced in `GameState.incomeLevel`/`GameState.rally`
for the HUD (a prominent command bar centered under the canvas, `renderCommandBar` in `App.tsx`, one
group per human team), and the CPU buys them at the start of its spawn cycle (before the `money`
snapshot so affordability stays accurate).

## Veterancy and heroes

Kills earn up to three ranks, each with more damage, health and reload speed, and every side has one
hero.

The hero (`heroRef`) is the single unit with the most kills, updated where kills are credited in the
veterancy pass and kept after it dies with `alive: false`. ACE promotions at rank 3 hit the event
feed; `__ewDebug.hero`, smoke25. Paratroopers spawn with `kills: 3` unearned, which counts toward
their total once they score. The victory screen also shows per-team built/lost stats.

## Events and callouts

What just happened reaches the player three ways: the event feed, a headline under the scoreboard
and a burst on the field.

A battle-event feed (`eventsRef`/`pushEvent` in `GameCanvas.tsx`, rendered in `App.tsx` via
`GameState.events`) reports high-value kills (cost ≥ 100), bridge state changes, supply-drop claims,
capture-point flips, and nuke launches; menu prefs persist in localStorage (`ewv-prefs`).

**Callouts** (`calloutRef`/`callout(tier, title, sub, team)`): the headline line under the
scoreboard for first blood, kill streaks (`STREAK_TIERS`: 5/9/14 kills by one side inside
`STREAK_WINDOW_TICKS`), aces and nuke launches. A higher tier replaces a lower one, never the
reverse while fresh. `creditStreak` skips drones, which die by doing their job. Presentation only:
nothing in the sim reads it, so it is not in the checksum. `__ewDebug.callout/bestStreak`, smoke28.

Each breakthrough also fires a cosmetic **burst** in the scoring block (shockwave ring + sparks +
`altVel` flares in the team color, larger when `breakthroughValue > 1`,
`soundService.playBreakthroughSound(big, x)` throttled to one call per 350ms);
`fxStats.breakthroughs/breakthroughParticles` count it (smoke26). Tick-side FX that need the
colorblind palette read `cbRef`, since the tick never sees fresh props.
