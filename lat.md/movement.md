# Movement model

Every ground unit has a locomotion class (`MOVE_CLASS`/`getMoveClass` in
`constants.ts`: `foot`, `wheeled`, `tracked`). Speeds in `UNIT_CONFIG` are
tuned within a class, never across classes.

Each class's `CLASS_PROFILE` sets hill penalty, river-fording ability, turn
rate, body radius and separation. Three pieces work together in the movement
block of [[game-loop#The tick loop]]: obstacle avoidance, heading smoothing,
and a stuck watchdog.

## Obstacle avoidance

`steerAroundObstacles` scans ahead along the unit's heading; the nearest
blocker in the corridor picks a side (`unit.avoidDir`, committed for
`AVOID_COMMIT_MS`) and the unit slides laterally around it while keeping
forward motion.

Vehicles treat trees/rocks/props as solid; infantry only avoids buildings
(the rest is cover it wants). Tracked hulls plow through vegetation instead of
steering. **Never reintroduce a radial push-away here** — pushing a unit back
along its own heading is what used to wedge tanks against buildings.

Tank obstacles (`obstacles.ts`) are the one thing that does hold a vehicle, and only
the enemy's. `wayRound` gives him the end of the row to steer for, or null, and then
`shoulder` takes the part of the move that goes into them where the move is committed,
and he wears them down until they break. He is not stuck meanwhile, so the watchdog
leaves him alone. Covered by smoke89.

Men on foot do not slide, they cut the corner: straight for `cornerOf` the house
(the corner that sticks out furthest as they see it), and they keep to their side
until they are round it. A heading that sways must not have a say in which corner
that is, or they turn back and forth in front of it.

## Fieldcraft

What a man on foot does about an enemy near him: cover, the place behind a tank,
elbow room. The rules are `fieldcraft.ts`, the walking is `shelter()` in
[[game-loop#The tick loop]].

He chooses on search ticks (one in four) and walks on every tick; what he chose is
`unit.post` (the spot he runs to) or `unit.escort` (the hull and his place behind
it). Steering only on the tick he chose left three steps in four going the other
way. Without an enemy within `CRAFT.alert` there is no cover, so a march is a march.

Cover is a spot, `lee(thing, foe, man)`, on the far side from the enemy. It gives the
same 60% as ever. A place behind a hull gives nothing by rule: rounds hit the hull
first. Whoever has an errand (a mine to clear, a bunker to man), is on a hill, on a
charge, in an assault or driven by hand skips all of it. Covered by smoke66.

## Heading smoothing + stuck watchdog

`unit.vel` is lerped by `profile.steer` for inertia on heavy units and to
kill the per-tick jitter that let a wedged vehicle vibrate in place.

A watchdog samples net progress every `STUCK_SAMPLE_TICKS`; a unit that wants
to move but hasn't gained `STUCK_MIN_PROGRESS` flips its committed side and is
shouldered sideways until free. Regression-tested with a probe counting 3s
"wedged" windows — baseline was 22%, healthy is ≤2%
(`__ewDebug.unitList` exposes `position`/`stuckSamples`/`deployed`).

A unit ordered to stand is never "stuck", and `keepOnField` holds every unit
inside its own edge. Without both, fallen-back vehicles left the map.
