# Scenery

What stands, lies and flows on the field and around it, and what the war does to it. For the eye
only, unless a section says that the rules ask it.

## Relief

`utils/relief.ts` has the one height function, and everything drawn at a field position goes through
it.

`reliefOf(terrain, map, rings)` gives `height(x, z)` and `normal`; `GameScene` stamps it into the
module-level `RELIEF` each render and everything drawn at a field position goes through
`lift`/`liftAt`/`seat`/`Drape`. Anything drawn at a bare `y = 0` disappears inside a hill. `height`
includes the decks of the bridges (`SPANS`), `land` does not. It knows the river, too: `bank` is
what stands along it, `wade` how deep a man is in it (0 on a bridge, on whole ice, in a dry bed),
`water` the same without the sand of the wadi. `swell` is a hill without its ledges, for whatever
flies over it, `crag` says where there is bare rock. The sim does not use it.

It is presentation only: the sim's hill rule stays "within 0.7 of `size` of the centre".

## Hills

A hill has ramps to the west and the east and cliffs of blocks on the sides nobody marches over.

`utils/hills.ts`: the shape of a hill (`hillOf`): ramps to the west and the east, because that is
how armies get up there, a broad crown, and cliffs on the sides nobody marches over, so that whoever
the rules count as on the hill (0.7 of its size) is well up. A cliff is rows of blocks with level
tops; `CRAG` has a row per map. **`corners` is the one place that knows where a block ends**: the
model and the height both read it, and a man stands on the ledge one sees. No blocks beside the
railway, under what stands there, or in a painted ring. Give a new map a row in `CRAG`, and in
`LOOK`, `STONE` and `LUMPS` in `Hills.tsx`.

`components/Hills.tsx`: what a hill looks like (`HillMesh`: turf and blocks in one mesh of the
land's own material, its steep faces with a grain of their own) and what happens on it (`Heights`,
two kinds of instanced meshes that are there from the start): stones that a blast or a climber kicks
loose and that roll down `RELIEF.land` to where they lie, never on the line, and the telescope that
goes up on a hill one side holds, turns to the nearest enemy one can see, folds when nobody is left
and is knocked over by a blast. For the eye only. The climb itself is in `GameScene`: men lean into
it (`climb`, `ACROSS`), wheels spin (`spins`). smoke82.

## The country around the field

`components/Landscape.tsx` builds everything outside the field, once per map and with no per-frame
work.

The land: `Country` (everything outside the field: mountains, mesas, the sea with its islands, the
city) and the woods. Built once per map from `countryHeight`, no per-frame work. All land samples
the ground texture by world position (`worldUV`), so a hill has no visible edge; `aTint` paints
rock, snow or sand over it. Must not rise south of the field, where the camera stands.

On the Archipelago the ground plane ends with the field, so **whatever lies level beyond it has to
be built** (`buildCountry` leaves out only cells inside the field, not every cell at height 0). The
grid is finer round the island (`NEAR`), and the `Sea` reads from it how deep it is (`Shoals`, a
texture with one texel per corner): that is where the sand shows through and where the surf breaks.
How a strait widens is worked out twice, by `strait` here and by `open` in `Water.tsx`: change both.
smoke83.

Rivers run through it because `channelsOf` in `utils/channels.ts` continues the engine's segments
past both ends.

## Ground textures and small stones

Painted once, by a seeded generator, and shared by the land, the hills and the country.

`components/groundTexture.ts` and `components/flora.ts` have the painted ground and bump textures
plus `lcg`; `cut`, which makes a boulder out of a ball, and the small one that is strewn about.

## Trees

All trees of the field are one mesh, and a small texture tells its shader what has become of each:
bent, fallen, or how far the fire has got.

The mesh is in `components/Forest.tsx`, and React has no part in what happens to them. Every vertex
knows its tree (`aTree`) and how it takes part (`aFoil`: how far it bends, a number of its own,
whether it is wood, twig, core or leaf), and per tree a column of three texels says how far a blast
has bent it, which way and how far it has fallen, how much the fire has eaten. `useFrame` reads the
rules' tree (`state`, `health`, `rot`) and writes those. `TerrainObject.rot` is the way it was
pushed: **whatever fells a tree passes the direction to `fellTree`**.

