# Movement model

Every ground unit has a locomotion class (`foot`, `wheeled`, `tracked`) that says how it takes
hills, water and corners.

## Locomotion classes

`MOVE_CLASS`/`getMoveClass` in `constants.ts` name a unit's class, and `CLASS_PROFILE` has its
numbers.

The profile sets its hill penalty, whether it can ford an unbridged river (`wade: 0` = it can't),
its turn rate, body radius and separation. Speeds in `UNIT_CONFIG` are tuned *within* a class, not
across classes.

Three pieces work together in the movement block of [[game-loop#The tick loop]]: obstacle avoidance,
heading smoothing and a stuck watchdog.

## Obstacle avoidance

`steerAroundObstacles` looks ahead along the unit's heading and slides it round whatever stands
there.

The nearest blocker in the corridor picks a side (`unit.avoidDir`, committed for `AVOID_COMMIT_MS`
so the unit doesn't re-decide every tick), and the unit keeps forward motion while sliding laterally
around it. Vehicles treat trees/rocks/props as solid; infantry only has to clear buildings, since
the rest is cover it wants to reach. **Never reintroduce a radial push-away here** — pushing a unit
back along its own heading is exactly what used to wedge tanks against buildings.

[[units#Tank obstacles]] are the one thing that does hold a vehicle, and only the enemy's.
`wayRound` gives him the end of the row to steer for, or null, and then `shoulder` takes the part of
the move that goes into them where the move is committed, and he wears them down until they break.
He is not stuck meanwhile, so the watchdog leaves him alone. Covered by smoke89.

Men on foot do not slide, they cut the corner: straight for `cornerOf` the house (the corner that
sticks out furthest as they see it), and they keep to their side until they are round it. A heading
that sways must not have a say in which corner that is, or they turn back and forth in front of it.

## Fieldcraft

What a man on foot does about an enemy near him: cover, the place behind a tank, elbow room. The
rules are `fieldcraft.ts`, the walking is `shelter()` in [[game-loop#The tick loop]].

`lookout` stamps `unit.foe` on search ticks (for a hull smoothed, or the men behind it would run
about), and with a foe within `CRAFT.alert` a man goes to `unit.post` or takes a place behind a tank
(`unit.escort`). He chooses on search ticks and walks on **every** tick. Nobody looks for cover
without a foe, so a test about cover has to put one there (a lorry does not shoot). **Whatever sends
a man somewhere has to count as an errand** (`movingToHill`) or be in the list that calls
`breakCover`, or the two will pull at him.

A place behind a hull has no damage rule of its own. The sway of the march (`moveY` at the top of
the movement block) is for whoever marches or flies, never under `hold`. `elbow` replaces the
separation between men: capped at 0.75 of their speed, sideways near an enemy, and under `hold` only
off each other's feet (smoke61 watches that they stand still). `__ewDebug.roster()` gives `cover`,
`coverId`, `post` and `behind`; smoke66 stages every case from both sides.

Steering only on the tick he chose left three steps in four going the other way.

Cover is a spot, `lee(thing, foe, man)`, on the far side from the enemy. It gives the same 60% as
ever. A place behind a hull gives nothing by rule: rounds hit the hull first. Whoever has an errand
(a mine to clear, a bunker to man), is on a hill, on a charge, in an assault or driven by hand skips
all of it. Covered by smoke66.

`fieldcraft.ts` is pure: which thing hides a man and where behind it (`shelters`, `lee`,
`pickCover`), the places behind a hull (`placeBehind`, `seats`), elbow room (`elbow`), which corner
of a house he cuts (`cornerOf`). `CRAFT` holds every distance and dwell time. `shelter()` in the
engine does the walking. smoke66.

## Heading smoothing + stuck watchdog

Inertia keeps heavy units from trembling, and a watchdog frees whoever gets nowhere.

Heading smoothing (`unit.vel`, lerped by `profile.steer`) — inertia for heavy units, and it kills
the per-tick jitter that let a wedged vehicle vibrate in place.

The stuck watchdog samples net progress every `STUCK_SAMPLE_TICKS`; a unit that wants to move but
hasn't gained `STUCK_MIN_PROGRESS` flips its committed side and gets shouldered sideways until it's
free (vehicles crush props in the way). A unit ordered to stand is not "stuck" however much it
drifts (`toldToStand`), and `keepOnField` clamps every unit at its own edge: fallen-back vehicles
used to be shoved hundreds of units off the map.

## Two rules that are easy to undo

Men step aside for a vehicle, and whoever needs a bridge turns toward it in time.

**Men step aside for a vehicle, never the other way round** (separation skips foot units when the
unit is a vehicle: three soldiers used to shove a jeep at eight times its speed and hold it against
the map edge), and whoever needs a bridge turns toward it 16 px before the water, not at its edge
(at 5 px the push off the bank switched the rule off again, and vehicles trod on the spot).

Houses keep `BANK_LANE` off the water (both placement loops in the terrain effect, and `free` for a
landmark): whoever looks for a bridge walks along the bank, and a wall in that lane or at the
bridgehead stops him for good. No steering rule helps there, because the river rule holds his
course.

## How movement is tested

smoke17 plays seeded battles and counts how often a vehicle got nowhere.

Movement is regression-tested by smoke17: seeded CPU-vs-CPU battles through `fastForward`, counting
windows of 880 ticks in which a vehicle went nowhere ("wedged"). 0.3% on its four grounds, 6.6%
without the two rules above. It also sends a tank from every row across four grounds that used to
have such a house, and orders tanks and riflemen back from beyond four rivers. Use
`__ewDebug.roster()` for such probes: it reads the field now, `unitList` is from the last UI tick.

## The spatial hash

`utils/spatialHash.ts` is a grid-based spatial hash for O(1) projectile→unit collision lookup.

Use it for every proximity question. What it returns is in cell order, not by distance, see
[[combat#Whom a gun picks]].
