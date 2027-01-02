# Testing

Every test here drives the real game in a headless Edge and asks it what happened. There is no unit-test runner and no linter. None of these tests runs in CI, so a green pull request says nothing about them: run the ones your change touches, and say which you ran.

## Running them

`puppeteer-core` has to be there ([HARNESS.md](HARNESS.md#setup) says why it is not in `package.json`), and Edge at its usual Windows path.

```bash
npx tsc --noEmit                                   # first, always
node scripts/e2e/run-all.cjs smoke38 smoke47       # these two, against npm run dev on port 3000
node scripts/e2e/run-all.cjs --url=http://localhost:3100/east-vs-west-game/ --jobs=4
```

The last line is the whole suite against a [frozen build](HARNESS.md#frozen-builds): about 40 minutes instead of well over an hour, and you can go on editing. Against the dev server an edit reloads the pages in the middle of a test.

The tests in `ALONE` (in `scripts/e2e/run-all.cjs`) measure frame rates, sound or real time, or play with a real mouse, and always run by themselves.

`scripts/playtest-strategic.cjs` is not part of the suite (about 7 minutes). Run it after touching commander personalities, Overdrive, C4, craters, shell shock, fog of war, camouflage, faction asymmetry or the Grand Campaign.

## Rules

- **See it fail.** A behaviour change ships with a test that was red without it. If the change came first, take it out once and watch the test go red.
- **A change to a number is measured, not tested**: see [Measuring the game](HARNESS.md#measuring-the-game).
- **A test is fixed or deleted, never skipped.**
- A new test is a file in `scripts/e2e/` plus a row below; `npm run docs:check` holds the two together. Extend the test that covers the system before you start a new one.

## Writing one

- To look at one unit on an empty field, start from `scripts/e2e/field.cjs` (as `smoke70` does): the real game with nobody in it but whom the test puts there.
- Pin localStorage `ewv-fx` to `high`, or the effects are judged 7 to 10 s into the first battle and the 3D canvas is mounted anew. `smoke15` is the one that wants that.
- Ordinary play goes with the frames: headless at about 8 fps, `?speed=8` is roughly real time. End a match with `__ewDebug.winTeam('WEST')`, play through one with `__ewDebug.fastForward(ticks)`.
- Count ticks, not seconds, and make several short calls into the page instead of one long one: with four tests at once a battle runs at a third of its speed.
- A model lies as it was built until its first picture. Draw one before you measure a joint.
- Take no screenshot while paused (the overlay darkens everything). The weather starts to change about 10 s in.
- A test that ends a match waits for `[data-testid=end-screen]`, and one that looks at it blocks the CrazyGames SDK: [Adverts](lat.md/interface.md#adverts).
- `?spectate` gives **both** sides to the computer, and their armies shred whatever you stage. For an empty field go through the real menu with the computer **off**.
- Nobody looks for cover without a foe, so a test about cover has to put one there. A lorry does not shoot.
- On real ground the same riflemen beat each other 12:0, depending on who had the hill. `__ewDebug.flatten()` makes a bare plain.

## What the page offers

| Hook | What it is |
|---|---|
| `__ewDebug` | The engine: state, staging and forensics. Defined at the end of `components/GameCanvas.tsx`, and only once the player has deployed. **It is replaced with every UI tick**: `unitList` and `particles` are snapshots from the last one, so in the call that spawns a unit they do not have it yet. `typeStats` is a live reference, `roster()` reads the field as it is now |
| `__ewCam` | The camera: `zoom`, `pan`, `reset`, `state`, `panTo`, `onScreen`. `zoom(factor)` scales the distance, so below 1 moves in |
| `__ewScene` | The three.js scene, to ask models about their joints |
| `__ewCards`, `__ewMarch` | The rules of War Cards and of the Long March |
| `__ewDaily(ms)` | The Daily Operation of any day |

Worth knowing on `__ewDebug`:

- `winTeam(team)` ends a match the way the rules do. Ordinary play needs it: it goes with the frames whatever `?speed=` says.
- `stance(team, order)` and `hurt(team, frac)` are there for measuring. A strike on men who walk measures the lead and not the weapon, and repairs need somebody who is wounded.
- `checksumInfo` (and `scheduler.trace`) for two peers that part ways.
- `fxStats` counts what was *created* and only goes up; `particles` is what is alive, and cannot say how big one shot was.
- What belongs to one system (`train()`, `force()`, `callCrate(…)`) is named in its section in `lat.md/`.

## What is covered

| Test | What goes red |
|---|---|
| `smoke9` | The layout fits at every window size |
| `smoke10` | The minimap draws |
| `smoke12` | Hotkeys and the tooltips with the numbers |
| `smoke13` | The viewport bracket on the minimap, the weather forecast |
| `smoke14` | Click on the minimap to pan, the volume slider |
| `smoke15` | Effects switch themselves down on a slow machine |
| `smoke16` | Challenges: handicap, completion |
| `smoke17` | Movement: obstacles, bridges, houses off the road, wedged vehicles, the APC lets its men out |
| `smoke18` | Suppression: fires, foot units only, wears off |
| `smoke19` | Winter's ice: infantry crosses, armor does not, gunboats refused, no rain |
| `smoke20` | Wrecks: appear, cap, decay, go |
| `smoke21` | Air Command's rearm clock, anti-air that brings planes down from near and from far, ticks per second |
| `smoke22` | Same seed, same battle |
| `smoke23` | An online battle over loopback stays in step, a driver included |
| `smoke24` | Match point and the last stand |
| `smoke25` | Heroes, and their names on the end screen |
| `smoke26` | Breakthroughs: the burst, the refund, what an APC is worth |
| `smoke27` | Both sides read as their colour; fireballs and flames are drawn |
| `smoke28` | The scoreboard and the kill-streak callouts |
| `smoke29` | No tick runs behind the menu |
| `smoke30` | War Cards: the deal, the pick, what each card does |
| `smoke31` | The menu: nothing cut off, a newcomer gets an opponent |
| `smoke32` | Box select and the order panel |
| `smoke33` | The service record, its medals, an end screen one can reach at every size |
| `smoke34` | The Daily Operation; Rematch returns to the battle just fought |
| `smoke35` | Hills, houses and the opening view |
| `smoke36` | No light appears in mid-battle |
| `smoke37` | Counter-offensives and escalating points |
| `smoke38` | The gold train and its clear track |
| `smoke39` | The commanders' portraits, radio and voices |
| `smoke40` | The buy panel's pictures and tips, the slim header |
| `smoke41` | Aircraft fly nose first |
| `smoke42` | Whom a unit beats and fears is what the panel says |
| `smoke43` | Boot Camp from the menu to the medal, with a real mouse |
| `smoke44` | Clicks and boxes find the man one sees |
| `smoke45` | Hulls, turrets and soldiers face what they are doing; the dead |
| `smoke46` | Driving a unit by hand |
| `smoke47` | The headquarters and the closing shot |
| `smoke48` | The animals run from the war and are no part of it |
| `smoke49` | The weather one sees and hears |
| `smoke50` | The Volcano: nobody fords lava, whoever falls in burns |
| `smoke51` | The forces of nature |
| `smoke52` | The Leviathan and the Zeppelin |
| `smoke53` | The special operations |
| `smoke54` | Endless |
| `smoke55` | The Moon: men leap, machines need a bridge |
| `smoke56` | The landmarks and what their fall does |
| `smoke57` | The Long March from the menu to the capital |
| `smoke58` | What a picture costs: none on pause, few draw calls, the same war at 60, 144 and 240 Hz |
| `smoke59` | Whom a gun picks, grenades, thrown tracks, a charge |
| `smoke60` | The computer's assaults |
| `smoke61` | Fire on the wind, fuel dumps, bolts in the water |
| `smoke62` | Depots: arriving there, shut, cut off, blown up |
| `smoke63` | The Iron Mole and the Storm Walker |
| `smoke64` | The eight War Cards of "Ground and fire" |
| `smoke65` | What is picked in the menu reaches the battle |
| `smoke66` | Men near an enemy: cover, tanks, corners, elbow room |
| `smoke67` | Hard choices: a hand in which every card is bad |
| `smoke68` | Capture the Flag |
| `smoke69` | Men on foot move their legs and hold their guns |
| `smoke70` | The medic, the engineer, the mortar crew and the paratroopers at work |
| `smoke71` | Wheels, tracks, guns and crews of the machines; a mine that is dug in |
| `smoke72` | A gunboat rides the river and goes under; aircraft lean, never stand still and fall; the drone's bomb |
| `smoke73` | Trees sway, fall and burn; trodden grass; rocks keep their marks |
| `smoke74` | Bridges lose planks, fall and are laid again; a man at a window for every man inside; city blocks |
| `smoke75` | Crates burst, barrels take off, craters are holes |
| `smoke76` | The river: wading, ice that breaks, splashes, the line of the bank |
| `smoke77` | Flags go up and down with the capture |
| `smoke78` | Gold mines at work |
| `smoke79` | What lies at a depot and who takes it |
| `smoke80` | Supply drops and who breaks them open |
| `smoke81` | The landmarks under fire and after it, one part each |
| `smoke82` | Hills: ledges, wheels that spin, loose stones, the telescope |
| `smoke83` | The archipelago's coast: no hole in the land, straits, surf |
| `smoke84` | An online battle keeps the pace of a local one on fast and slow machines |
| `smoke85` | The railway: crossings that say what the rules do, a burning engine, a mended line |
| `smoke86` | Headquarters lose stones where the enemy came through; guards, doors |
| `smoke87` | The Mammoth: two guns in turn, a launcher that minds the sky |
| `smoke88` | The rocket launcher: six rockets one sees fly, nothing up close |
| `smoke89` | Tank obstacles: round a row, through a wall, only the enemy's vehicles held |
| `smoke90` | Upgrades: every step at its price, measured gun by gun |
| `timeline-test` | The battle timeline on the end screen |