The wind is the sim's own (`windRef`), so the trees lean where the fire will go. A felled tree
leaves a stump for the rest of the battle, which the rules know nothing about; one that disappears
without having been felled leaves nothing. White on the leaf sheet is snow only on vertices marked
`SNOWY_*`. Far trees (`plant(…, true)`) are solid shapes painted with `foliage({ solid: true })`:
with leaves cut out of 460 trees, Winter cost 18 ms a frame instead of 11. smoke73 watches all of
it, on snow, because a crown over grass is green on green.

`components/trees.ts`: what grows, pure geometry: `plant(species, variant, far)` builds a tree out
of limbs, a dark core and cards of leaves, all painted from one sheet (`leafSheet`).
`speciesOn(map, n)` says what grows where. A new species is one entry in `GROW`.

`components/Forest.tsx`: the trees of the field and what happens to them: `<Forest>` is one mesh,
and what becomes of each tree is a column in a small texture its shader reads (see Rendering
performance). `foliage()`/`foliageShadow()` are the materials, which the woods in `Landscape.tsx`
share. **To look at them: `node scripts/terrain-studio.cjs trees out.jpg --map=WINTER`**.

## Grass and trodden ground

`components/Meadow.tsx` keeps a small map of the field: how flat, which way, how burnt. Grass,
bushes and the land itself read it.

The map is a 267x150 texture (`TREAD.uTread`: which way, how flat, how burnt) that the grass
(`foliage({ meadow: true })`) and the land (`soak` in `Landscape.tsx`, colours in `WORN`) read.
Whatever should leave a mark calls `stamp`; there are no tread decals any more. It is fed from the
units the renderer gets, which are the ones the player can see: never from the engine's own list, or
a trail gives away who is in the fog. Grass is sown once per battlefield (`site`), not once per
terrain list, because the list is a new one whenever a bridge falls. It is lit as Lambert under high
effects too: the standard material cost 10% of a Countryside frame.

What stands no higher than a man (`SOWN`: grass, flowers, bushes per map, one instanced mesh per
kind out of `sprig`; with `bank` it grows along the water, as the reeds and most stones do) and the
ground's memory (`marks`, `stamp`, `treadAt`): see Rendering performance.

## The river

Men wade through it, and what falls into it makes a splash instead of a fire.

The water is one flat ribbon at ground level, unlit, and its shader works out from the distance to
the bank how deep it is: bed in the shallows, sky in the middle, the current at `FLOW` px a second
(the planks of a bridge drift with it). **The line between bank and water is worked out twice**, by
`shoreline` in `utils/relief.ts` and by `SHORE` in `Water.tsx`: change both; smoke76 looks at the
picture. Nothing is cut out of the land for it: whoever wades is drawn `RELIEF.wade` lower, and the
opaque ground a pixel under the water hides his legs.

**Whatever puts a man somewhere has to go through `standsAt`**, or he walks on the water. `Spray`
reads units, rounds and blasts and makes rings and drops of them, two draw calls that are there from
the start; anything else that falls in calls `splash(x, z, power)`. `douse` takes the fire out of a
blast over water. A hole in the ice is a row of numbers in a texture, one per stretch of the rules
(20 px), and the shader breaks the ice into plates there; `ICE_OPEN` is what `wade` asks.

`utils/channels.ts`: `channelsOf(terrain)`: the river as an ordered line, continued past both ends
of the field. `COAST`: where the archipelago's straits open into the sea; the land, the water in
them and the beaches all work with it.

`components/River.tsx` has what lies along that line: the banks (`buildBank`, a strip of the land's
own material), the ice and the holes in it (`IceSheet`), silt, the dry bed, the city wall.

`components/Water.tsx` has the water (`RiverWater`) and what happens when something goes into it
(`splash`, `ripple`, `Spray`).

## Bridges

`components/Bridges.tsx` builds every bridge out of loose pieces, and how many are in place is the
health the rules keep.

