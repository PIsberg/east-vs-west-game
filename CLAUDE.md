# CLAUDE.md

East vs West 3D is a lane-defense (tug-of-war) strategy game after the Amiga classic *North & South*. React draws the HUD, React Three Fiber the battlefield, and the war itself is a mutable ref loop at 75 ticks a second. It is a static site without a server, and two players online run the same simulation in lockstep.

## Where things are written

| Read | When |
|---|---|
| `lat.md/` | **Before you change any system**: how it works, why, what breaks, which test watches it |
| [ARCHITECTURE.md](ARCHITECTURE.md) | You have a topic and need the file, or the other way round |
| [HARNESS.md](HARNESS.md) | Setup, build, measuring balance, dependency pins, mobile apps, CI |
| [TESTING.md](TESTING.md) | You write or run a test, or want a page hook such as `__ewDebug` |
| [CAPABILITIES.md](CAPABILITIES.md) | What the game has: maps, modes, units, systems and their switches |
| [GLOSSARY.md](GLOSSARY.md) | A word seems to mean something particular here: errand, commit point, crag, "for the eye only" |
| `spec.md`, `plan.md` | Online play: the design, and the phases it was built in |

## Commands

```bash
npm run dev                                     # http://localhost:3000/east-vs-west-game/
npx tsc --noEmit                                # before every commit: vite build does not check types
npm install --no-save puppeteer-core            # after every npm install, or no test runs
node scripts/e2e/run-all.cjs smoke38 smoke47    # the tests that cover what you touched
npm run docs:check                              # the documents, as CI checks them
```

CI checks the types and the documents of a pull request. It does not play the game: that is on you. A merge to `main` is live at once.

## Before you change a system

1. **Read its section.** `// @lat: [[lat.md/units#Units#Bunkers]]` at the top of a file or above a piece of code means: `lat.md/units.md`, heading "Bunkers". Open the file there. `GameCanvas.tsx`, `GameScene.tsx`, `App.tsx` and `constants.ts` have many such lines; the one above your code is yours.
2. **Look through the traps below** for the kind of thing you are doing. They are the rules that bite outside the file they live in.
3. **Change the section in the same commit** as the behaviour. Say what one cannot see in the code: why, what breaks, which test, what was measured. Take out what is no longer so.
4. `npm run docs:check`.

| File in `lat.md/` | What is in it |
|---|---|
| `game-loop` | The tick, the shop, how a match ends, match point, counter-offensives, weather, income, ranks, callouts |
| `dual-state` | Refs for the sim, React state for the HUD |
| `combat` | The projectile resolver, whom a gun picks, grenades, strikes and anti-air, firing signatures, smoke, fog of war |
| `units` | Adding a unit; engineer, riding, bunkers, gunboat, Mammoth, rockets, obstacles, abilities, upgrades, orders, driving, factions |
| `movement` | Locomotion classes, steering, cover, the stuck watchdog |
| `cpu-ai` | What the computer buys, difficulty, personality, assaults |
| `battle-systems` | Gold train, forces of nature, fire, landmarks, depots, Capture the Flag, bosses, War Cards, wrecks, craters |
| `modes` | Operations, Endless, Long March, Daily, Boot Camp, challenges, campaign, service record |
| `online-play` | Determinism, transport, lockstep, lobby, desync |
| `map-system` | Coordinates, terrain generation, houses one can hold, ice, lava, chasm |
| `interface` | HUD, buy panel, phones, clicks, minimap, camera, radio, sound |
| `rendering` | Instancing, fire, tone curve, drawing on demand, baking, memoization, shadows, lights |
| `unit-models` | Team paint, the soldier and his clips, machines, aircraft |
| `scenery` | Relief, hills, trees, grass, river, bridges, houses, craters, flags, railway, headquarters, landmarks, sky |

## Rules that hold everywhere

