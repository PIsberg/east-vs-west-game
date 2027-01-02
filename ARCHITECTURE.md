# Architecture

Which part does what, and which file holds what. How each system works is in `lat.md/`; the rules that hold everywhere are in [CLAUDE.md](CLAUDE.md#rules-that-hold-everywhere).

## The flow

```
App.tsx ── purchases, orders, cards ──▶ GameCanvas.tsx ── refs, every frame ──▶ GameScene.tsx
  ▲                                      tick(): 75 a second                     R3F / three.js
  │                                        │    ▲
  └──── snapshot, 10 times a second ◀──────┘    └── rules files: data in, data out
                                                     forces.ts, ctf.ts, depots.ts, gunnery.ts…
services/online.ts + lockstep.ts: the same commands from the other player, tick for tick
```

- **`App.tsx`** is the menu, the HUD and the shop window. It asks, it does not decide: [From order to unit](lat.md/game-loop.md#from-order-to-unit).
- **`components/GameCanvas.tsx`** is the engine: the loop, all unit AI, combat, spawning, terrain generation, the computer commander. State is in refs: [The useRef/useState split](lat.md/dual-state.md#the-userefusestate-split).
- **Rules files** at the repo root are pure: no React, no three, no engine state. Most systems are one of these, a block in the tick that applies it, and a component that shows it (`goldTrain.ts`, the block after the supply drops, `components/Railway.tsx`).
- **`components/GameScene.tsx`** draws what the refs hold and decides nothing: [The renderer](lat.md/rendering.md#the-renderer). What stands on the field has a component of its own, all of them in [scenery](lat.md/scenery.md#relief).
- **`constants.ts`** has the numbers, **`types.ts`** the shared types.
- **`services/`** is sound and network, **`utils/`** is what both sides of the line need: the random streams, the height of the ground, the spatial hash.

There is no `src/` folder. `public/` holds the soldier's model and the buy panel's pictures, `android/` and `ios/` the shells of the apps.

## Where it is

For each section of `lat.md/` the files whose `// @lat:` comments name it. Written by `node scripts/check-docs.cjs --write`; do not edit it by hand.

<!-- where:begin (node scripts/check-docs.cjs --write) -->

### battle-systems

| Section | Code |
|---|---|
| [The gold train](lat.md/battle-systems.md#the-gold-train) | `components/GameCanvas.tsx`, `goldTrain.ts` |
| [The forces of nature](lat.md/battle-systems.md#the-forces-of-nature) | `components/Forces.tsx`, `components/GameCanvas.tsx`, `forces.ts` |
| [Chain reactions](lat.md/battle-systems.md#chain-reactions) | `components/GameCanvas.tsx`, `wildfire.ts` |
| [The landmarks](lat.md/battle-systems.md#the-landmarks) | `components/GameCanvas.tsx`, `landmarks.ts` |
| [Depots](lat.md/battle-systems.md#depots) | `components/GameCanvas.tsx`, `depots.ts` |
| [Capture the Flag](lat.md/battle-systems.md#capture-the-flag) | `components/Banners.tsx`, `components/GameCanvas.tsx`, `ctf.ts` |
| [The bosses](lat.md/battle-systems.md#the-bosses) | `bosses.ts`, `components/Bosses.tsx`, `components/GameCanvas.tsx` |
| [War Cards](lat.md/battle-systems.md#war-cards) | `components/GameCanvas.tsx`, `components/WarCards.tsx`, `warCards.ts` |
| [Hard choices](lat.md/battle-systems.md#hard-choices) | `components/GameCanvas.tsx`, `warCards.ts` |
| [Props and wrecks](lat.md/battle-systems.md#props-and-wrecks) | `components/GameCanvas.tsx` |

### combat

| Section | Code |
|---|---|
| [The single projectile resolver](lat.md/combat.md#the-single-projectile-resolver) | `components/GameCanvas.tsx` |
| [Whom a gun picks](lat.md/combat.md#whom-a-gun-picks) | `gunnery.ts` |
| [Grenades and thrown tracks](lat.md/combat.md#grenades-and-thrown-tracks) | `components/GameCanvas.tsx`, `gunnery.ts` |
| [Air Command and anti-air](lat.md/combat.md#air-command-and-anti-air) | `components/GameCanvas.tsx` |
| [Firing signatures](lat.md/combat.md#firing-signatures) | `components/GameCanvas.tsx`, `constants.ts` |
| [Smoke screens](lat.md/combat.md#smoke-screens) | `components/GameCanvas.tsx` |
| [Fog of war](lat.md/combat.md#fog-of-war) | `components/GameCanvas.tsx` |

### cpu-ai

| Section | Code |
|---|---|
| [What it buys](lat.md/cpu-ai.md#what-it-buys) | `components/GameCanvas.tsx` |
| [Difficulty vs personality](lat.md/cpu-ai.md#difficulty-vs-personality) | `components/GameCanvas.tsx` |
| [Assaults](lat.md/cpu-ai.md#assaults) | `assault.ts` |

### dual-state

| Section | Code |
|---|---|
| [Dual-state pattern](lat.md/dual-state.md#dual-state-pattern) | `types.ts` |
| [The useRef/useState split](lat.md/dual-state.md#the-userefusestate-split) | `components/GameCanvas.tsx` |

### game-loop

| Section | Code |
|---|---|
| [The tick loop](lat.md/game-loop.md#the-tick-loop) | `components/GameCanvas.tsx`, `constants.ts` |
| [From order to unit](lat.md/game-loop.md#from-order-to-unit) | `components/GameCanvas.tsx` |
| [Behind the menu](lat.md/game-loop.md#behind-the-menu) | `components/GameCanvas.tsx` |
| [Match point](lat.md/game-loop.md#match-point) | `components/GameCanvas.tsx` |
| [Counter-offensives](lat.md/game-loop.md#counter-offensives) | `components/GameCanvas.tsx`, `counterOffensive.ts` |
| [Weather](lat.md/game-loop.md#weather) | `components/GameCanvas.tsx` |
| [Capture points and income](lat.md/game-loop.md#capture-points-and-income) | `components/GameCanvas.tsx` |
| [Veterancy and heroes](lat.md/game-loop.md#veterancy-and-heroes) | `components/GameCanvas.tsx` |
| [Events and callouts](lat.md/game-loop.md#events-and-callouts) | `components/GameCanvas.tsx` |

### interface

| Section | Code |
|---|---|
| [App and the HUD](lat.md/interface.md#app-and-the-hud) | `App.tsx`, `components/BattleHud.tsx`, `components/Fireworks.tsx`, `components/MapThumb.tsx`, `components/MenuParts.tsx`, `index.tsx` |
| [The buy panel](lat.md/interface.md#the-buy-panel) | `App.tsx`, `components/UnitCards.tsx`, `components/UnitPicture.tsx` |
| [Selecting and clicking](lat.md/interface.md#selecting-and-clicking) | `components/ClickableGroup.tsx`, `components/GameCanvas.tsx`, `components/GameScene.tsx` |
| [Minimap](lat.md/interface.md#minimap) | `components/GameCanvas.tsx` |
| [The camera](lat.md/interface.md#the-camera) | `components/GameScene.tsx` |
| [Colorblind assist](lat.md/interface.md#colorblind-assist) | `components/GameScene.tsx` |
| [Commanders on the radio](lat.md/interface.md#commanders-on-the-radio) | `commanders.ts`, `components/Commander.tsx`, `services/voice.ts` |
| [Sound and music](lat.md/interface.md#sound-and-music) | `services/audio.ts` |
| [Shell shock](lat.md/interface.md#shell-shock) | `components/GameScene.tsx` |
| [Adverts](lat.md/interface.md#adverts) | `services/crazyAds.ts` |

### map-system

| Section | Code |
|---|---|
| [Terrain generation](lat.md/map-system.md#terrain-generation) | `components/GameCanvas.tsx` |
| [Occupiable buildings](lat.md/map-system.md#occupiable-buildings) | `components/GameCanvas.tsx` |
| [The lava river](lat.md/map-system.md#the-lava-river) | `components/GameCanvas.tsx` |
| [The chasm on the Moon](lat.md/map-system.md#the-chasm-on-the-moon) | `components/GameCanvas.tsx`, `lunar.ts` |

### modes

| Section | Code |
|---|---|
| [Special operations](lat.md/modes.md#special-operations) | `components/GameCanvas.tsx`, `components/Operations.tsx`, `operations.ts` |
| [Endless](lat.md/modes.md#endless) | `endless.ts` |
| [The Long March](lat.md/modes.md#the-long-march) | `components/GameCanvas.tsx`, `components/March.tsx`, `march.ts` |
| [The Daily Operation](lat.md/modes.md#the-daily-operation) | `components/DailyOperation.tsx`, `dailyOp.ts` |
| [Boot Camp](lat.md/modes.md#boot-camp) | `bootCamp.ts`, `components/BootCamp.tsx` |
| [Challenges](lat.md/modes.md#challenges) | `App.tsx` |
| [Grand Campaign](lat.md/modes.md#grand-campaign) | `campaign.ts` |
| [Service record and history](lat.md/modes.md#service-record-and-history) | `career.ts`, `components/ServiceRecord.tsx` |

### movement

| Section | Code |
|---|---|
| [Locomotion classes](lat.md/movement.md#locomotion-classes) | `constants.ts` |
| [Obstacle avoidance](lat.md/movement.md#obstacle-avoidance) | `components/GameCanvas.tsx` |
| [Fieldcraft](lat.md/movement.md#fieldcraft) | `components/GameCanvas.tsx`, `fieldcraft.ts` |
| [The spatial hash](lat.md/movement.md#the-spatial-hash) | `utils/spatialHash.ts` |

### online-play

| Section | Code |
|---|---|
| [Determinism foundation](lat.md/online-play.md#determinism-foundation) | `utils/rng.ts` |
| [Transport](lat.md/online-play.md#transport) | `services/net.ts` |
| [Lockstep scheduler](lat.md/online-play.md#lockstep-scheduler) | `services/lockstep.ts` |
| [Session / lobby lifecycle](lat.md/online-play.md#session--lobby-lifecycle) | `services/online.ts` |
| [Verification](lat.md/online-play.md#verification) | `components/GameCanvas.tsx` |

### rendering

| Section | Code |
|---|---|
| [The renderer](lat.md/rendering.md#the-renderer) | `components/GameScene.tsx` |
| [Instanced particles and projectiles](lat.md/rendering.md#instanced-particles-and-projectiles) | `components/GameScene.tsx` |
| [Fire](lat.md/rendering.md#fire) | `components/FireFx.tsx` |
| [The grade and low effects](lat.md/rendering.md#the-grade-and-low-effects) | `components/GameScene.tsx` |
| [Drawn on demand](lat.md/rendering.md#drawn-on-demand) | `components/GameScene.tsx` |
| [Baked scenery](lat.md/rendering.md#baked-scenery) | `components/Scenery.tsx`, `components/kit.ts` |
| [A unit's body](lat.md/rendering.md#a-units-body) | `components/GameScene.tsx` |
| [Memoized parts and lights](lat.md/rendering.md#memoized-parts-and-lights) | `components/GameScene.tsx` |

### scenery

| Section | Code |
|---|---|
| [Relief](lat.md/scenery.md#relief) | `utils/relief.ts` |
| [Hills](lat.md/scenery.md#hills) | `components/Hills.tsx`, `utils/hills.ts` |
| [The country around the field](lat.md/scenery.md#the-country-around-the-field) | `components/Landscape.tsx` |
| [Ground textures and small stones](lat.md/scenery.md#ground-textures-and-small-stones) | `components/flora.ts`, `components/groundTexture.ts` |
| [Trees](lat.md/scenery.md#trees) | `components/Forest.tsx`, `components/trees.ts` |
| [Grass and trodden ground](lat.md/scenery.md#grass-and-trodden-ground) | `components/Meadow.tsx` |
| [The river](lat.md/scenery.md#the-river) | `components/River.tsx`, `components/Water.tsx`, `utils/channels.ts` |
| [Bridges](lat.md/scenery.md#bridges) | `components/Bridges.tsx` |
| [Loose pieces](lat.md/scenery.md#loose-pieces) | `components/loose.ts` |
| [Houses](lat.md/scenery.md#houses) | `components/Houses.tsx` |
| [Rocks](lat.md/scenery.md#rocks) | `components/Rocks.tsx` |
| [Crates and barrels](lat.md/scenery.md#crates-and-barrels) | `components/Stores.tsx` |
| [Craters](lat.md/scenery.md#craters) | `components/Craters.tsx`, `components/pits.ts` |
| [The flags](lat.md/scenery.md#the-flags) | `components/Flags.tsx`, `components/cloth.ts` |
| [Gold mines at work](lat.md/scenery.md#gold-mines-at-work) | `components/Mines.tsx` |
| [Depots on the ground](lat.md/scenery.md#depots-on-the-ground) | `components/Depots.tsx` |
| [Supply drops](lat.md/scenery.md#supply-drops) | `components/Supplies.tsx` |
| [The railway](lat.md/scenery.md#the-railway) | `components/Crossings.tsx`, `components/Railway.tsx` |
| [Headquarters](lat.md/scenery.md#headquarters) | `components/Headquarters.tsx` |
| [Landmarks up close](lat.md/scenery.md#landmarks-up-close) | `components/Dam.tsx`, `components/Fuel.tsx`, `components/Landmarks.tsx`, `components/Refinery.tsx`, `components/Ship.tsx`, `components/Sluice.tsx`, `components/Tower.tsx`, `components/Works.tsx`, `utils/reservoir.ts` |
| [Smoke banks](lat.md/scenery.md#smoke-banks) | `components/Smoke.tsx` |
| [Sky, light and rain](lat.md/scenery.md#sky-light-and-rain) | `components/Weather.tsx` |
| [Wildlife](lat.md/scenery.md#wildlife) | `components/Wildlife.tsx` |
| [The volcano](lat.md/scenery.md#the-volcano) | `components/Lava.tsx` |
| [The Moon's ground](lat.md/scenery.md#the-moons-ground) | `components/Moon.tsx` |

### unit-models

| Section | Code |
|---|---|
| [Team paint](lat.md/unit-models.md#team-paint) | `components/paint.ts` |
| [The soldier file](lat.md/unit-models.md#the-soldier-file) | `components/GameScene.tsx` |
| [One skinned mesh](lat.md/unit-models.md#one-skinned-mesh) | `components/rig.ts` |
| [Troopers](lat.md/unit-models.md#troopers) | `components/GameScene.tsx`, `components/soldier.ts` |
| [Facing and animation](lat.md/unit-models.md#facing-and-animation) | `components/GameScene.tsx` |
| [Machines](lat.md/unit-models.md#machines) | `components/GameScene.tsx`, `components/machines.ts` |
| [Aircraft and mines](lat.md/unit-models.md#aircraft-and-mines) | `components/GameScene.tsx` |
| [Paratroopers in the air](lat.md/unit-models.md#paratroopers-in-the-air) | `components/Canopies.tsx` |

### units

| Section | Code |
|---|---|
| [Adding a unit type](lat.md/units.md#adding-a-unit-type) | `constants.ts` |
| [The rocket launcher](lat.md/units.md#the-rocket-launcher) | `components/GameCanvas.tsx` |
| [Tank obstacles](lat.md/units.md#tank-obstacles) | `components/GameCanvas.tsx`, `components/Obstacles.tsx`, `obstacles.ts` |
| [Upgrades](lat.md/units.md#upgrades) | `components/GameCanvas.tsx`, `upgrades.ts` |
| [Driving a unit by hand](lat.md/units.md#driving-a-unit-by-hand) | `components/DriverSeat.tsx`, `components/GameCanvas.tsx`, `wheel.ts` |
| [Faction asymmetry](lat.md/units.md#faction-asymmetry) | `constants.ts` |

<!-- where:end -->