The rules know a rectangle and `health`; `useFrame` compares the share of `skin` pieces still in
place with it and knocks out the ones nearest to the last fireball, or lays some again from the
banks. `firm` pieces always stay, the others come back at their `back`. What a loose piece falls
into (`beds`: water, ground, lava, nothing) is asked of the river as it is now, because ice thaws
and rivers run dry. The deck arches: every bridge puts its `Span` into `SPANS` in `utils/relief.ts`,
`RELIEF.height` includes it and its `level` drops as it falls, so whoever is on it goes up, over and
down with it. **`RELIEF.land` is the ground without the bridges**: use it (`groundAt`) for whatever
is part of the land or lies in the water. Switching the effects mounts all of it anew, so a bridge
that is already down has to start that way. smoke74.

The bridges and the city's gates, built out of loose pieces: `build(map, w, h, seed)` lists them,
two instanced meshes draw them all, and what becomes of each (knocked out, afloat, lying, being laid
again) runs in one `useFrame`.

## Loose pieces

`components/loose.ts` is what bridges, houses, rocks, crates and barrels come apart with; whatever
else should come apart ought to use it too.

What can happen to a loose piece: in its place, flying, afloat, lying, being carried back (`hurl`,
`fly`, `settle`, `recall`, `carry`), the shapes, and `Blasts`, the last explosion the eye saw (one
that burns already when the scene is built anew does not count twice). Bridges, houses, rocks,
crates and barrels run on it; whatever else should come apart ought to.

## Houses

`components/Houses.tsx` draws every [[map-system#Occupiable buildings|house one can hold]] with a
man at a window for every man inside, and the city's blocks of flats.

`<Houses>` (`components/Houses.tsx`) draws all of them in a handful of instanced meshes and asks the
rules every frame, so nothing re-renders. Half of the `skin` pieces plus half of the health still
there is what stands (`standing`); those that go are the ones nearest to the last blast, or to
`t.hit`, which `damageBuilding` sets (for the eye, not in the checksum). **For every man in the
house one is at a window**, nine at most (`MEN`), on the side where the nearest enemy he can see is;
he kicks out the pane (`plan.out` remembers it, for when the scene is built anew), and there is a
flash at his window when `fireCooldown` jumps.

`gear` (sandbags) comes with whoever moves in. At `isRubble` everything but the `stub` pieces falls
and the `heap` comes up, and whoever holds that lies in one of the `nests`; at `burnt` the stubs go
as well. The men are `statueOf` a rifleman (one pose, baked, no skeleton). What was down before the
effects were switched starts that way. `TerrainItem` in `GameScene.tsx` only adds the ring, the
**occupancy label** (`labelMaterial`, e.g. "5/30") and what a click hits; `occupant`/`garrison` are
threaded to it as explicit props (`itemOccupant`/`itemGarrison`) and are in the memo comparator.

**The city's blocks, which nobody can hold, are in there too** (`t.occupiable` is not set, no men,
flag or fire): no gun hurts them, but `rollOver` (Leviathan, Mole) sends them from standing to
`burnt` in one go, and that has to be seen. Panes within one and a half radii of a blast burst,
everywhere. smoke74. The minimap tints occupied houses by owner; `__ewDebug.buildings` exposes the
full per-house state for probes.

The houses one can hold, one style per map (`raise`), and the city's blocks of flats (`flats`), out
of the same loose pieces: walls in courses, tiles, panes, sandbags, the heap a collapse leaves; the
men at the windows and the flag.

## Rocks

`components/Rocks.tsx` draws all rocks as one mesh that remembers what hit it.

The rocks of the field, a style per map (`quarry`), one mesh for all of them that remembers what hit
it, and the Volcano's arch (`naturalArch`). **The rules give every rock the same girth** (hulls keep
13 px off its middle, a man in its cover stands at 15), so the model has `GIRTH` and `size` only
says how high it is. `dent` pushes corners in and paints whole faces; `TerrainObject.hit` is the
last round that was meant for the man behind it (set in the projectile resolver, for the eye only);
one that is missing from the terrain list was driven over and leaves a heap. `kept` outlives the
scene, so a switch of the effects changes nothing. smoke73.

