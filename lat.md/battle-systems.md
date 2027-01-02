# Battle systems

What happens on the field besides two armies meeting. Each system has a pure rules file, and the
tick applies what it says.

## The gold train

Every minute and a half a train with three wagons of gold runs down the front. Men on foot rob it,
mines and heavy fire derail it, and it blocks flat fire and foot traffic while it passes.

In the code: `goldTrain.ts`, the block after supply drops in the tick, `goldTrain` prop, off in
challenges and flag battles.

Sim state in `trainRef`/`nextTrainRef`, in the checksum. The terrain effect lays one `TerrainObject`
of type `rail` per map (`layRail`, on its own RNG stream): along the river bank where there is a
river, round the centre flag where there is none, beside the wall on Urban. **Whatever places
terrain must ask `offRail`**; houses, goldmines and props do, and the last pass clears trees and
rocks off the line. Units heed it at the point movement is committed (wait at the crossing, get off
the rails, on the side where no wall stands), flat rounds stop at its side in the projectile
resolver, `damageBridges` blasts hurt it, mines derail it, `spawnUnit` refuses bunkers on the line.
Hills get a cutting from `reliefOf`, the country a vale from `countryHeight`.
`__ewDebug.train()/callTrain()/onTrack()`, smoke38; `match-harness.cjs` prints trains, derailments
and who got the gold.

