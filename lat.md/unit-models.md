# Unit models

Every unit is built in code except the one soldier, who is a GLB. What paints them, moves them, and
takes them apart.

## Team paint

Team colour is a shader patch (`withTeamPaint` in `components/paint.ts`), not a tint multiply.

Every GLB ships one atlas material (`PaletteMaterial001`) with **`metallicFactor: 0.4`, and the
scene has no environment map**, so 40% of each surface reflected pure black; multiplying a tint into
that made soldiers near-black silhouettes on both sides. The patch zeroes metalness, keeps the
atlas's *luminance* as shading, takes the hue from the team colour, and adds a fresnel rim so units
separate from the turf.

Rules still match by material name (`'*'` = every material; the pack's names are not `Swat`/`Main`),
`tintedMaterial` caches per rule so a side shares one material, and `strength` is how much of the
paint replaces the atlas colour. The coat is three-tone camouflage (`camo`: blotches per model
length), dark unsaturated texels (rubber, tracks, gun metal) keep their own colour, and the men on
foot say per vertex how much of it they take (the alpha of their vertex colours). smoke27 samples
the composited page and fails if either side stops reading as its colour. If you add a GLB, never
leave its metalness in place without an env map.

`components/paint.ts`: `withTeamPaint`, `TintRule`, `tintedMaterial`. With vertex colours, their
alpha says how much of the coat a part takes.

## The soldier file

The one GLB left is the soldier (`public/models/soldier.glb`, CC0, credit in README); everything
else is built in `machines.ts`.

He is loaded with `useGLTF` + preload, cloned per man with `SkeletonUtils.clone`, recolored through
`useTintedClone(url, TintRule[])`.

**Cloned GLBs must dispose their skeleton.** A clone gets its own `Skeleton`, and a skeleton
allocates a bone texture on the GPU. Clones are mounted through `<primitive>`, which R3F
deliberately never disposes — so every unit that died used to leave its bone textures behind (~8 per
spawn; 1,400+ GPU textures inside 40 seconds, which is what made long matches degrade).
`useTintedClone` now disposes the skeleton on unmount. Geometry and materials are shared with the
template and must *not* be disposed there.

**The soldier GLB is unarmed** — its clips are named `Idle_Gun`/`Run` but the mesh is only
body/head/legs/feet. Guns are sewn in by `tailored()`. The armature bakes a scale of 100 into its
bones, so whatever is hung on one is measured in centimetres there (`multiplyScalar(0.01)` for
metres), or it renders hundreds of units long.

## One skinned mesh

`leanRig` in `components/rig.ts` turns the soldier's four skinned meshes into one over one skeleton.

His GLB is four skinned meshes over 62 bones, and every one of them brings its own skeleton: all
bone matrices worked out and uploaded once more, plus a draw call in the picture and one in the
shadow. The skins list the same bones and differ by one constant matrix each, which the exporter hid
in the inverse bind matrices (feet 0.26, legs 0.50, head 0.18): binding them to one skeleton as they
are tears the model apart, so `leanRig` bakes that matrix into the vertices first. A model that does
not fit comes back as it was, with a warning in the console. Use the `clips` it returns, not the
file's. Bones that carry no mesh are `visible = false` (`restBones`), so whoever bolts something
onto one has to turn it and its parents on again.

`rig.ts` gives back the skinned meshes of a GLB as one mesh over one skeleton, finger bones frozen,
clips pruned to the bones that are left.

## Troopers

Every man on foot is a `Trooper` in `GameScene.tsx`, dressed for his job by `components/soldier.ts`.

Gun and kit are part of his one skinned mesh, on a bone `Gun` of their own. Which clip he is in
follows from what he does (`Doing`, read off the unit in `useFrame`) by his outfit's `pick`; the
names are up to the outfit (the rifleman has `Stand`, `Fire`, `Kneel`, `KneelFire`, `Walk`, `Run`,
`Stoop`, `Back`, `RunFire`, `Charge`, `Throw`; `Wade` and `WadeStand` are for whoever is in the
river up to his hips and has a rifle to keep dry; the sniper stalks with `Walk`, shoots on the move
with `WalkFire` and lies down where he stops, `Prone`), so `looksOf` has nothing to name for him.

His steps keep time with his speed (`pace`, measured when the clip is baked), so the boots do not
slide; a slow machine has a slow battle, so the clip may run at a twenty-fifth of its speed (a floor
of a quarter made them slide there). `Kick` and `Flinch` are additive on top, and so is what a clip
names as its `work`, played after each shot (the sniper's bolt). A `Bearing` can put him on a knee
(`kneel`), lower his hips (`crouch`) or lay him flat (`lie`); a man lying down follows the slope,
turns slowly and needs a `DeathLow`, because `Fallen` starts from the pose he was hit in (`POSTURE`)
and blends it into the fall. `feet` says where he plants his boots.

An outfit with `local` is cut to the map's `Ground`; one with `spin` has a bone `Spin` for what
turns on the gun (the renderer turns it, the clips leave it alone), one with `hose` a belt from his
back to the gun, its links bones of their own laid along a curve in every pose, and one that `burns`
has a pilot light and a stream at his muzzle instead of a flash (the engine says how long it is:
`unit.aimFar`). `steady` takes "is he walking" from where he gets to instead of from `vel`, for a
man whose rules move him on search ticks only (the medic). The medic points at his patient with
`pointGun` like a gun at its target; what flies over is a particle with `fall` (thrown, so it does
not fade), and `isCross` draws one as a cross.

An outfit's `tools` are bones of their own (`ToolTorch`, `ToolMask`): each hangs at its `home`
unless a pose puts it in his right hand (`use`), somewhere else on the same bone (`wear`) or on the
ground (`lay`; `stands` does it for the gun itself). A clip with `once` runs on the time since the
last shot, so a reload is as long as it looks (the mortar's `Serve`), or since he touched down (the
paratrooper's `Roll` and `Land`, see `Doing.drop`; the turn itself is the renderer's, `rolled`).
What the engineer is at reaches the renderer as `unit.task`, set by `atWork` together with `aim` and
`aimFar`; his charge is an `isSatchel` particle, only a picture of what lies in `c4Ref`.

The figure's own hair is cut off for the helmets, so a bareheaded man needs a skull put in. `burst`
in `getRoundFx` draws one round of the rules as a string of tracers. A sniper the rules hide
(`unit.camouflaged`) gets a material of his own whose paint fades to `HIDDEN_PAINT`. Rounds start at
the muzzle of the pose he is in (`MUZZLE_ALT`). **A clip's start time must be a number**: it was
read off the third character of the unit's id, which the first 35 ids of a battle do not have (base
36, one letter in front), so the time of whoever opened a battle was NaN and he slid over the field
in one frozen pose. Use `luckOf(id)`. And 0.16 px a tick is walking (a mortar's), so nothing may
call that standing. smoke69 watches the bones of whoever shoots, smoke70 those of the medic, the
engineer, the mortar crew and the paratroopers.

`components/soldier.ts` has the men on foot, built from the one soldier in the asset pack:
`tailored()` sews an outfit (helmet, webbing, pack, gun) into his mesh, `drilled()` works out his
poses (legs from the file's clips, arms by reaching for the gun).
`trooper(scene, clips, role, side, vac)` is what the renderer asks for, one per role and side. A new
role is one entry in `OUTFITS` and one in `ROLE_OF` (`GameScene.tsx`). **To look at one:
`node scripts/unit-studio.cjs SOLDIER out.png --foe=TRANSPORT:70`** makes a contact sheet out of the
running game: standing, moving, shooting, close and from the player's height.

## Facing and animation

Who moves, who shoots and where he looks is read off `vel`, `aim` and `aimAt`, never off
`UnitState`.

`UnitState` is `MOVING` for everybody on the field, so never animate off it. A soldier's clip is
chosen from his `vel` and from `aim`/`aimAt`, which `pointGun` stamps on every shot (render-only,
not in the checksum). What turns with the unit goes inside its `hull:<id>` group, what must not
(rings, badges, stars) beside it; muzzle flashes live in a `GunFrame`. The dead are `Fallen` (the
soldier's Death clip, `FALLEN_MAX` at once, thrown when `unit.blown` is fresh) and `Hulk` (the
vehicle's own model in charred paint). smoke45.

In the code: `useBearing`, `GunFrame` in `GameScene.tsx`.

## Machines

A machine out of `components/machines.ts` is one skinned mesh over stiff joints, and all of it
moves.

Turret, barrel, hatch, every wheel, every straight and every bend of its tracks. It is still one
draw call, with the men's shader (the alpha of its vertex colours says how much of the coat a part
takes). `MachineModel` works out how far the unit got along its heading and `run()` turns that into
wheels, links (each run slides or turns by one link and starts over, so the lower one lies still on
the ground), and springs: nose up when it sets off or fires, away from its own gun. **One mesh, so a
joint cannot be hidden with `visible`, only shrunk to 1e-3.** The muzzle flash follows the `tip` of
the model and the round leaves from its height.

A track that is off (`lamedUntil`) lies in the grass behind it (`Shed`; `__ewDebug.lame(team, ms)`).
A wreck is the same plan put through `burnOut`, in the paint of whoever lost it
(`TerrainObject.wreckTeam`). A new one is an entry in `DESIGNS`; `isBuilt` then takes it out of the
hands of the older branches in `UnitBody`; if its gun turns, `HAS_TURRET` needs it too, or it fires
straight ahead. smoke71, and smoke72 for what floats and flies. **What sinks or falls** is a
`downed` particle (`bringDown`/`stepDowned` in GameCanvas, `Downed` in GameScene): the unit is gone
from the rules at once, its model takes a moment longer. For the eye only, so `Math.random()` is
right there.

`components/machines.ts` has the machines, built out of plates and tubes: `Yard` puts pieces on
named joints (`joint`, `box`, `tube`, `loft`, `slab`, `wheel`, `track`, `crew`, `tip`), `DESIGNS`
holds per type its `build(yard, side)`, its `pose` (what moves, every frame, from a `Duty`) and its
`wreck`. Measures are pixels, +X ahead, +Y up, +Z to its right. `MachineModel` in `GameScene.tsx`
drives them. To look at one: `scripts/unit-studio.cjs TANK out.png`.

The Mammoth has a second gun of its own kind: `Duty.pod` turns and tilts the launcher on its roof
while the turret follows `aim` (smoke87). On the rocket launcher `Duty.salvo` and `Duty.charge` say
how many rockets one sees in the rack (smoke88). What has been upgraded is a plan of its own per
level, see [[units#Upgrades]].

## Aircraft and mines

Aircraft turn inside `Airframe`, which also draws a fighter in passes over the spot where the rules
hold it.

**An aircraft's heading is a map direction, and East's units already stand in a frame turned by π**,
so `Airframe`, inside which aircraft turn, subtracts that turn; leaving it out makes one side of
every aircraft type fly backwards, which nobody noticed for months (smoke41 asks their joints). It
also takes its time (`SWING`). **The rules hold a fighter in one spot over its target, turning about
with every tick**, so `Airframe` draws it on an eight round that spot (`EIGHT`; the drone has a
small one), and `STRAYS` says how far off it is: ring, shadow, health bar and `unitInWindow` ask it,
and whatever else is drawn at an aircraft has to.

**The drone is no kamikaze**, whatever older texts said: it hangs over its target and hits it every
45 ticks, which is drawn as a bomb (`dropBomb`, a particle with `bursts`; the hit is the round's).
Mines are machines as well (`Earth`, `Mine` and `Lamp`, their pose runs on `Duty.age`); `mineBlast`
is what one sees when they go up.

## Paratroopers in the air

All canopies are one instanced mesh, mounted from the start, as is what they do after he is down.

The rules have a man at his landing spot from the moment he jumps; `dropAltitude`, `drift` and
`swing` only say where he is drawn, from the plane's door to there. `DROP_MS` is the 3000 ms of the
rules. `flyAltitude(type)` in `constants.ts` is how high a strike plane is drawn, and its blast goes
off there.

`components/Canopies.tsx` has what paratroopers hang under and jump from: the canopies (instanced,
always mounted), `DropPlane`, and where a man is drawn on his way down.
