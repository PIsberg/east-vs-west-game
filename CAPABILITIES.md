# Capabilities

What the game has, and where each thing is written about. Players read the [README](README.md); this is the index for whoever changes the game. The names in code are the ones in `types.ts`.

## Battlefields

Seven maps (`MapType`), laid out from a seed by [Terrain generation](lat.md/map-system.md#terrain-generation).

| Map | What is special | Force of nature | Landmark |
|---|---|---|---|
| `COUNTRYSIDE` | Woods, hills, often a river | Twister | Dam, or a fuel depot where there is no river |
| `URBAN` | City blocks and the wall with its gates | Gas main | Wall tower |
| `DESERT` | A wadi, no snow, fog is dust | Sandworm | Refinery |
| `ARCHIPELAGO` | Straits, beaches, the sea | Kraken | Ammunition ship |
| `WINTER` | [Ice](lat.md/map-system.md#winters-frozen-river): men cross it, vehicles do not | Avalanche | The frozen river itself |
| `VOLCANO` | [Lava](lat.md/map-system.md#the-lava-river) nobody fords | Eruption | Lava sluice |
| `MOON` | No air, a [chasm](lat.md/map-system.md#the-chasm-on-the-moon) men leap over | Solar flare | Rocket |

Forces: [The forces of nature](lat.md/battle-systems.md#the-forces-of-nature). Landmarks: [The landmarks](lat.md/battle-systems.md#the-landmarks).

## Ways to win

`GameMode`, see [How a match ends](lat.md/game-loop.md#how-a-match-ends): `points` (first to 100), `basehp` (bring the headquarters down), `flags` (the nine flags), `ctf` ([Capture the Flag](lat.md/battle-systems.md#capture-the-flag)).

## Ways to play

| Mode | In code | Section |
|---|---|---|
| Against the computer, or two at one screen | `App.tsx` | [Difficulty vs personality](lat.md/cpu-ai.md#difficulty-vs-personality) |
| Online, one against one | `services/online.ts` | [What the player gets](lat.md/online-play.md#what-the-player-gets) |
| Boot Camp | `bootCamp.ts` | [Boot Camp](lat.md/modes.md#boot-camp) |
| Daily Operation | `dailyOp.ts` | [The Daily Operation](lat.md/modes.md#the-daily-operation) |
| Special Operations | `operations.ts` | [Special operations](lat.md/modes.md#special-operations) |
| Endless | `endless.ts` | [Endless](lat.md/modes.md#endless) |
| The Long March | `march.ts` | [The Long March](lat.md/modes.md#the-long-march) |
| Grand Campaign | `campaign.ts` | [Grand Campaign](lat.md/modes.md#grand-campaign) |
| Challenges | `CHALLENGES` in `App.tsx` | [Challenges](lat.md/modes.md#challenges) |

Service record, medals and recent battles: [Service record and history](lat.md/modes.md#service-record-and-history).

## The arsenal

`UnitType`. Numbers are in `UNIT_CONFIG` (`constants.ts`), what each is good for in `INTEL` (`components/UnitCards.tsx`) and the README. A new one: [Adding a unit type](lat.md/units.md#adding-a-unit-type).

| Group | Units |
|---|---|
| On foot | `SOLDIER` (a squad), `SNIPER`, `SPECIAL_FORCES`, `FLAMETHROWER`, `MORTAR`, `MEDIC`, `ENGINEER` ([repairs, mines, C4](lat.md/units.md#the-engineer-and-field-repairs)) |
| On wheels and tracks | `JEEP`, `TRANSPORT`, `APC` ([riding](lat.md/units.md#riding)), `TANK`, `MAMMOTH` ([two weapons](lat.md/units.md#the-mammoth)), `TESLA`, `ARTILLERY`, `ROCKET_LAUNCHER` ([salvos](lat.md/units.md#the-rocket-launcher)), `ANTI_AIR` |
| Stays where it is | `BUNKER` ([garrison](lat.md/units.md#bunkers)), `GUNBOAT` ([rivers only](lat.md/units.md#the-gunboat)), `OBSTACLE` ([holds vehicles](lat.md/units.md#tank-obstacles)), `MINE_PERSONAL`, `MINE_TANK` |
| Flies | `HELICOPTER`, `FIGHTER`, `DRONE` |
| Called in | `AIRSTRIKE`, `AIRBORNE`, `MISSILE_STRIKE`, `CRUISE`, `GUNSHIP`, `NUKE` (one clock for all: [Air Command and anti-air](lat.md/combat.md#air-command-and-anti-air)), `SATELLITE`, `SMOKE` ([hides](lat.md/combat.md#smoke-screens)) |
| Not for sale | `LEVIATHAN`, `ZEPPELIN`, `MOLE`, `WALKER` ([The bosses](lat.md/battle-systems.md#the-bosses)), `NAPALM` (what an airstrike drops) |

## What happens in a battle

| System | Switch | Section |
|---|---|---|
| War Cards and hard choices | Menu, `ewv-cards` | [War Cards](lat.md/battle-systems.md#war-cards) |
| Forces of nature | Menu, `ewv-forces` | [The forces of nature](lat.md/battle-systems.md#the-forces-of-nature) |
| Depots | Menu, `ewv-depots`; never in operations and the flag modes | [Depots](lat.md/battle-systems.md#depots) |
| Fog of war | Menu, `ewv-fow`, off by default | [Fog of war](lat.md/combat.md#fog-of-war) |
| Asymmetric armies | Menu, `ewv-asym`, off by default | [Faction asymmetry](lat.md/units.md#faction-asymmetry) |
| Gold train | On, but for challenges, Boot Camp and the nine flags. An operation says for itself | [The gold train](lat.md/battle-systems.md#the-gold-train) |
| Landmarks | On, but for challenges, Boot Camp and the nine flags. An operation says for itself | [The landmarks](lat.md/battle-systems.md#the-landmarks) |
| Counter-offensives, points that escalate | On, but for challenges, Boot Camp, operations and both flag modes | [Counter-offensives](lat.md/game-loop.md#counter-offensives) |
| Match point and last stand | On, but for both flag modes | [Match point](lat.md/game-loop.md#match-point) |
| Fire, fuel dumps, bolts in the water | Always, where there is air | [Chain reactions](lat.md/battle-systems.md#chain-reactions) |
| Weather | Always | [Weather](lat.md/game-loop.md#weather) |
| Capture points, goldmines | On. In the flag modes the flags pay nothing | [Capture points and income](lat.md/game-loop.md#capture-points-and-income) |
| Upgrades | On, but for Boot Camp | [Upgrades](lat.md/units.md#upgrades) |
| Houses one can hold | Always | [Occupiable buildings](lat.md/map-system.md#occupiable-buildings) |

## What a player can do

| | Section |
|---|---|
| Buy, and read what beats what | [The buy panel](lat.md/interface.md#the-buy-panel) |
| Orders for a side: attack, hold, back; economy upgrade, rally horn | [Orders for single units](lat.md/units.md#orders-for-single-units), [Capture points and income](lat.md/game-loop.md#capture-points-and-income) |
| Orders for a unit or a squad | [Orders for single units](lat.md/units.md#orders-for-single-units) |
| Overdrive, charge, camouflage, C4 | [Active abilities](lat.md/units.md#active-abilities) |
| Climb into a unit and drive it | [Driving a unit by hand](lat.md/units.md#driving-a-unit-by-hand) |
| Select with a box, click, turn the camera | [Selecting and clicking](lat.md/interface.md#selecting-and-clicking), [The camera](lat.md/interface.md#the-camera) |
| Play on a phone | [Compact layout](lat.md/interface.md#compact-layout) |
| Colors for the color-blind, effects low or high, sound, music, radio | [Colorblind assist](lat.md/interface.md#colorblind-assist), [The grade and low effects](lat.md/rendering.md#the-grade-and-low-effects), [Sound and music](lat.md/interface.md#sound-and-music), [Commanders on the radio](lat.md/interface.md#commanders-on-the-radio) |

## Tools

Harnesses that play the game to measure it, studios that photograph it: [HARNESS.md](HARNESS.md#measuring-the-game). Tests: [TESTING.md](TESTING.md#what-is-covered).
