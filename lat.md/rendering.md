# Rendering performance

Everything that scales with battle size renders through instanced meshes
updated imperatively in `useFrame`, not per-entity React components. GLB unit
models need careful clone/dispose handling to avoid GPU leaks.

`components/GameScene.tsx` is a pure renderer: it maps the game-state arrays
from [[game-loop#The tick loop]] to Three.js meshes. Keep new high-count
effects on the instanced path.

## Instanced particles and projectiles

Regular particles and projectiles render through two `InstancedMesh`es
(`InstancedParticles`/`InstancedProjectiles`). Only rare special particles
(beams, bolts, corpses, missiles) are individual React components, flagged via
`isSpecialParticle`.

One more instanced path carries the rest: `InstancedUnitOverlays` (team ring, health bar,
aircraft shadow) — a few draw calls for the whole army instead of several per unit.
It reads `units` directly each frame, not React props. Scorch marks are no objects: they
are stamped into the ground, see [[rendering#Grass and trodden ground]].

`Canopies` (`components/Canopies.tsx`) does the same for the parachutes: one draw
call however many men are in the air, and each canopy outlives its man's descent.

Particles are camera-facing quads carrying a painted soft-puff texture, faded
by a per-instance alpha. The billboard is a vertex-shader patch
(`withBillboard`), so it costs no CPU work and keeps the single draw call.
**Shader patches must compose**: `withBillboard` and `withInstanceAlpha` both
wrap `onBeforeCompile`, and each calls whatever was set before it — assigning
it outright silently drops the other patch.

Module-level texture builders (puff, grass) run at import time and use
`lcg`, the seeded generator, from `components/groundTexture.ts`. Inside that
file, anything called at import must be declared below it.

## Fire and the grade

All fire is one instanced layer, `FireLayer` in `components/FireFx.tsx`. A
`<Flame/>` anchor makes a spot burn; an `isFireball` particle is a one-shot
blast pushed by the engine's `fireball()` helper.

A flamethrower holds a `Jet` (`openJet`): each gush of fuel flies on from where the nozzle was, drawn as a quad
stretched along its flight.

`GradeEffect` restores the tone curve that `<EffectComposer>` removes by forcing
`NoToneMapping`. Glowing materials push colour past 1.0 so bloom and the filmic
shoulder pick them up.

## The two cameras

`HomeFrame` and OrbitControls own the view of the field. While a player drives a
unit by hand, `ChaseCam` in `components/GameScene.tsx` owns it instead, and
gives back the exact framing it took over from.

`FinaleCam` takes it last, when a battle is decided: it shows the losing side's
headquarters (`components/Headquarters.tsx`) going up before the end screen.

Sky, light and rain live in `components/Weather.tsx`: `Atmosphere` eases the
lights from one kind of weather to the next and leaves the result in `MOOD`,
which the dome, the clouds, the river and the land shader read.

The animals (`components/Wildlife.tsx`) are renderer-only as well: they flee from
fireballs and from visible units, and nothing in the simulation knows of them.

## GLB unit models

Units are cloned per unit with `SkeletonUtils.clone` and recolored through
`useTintedClone`. **A clone must dispose its own `Skeleton` on unmount** — it
allocates a GPU bone texture that `<primitive>` never auto-frees.

Team colour is the `withTeamPaint` shader patch: metalness off (the pack ships
0.4 and there is no environment map, which rendered units near-black), atlas
luminance kept as shading, hue from the team, plus a rim term.

Long matches once leaked ~8 bone textures per unit death; `useTintedClone`
now disposes the skeleton, while geometry and materials stay shared with the
template and must NOT be disposed. Tint rules use `'*'` to match the pack's
single atlas material; `tintedMaterial` caches so a side shares one material.
`leanRig` in `components/rig.ts` turns the soldier's four skinned meshes into one.
Their skins differ by a constant matrix hidden in the bind matrices, so that is
baked into the vertices first; binding them to one skeleton as they come tears
the model apart.

`components/soldier.ts` dresses that one soldier for his job: helmet, webbing,
pack and gun become part of his single skinned mesh, and new clips are baked with
the arms reaching for the gun. `Trooper` in `GameScene.tsx` picks the clip from
what the man does and keeps his steps in time with his speed. smoke69 watches the
bones move.

## Machines

`components/machines.ts` builds each machine from plates and tubes on stiff joints:
one skinned mesh in which wheels, track links, turret, barrel and hatch all move.

`MachineModel` in `GameScene.tsx` works out what the unit does in every frame and
`run()` puts it into the joints; React has no part in it. The Mammoth has a second gun
of its own kind: `Duty.pod` turns and tilts the launcher on its roof while the turret
follows `aim` (smoke87). On the rocket launcher `Duty.salvo` and `Duty.charge` say how many
rockets one sees in the rack (smoke88). What has been upgraded ([[game-loop#Upgrades]]) is
a plan of its own per level: `fitOut` finds the sides and the roof of any machine with a ray and
bolts plates, muzzles and exhausts on, `decorate` does it for the men (smoke90). Each side has its own
design, a wreck is the same plan burnt out, and smoke71 watches the joints. What
sinks or falls out of the sky is shown a moment longer than the rules know it
(`Downed`); smoke72 has a river for that. Aircraft turn inside `Airframe`, which also
draws a fighter in passes over the spot where the rules hold it (`STRAYS` says how far off).

## Trees

All trees of the field are one mesh in `components/Forest.tsx`; a small texture tells its
shader what has become of each: bent, fallen, or how far the fire has got.

`components/trees.ts` grows them from limbs, a dark core and cards of leaves. They lean in
the wind the rules use for [[game-loop#Chain reactions]], fall the way they were pushed
(`TerrainObject.rot`) and burn from the root up. smoke73 watches them.

## Grass and trodden ground

`components/Meadow.tsx` keeps a small map of the field: how flat, which way, how burnt. Grass, bushes and the land itself read it in their shaders.

Hulls and boots press it down, fireballs and fires burn it, and an eighth of it recovers with
each picture. It is fed from the units the player can see, so nobody leaves a trail in the fog.
What grows comes from `sprig` in `components/trees.ts` and is painted like the [[rendering#Trees]].

## Bridges

`components/Bridges.tsx` builds every bridge out of loose pieces in two instanced meshes, and how many are in place is the health the rules keep.

A blast knocks out the nearest, the river carries them off, and repair lays them again from
both banks. The decks arch: they are part of `height` in `utils/relief.ts` (`SPANS`) and not of
`land`, so units climb them and boats lie under them. smoke74 watches them.

## Houses

`components/Houses.tsx` draws every [[map-system#Occupiable buildings|house one can hold]] out of the same loose pieces (`components/loose.ts`), with a man at a window for every man inside, and the city's blocks of flats, which only a boss brings down.

The stones that go are the ones that were hit, a collapse leaves corners over a heap, and
nothing of it re-renders: `useFrame` asks the terrain object. smoke74 watches them too.

## Rocks

`components/Rocks.tsx` draws all rocks as one mesh that remembers what hit it, as wide as the rules have them and as high as their `size` says.

Rounds that the [[movement#Movement model]]'s cover soaks take chips off, blasts knock pieces out,
and one a boss drives over leaves a heap. smoke73 watches them.

## Crates and barrels

`components/Stores.tsx` draws them as loose pieces with something inside, and `burst` throws those about when the rules call a prop broken.
`components/Obstacles.tsx` does the same for tank obstacles, which also lean and make way.

A barrel's fuse shows for the moment [[game-loop#Chain reactions]] gives it, then its drum goes up
in flames and lies burst where it rolled to. The rules forget debris after twelve seconds, the
picture does not. smoke75 watches them.

## Craters

A crater is a hole: `components/pits.ts` says where, `pitAt` in `utils/relief.ts` how deep, and `components/Craters.tsx` puts the bowl in.

The land's shader leaves the hole out by a small map of the field (`uPits`), and so does
everything else that lies flat. Men kneel in it, hulls dip and climb, rain fills it, and what
was thrown out lies about. What stands beside it keeps its footing. smoke75 looks into one.

## The river

Men wade through it, and what falls into it makes a splash instead of a fire.

`wade` in `utils/relief.ts` says how deep a man stands at a place, and the ground under the
water hides his legs. `components/Water.tsx` draws the water, one ribbon whose shader knows how
far it is to the bank, and the rings and drops, two draw calls for all of them. The banks and
the ice are in `components/River.tsx`. Where the water ends is worked out by the land and by
the shader, each for itself; smoke76 compares them in the picture.

## The flags

How high a flag hangs is how far the place has been won: down goes the old one, up the new one.

`components/Flags.tsx` draws the pole, the works at its foot and the dial of every place one
fights for, and lets the war at them: bags fly, the pole bends, the cloth tears, and whoever
holds it mends it. `spotOf` finds free ground for the foot inside the circle of the rules. All
flags of the game are made of `components/cloth.ts`. smoke77 hoists them, shells them and
steals them. The gold mines are sites of the same kind with a tower instead of bags;
`components/Mines.tsx` moves wheel, bucket and cart while somebody holds them (smoke78). The depots
(`components/Depots.tsx`) are made of the same loose pieces and take their state from the
rules with every picture: loads, net, lamp, fire (smoke79). So are the supply drops
(`components/Supplies.tsx`, smoke80).

## Drawn on demand

The canvas runs with `frameloop="demand"`: `Redraw` asks for one picture per
render of the scene, so a paused battle, the menu and the end screen draw nothing.

Whatever moves in `useFrame` without a tick (camera shake, shell shock, the
finale and driver cameras) must call `invalidate()` itself, or a pause freezes it
half way. See [[game-loop#The tick loop]] for what causes the renders.

## Baked scenery

`<Baked>` in `components/Scenery.tsx` copies static meshes into a few shared
buffers, one per kind of material, and hides the originals, which clicks still hit.

It bakes again on every render, so it belongs under something memoized. Groups
with `userData.moves` are left out and drawn by themselves.

## A unit's body

`Unit3D` moves with every tick; the model inside, `UnitBody`, is memoized on the
string `looksOf(unit)` and renders only when that changes.

A field read while rendering the body has to be named in `looksOf`. `CALM` lists
the unit types this applies to; the rest have parts that run on the clock.
