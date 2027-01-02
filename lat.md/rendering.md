# Rendering performance

Everything that scales with battle size renders through instanced meshes updated imperatively in
`useFrame`, not per-entity React components.

## The renderer

`components/GameScene.tsx` is a pure renderer: it maps the game-state arrays from
[[game-loop#The tick loop]] to R3F/Three.js meshes and changes none of them.

It has the instanced particles/projectiles, bloom, a gentle noon↔late-afternoon light cycle (no
night — it made the field unreadable; `getDayFactor` in `Weather.tsx` floors at 0.65), camera shake,
map-specific visuals. The environment is a gradient `SkyDome` (horizon→zenith per map/weather, sun
corona on the light's bearing, tone-mapped so the fogged horizon meets it seamlessly), sprite clouds
(both in `Weather.tsx`) and the country around the field (`Landscape.tsx`). Clear-weather fog starts
**beyond** the far edge of the field so the playfield itself stays saturated. Sky dome, clouds and
woods are gated on `fx !== 'low'`.

## Instanced particles and projectiles

High-count effects are instances of a few meshes; only rare special ones are React components of
their own.

Regular particles and projectiles render through two `InstancedMesh`es updated imperatively in
`useFrame` (`InstancedParticles`/`InstancedProjectiles` in `GameScene.tsx`); only rare special
particles (beams, bolts, corpses, missiles) are individual React components. Keep new high-count
effects in the instanced path or flag them via `isSpecialParticle`.

One more instanced path carries what every unit has — as loose meshes these each cost a draw call
plus a fresh geometry and material on every mount. Scorch marks (`isGroundDecal`) are not drawn at
all: `Meadow.tsx` stamps them into the ground's memory.

- `InstancedUnitOverlays` — team ring, health bar and the shadow blob under aircraft. Four draw
  calls for the whole army instead of ~4 per unit. Note these read `units`/`terrain` directly each
  frame, so a unit's overlay is positioned from `unit.position`, not from its React tree.

Three has no per-instance opacity: `withInstanceAlpha(material)` patches the shader to multiply in
an `aAlpha` instanced attribute, and `useAlphaGeometry` allocates it. Use those when a new instanced
effect needs to fade. Particles ride the same path as camera-facing quads with a painted soft-puff
texture — the billboard is a second vertex-shader patch (`withBillboard`), so it stays one draw
call. **Every such patch composes**: each wraps `onBeforeCompile` and calls whatever was set before
it; assigning it outright silently drops the others. Ordnance (rounds, muzzle flashes, the hit
flash) is drawn **additively** — as normal-blended solids a tank shell read as an orange leaf lying
on the grass and a unit under fire was swallowed by a red box — so their opacities are low by
design.

Module-level texture builders (puff) run at import time; the seeded generator they use (`lcg`) lives
in `components/groundTexture.ts`, declared above anything there that calls it.

Floating bounty text ("+$110") is a **cached canvas-texture sprite** (`bountyMaterial`), not drei's
`<Text>`: troika allocated a geometry and a texture per popup and never freed them.

## Fire

All fire is one instanced layer, `FireLayer` in `components/FireFx.tsx`.

**Fire is one instanced layer** (`components/FireFx.tsx`): mount `<Flame size position/>` anywhere
in the scene graph and that spot burns (wrecks, rooflines, napalm; `burnAt(obj, size)` does the same
for an object that is not JSX, and `obj.userData.heat`, 0 to 1, lets it catch and die down, as the
trees' do, and `obj.userData.wide` makes a hedge of tongues out of it, for whatever burns along the
ground), `openJet(nozzle)` for burning fuel out of a hose (whoever holds it writes `reach` every
frame; every gush flies on by itself from where the nozzle was, and `closeJet` lets the last of it
land), or push an `isFireball` particle through the engine's `fireball(x, y, r)` helper for a
one-shot blast.

All of it is one draw call with the flames grown from noise in the fragment shader. Never add
per-flame meshes, and never drive flicker from React: burning terrain is memoized like everything
else now. `FIREBALL_LIFE` is shared by engine and renderer. `__ewDebug.fxStats.fireballs` counts
them.

## The grade and low effects

High effects need their own tone curve, and low effects leave out whatever a weak machine cannot
draw.

**The high-FX path needs `GradeEffect`.** `<EffectComposer>` forces the renderer to `NoToneMapping`
while mounted, so without the tone curve in `GradeEffect` every highlight clips at 1.0 and the
midtones go murky (that is how it shipped until December 2026). Emissive things that should glow
push their colour past 1.0 (`multiplyScalar`), which is what bloom's threshold and the filmic
shoulder both key off.

FX quality mode: `App.tsx` holds `fx: 'high' | 'low'` (persisted `ewv-fx`, header FX toggle). The
land covers the whole picture, so under low it is a plain Lambert material without bumps
(`setPlainLand`), hills cut by the railway get a coarser mesh and sleepers are flat: that was 86 ms
a frame against 70 on a software renderer. Low drops shadows, bloom, clouds and pixel-ratio
(GameScene `fx` prop; the Canvas remounts via `key={fx}` for a clean shadow-map switch — the camera
API re-registers on mount). With no saved preference, App measures the first battle's opening
seconds and auto-drops to low under ~24fps (2.75x fps on a software renderer).

## Drawn on demand

The canvas runs with `frameloop="demand"`: a paused battle, the menu and the end screen draw
nothing.

**The picture is drawn on demand** (`frameloop="demand"`, `Redraw` in `GameScene.tsx`): one picture
per render of the scene, which the tick causes while a battle runs, plus whatever OrbitControls asks
for. Behind the menu, on pause and under the end screen nothing is drawn. **Whatever moves in
`useFrame` without a tick has to call `invalidate()`** (the shake, shell shock, the finale and the
driver's camera do), or it freezes half way when somebody pauses. The scene's clock stands still
meanwhile (`steadyClock`), so water goes on where it was.

## Baked scenery

`<Baked>` in `components/Scenery.tsx` copies static meshes into a few shared buffers and hides the
originals, which clicks still hit.

**Scenery is baked** (`components/Scenery.tsx`): `<Baked>` around ordinary JSX copies its meshes
into shared buffers, one per kind of material (`kindOf`), and hides the originals, which stay in the
scene for clicks. It bakes again whenever it renders, so it belongs *under* something memoized
(`TerrainItem`, `FlagGround`); inside something that renders every frame it costs more than it
saves. A part that animates needs `userData={{ moves: true }}` on its group and is then drawn by
itself. Patched materials, maps other than `map` and colours above 1 are left alone too.

`components/kit.ts`: `Kit`: models from vertex-coloured primitives merged into one geometry
(railway, headquarters). `DEPTH`: the shadow materials for whatever is skinned, instanced or
instance-coloured.

## A unit's body

`Unit3D` moves with every tick; the model inside, `UnitBody`, is memoized on the string
`looksOf(unit)`.

**A unit's model renders only when its looks change.** `Unit3D` is the moving frame, `UnitBody`
inside it is memoized on the string `looksOf(unit)`. **A field of the unit that `UnitBody` or a
model in it reads while rendering has to be named in `looksOf`**, or a calm unit will not show the
change; what runs in `useFrame` does not. `CALM` lists the types this holds for. A new unit type is
redrawn with every tick until it is in there, and one whose model runs on the clock (rotor, blinking
lamp) must stay out.

## Matrices and shadows

three recomputes and recompiles more than one thinks; these are the places where it was stopped.

A parent with `matrixAutoUpdate` makes three recompute every matrix below it, every frame: the scene
and `ShakeRig` have it off and call `updateMatrix()` when they move, and `settle(group)` stops the
walk at a group in which nothing moves. three has one depth material for all shadows and looks its
program up again on every step between plain, skinned and instanced casters: **an `instancedMesh`
that is coloured with `setColorAt` needs its first colour when it is mounted**, or its shader is
built a second time when the first one comes (the stutter at the first bang of every battle); a new
`instancedMesh` with `castShadow` takes `customDepthMaterial={DEPTH.instanced}` (`DEPTH.tinted` with
instance colours).

A see-through `DoubleSide` material is drawn in two passes unless it says `forceSinglePass`. The
drawing buffer has no depth and no antialiasing under high effects, because the composer brings its
own. smoke58 counts all of this: pictures on pause, draw calls, skinned meshes, React's part, ticks
a second at 60, 144 and 240 Hz.

## Memoized parts and lights

Static parts are memoized on stable props, and the number of lights never changes during a battle.

Static scene components (`TerrainItem`, `GroundPlane`, `Railway`, `Country`, `Sown`,
`RiverRenderer`) are `React.memo`ized — keep their props referentially stable (terrain objects
mutate in place, so state/health are passed as explicit props for the memo compare). **No light may
mount or unmount during a battle**: three.js compiles the light count into every shader, so one
`pointLight` appearing recompiles them all (measured on an Iris Xe: 59 programs became 129 and the
picture froze for 4-6 s when the centre flag was taken). Use emissive `toneMapped={false}` materials
and bloom, or `GroundGlow` for light on the ground; smoke36 watches the count. In the engine, never
`splice` inside `forEach` (iterate backwards), use the spatial hash for proximity queries, and
throttle O(terrain) searches with `isSearchTick(unit)`.
