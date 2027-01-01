# Map system

`MapType` (`types.ts`) defines seven maps — COUNTRYSIDE, URBAN, DESERT,
ARCHIPELAGO, WINTER, VOLCANO, MOON — chosen pre-game in `App.tsx`. Terrain is generated
procedurally per map; visuals branch on `mapType` again in the renderer.

## Terrain generation

Terrain is built in an `if/else if` chain branching on `mapType` inside
`components/GameCanvas.tsx`, and `GameScene.tsx` branches on `mapType` for
ground/accent colors and river-vs-channel visuals.

**Adding a map** needs all of: an enum value, a terrain-gen branch here, a
visual branch in `GameScene.tsx`, a `GROUND_PALETTE` entry, a `countryHeight`
branch in `components/Landscape.tsx`, and a menu entry in `App.tsx`.

Houses keep `BANK_LANE` clear between themselves and the water, because units walk
along the bank to a bridge, see [[movement#Movement model]].

Last comes the railway (`layRail`): one `rail` object per map that houses,
mines and props must keep clear of, see [[game-loop#The gold train]].

The woods and the fuel dumps are placed after the props, in pairs turned half round
the middle of the field and on their own stream, see [[game-loop#Chain reactions]].

## Relief and country

Hills have one height function, `reliefOf(terrain, map, rings)` in `utils/relief.ts`, and one shape, `hillOf` in `utils/hills.ts`. Bridge decks are added on top, see [[rendering#Bridges]].

The hill mesh, units, props, decals, rounds and blasts all read it, so nothing
floats over a slope or vanishes inside it. It is presentation only: the sim's
hill rule stays "within 0.7 of `size` of the centre".

A hill has ramps to the west and the east and cliffs of blocks on the other sides.
The blocks' corners are worked out once, and both the model (`components/Hills.tsx`)
and the height read them, so a man stands on the ledge one sees. The same file has
the stones that come loose and the telescope on a hill that is held. Covered by smoke82.

`Country` in `components/Landscape.tsx` builds the land outside the playfield
once per map. Rivers run through it because `channelsOf` in
`utils/channels.ts` continues the engine's segments past both ends. What runs in
them: [[rendering#The river]].

The Archipelago's ground plane ends with the field, so the country has to reach up to
it everywhere. Its straits open into the sea at `COAST`, and the sea takes its depth from
the grid the land is built on, so the surf breaks where the beach is. Covered by smoke83.

## Occupiable buildings

Houses seeded into the contested middle band of every map
(`OCCUPIABLE_PER_MAP`) that line infantry can garrison. State lives on the
`TerrainObject` (`occupant`/`garrisonUnits`/`health`/`fireCooldown`), not on a
`Unit`.

The whole lifecycle — capture, defensive fire, damage states, collapse — runs
as one pass in [[game-loop#The tick loop]] after the unit loop and before the
projectile resolver, so garrison-fired rounds resolve the same tick.

## Bunkers and the frozen river

A bunker is poured, not dropped: `BUNKER_BUILD_MS` (~9s) as a building site
that cures HP from a start value to full via the *delta* of progress each
tick — a per-tick nudge toward a target never catches up at low frame rate.

Winter's `TerrainObject.frozen` lets foot units cross the ice anywhere at
`ICE_CROSS_MULT` speed, skipping the wading range penalty; vehicles still need
bridges and gunboats treat ice as dry land.

## The lava river

The Volcano's `TerrainObject.lava`: nobody fords it, in either direction, and whoever ends up in it burns.

`inGulf(x, y)` answers for the whole engine. The place where a move is committed
refuses a step into lava, so a unit gets in only when its bridge is shot from
under it or it is dropped there. The middle crossing is `natural` and cannot be
broken, so the map is never cut in two for good.

## The chasm on the Moon

The Moon's `TerrainObject.chasm`: men leap it anywhere, machines need a bridge, and whoever loses the bridge under them falls.

`inGulf(x, y)` holds vehicles to the bridges as it does on the Volcano. Foot units
get `Unit.leap` at the lip and are carried across at the top of the unit loop. The
rules (`lunar.ts`) also say what cannot be bought where there is no air, how much
further shells carry, and where a solar flare leaves shade.
