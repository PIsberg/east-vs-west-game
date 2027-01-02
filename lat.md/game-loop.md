# Game loop

The mutable sim runs in one `requestAnimationFrame` loop, decoupled from
React's render cycle, and hands a snapshot out to the HUD once per frame.

## The tick loop

`tick()` in `components/GameCanvas.tsx` is the heartbeat, running at
`GAME_TEMPO` (1.25) sim ticks per frame of a 60 Hz screen. Tune pacing via
`GAME_TEMPO`, never by scaling `UNIT_CONFIG` speeds — those are tuned relative to
each other.

Frames shorter than `FAST_FRAME_MS` carry only their share, so 144 Hz runs the
same 75 ticks a second as 60 Hz. A machine too slow for 60 gets a slower battle.

Fractional ticks carry across frames, so the sim plays ~25% faster than
one-tick-per-frame with relative balance untouched. Each tick: consume the
spawn queue → move/target/fire every unit (breakthroughs score here) →
check match point ([[game-loop#Match point]]) → resolve projectiles
([[game-loop#The single projectile resolver]]) → run the occupiable-buildings pass
([[map-system#Occupiable buildings]]) → snapshot state out via
`onGameStateChange`. The loop never touches `useState` directly — see
[[dual-state#The useRef/useState split]].

## Match point

The first time a side reaches `MATCH_POINT_FRAC` (0.85) of a win, measured
by `winProgress` so points and base-HP modes compare, the tick announces it
and hands the *other* side a free last-stand rally (`LAST_STAND_MS`).

It only extends `rallyRef.until`: no money, no `readyAt`, so every existing
rally multiplier and the HUD's RALLYING chip apply unchanged. `matchPointRef`
holds the sim ms it fired per side (once per side per match, flag battles excluded),
and both lockstep peers fire it on the same tick because it reads sim state
only. The march's tension layer keys off it too. Covered by smoke24.

## Counter-offensives

Each quarter of a win the foe gains launches the trailing side's reserves,
free: a barrage on enemies in its own half, then a battle group that arrives
together under the rally surge. Late breakthroughs count double, then triple.

The rules are pure functions in `counterOffensive.ts`; the tick applies them in
the same place as [[game-loop#Match point]], and `counterRef` is part of the
checksum. They exist because the first big fight used to decide every match.
Off in challenges and flag battles. Covered by smoke37; tune with
`scripts/match-harness.cjs`, never by feel.

## The gold train

Every minute and a half a train with three wagons of gold runs down the front.
Men on foot rob it, mines and heavy fire derail it, and it blocks flat fire
and foot traffic while it passes.

The line and the numbers are pure functions in `goldTrain.ts`; the state is
`trainRef`, part of the checksum. The track is a `rail` terrain object laid by
[[map-system#Terrain generation]], which keeps everything else off it, and
drawn by `components/Railway.tsx`. `components/Crossings.tsx` shows when units are
held back: its bars are down for the same `TRAIN_WARN_TICKS`. Off in challenges and flag battles. Covered by
smoke38, its looks by smoke85.

## Special operations

Battles with an order of their own. Nobody commands the East: a script sends it
in waves and says when the order is carried out or lost.

`operations.ts` is pure: `direct` gets one look at the field a few times a
second and answers with the wave that is due and how the order stands.
`lookAtOp` in the tick builds that look and puts the answer on the field.
Waves come behind the same barrage as [[game-loop#Counter-offensives]], and
four of the ten bring [[game-loop#The bosses]], and two are about [[game-loop#The landmarks]]. State is `opRef`; local play
only, so it is not in the checksum. Drawn by `components/Operations.tsx` and
`OrderPanel` in `components/BattleHud.tsx`. Covered by smoke53.

`endless.ts` builds one without a last wave for the same director: a wave is a
function of the seed and its number, a boss comes every fifth, and every third
deals the player a hand of [[game-loop#War Cards]]. Covered by smoke54.

## Depots

A flag a side holds is where its next men arrive, at Rally Horn pace for ten seconds, and where its
wounded mend: supplies come up to it, an
enemy beside it shuts it, an enemy flag behind it cuts it off, a hit blows it up.

`depots.ts` is pure: `supply` is one tick of one depot, `frontFor` says where the
next purchase turns up, for the engine and for the panel alike. The tick keeps
`depotsRef`, in the checksum, right after the capture income. A purchase says
whether it wants the front, so that is part of the spawn command
([[online-play#Lockstep scheduler]]). Drawn by `components/Depots.tsx`. Covered by smoke62.

## Capture the Flag

Each side's banner stands in front of its own edge, and three brought home win.

The rules are in `ctf.ts`. `tendBanners` in the tick asks `tend` what happened
(taken, dropped, returned, lapsed, scored) and applies it; `errands` names who goes
where. An errand reverses the river rule of [[movement#Movement model]], because
the carrier crosses towards his own side. A captured banner launches the loser's
[[game-loop#Counter-offensives]]. Drawn by `components/Banners.tsx`, covered by smoke68.

## The bosses

Four units nobody can buy: a land battleship, an airship, a drilling machine and
a walker that throws lightning. They break down in stages, take two seconds to
die and hurt everybody near when they do.

`bosses.ts` is pure: what each stage still fires, how thick the plates are,
where the airship steers and the Mole comes up. `driveBoss` in the tick moves and fires them in a
branch of their own, ahead of everything an ordinary unit goes through.
What is dying sits in `throesRef`, part of the checksum. They arrive through
[[game-loop#War Cards]], Endless and [[game-loop#The Long March]]. While the Mole is
underground (`buried`) nothing sees or hurts it. Drawn by `components/Bosses.tsx`.
Covered by smoke52 and smoke63.

## The forces of nature

One hazard per map, on nobody's side: twister, gas main, sandworm, kraken,
avalanche, eruption. It warns for eight seconds, then strikes.

`forces.ts` is pure: `raise` starts one where the crowd is, `step` moves it one
tick and returns what it does to the field (`strike`, `twist`, `bury`, `scorch`,
`driven`), and `heed` says what a unit that pays attention would do. The tick
applies those acts and asks `heed` for the computer's units only. State is
`forceRef` and `nextForceRef`, both in the checksum, on a random stream of its
own (`DOMAIN_FORCE`). Drawn by `components/Forces.tsx`. Covered by smoke51.

## The Long March

`march.ts` strings operations into a run: `route(seed)` is the road map,
`battleOf` turns a stop into an `Operation`, and `fought` takes over what the
engine reports.

The army is the only thing the engine had to learn: `arrive` puts the veterans on
the field in the first tick, and `column` lists who can march on when it is over.
A battle costs `WOUND` points at most; then `lineMin` is reached and the column
falls back to where the road forks. Oaths are handicaps sworn at the start: `sworn(m, …)` is asked wherever one of
them bites. Between battles nothing runs; App keeps the state in `ewv-march` and draws
`components/March.tsx`. Local play only. Covered by smoke57, measured with
`scripts/march-harness.cjs`.

## Chain reactions

Fire runs from tree to tree on the wind, barrels set each other off, and a bolt
travels further through water. On nobody's side, and always on.

`wildfire.ts` is pure: how likely a tree catches at that distance and in that
wind, how damp it is, how long a fuse burns. The tick keeps `windRef` (it turns
with the weather) and `firesRef`, draws from a stream of its own
(`DOMAIN_FIRE`), and `ignite` is the only way a tree starts to burn. Woods and
fuel dumps come from [[map-system#Terrain generation]]. Covered by smoke61.

## The landmarks

One thing per map that is worth more broken than whole: dam, wall tower,
refinery, ammunition ship, lava sluice, depot, and on Winter the ice itself.

`landmarks.ts` is pure: `spotFor` finds it a place (at random, then step by step), `fell` settles which way it
goes, `crumble` returns what that does to the field each tick, and `appetite`
tells the computer what it is worth. The tick applies the acts. State is
`landmarkRef`, in the checksum, on a random stream of its own
(`DOMAIN_LANDMARK`). A side aims at it with the ordinary focus command. A river
that runs dry becomes `bed` segments, which the rest of the sim reads as land
([[map-system#The lava river]]). Drawn by `components/Landmarks.tsx`, each in
a file of its own (`Dam.tsx`, `Tower.tsx`, `Refinery.tsx`, `Ship.tsx`, `Sluice.tsx`,
`Fuel.tsx`) out of loose pieces (`components/Works.tsx`), which go one by one as
the health does. The black smoke of the refinery and the smoke of the shells are
one layer, `components/Smoke.tsx`, as wide as the circle that hides. Covered by
smoke56, and by smoke81 for what one sees. A depot settles at once where its
nine drums will go off (`pools`, `drumAt`), so they can be seen lying there.

## War Cards

Three times a match both sides are dealt three cards and keep one. The rules
are pure functions in `warCards.ts`; the tick owns when a deal opens, what a
pick does, and the legends that act on a timer.

Everything here is lockstep state: hands are drawn from a dedicated seeded
stream ([[online-play#Determinism foundation]]), a pick travels as a sim command,
and stage, owned cards and open offers are part of the checksum. An unanswered
hand is settled by the next deal, so a stalled player cannot hold one open.
The Daily Operation uses the same path to hand both sides a card on tick 1.
Bonuses are read where a number is committed rather than written into
`UNIT_CONFIG`. `barredCards` keeps blanks out of a hand. Covered by smoke30 and
smoke64, and by smoke22 with `&cards`.

### Hard choices

Between the good deals lie two in which every card is bad (`WOES`, a table of its own,
so that whoever lists the good cards never deals one by accident).

`dealWoes` takes three from three different fields (money, men, machines, front) and
only what `bites`: no sabotage without machines. They use the same offer, command and
checksum as the good ones, with stage numbers from `WOE_STAGE` up and a seed stream of
their own, so the good hands of a seed are what they always were. The offer carries
`until`: at that tick its first card counts, and the next good deal waits for it.
Otherwise a bad hand could simply be ignored. Covered by smoke67.

## Upgrades

For money a side makes one kind of unit better for the rest of the battle, in three steps.

The steps and prices are data in `upgrades.ts`; the levels are lockstep state
([[online-play#Determinism foundation]]) and a step travels as a sim command. Health is
stamped on the unit, on those in the field when the step is bought and on everyone who
arrives later (`kitOut`). Damage, speed, reloading and the special gains of strikes, smoke,
mines, medics and engineers are read where the number is committed, as with [[game-loop#War Cards]].
The computer spends on what it has bought most of ([[cpu-ai#Difficulty vs personality]]), and the
levels march along in [[game-loop#The Long March]]. Covered by smoke90.

## The single projectile resolver

There is exactly ONE projectile resolver in `tick()` — do not add a second.
Two once existed and disagreed on which rules a round obeyed (cover/flyovers
vs. AA multipliers/blast falloff), so whichever caught a round first decided.

Order inside it: cover/foxhole → AA multipliers → armor facing. Explosive
rounds don't double-dip a direct hit — the blast carries their damage, and
the blast must set `lastAttackerId` or a kill credits nobody (artillery and
mortar then earn no veterancy). Note the tick still contains two *loops* over
`projectilesRef` — pre-existing, both call `impactFx`; worth knowing before
tuning projectile speed or damage.

Missiles at aircraft leave through `launch`, for the anti-air gun and for the Mammoth's
launcher alike, and `skyMark` picks their target. The launcher runs on `podAt`, a clock
of its own, so the guns never wait for it.

A rocket launcher does not fire in `discharge`, it only takes aim there: `unit.salvo`
says how many rockets are left, when the next one goes and where to, and `sendRocket`
sends it. They fly over everybody (`overhead`) and do their damage where they land.
Covered by smoke88.
