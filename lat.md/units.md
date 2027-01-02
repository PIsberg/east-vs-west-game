# Units

What single unit types do beyond moving and shooting, what one can order them to do, and how to add
one.

## Adding a unit type

Every step below matters: a unit that misses one is bought without a tip, never built by the
computer, or redrawn with every tick.

1. Add the enum value to `UnitType` in `types.ts`.
2. Add a config entry to `UNIT_CONFIG` in `constants.ts` (and a `MOVE_CLASS` entry if it's a vehicle
   — anything unlisted walks).
3. Add spawn/AI handling in `GameCanvas.tsx` (search for how an existing similar unit is handled).
   If its model has no part that runs on the clock, add it to `CALM` in `GameScene.tsx`.
4. Add it to the groups in `App.tsx` `renderUnitButtons()`, to `INTEL` in
   `components/UnitCards.tsx`, to `TRACKS` in `upgrades.ts`, and to `UNIT_SHEET` in
   `components/UnitPicture.tsx`, then run `node scripts/unit-portraits.cjs` for its picture.
5. Optionally add it to the CPU AI weights in `GameCanvas.tsx` so East's computer player can use it.

## The engineer and field repairs

Damaged units mend at their own edge, and the engineer takes that with him.

Units within `REPAIR_ZONE` of their own edge heal `REPAIR_PER_TICK` when not hit for
`REPAIR_COMBAT_LOCKOUT_MS`.

The engineer is the mobile version of that: besides defusing mines and rebuilding bridges he welds
any damaged friendly *machine* (`isMechanical` in `constants.ts` — every vehicle plus
Bunker/Gunboat; aircraft excluded) for `ENGINEER_REPAIR` HP per action within
`ENGINEER_REPAIR_RANGE`, anywhere on the map and under fire. His job priority is mine → bridge →
machine, and hurt machines are scored by distance weighted by remaining HP, so a dying tank outranks
a scratched jeep standing closer. **The chosen job is cached on `unit.jobX/jobY`**: the scans run
only on `isSearchTick`, but he must steer toward the job on *every* tick — steering only on search
ticks let the advance stance push him back toward the enemy in between, so he could never close on a
job that lay behind him. He is exempt from bunker garrisoning (`GARRISONS()` = `TRANSPORTABLE` minus
the engineer) — the one unit that can repair the bunker used to walk in and man a slit instead.

## Riding

Transport, APC and Jeep carry men; who rides is `boarded` and off the field.

The **Jeep is a one-seat taxi** running the same board/unload code as the Transport (`capacity` in
`UNIT_CONFIG`, so the block keys off `unit.type`), which is how a 0.5-speed engineer gets forward;
an engineer already on a job (`unit.jobX` set) refuses the lift so a passing jeep can't abduct him
mid-weld.

The APC deploys its squad on contact (`APC_DEPLOY_RANGE`/`APC_DEPLOY_HP`, sets `unit.deployed`)
rather than only spilling troops from the wreck; the death spill is skipped once `deployed`. It also
deploys at mid-field with nobody in sight, so it never reaches the far edge loaded: the 4 points of
a whole load (vehicle plus three men on foot) are the rule, stated in the README and the buy panel
and pinned by smoke26.

## Bunkers

A bunker is poured, not dropped, and men who hold near it walk in and man it.

It takes `BUNKER_BUILD_MS` (~9s) as a building site with `unit.buildUntil` set — it cannot fire, and
its HP cures from `BUNKER_BUILD_START_HP` to full. The cure applies the *delta* of progress each
tick (`unit.buildHp`), not a nudge toward a target — a per-tick nudge never catches up at a low
frame rate and the bunker finishes half-built.

Infantry told to **hold** within `BUNKER_CALL_RANGE` of a finished friendly bunker walk to it and
man it (holding otherwise freezes a unit where it stands, so without this they could never reach the
door). Each of up to `BUNKER_GARRISON_MAX` soldiers adds `BUNKER_GARRISON_DAMAGE` damage and
`BUNKER_GARRISON_RELOAD` reload speed; they ride in `unit.passengers` and partly survive its
destruction.

## The gunboat

A speed-0 anchor unit (Bunker pattern) placed by a targeting click on water.