The line and the numbers are pure functions in `goldTrain.ts`: the line (`railX(rail, y)`, the one
function everything asks where the track is), the cars' positions, speed, prices. How it looks:
[[scenery#The railway]].

## The forces of nature

One hazard per map, on nobody's side: twister, gas main, sandworm, kraken, avalanche, eruption. It
warns for eight seconds, then strikes.

In the code: `forces.ts`, the block after the train, `forces` prop, menu switch `ewv-forces`,
`LobbySettings.forces`; off in challenges and drill, spectate needs `&forces` so the harness
baselines are unchanged.

`forceRef`/`nextForceRef`, in the checksum, drawing from `forceRngRef` only. Rings lie *ahead* of a
moving target, so that stopping is an answer; a force that aims at where somebody stands now never
hits anyone who walks. The kraken is hit by real rounds in the projectile resolver and by blasts
through `damageBridges` (whose `natural` flag keeps its own blows from hurting it); idle guns pick
it when nothing of the enemy's is in reach. `unit.downUntil` stops both moving and shooting (men
under an avalanche, machines in a solar flare). `__ewDebug.force()/callForce()`, smoke51;
`match-harness.cjs --forces` prints how many units they kill.

`forces.ts` is pure: which map has which (`FORCE_OF`), the texts, `raise`/`step` (what it does this
tick, as a list of `Act`s the engine applies), `heed` (what a unit that pays attention does; only
the computer's ask). Its acts are `strike`, `twist`, `bury`, `scorch` and `driven`.

`components/Forces.tsx` is what they look like. Each map mounts its own one and keeps it mounted out
of sight; it reads `forceRef` against the sim's tick, so a pause stops it.

## Chain reactions

Fire runs from tree to tree on the wind, barrels set each other off, and a bolt travels further
through water. On nobody's side, and always on.

In the code: `wildfire.ts`, `ignite` and the block before "Terrain Logic" in the tick.

Always on, on every map with air. `windRef` and `TerrainObject.fuse` are in the checksum and
everything draws from `fireRngRef`, so a battle in which nothing burns is the battle it always was.
**Whatever sets a tree alight calls `ignite(t)`**, never writes `state = 'burning'`; whoever asks
for cover has to refuse `burning` and `burnt` as well as `broken` (men used to hide behind burning
trees). `firesRef` is what burns this tick: men step out of it wherever a move is committed,
whatever their orders, and `steerAroundObstacles` takes them round. The woods and fuel dumps are
placed last in the terrain effect, in point-symmetric pairs, on `DOMAIN_WOODS`. **Never draw from a
stream in an argument to `useRef`**: it is evaluated with every render (the wind did, and two runs
of one seed parted within 900 ticks). `__ewDebug.trees()/plant()/ignite()/wind()`, smoke61.

`wildfire.ts` is pure: the wind, how far a fire reaches on it (`catches`), what damp does, how
barrels light each other, how a bolt travels through water, and what a wood and a fuel dump look
like (`wood`, `dump`, `WOODS`). Woods and fuel dumps come from [[map-system#Terrain generation]].

## The landmarks

One thing per map that is worth more broken than whole: dam, wall tower, refinery, ammunition ship,
lava sluice, depot, and on Winter the ice itself.

In the code: `landmarks.ts`, the block after the forces, `landmarks` prop; off in challenges,
operations, drill and flag battles, always on online, spectate needs `&landmarks`.

`landmarkRef`, in the checksum, drawing from its own stream. It is damaged through
`damageBridges(..., by)` and, by a side that marked it, through the projectile resolver; marking is
the existing `focus` command with `LANDMARK_ID` as its target, so the wire protocol did not change.
A river that is gone turns its segments from `river` into `bed`, and that is all anybody who asks
about rivers needs to know; whoever draws or plants by the river has to accept both (`channelsOf`).
Whoever changes a river segment in place must replace the terrain array, or the memoized river never
hears of it. Placement asks the rail along the whole depth of the building; on the Archipelago the
strip between shore lane and railway is a few pixels wide, so after its random tries `spotFor`
searches it step by step. If it ever gets to its last line, the ship stands on the rails: look at 60
seeds after touching a distance there. `__ewDebug.landmark()/markLandmark()/razeLandmark()`,
smoke56; `match-harness.cjs --landmarks` prints when it fell, by whom and whom it killed.

`landmarks.ts` is pure: which map has which (`landmarkOf`), the texts, where it can stand
(`spotFor`), `fell`/`crumble` (what its fall does this tick, as a list of `LandmarkAct`s the engine
applies) and `appetite` (what it is worth to the computer).

A depot settles at once where its nine drums will go off (`pools`, `drumAt`), so they can be seen
lying there. What one sees of all this: [[scenery#Landmarks up close]].

## Depots

A flag a side holds is where its next men arrive, at Rally Horn pace for ten seconds, and where its
wounded mend: supplies come up to it, an enemy beside it shuts it, an enemy flag behind it cuts it
off, a hit blows it up.

In the code: `depots.ts`, the block after the capture income, `depots` prop, menu switch
`ewv-depots`, `LobbySettings.depots`; off in challenges, operations, drill and flag battles,
spectate needs `&depots` so the harness baselines are unchanged.

`depotsRef`, one per flag in the order top, centre, bottom, in the checksum. A purchase carries
`front`; `roadTo(team, type, lane)` says which depot it arrives at and `unload` takes the load, so
**whatever buys a unit has to go through both** (the CPU's purchases do) and then call
`fillPouches`: whoever arrives there has `unit.freshUntil` set and moves and reloads as under the
Rally Horn until then. What a depot is worth to a computer, measured with `?spectate&depots=WEST`
(only that side's purchases arrive there; `match-harness.cjs --query=depots=WEST`, and the other way
round): nothing that shows. The side that used its own won 16 of 42 without the pouches, 45 of 84
with them, and 23 of 42 with three times the supplies, so do not tune the rate for strength. About
one purchase in nine arrives at one. `clearBehind` finds dry ground for the men. Every blast has to
reach `hitDepot`, which `damageBridges` does. `__ewDebug.depots()/depotStats()/setFlag()`, smoke62;
`match-harness.cjs --depots` prints how many arrived there and for whom. Whether a plan is worth
something: `node scripts/strategy-harness.cjs`, where a script commands the West
(`?spectate&script`).

`depots.ts` is pure: how much lies at a flag, when it is shut or cut off, who may arrive there
(`travels`), where the next purchase turns up (`frontFor`, which App asks as well), how it blows up.
A purchase says whether it wants the front, so that is part of the spawn command
([[online-play#Lockstep scheduler]]). What lies there: [[scenery#Depots on the ground]].

## Capture the Flag

Each side's banner stands in front of its own edge, and three brought home win.

In the code: `ctf.ts`, `tendBanners` after the capture block; mode `ctf`.

`bannersRef`, in the checksum, no random numbers. `scoreRef` counts flags brought home, so
breakthroughs score nothing there (half the price still comes back). The income flags, depots, match
point and escalation are off, the goldmines, the train and the landmarks are on. The carrier has
`unit.banner`, which makes him `bound()`: no lift, house, bunker or cover takes him, and `appeal`
prefers him. `questsRef` says where he and the five nearest to a loose flag are going; it counts as
an errand (`movingToHill`) and **turns the river rule round** (`dir`), as the Back order does:
everything else on the field crosses towards the enemy. On a bridge he keeps to the middle until he
is over. A flag dropped in water washes up on the nearer bank. A lost flag calls `counterAttack`:
without it 28 of 28 battles between computers ended 3:0, because the winners stayed at the stand;
with it 9 of 70 did, and West won 38 of them. Measure with `match-harness.cjs --mode=ctf`.
`__ewDebug.banners()/setBanners()/giveBanner()`, smoke68.

`ctf.ts` is pure: the two banners (`Banner`: at home, with a `carrier`, or `down`), what happens to
them this tick (`tend`, a list of `Deed`s the engine applies) and who has an errand where to
(`errands`). `CTF` holds every distance and time, `flagBattle(mode)` is true for both modes that are
won with flags. smoke68.

`components/Banners.tsx` draws them: the stands and the two flags: up, on a man's back, lying about.

## The bosses

Four units nobody can buy: a land battleship, an airship, a drilling machine and a walker that
throws lightning. They break down in stages, take two seconds to die and hurt everybody near when
they do.

In the code: `bosses.ts`, `driveBoss` in GameCanvas.

Units of type `LEVIATHAN`/`ZEPPELIN`/`MOLE`/`WALKER` that `canPlace` refuses, so only the engine (a
card, a test, a mission) sends one, through `spawnUnit(..., { hp })` where `hp` scales its health.
They have their own branch at the top of the unit loop, before stances, steering, bridges, trains
and cover, and share only `breakThrough(unit)` and `discharge()` with the rest: **a rule for every
unit has to be added there too**. A killed one goes into `throesRef` (in the checksum) for
`THROES_TICKS`, then blows up and hurts both sides. They earn no ranks, because a promotion heals.
Rounds to and from whatever flies carry `altFrom`/`altTo` (`climb`; how high a unit is drawn:
`ALTITUDE`), or they pass under it. **Whatever picks a target or deals damage has to ask
`buried(u)`**: while the Mole is down, its health is put back to `dig.hp` before the death pass, so
a hit that slips through does nothing, but a gun that aims at it is wasted. Measure a change with a
fixed purse against one boss, not in whole matches: a line of tanks on hold (about $1,450) must stop
one and the same money sent piecemeal must not (Mole and Walker: 6 of 6 and 2 of 6).
`__ewDebug.bosses()`, smoke52 and, for the Mole and the Walker, smoke63.

`bosses.ts` is pure: texts, damage stages, which guns still work, plates, where the airship steers,
where the Mole comes up, the Walker's coil. The engine's `driveBoss` applies it (`driveMole` and
`driveWalker` for the two with a rhythm of their own). A new one is an entry in `BOSSES` and
`BOSS_TYPES`, a branch in `driveBoss`, a model in `Bosses.tsx`, a health in `endless.ts` and
`march.ts`.

`components/Bosses.tsx` has their models (one merged geometry per part), the death throes
(`BossThroes`) and the hulks. They arrive through [[battle-systems#War Cards]], [[modes#Endless]]
and [[modes#The Long March]].

## War Cards

Three times a match both sides are dealt three cards and keep one. The rules are pure functions in
`warCards.ts`; the tick owns when a deal opens, what a pick does, and the legends that act on a
timer.

In the code: `warCards.ts`, `tickCards`/`playCard` in GameCanvas, `warCards` prop, menu toggle
`ewv-cards`, default on; challenges force it off and spectate needs `&cards`, so the balance harness
baseline is unchanged.

Three deals per match, opened for both sides at once by the leader's progress (`DEAL_PROGRESS`) or
by time (`DEAL_TICKS`). It is sim state: hands come from their own seeded stream (`DOMAIN_CARDS`), a
pick is a `SimCommand` (`kind: 'card'`) through `scheduleInput`, and stage/owned/offers are in the
checksum. Owned cards collapse into one `CardMods` per side (`cardModsRef`), read at the places a
number is *committed* (income, reload, damage, speed, refund, rearm), never by editing
`UNIT_CONFIG`. A max-HP bonus rides the unit as `hpMult`, and promotions must recompute from it:
they used to reset to the stock figure. Legends spawn through `spawnUnit(..., { free })`, which
skips the Air Command clock. A card that would be a blank somewhere goes into `barredCards` (and
into `COMMON`'s filter in `march.ts`). `__ewDebug.cards/giveCard`, `window.__ewCards`, smoke30 and
smoke64.

`warCards.ts` is pure: the card table, `cardMods(owned)`, when a deal is due, the seeded deal, the
CPU's pick. New cards are new entries here plus one read of the mod in GameCanvas. The bad ones of a
hard choice are `WOES`, a table apart; `cardOf(id)` finds either.

`components/WarCards.tsx`: `CardDraft` (a human side's open hand, plus the hotkey table
`cardKeysFor`) and `CardsInPlay` (the chips under the scoreboard).

An unanswered hand is settled by the next deal, so a stalled player cannot hold one open. The Daily
Operation uses the same path to hand both sides a card on tick 1.

**What a card is worth: `node scripts/card-harness.cjs --cards=bonds,<new one>`**, 28 battles each;
twelve hid that one card won 22 of 28. Bad ones with `--at=5850`, when the first is dealt.

### Hard choices

Between the good deals lie two in which every card is bad (`WOES`, a table of its own, so that
whoever lists the good cards never deals one by accident).

In the code: `WOES`, `dealWoes`, `woePick`, `dealHardChoice` in GameCanvas.

Twice a match, between the good deals, three bad cards from three different fields for both sides,
same offer and same command, stage numbers from `WOE_STAGE`, own seed stream (`DOMAIN_WOES`).
`bites` keeps out what would not hurt that side. The offer has `until`: then its first card counts,
and the next good deal waits for it. Never list `WAR_CARDS` and `WOES` together, or the Long March
hands out a fever as a spoil. The computer's riflemen are bought past `spawnUnit`, so whatever
changes what a man arrives with has to go in both places. **A bad card has to last**: measured, $400
for the enemy or half the health of every machine helped whoever drew it, because an early loss
brings his counter-offensive sooner, and free enemy riflemen are bounty.
`__ewDebug.hardChoice()/giveCard`, smoke67.

## Props and wrecks

Crates, barrels and the hulks of vehicles are terrain: they give cover, get in the way, break and
burn.

Battlefield props (`TerrainObject` types `crate`/`barrel`, ~8 per map): broken by any blast that
calls `damageBridges` or by vehicles driving over them (`breakProp`); barrels deal a small neutral
AoE and light the next barrel's fuse; debris despawns after ~12s (health doubles as the timer).

In the code: `TerrainObject` type `wreck`, `wreckOf` picks the hulk's model, `rot` is the heading it
died on.

A destroyed ground vehicle (tank/artillery/APC/jeep/transport/AA) leaves a burning hulk that is real
terrain — infantry take cover behind it (cover-seek includes `wreck`), vehicles steer around it
(`steerAroundObstacles` solids + `obstacleRadius`), it burns (`state 'burning'`, flame/smoke emitted
in the tick-%10 upkeep pass next to prop-debris despawn) then smolders (`'burnt'` below
`WRECK_SMOLDER_TICKS`) and sinks away at 0 (health doubles as the timer, `WRECK_LIFE_TICKS` ≈ 50s).
Field cap `WRECK_MAX` evicts the oldest. **A kill on a bridge deck or in a river leaves no wreck** —
a hulk there would steer the column off the crossing. `__ewDebug.wrecks` exposes per-hulk {x, y, of,
health}; smoke20 covers the lifecycle.

## Battlefield wear

A long battle wears its ground down: trees fall, craters open, houses become rubble.

Tracked hulls **flatten vegetation** they drive through (they no longer steer around it; fallen
trunks stop being cover/steering solids instantly and sweep after ~12s — cover loss is permanent);
heavy ordnance **gouges craters** (`cratersRef` mirror keeps the per-unit wallow check O(craters);
infantry cover-seek includes them, wheels/tracks cross at `CRATER_SLOW`, never solid, never on
water/bridge decks, `CRATER_MAX` evicts oldest); collapsed strongpoints leave **occupiable rubble**
(half capacity, no gun slits, `RUBBLE_HP`; a second collapse is the permanent `burnt` pile —
`isRubble` on the `TerrainObject`).
