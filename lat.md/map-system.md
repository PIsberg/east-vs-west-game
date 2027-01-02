# Map system

`MapType` (`types.ts`) defines seven maps: COUNTRYSIDE, URBAN, DESERT, ARCHIPELAGO, WINTER, VOLCANO,
MOON, chosen pre-game in `App.tsx`.

## Coordinate system

The world is a 2D plane (`x`, `y` = 0–800 × 0–450, see `CANVAS_WIDTH`/`CANVAS_HEIGHT`).

`x = 400` is the midpoint; West spawns left, East spawns right. Units with `isFlying: true` in
`UNIT_CONFIG` are excluded from ground collision and only targetable by anti-air. 3D visuals are a
projection layer on top of this 2D simulation.

Terrain modifies combat: hills grant `HILL_RANGE_BONUS`/`HILL_RELOAD_BONUS`, cover (trees/rocks)
reduces incoming damage, rivers slow infantry and penalize range; vehicles must cross via bridges.

## Terrain generation

Terrain is built in an `if/else if` chain branching on `mapType` inside `components/GameCanvas.tsx`,
and `GameScene.tsx` branches on `mapType` for visuals.

A new map needs: enum value, terrain generation branch in `GameCanvas`, visual branch in
`GameScene`, a palette (`GROUND_PALETTE`) in `groundTexture.ts`, a `countryHeight` branch in
`Landscape.tsx`, a menu entry in `App.tsx` and a scene in `components/MapThumb.tsx`. A hill needs
rows of its own, see [[scenery#Hills]].

Houses keep `BANK_LANE` clear between themselves and the water, because units walk along the bank to
a bridge, see [[movement#Two rules that are easy to undo]].

Last comes the railway (`layRail`): one `rail` object per map that houses, mines and props must keep
clear of, see [[battle-systems#The gold train]]. The woods and the fuel dumps are placed after the
props, in pairs turned half round the middle of the field and on their own stream, see
[[battle-systems#Chain reactions]].

## Occupiable buildings

A house in the middle of the field shelters whoever takes it, and shoots at the rest.

Houses that line infantry can garrison, seeded (`OCCUPIABLE_PER_MAP`) into the contested middle band
of **every** map by a shared placement loop in the terrain-gen effect (after the per-map branch,
before props) — on URBAN they coexist with the decorative blocks, which are *not* occupiable (only a
`TerrainObject` with `occupiable` set is). A building carries `capacity` (troops,
`buildingCapacity(size)`), `occupant` (holding team or null), `garrisonUnits` (the men inside),
`maxHealth`/`health` (structural HP, ~`size × BUILDING_HP_PER_SIZE` — several tank shells' worth)
and `fireCooldown`. All of this lives on the `TerrainObject`, not on a Unit.

The whole lifecycle runs in one self-contained pass in `GameCanvas.tsx`'s tick, **after the unit
loop and before the projectile resolver** (so garrison-fired rounds resolve the same tick):

- **Capture / entry** — `OCCUPIES_BUILDING` foot units (soldier/sniper/special-forces/airborne;
  **not** engineers or medics — they have jobs in the open) that reach the wall file inside. A free
  house is taken by whoever gets there first (flag up, `pushEvent('capture', …)`); a held house
  admits only its own team — the enemy has to burn it down. Occupants ride the **passenger
  pattern**: `boarded = true`, held in `garrisonUnits`, and the end-of-tick `!u.boarded` filter (the
  same one transports/bunkers rely on) removes them from the field, so they take no fire while
  inside.
- **Defensive fire** — a manned house shoots the nearest enemy through the windows,
  `min(garrison, BUILDING_MAX_GUNS)` rifle rounds per volley on `BUILDING_FIRE_COOLDOWN`.
- **Taking damage** — against *ground* fire only an occupied house is a target; an empty one shrugs
  it off as cover and rounds pass it by. Direct fire resolves against the footprint in the
  projectile loop (guarded `occupant != null && occupant !== p.team`, so a garrison never shoots its
  own house); ground splash goes through `damageBuilding` inside `damageBridges`. Attackers with no
  unit target fall back to shooting the nearest enemy-held house (a synthetic ground target in the
  standard-targeting block) — which is how a garrison that's tucked away still gets stormed.
  **Air-delivered ordnance levels ANY house, empty or manned, from either side** — this is the
  counter to a dug-in strongpoint (and to an empty one you want to deny).
  `damageBridges(…, levelsBuildings=true)` from the missile/nuke/cruise blast drops the empty-house
  guard, and the airstrike's napalm eats `BUILDING_NAPALM_BURN` structural HP per tick of its ~5s
  burn (≈ one canister levels a house) straight in the NAPALM tick.
- **Damage states + eject-per-stage** — `health` fraction drives `state`: `normal` → `broken` →
  `burning` (coughs smoke) → collapse. **Crossing into a worse stage** (normal→broken,
  broken→burning) blows the whole garrison out into the open (shaken, ~60% HP) via
  `spillGarrison(…, { pushClear: true })` — they're shoved out the back beyond the entry radius so
  they can't instantly re-board, the house goes **neutral**, and it's up for grabs again: the
  assaulting side (right at the wall) or the scrambling defenders re-take it, whoever gets there
  first. At 0 HP the house **collapses**: only `BUILDING_COLLAPSE_SURVIVE` of whoever's inside
  scrambles clear, the rest are counted lost, and it becomes permanent `burnt` rubble (neutral, no
  longer occupiable). Both spills go through the shared `spillGarrison` helper (returns the number
  lost).

How they are drawn: [[scenery#Houses]].

## Winter's frozen river

Men cross the ice anywhere, vehicles need a bridge, and a gunboat cannot float on it.

In the code: `TerrainObject.frozen` on the river segments.

Foot units cross the ice anywhere at `ICE_CROSS_MULT` speed — the movement block short-circuits the
bridge detour — and skip the wading range penalty (walked, not waded; the cost is being in the
open). Vehicles still need bridges. Gunboats treat ice as dry land (`spawnUnit` veto + the CPU
picket filters frozen segments). Weather is climate-aware: the single `rollNextWeather(map)` helper
(module scope, used by BOTH roll sites — initial forecast and in-game re-roll) makes Winter snow
instead of rain and keeps snow off the Desert entirely (fog there reads as dust haze).
`__ewDebug.riverSegs`/`bridges` expose the geometry for movement probes.

## The lava river

The Volcano's `TerrainObject.lava`: nobody fords it, in either direction, and whoever ends up in it
burns.

In the code: `TerrainObject.lava` on the river segments, `gulfRef`/`inGulf(x, y)` in GameCanvas,
shared with the Moon, `components/Lava.tsx`.

Nobody fords it. The river block sends foot units to a bridge as well, and in both directions
(`dir`: a unit going back needs the bridge too, which water never asked for). Where the move is
committed, a step into lava is refused, so a unit only gets in when its bridge is shot from under it
or it is dropped there: then it burns (`LAVA_BURN`, a share of full health per tick) and wades
(`LAVA_DRAG`). **Whatever moves a unit past that point must ask `inGulf`** (the stuck watchdog
does). The middle crossing is `natural`, an arch `damageBridges` and C4 leave alone, so the map can
never be cut in two for good. Weather is ash: `fog` is labelled ASH, and there is no rain. The
mountain is part of the country (`volcanoHeight`, with a finer mesh of its own, `Cone`), and
`FURY.level` is how angry it looks. smoke50.

## The chasm on the Moon

The Moon's `TerrainObject.chasm`: men leap it anywhere, machines need a bridge, and whoever loses
the bridge under them falls.

In the code: `lunar.ts`, `components/Moon.tsx`, `airless(map)`.

The river segments carry `chasm`, and `inGulf` holds vehicles to the bridges exactly like lava does.
Foot units do not route at all: at the lip `jump()` gives them `unit.leap`, and until it ends they
are carried along it at the top of the unit loop, skipping everything below (like a boss does).
Whoever is over the chasm without a bridge and is no jumper gets `unit.falling` and is gone after
`FALL_TICKS`, with no wreck. `uselessOn(map)` is the list of what cannot be bought there; it feeds
`bannedRef` in the engine (so the CPU, the cards and the hotkeys obey) and the buy panel in App.

A new unit that needs air goes into that list, and if Endless sends it, into `STAND_IN` in
`endless.ts`. **Read the weather through `sky`, not `weatherRef`, wherever it slows or blinds a
unit**: a storm there is a meteor shower (`meteorsRef`, in the checksum) and hinders nobody.
`lobReach` stretches indirect fire. Natural craters (`TerrainObject.natural`) are never evicted by
`CRATER_MAX`. The force is the flare: it downs machines outside `shadesOf(terrain)` by stamping
`downUntil` a little ahead every tick. smoke55.

`lunar.ts` is the Moon's rules, pure data-in/data-out: what is useless without air, how far shells
carry, the leap, the fall, the meteors, where there is shade.