For a `UnitType.GUNBOAT` `spawnUnit` validates the click lands on a river segment and can **veto a
spawn by returning false** — the spawn-queue effect only deducts cost on success. CPUs station up to
two as special-tactic "pickets". Lost, it goes under (`Downed`, see [[unit-models#Machines]]).

## Paratroopers

They drop into a gap behind the foe's front, never blind.

The CPU samples candidate points behind the foe's front and takes the one furthest from their
nearest unit, skipping the drop entirely if there is no real hole. It used to drop blind 80–200px
from the foe's edge — i.e. onto their spawn — and the stick died to a man. A drop is a rare raid
(0.07/cycle), not a staple; it was 0.2 and was the biggest hole in the CPU's economy. Note one `$70`
buy puts `AIRBORNE_STICK` troopers on the ground, and the harness cost table must divide by that (as
it does for SOLDIER's squad of 3) or paratrooper efficiency reads 3× too low.

How they come down: [[unit-models#Paratroopers in the air]].

## The Mammoth

A heavy tank whose guns shoot at the ground while a launcher on its roof shoots at the sky.

**The Mammoth** (`UnitType.MAMMOTH`) has guns and an anti-air launcher: its guns are a tank's, and
its launcher (`MAMMOTH_POD`, `unit.podAt` and `podSecond` in the checksum) fires on a clock of its
own, right before the building-site block. Both it and ANTI_AIR go through `skyMark` (whom to shoot
at) and `launch` (the missile with its lead), so there is one place for that; a round of a Mammoth
with `isMissile` gets the anti-air multipliers, its shells do not. Where the launcher looks is
`unit.pod`, for the eye only, next to `aim`. What a unit is worth at the far edge is `POINTS`.
smoke87.

## The rocket launcher

It takes aim in `discharge` and then sends a salvo, one rocket after the other, over everybody in
between.

**The rocket launcher** (`UnitType.ROCKET_LAUNCHER`, `ROCKETS`): `discharge` only notes the salvo in
`unit.salvo` (in the checksum), and `sendRocket` sends one every `every` ticks from the unit loop.
**So after `discharge` there need not be a new round at the end of `projectilesRef`**: whoever bends
the last one (`climb`) has to ask first, or a battle stops with an error. Its rockets are missiles
that lob: `overhead`, with `arcH`; `lobOf` in `constants.ts` is how high, for the smoke in the
engine and the picture alike, and `rocketRise` how steep the rack stands for it. `ROCKETS.near` is
the dead zone, asked where it picks a target and where it moves. The config's `explosionRadius` is
how wide a salvo lies, `ROCKETS.blast` what one rocket does. smoke88.

## Tank obstacles

Rows that hold the enemy's vehicles and let one's own past: `obstacles.ts`, pure data-in/data-out.

the row (`rowAt`), where one fits (`fits`), whom it holds (`bars`: only the enemy's vehicles, and
only once it stands), the way round (`wayRound`, null means push), what is left of a move
(`shoulder`) and how fast a hull wears one down (`pushOf`). A purchase (`UnitType.OBSTACLE`, in
`spawnUnit`) never becomes a unit, it pushes `TerrainObject`s of type `obstacle` with an `owner` and
the tick they are `ready`, both in the checksum. They are asked in two places:
`steerAroundObstacles`, and where the move is committed. Whoever breaks them goes through
`wearDown`. What they are worth: in a prepared line two rows ($100) turned 11 of 15 staged fights
that were lost without them, $80 of mortars 1 of 15; in whole battles between computers nothing that
shows (`match-harness.cjs --query=obstacles=WEST`: only that side lays any, `NONE`: nobody). smoke89

What one sees of them (`components/Obstacles.tsx`): in two instanced meshes: put up piece by piece
while `ready` is ahead, leaning the way a hull pushes, rolled aside for their own side's vehicles
(for the eye, the rules do not ask those), and flying apart

## Active abilities

Buttons and states of single units, tick-based like [[combat#Air Command and anti-air]].

**Active abilities** (tick-based like Air Command; ride the `orderQueue` channel as
`{ids, ability}`): Tank **Overdrive** (+40% speed ~6s, gun locked — multiplier lands at the
rally-surge commit point, the lock nulls the acquired target); **Charge** (`CHARGE`, `CHARGERS`,
`charging`, `abilityOf` in `gunnery.ts`: foot fighters run at the nearest enemy for 3 s, `onCharge`
in the movement block; two separate slowdowns hit men under fire, `suppressed` and `isUnderFire`,
and a charge has to be let off both; `__ewDebug.ability()`); Sniper **camouflage** is a *state*, not
a button (motionless + hold + forest cover ~4s → untargetable beyond point-blank via `smokeBlocked`;
any shot breaks it and locks rebuilding — note `unit.coverType` is only set at cover entry);
Engineer **C4** (resolves nearest demolition target at issue time — enemy-half bridges, enemy
bunkers, held strongpoints — rides the `jobX` steering, plants a 5s satchel in `c4Ref`, blast levels
structures via `damageBridges(levelsBuildings)` and credits kills via `lastAttackerId`). Order panel
shows cooldown countdowns against `GameState.tick`. `__ewDebug.camouflaged/overdrive/c4`.

## Upgrades

For money a side makes one kind of unit better for the rest of the battle, in three steps.

`upgrades.ts` holds the three named steps of everything one can buy (`TRACKS`), what a kind has
gained at a level (`gainAt`, a `Gain` with all steps together), prices (`upgradePrice`), the shop's
text, which is made out of the gain (`tell`), and what a computer would take next (`wish`).
`upgradesRef` holds a level per side and kind, in the checksum; a step is a `SimCommand`
(`kind: 'upgrade'`), and as with units **the sim is the shop**. Health is stamped on the unit
through `hpMult`, by `upgrade` on whoever is there (riding and garrisoned men too) and by `kitOut`
on whoever arrives, so **whatever puts a unit into the field without `spawnUnit` has to call
`kitOut`**. Everything else is read with `gainOf(team, type)` where the number is committed:
`punchOf` and `paceOf` for the guns that go through `discharge`, and by hand in every bespoke block
(medic, engineer, mines, strikes, smoke, garrison). A new unit needs a line in `TRACKS`, and a gain
nobody reads is a step sold for nothing: smoke90 measures each gun with and without. `unit.grade` is
the level for the eye: `fitOut` in `machines.ts` finds the sides and the roof of any machine with a
ray and puts plates, muzzles and exhausts there, `decorate` in `soldier.ts` does the same for men,
and `InstancedUnitOverlays` draws the chevrons. Two computers only upgrade with `?spectate&upgrades`
(or `=WEST`, `=EAST`), so that the harness baselines stay. Worth, measured with
`match-harness.cjs --query=upgrades=WEST` and `=EAST`: the side that upgrades won 43 of 77, so a
step is a fair trade against more units and not a must. `__ewDebug.upgrades()/upgrade()/stock()`.

The computer spends on what it has bought most of ([[cpu-ai#Difficulty vs personality]]), and the
levels march along in [[modes#The Long March]].

## Orders for single units

A selected unit can be told something else than its army.

Per-unit orders (`Unit.orders`, resolved as `unit.orders ?? stancesRef.current[team]` in movement +
entrenchment): clicking your own unit selects it plus its squad (`squadId`); a second click on the
same unit within 400ms selects all units of that type (`lastUnitClickRef` in `handleUnitClick`,
which calls `onSelectUnits`); App shows a floating order panel that pushes `{ids, order}` onto the
`orderQueue` prop (`null` order clears the override); selection rings + order dots render in
`GameScene` via `selectedIds`/`unit.orders`.

## Driving a unit by hand

F puts a player into one of their own units, and it is sim state, so both machines of an online
match see the same driver.

F puts a player into one of their own units (`wheel.ts`, `DriverSeat.tsx`, `ChaseCam` in GameScene).
It is sim state: two `SimCommand`s, `wheel` (who) and `stick` (thumbs, aim, reach, trigger as
integers), go through `scheduleInput` like every order, and `helmRef` is in the checksum. So both
machines of an online match see the same driver (smoke23).

- `unit.byHand` marks the unit. In the tick it skips stances, steering aids, the stuck watchdog,
  suppression, entrenching, boarding and separation; what stops it instead is spelled out where the
  move is committed (water, bridges, rocks, wrecks, houses). **A new behaviour that moves units on
  its own must ask `byHand`.**
- Firing by hand goes through the same `discharge()` as everybody else, with `sights` in place of
  the target search.
- The view is not sim state: `chaseRef` holds yaw, pitch and the point looked at, the engine never
  reads it. `ChaseCam` takes the camera from OrbitControls and glides back to the very framing it
  left. It moves in when a house stands behind you.
- The enemy's CPU never drives, and a CPU's side cannot be driven.
- smoke46 drives, shoots, sinks nothing and climbs out; `__ewDebug.helm` and `__ewDebug.chase` show
  both halves.

`wheel.ts` is pure data-in/data-out: the `HAND_*` bonuses, whom you may drive, which seat comes
next, and `markOf`, which decides whom a driven gun hits.

`components/DriverSeat.tsx` is the overlay while driving: keys, mouse (pointer lock, else plain
movement), touch sticks, crosshair, panel. It turns all that into a `Stick` and sends it only when
it changed.

## Faction asymmetry

West and East can differ in numbers and in what they may buy (`asymmetry` prop, splash toggle
`ewv-asym`).

**Faction asymmetry** (`asymmetry` prop, splash Classic/Asymmetric toggle `ewv-asym`, mirrored
default = harness baseline): data, not code paths. `FACTION_MODS` stat multipliers stamp at spawn
(HP baked; `dmgMult`/`reloadMult`/`speedMult` ride the unit and apply at the veterancy/rally commit
points — damage/reload rows only reach the STANDARD fire path; tesla/flame/medic/AA have bespoke
blocks). `FACTION_EXCLUSIVES` (West: SATELLITE+CRUISE; East: AIRSTRIKE+TESLA) enforced in buttons,
hotkeys, `spawnUnit` veto and the CPU's `can()` gate. West wheeled hulls also shrug off half the
hill penalty (`WEST_WHEELED_HILL_RELIEF`).