## Crates and barrels

`components/Stores.tsx` draws them as loose pieces with something inside, and throws those about
when the rules call a prop broken.

Crates and barrels, five instanced meshes for all of them (`pack` builds one out of boards, goods
and a drum). `useFrame` waits for `state === 'broken'` and `burst` sends the pieces away from the
blast, or the way the hull was going; `fuse` makes a drum shake, `tumble` is its flight, bounce and
roll, `squash` a hull going over what is left. Pieces stay after the rules have swept the prop, and
`kept` carries them over a switch of the effects. **Every barrel blows up, so all of them look
alike**: something red with a band that does not would be a lie. smoke75.

## Craters

A crater is a hole: `components/pits.ts` says where, `pitAt` in `utils/relief.ts` how deep, and
`components/Craters.tsx` puts the bowl in.

A crater of the rules is a real hole. `dig` runs in the GameScene body, right after `RELIEF`, and
compares the holes with the `crater`s in the terrain list; `PITS`/`pitAt` in `utils/relief.ts` make
`RELIEF.land` (and with it everything lifted, seated or leaning) go down into them, and `uPits` is a
small map of the field, and of `PAD` px around it, because a hill reaches out beyond the edge and
one can aim there, by which shaders leave them out (`IN_PIT`, `cutByPits`: the land, hills and their
shadows, roads, painted rings, grass, pebbles, the sea under the island). `Craters.tsx` puts the
bowl in, with what was thrown out and the water (`aSink` against `uWet`, or `SOIL.seep`).

**Whatever lies flat on the ground and is new has to be cut as well**, or it spans the hole;
whatever is built once and must not change shape with the shooting asks `RELIEF.bare`. A hole takes
the ledges of a hill along (`pitTook`), or they would stand in it as needles. The land only gets its
cut once there is a hole (`openLand`, define `DUG`), because `discard` alone costs a weak machine
0.6 ms a frame; twins of its materials are mounted from the start, so the first shell compiles
nothing. `keep` is ground that stays where it was, under rocks, trees, houses, wrecks, flags and
landmarks (`footing`). A hull is as high as the mean of its four ends and leans over `reachOf`.
smoke75.

## The flags

How high a flag hangs is how far the place has been won: down goes the old one, up the new one.

`components/Flags.tsx` has the flags one fights over (centre, flanks, the nine): the pole, the works
at its foot (`STYLE`, one per map, out of loose pieces), the dial and what the war does to all of
it, in seven instanced meshes that are mounted from the start. **The height of the cloth is
`progress`.** `spotOf` picks where the foot stands inside the circle of the rules (off houses,
rails, bridges, water and where a depot will lie) and keeps it for the battle; `GameScene` asks it
as well, so that no shell digs there. For the eye only: the rules go on measuring from the middle of
the circle. `kept` outlives a switch of the effects. `__ewDebug.setFlag(i, team, share)` sets a
capture half way (3 and 4 are the mines), smoke77.

`components/cloth.ts` is the cloth of every flag in the game (places, houses, headquarters, the two
that are stolen): `clothMaterial`, `clothGeometry`, and `ragged` for how torn and whose sign.
`steer` turns them all down the sim's wind, never further towards the camera than `ASKEW`, or one
sees a flag from its edge. A new flag ought to be made of this.

## Gold mines at work