- **Hot data lives in refs, the HUD in React state.** Units, rounds, particles and terrain are changed in place in the tick and never become React state. [[dual-state#The useRef/useState split]]
- **The sim is deterministic.** Whatever a rule reads comes from the seeded streams (`utils/rng.ts`) and the sim clock, never from `Math.random()` or `Date.now()`. Only what is for the eye alone may use those. [[online-play#Determinism foundation]]
- **Rules are pure files at the root** (`forces.ts`, `ctf.ts`, `depots.ts`…): data in, data out, and the engine applies what they say. Numbers are in `constants.ts`. A new mission, card, event or medal is an entry in a table.
- **Pace is `GAME_TEMPO`**, never the speeds in `UNIT_CONFIG`: those are tuned against each other. [[game-loop#The tick loop]]
- **Balance is measured, not argued.** Before and after, on the same seeds, with enough matches. [HARNESS.md](HARNESS.md#measuring-the-game)
- The world is flat: `x` 0 to 800, `y` 0 to 450, West on the left. The 3D picture is a projection of it. [[map-system#Coordinate system]]

## Traps that reach across systems

Each has bitten before, and each belongs to a file other than the one you are likely to be in.

**Something makes a unit move, stop or change its mind**

- Whatever makes a unit stop or turn aside by itself (house, lift, cover, hill) first asks `bound(unit)`. [[cpu-ai#Assaults]]
- New behaviour that moves units asks `byHand`, or it fights the player at the wheel. [[units#Driving a unit by hand]]
- Whatever moves a unit past the point where the move is committed asks `inGulf`, or it walks into lava. [[map-system#The lava river]]
- Whatever sends a man somewhere counts as an errand (`movingToHill`) or is in the list that calls `breakCover`. [[movement#Fieldcraft]]
- Apply a change of speed, reload or damage where the number is committed. Branches before that work it out anew. [[combat#Range, armor and suppression]]
- Steer sideways around things, never push back along the heading. Men step aside for vehicles, not the other way round. [[movement#Obstacle avoidance]] [[movement#Two rules that are easy to undo]]
- Bosses and men in mid-leap leave the unit loop at its top. A rule for every unit has to be added to the bosses' branch too. [[battle-systems#The bosses]]

**Something shoots, explodes or takes damage**

- There is **one** projectile resolver. Do not add a second. [[combat#The single projectile resolver]]
- A blast sets `lastAttackerId`, or nobody gets the kill. [[combat#The single projectile resolver]]
- Every blast goes through `damageBridges`: that is how it reaches bridges, houses, depots, trains, landmarks and the kraken. [[battle-systems#Depots]]
- Whatever picks a target or deals damage asks `buried(u)`. [[battle-systems#The bosses]]
- Never take the first hit of a `spatialHash` query: it comes sorted from west to east, and one side gets its farthest enemy. [[combat#Whom a gun picks]]
- After `discharge` there need not be a new round at the end of `projectilesRef`. [[units#The rocket launcher]]
- Whatever sets a tree alight calls `ignite(t)`, whatever fells one passes the direction to `fellTree`. [[battle-systems#Chain reactions]] [[scenery#Trees]]
- Whoever asks for cover refuses `broken`, `burning` and `burnt`. [[battle-systems#Chain reactions]]

**Something puts a unit on the field**

- Without `spawnUnit` it needs `kitOut`, or it arrives without its side's upgrades. The computer's riflemen come that way. [[units#Upgrades]] [[battle-systems#Hard choices]]
- `spawnUnit` returning `false` means refused, and then nobody pays. [[combat#Air Command and anti-air]]
- Whatever buys a unit goes through `roadTo` and `unload`, then `fillPouches`. [[battle-systems#Depots]]
- A breakthrough gives back each man's share of the squad's price, not the price. [[modes#Special operations]]
- A new unit type has a list of places to enter it. [[units#Adding a unit type]]

**You add state to the sim**

- It goes into `simChecksum()`, or a desync goes unnoticed. [[online-play#Verification]]
- Its chance comes from a stream of its own (`deriveSeed`), or every battle there ever was changes. [[online-play#Determinism foundation]]
- Never draw from a stream in an argument to `useRef`: it is evaluated with every render. [[battle-systems#Chain reactions]]
- Nothing the menu decides is worked out in a `useRef` initializer. The same mount serves the next battle. [[game-loop#Behind the menu]]
- A new `SimCommand` needs a `team` and a case in `peerMayIssue`. Peer input is untrusted. [[online-play#Session / lobby lifecycle]]
- Keep a new rule out of `?spectate` unless the URL asks for it, or the harness baselines move. [[battle-systems#The forces of nature]]

**You place or change terrain**

- Whatever places terrain asks `offRail`, and houses keep `BANK_LANE` off the water. [[battle-systems#The gold train]] [[movement#Two rules that are easy to undo]]
- A river segment changed in place needs a new terrain array, or the memoized river never hears of it. Who asks for `river` accepts `bed` too. [[battle-systems#The landmarks]]
- Read the weather through `sky`, not `weatherRef`, where it slows or blinds: a storm on the Moon does neither. What needs air goes into the list behind `uselessOn`. [[map-system#The chasm on the Moon]]

**You draw something**

- On the ground it goes through `lift`, `seat` or `Drape`. At a bare `y = 0` it vanishes inside a hill. What is part of the land uses `RELIEF.land`, without the bridges. [[scenery#Relief]]
- What lies flat on the ground is cut by the craters (`cutByPits`), or it spans them. What leaves a mark calls `stamp`. [[scenery#Craters]] [[scenery#Grass and trodden ground]]
- **No light may mount or unmount in a battle.** Every shader is compiled anew, and the picture froze for 4 to 6 s. [[rendering#Memoized parts and lights]]
- Many small things are one instanced mesh, fire is `<Flame>` or `fireball()`. A component per particle costs a draw call each. [[rendering#Instanced particles and projectiles]] [[rendering#Fire]]
- A field of the unit that `UnitBody` or a model reads while rendering is named in `looksOf`. [[rendering#A unit's body]]
- What moves in `useFrame` without a tick calls `invalidate()`, or it freezes on pause. [[rendering#Drawn on demand]]
- A shader patch wraps the `onBeforeCompile` that is there. Assigned outright it drops the others. [[rendering#Instanced particles and projectiles]]
- A new `instancedMesh` that casts a shadow takes its depth material from `DEPTH`, and its first colour when it is mounted. [[rendering#Matrices and shadows]]
- A cloned GLB disposes its skeleton, and never the geometry and materials it shares. [[unit-models#The soldier file]]
- The units a model may see are those the renderer gets. The engine's own list gives away who is in the fog. [[scenery#Grass and trodden ground]]
- Post effects are mounted as `<primitive>`s. The prop wrappers of `@react-three/postprocessing` crash on refs. [[interface#Shell shock]]

**You touch the HUD or the cards**

- UI about the running battle reads the `eff*` values, not the menu's state. [[modes#The Daily Operation]]
- `GameCanvas` hands `cb` down to `GameScene`. [[interface#Colorblind assist]]
- Never list `WAR_CARDS` and `WOES` together. [[battle-systems#Hard choices]]

## Where new documentation goes

- **About one system:** its section in `lat.md/`. A new section starts with a paragraph of at most 250 characters, and a new source file with an `// @lat:` line. Then `node scripts/check-docs.cjs --write`.
- **A rule that bites somebody who works in another file:** one line in the traps above, naming the section that explains it.
- **A command, a pin, a trap of the tools:** HARNESS.md. **A test:** a row in TESTING.md. **A map, mode, unit or system:** CAPABILITIES.md.
- **Players notice it:** README.md and CHANGELOG.md.
- This file is read at the start of every session and may have 16,000 bytes. CI holds it to that.
