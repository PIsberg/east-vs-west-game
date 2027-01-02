# Glossary

Words that mean something particular in this repo. Where one leads to a section, that section is right and this line is only the short form.

| Word | Meaning | More |
|---|---|---|
| **Act** | What a rules file tells the engine to do this tick: a strike, a wind, a headline. `forces.ts` and `landmarks.ts` return lists of them | [The forces of nature](lat.md/battle-systems.md#the-forces-of-nature) |
| **Air Command** | The one rearm clock all air-delivered strikes of a side share | [Air Command and anti-air](lat.md/combat.md#air-command-and-anti-air) |
| **Assault** | The computer gathers its men in one lane and sends them together. `muster` is a man's place while they gather, `sent` how long he is under way | [Assaults](lat.md/cpu-ai.md#assaults) |
| **Bank, wade** | What stands along the river, and how deep a man is in it | [Relief](lat.md/scenery.md#relief) |
| **Banner** | The flag that is stolen in Capture the Flag. The flags one holds are *capture points* | [Capture the Flag](lat.md/battle-systems.md#capture-the-flag) |
| **Bound** | On an errand nothing may distract him from: no house, no lift, no cover. Ask `bound(unit)` | [Assaults](lat.md/cpu-ai.md#assaults) |
| **Breakthrough** | A unit reaches the far edge. It scores and leaves the field; it is not a loss | [How a match ends](lat.md/game-loop.md#how-a-match-ends) |
| **Calm** | A unit whose model is only rendered again when its looks change (`CALM`, `looksOf`) | [A unit's body](lat.md/rendering.md#a-units-body) |
| **Callout** | The headline under the scoreboard: first blood, streaks, aces, nukes | [Events and callouts](lat.md/game-loop.md#events-and-callouts) |
| **Checksum** | What both machines of an online match compare. Sim state that is not in it can part unnoticed | [Verification](lat.md/online-play.md#verification) |
| **Column** | Everybody who can march on after a battle of the Long March | [The Long March](lat.md/modes.md#the-long-march) |
| **Commit, commit point** | The place in the tick where a number takes effect (the move, the reload, the damage). Modifiers go there, because branches before it compute the number anew | [Range, armor and suppression](lat.md/combat.md#range-armor-and-suppression) |
| **Counter-offensive** | The reserves the trailing side gets with each quarter of a win the foe gains | [Counter-offensives](lat.md/game-loop.md#counter-offensives) |
| **Crag** | Bare rock on a hill, and the table that says how a map's cliffs look | [Hills](lat.md/scenery.md#hills) |
| **Crowd** | The dial for how hard an operation, Endless or the March is: how many enemies come | [Special operations](lat.md/modes.md#special-operations) |
| **Cue** | A moment the enemy commander may remark on over the radio | [Commanders on the radio](lat.md/interface.md#commanders-on-the-radio) |
| **Deal, hand, offer** | The three cards both sides get at once to pick one from | [War Cards](lat.md/battle-systems.md#war-cards) |
| **Depot, front** | Supplies at a flag one holds. A purchase with a `front` arrives there | [Depots](lat.md/battle-systems.md#depots) |
| **Downed, hulk, throes** | Something that sinks or falls after the rules are done with it; a burnt-out vehicle, which is terrain; the seconds in which a boss dies | [Machines](lat.md/unit-models.md#machines) |
| **Errand** | Where somebody sends a man. Cover and hills must not pull at him meanwhile (`movingToHill`) | [Fieldcraft](lat.md/movement.md#fieldcraft) |
| **Escalation** | Breakthroughs count double after 3:00 and three times after 6:00 | [Counter-offensives](lat.md/game-loop.md#counter-offensives) |
| **For the eye only** | Drawn, and no rule asks about it: may use `Math.random()`, is not in the checksum | [The useRef/useState split](lat.md/dual-state.md#the-userefusestate-split) |
| **Force** | What nature does on a map now and then, to both sides | [The forces of nature](lat.md/battle-systems.md#the-forces-of-nature) |
| **Frozen build** | A build in a folder of its own, so that an edit cannot change a measurement | [HARNESS.md](HARNESS.md#frozen-builds) |
| **Gain, grade, kit out** | What a kind has won by its upgrades; the level one sees on the model; giving a new arrival what its side has bought (`kitOut`) | [Upgrades](lat.md/units.md#upgrades) |
| **Gulf** | Lava or chasm: ground a unit must not step on (`inGulf`) | [The lava river](lat.md/map-system.md#the-lava-river) |
| **Hard choice, woe** | A hand in which every card is bad, and such a card | [Hard choices](lat.md/battle-systems.md#hard-choices) |
| **Harness, studio** | A script that plays the game to measure it; one that photographs it | [HARNESS.md](HARNESS.md#measuring-the-game) |
| **Landmark** | The one big thing on a map whose fall changes the battle | [The landmarks](lat.md/battle-systems.md#the-landmarks) |
| **Leap** | How a man crosses the chasm on the Moon | [The chasm on the Moon](lat.md/map-system.md#the-chasm-on-the-moon) |
| **Legend** | A War Card that puts a unit on the field | [War Cards](lat.md/battle-systems.md#war-cards) |
| **Lift, seat, drape** | Putting what is drawn on the ground as it is there. At a bare `y = 0` it vanishes inside a hill | [Relief](lat.md/scenery.md#relief) |
| **Loose piece** | A board, stone or tile that can fly off, float, lie and be carried back. `skin` pieces show health, `firm` ones always stay | [Loose pieces](lat.md/scenery.md#loose-pieces) |
| **Match point, last stand** | A side is at 85% of a win, and the other gets a free surge | [Match point](lat.md/game-loop.md#match-point) |
| **Oath, twist, wound** | On the Long March: a vow for the whole march, a hardship of one battle, what a lost battle costs the headquarters | [The Long March](lat.md/modes.md#the-long-march) |
| **Order, stance** | What one unit was told, and what its whole side was told. The order wins | [Orders for single units](lat.md/units.md#orders-for-single-units) |
| **Persona** | Which commander the computer is. It is taste; *difficulty* is competence | [Difficulty vs personality](lat.md/cpu-ai.md#difficulty-vs-personality) |
| **Pit** | A crater as the ground sees it: a real hole | [Craters](lat.md/scenery.md#craters) |
| **Rules file** | Pure data in, data out, at the repo root: no React, no three, no engine state. The engine applies what it says | [The tick loop](lat.md/game-loop.md#the-tick-loop) |
| **Search tick** | The tick in which a unit may ask an expensive question (`isSearchTick`, one in four). It acts on the answer in every tick | [Fieldcraft](lat.md/movement.md#fieldcraft) |
| **Seed stream, domain** | A random sequence of its own per system (`deriveSeed`, `DOMAIN_…`), so that one system's draws do not shift another's | [Determinism foundation](lat.md/online-play.md#determinism-foundation) |
| **Spectate** | `?spectate`: the computer plays both sides | [HARNESS.md](HARNESS.md#measuring-the-game) |
| **Strongpoint, rubble** | A house somebody holds, and what is left of it, which can be held once more | [Occupiable buildings](lat.md/map-system.md#occupiable-buildings) |
| **Surge** | What the rally horn gives: faster reload and march for some seconds | [Capture points and income](lat.md/game-loop.md#capture-points-and-income) |
| **Tick, tempo** | One step of the sim: 75 a second, 1.25 per frame at 60 Hz (`GAME_TEMPO`) | [The tick loop](lat.md/game-loop.md#the-tick-loop) |
| **Wedged** | A vehicle that got nowhere for 880 ticks | [How movement is tested](lat.md/movement.md#how-movement-is-tested) |