Sites of the same kind as [[scenery#The flags]], with a tower instead of bags.

`components/Mines.tsx` has the gold mines. `mine` is the plan of the tower (loose pieces that belong
to `<Flags>`, as do the pole, the dial and the mending), `Machinery` whatever moves: wheel, rope,
bucket, cart, load, nuggets. They work while `cap.owner` is set, `site.foe` is not and the tower
stands. `skin` marks the pieces that hold the wheel up: with a third of them gone the rest comes
down. smoke78.

## Depots on the ground

Loads, net, lamp and fire show how [[battle-systems#Depots|a depot]] stands.

`components/Depots.tsx` draws what lies at a flag that is held: boards with up to eight loads (loose
pieces, `slot` says which load one belongs to), the dressing tent, the net (`shut`), the lamp on the
mast and the count above it. `pitch` looks for level, free ground within 36 px of `gx`/`gy`, where
the rules go on having it, and `lay` puts it on the ground as it is now. `Camp.key` empty means
nobody holds the flag, and then nothing is drawn. smoke79.

## Supply drops

A crate under a canopy, with a signal one sees from afar.

`components/Supplies.tsx` draws the supply drop (`cratesRef`): `parcel` is the plan of each of the
three, `PRIZE` their colours (no side's), then canopy, signal smoke (puffs worked out in the shader
from the time alone) and the jets on the Moon. `beside` moves it off a house, the city wall or the
lava by up to 36 px, for the eye only; the ring (`SupplyRing` in GameScene) stays where the rules
have it. Gone with `life` left means somebody took it.
`__ewDebug.callCrate(x, y, type, alt)/endCrate(id)`, smoke80.

## The railway

The line, the crossings and the train of [[battle-systems#The gold train]], and what a derailment
leaves.

`components/Railway.tsx` has the line (gravel, sleepers, rails, wires), the train and what a
derailment leaves. Vertex-coloured primitives merged per car; the train is mounted all the time and
shown while `trainRef` holds one, so the first one costs no shader compile. It steams, smokes and
burns by `hp`. `Derailment` notices by itself that a train is gone before it got through: cars 1 to
4 burst into loose pieces, `BENT` bends the rails in their vertex shader, sleepers fly, and all of
it is mended after `MEND` seconds or before the next train. The engine and the last car are the
rules' wrecks (`TrainWreck`), which tip off the line to where the rules have them.

`components/Crossings.tsx` is where a road crosses the line (`crossingsOf` in `utils/relief.ts`):
boards, two gates, and a signal at each end of the field. **The bars are down exactly while the
rules stop a unit there** (`TRAIN_WARN_TICKS`), so change that number in `goldTrain.ts` and the
picture follows. `RELIEF.height` includes the track and the boards (`trackAt`), `land` does not.
smoke85.

## Headquarters

The building behind each edge loses stones where the enemy came through.

`components/Headquarters.tsx` is the building behind each edge, out of loose pieces (`planOf`, a
`tag` per part). `share` is how much of a win the enemy has: with every breakthrough it knocks
`skin` pieces out, nearest to where he came through. `stage` (`hqStage`: one per quarter, the last
one is defeat) takes whole parts down, `FALLS` says which. Guards aim at whoever is near, the sheds
open for a vehicle that is delivered, the dish follows aircraft; all of that reads the units the
player can see. Scenery: the engine sets `hqRef` and supplies the big blasts (`hqBlast`), no unit
and no rule asks about it. `countryHeight` levels the ground for it and woods and city keep clear
(`fromHq`). smoke86, the closing shot is in smoke47.

## Landmarks up close

Each of [[battle-systems#The landmarks]] has a file of its own and is built of loose pieces that go
one by one as its health does.

`components/Landmarks.tsx` knows which landmark a battlefield has, the sign over it and what the
pointer hits; each landmark has a file of its own. What dam and sluice do to the river goes through
`TIDE` (`Lava.tsx`): how dry its bed is, and from where to where the lava is cold.

`components/Works.tsx` is what a landmark is built of: `plan` is a list of loose pieces (`Block`,
with a `tag` that says which part it belongs to), drawn as up to five instanced meshes in weathered
stone (`damp`: moss at the foot). `think(bits, dt)` says once a picture what becomes of them, what
is in the air falls by itself and lies a little tilted, and nothing stays lying on the `rail`.
`wear` knocks pieces out nearest to the last blast. A landmark that stands on the ground is in the
list of firm ground in `GameScene` (`dig`), or a missile's crater opens under it.

- `components/Dam.tsx`, `utils/reservoir.ts`: the dam: `wall` is its plan, missing `skin` stones are
  its health (`WORN`), each hole gets a jet (`JETS`, one draw call), `lakeAt(t)` is how high the
  water stands after the fall. `basinOf(channel, rail)` is the ground it lies in, and where the wall
  ends so that the railway gets past; the woods ask it as well. smoke81, one part per landmark.
- `components/Tower.tsx`: the wall tower: `plan` builds it in storeys of eight plates round a
  `core`. While it stands it leans (`LEAN`) towards `hurt`'s answer to where it will fall; once
  `fell`, `tilt(t)` turns every piece about the foot by the rules' own clock (`TOPPLE.ticks`), the
  upper ones later (`late`, never more than it has turned, or the top swings back first), and at the
  end all of them are let go.
- `components/Refinery.tsx`: the refinery: two tanks of plates (`TANKS`, each with the tick of the
  rules' blast that takes it), columns and a flare that go over, a pump whose pace is its health.
  `LEAKS` says after how many lost plates the next hole burns, the flare's `heat` is the pressure.
  The oil burns where the rules have it (`pools`, `POOL` wide), nowhere else.
- `components/Ship.tsx`: the ammunition ship on her slipway. `propW`/`propE` are what holds her up
  on either side: those of the side that did her the most damage go first, and `mem.list` follows.
  `HALVES` says where bow and stern are thrown. The wave (`surge`) is drawn where `waveAt` has it at
  this tick and stamps the grass as it goes: change the wave in `landmarks.ts` and the picture
  follows. Her crane runs on her health.
- `components/Sluice.tsx`: the lava sluice: a gate on chains between two towers, with the walls
  behind it that the lava backs up between. Everything runs on `t`, the ticks since it went: shut at
  `SHUT`, cold all the way down at `CRUST.from`, and it bursts at `BURST`, 45 ticks before the rules
  melt the crust, so that the new lava is down when they do. Writes `TIDE.gate`, `fore` and `back`:
  the river is cold from the gate to `fore` and hot again down to `back`.
- `components/Fuel.tsx`: the depot: three tanks on Earth, a rocket on the Moon, both as `Vessel`s of
  plates (`KIND` has what differs, gravity included). Its drums fly to `l.pools`, which the rules
  settle at the first blast, and go at `drumAt(i)`; they burn up to then, and that is the only
  warning a player gets. `KIND.flies` is what takes off in one piece, always away from the railway
  (`side`). `l.away` sends the rocket up; `__ewDebug.launchRocket()` does it for a test.

## Smoke banks

`components/Smoke.tsx` is all smoke one cannot see through, the shells' of [[combat#Smoke screens]]
and the refinery's.

All smoke one cannot see through, one draw call: a bank as wide as the rules' circle (`SmokeZone`),
black and with a pillar if it is `dark`. `fume()` is a pillar for the eye only, over something that
is on fire; it has no bank, because nobody is hidden in it.

## Sky, light and rain

`components/Weather.tsx` draws what [[game-loop#Weather]] has decided.

Sky, light and precipitation. One `LOOK` row per kind of weather; `Atmosphere` walks the lights, the
haze and `MOOD` from one row to the next and flashes the lightning, and the sky dome, the clouds,
the river and the ground (`WET`: puddles in the land shader) read `MOOD`. The lights stay mounted,
only their numbers change. Drops fall in the vertex shader. What rain does to a unit is in the
engine. `__ewDebug.setWeather(kind, seconds)`, smoke49.

## Wildlife

Animals that run from the war and are no part of it.

`components/Wildlife.tsx` has a herd and a flock per map (`FAUNA`), two draw calls, legs and wings
moved in the vertex shader. They read the units the player can see and the fireballs, and nothing
reads them: no sim state, no seeded random numbers. A new animal is one model and one line in
`FAUNA`. smoke48.

## The volcano

What one sees of [[map-system#The lava river]] and the mountain it comes from.

`components/Lava.tsx` has the Volcano map's river, its glow and embers, the mountain's shape and
streams, the smoke over it. All unlit, no point lights.

## The Moon's ground

What one sees of [[map-system#The chasm on the Moon]], and the sky over it.

`components/Moon.tsx` has the chasm (depth ray-marched in one flat ribbon's shader), stars and the
Earth, helmets, falling meteors. Its craters are holes like all others (`Craters.tsx`).
