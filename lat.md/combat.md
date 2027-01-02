# Combat

How a shot is picked, fired, flown and resolved. All of it runs inside [[game-loop#The tick loop]];
the numbers are in `constants.ts`.

## The single projectile resolver

There is exactly ONE projectile resolver ("Projectiles Logic" in `GameCanvas.tsx`'s tick). Do not
add a second.

There used to be two, in the same tick, and they disagreed: one knew about cover and flyovers, the
other about the AA multipliers, blast falloff and craters. Whichever caught a round first decided
which rules it obeyed, so AA silently lost its bonus vs drones, small arms hit aircraft at full
damage, shells dealt full damage to a whole blast with no falloff, and every round moved at double
the nominal speed (hence `PROJECTILE_SPEED` is 12, not 6). The order inside it is: cover/foxhole →
AA multipliers → armor facing. Explosive rounds do **not** apply a direct hit — the blast does their
damage, or the primary target is double-dipped. **The blast must set `lastAttackerId`**: without it
a kill is credited to nobody, and artillery/mortar record zero kills and earn no veterancy.

## Range, armor and suppression

Accuracy falls off with range, armor is thinner at the side and the rear, and near misses pin men
down.

- **Accuracy falls off with range** (`spreadAtRange`): angular error grows with how deep into its
  envelope a shot is, so parking at max range is no longer free. Aimed weapons hold a tight group
  (sniper 0.02 rad), a jeep sprays (0.16). Artillery/mortar already carry their own scatter.
- **Armor facing** (`armorFacingMult`): 1.6× up the rear, 1.25× broadside, 1.0× head-on — ground
  vehicles and emplacements only. `facingOf(unit)` in `constants.ts` is the one answer to where a
  unit faces (its travel, or the enemy while it stands), and the renderer asks it too, so the flank
  on screen is the flank that counts.
- **Suppression** (`isSuppressible`, `Unit.suppressedUntil`): rounds passing within
  `SUPPRESSION_RADIUS` of a foot unit pin it (0.55× speed, 1.45× reload). The check rides the
  round's *flight*, not its impact, so near misses count. Applied where movement is **committed** —
  the job-seek/hill/flee branches all recompute speed and would otherwise escape it. Vehicles are
  immune. `__ewDebug.suppressed` counts pinned units.

## Whom a gun picks

`gunnery.ts` holds the rules, pure data-in/data-out; the engine only applies what they say.

`appeal(gun, foe, dist, range)` (distance first, then what the shot destroys per dollar, then who
hit me last) and `choose(list, score)`. **Never take the first hit of a `spatialHash` query as a
target**: it returns cells from west to east, so `find` gave the West its nearest enemy and the East
its farthest, for every gun, until December 2026. smoke59

## Grenades and thrown tracks

Men on foot throw grenades at what is close, and a hit in flank or rear can stop a vehicle for a
while.

The hand grenades are in `gunnery.ts` as well (`GRENADE`, `THROWERS`, `grenadeFor`): a `Projectile`
with `grenade` and `overhead` set, thrown by `throwGrenade` in the engine. It has its own small bang
in the projectile resolver, because dozens go off in a close fight (no shockwave, no shake), and it
does nothing to bridges and landmarks. And thrown tracks (`LAME`, `canLame`): a hit of 45 or more in
flank or rear can set `unit.lamedUntil`, which stops the move where `downUntil` does but leaves the
gun alone; an engineer's weld ends it.

## Air Command and anti-air

Every air-delivered strike shares ONE per-team rearm clock, and an anti-air gun that leads its
target brings strikes down.

**Air Command** (`airOpsRef` + `AIR_OPS_TYPES` in GameCanvas,
`AIR_OPS_COOLDOWN_TICKS`/`AIR_OPS_NUKE_TICKS` in constants): every air-delivered strike
(airstrike/airborne/missile/cruise/nuke/gunship) shares ONE per-team rearm clock, tick-based so
pause/speed behave. `spawnUnit` vetoes a locked launch (returns false — no charge, same pattern as
the gunboat water check); the CPU checks `airReady` before rolling strike tactics AND checks
spawnUnit's return before deducting (it used to charge itself unconditionally). HUD:
`GameState.airOpsReadyIn` (seconds) disables strike buttons with a countdown badge
(`data-testid="airops-lock"`); `handleSpawnRequest` guards hotkeys. **AA interception is real
counterplay**: ANTI_AIR and the Mammoth's launcher lead flyovers (`skyMark`): they aim where the
plane will be when the round gets there, at `roundSpeed(ANTI_AIR)` a tick. **The lead and the speed
in `launch` have to agree.** A round hits a plane within 35 px, and that forgives half the lead up
to some 300 px off its path: until January 2027 the lead counted two steps of a round a tick, from
when there were two resolvers, and a gun 365 px off hit none of twenty planes, while one at 245 px
hit 19. So smoke21 counts for a near gun and a far one. A downed plane takes any unfired payload
with it (event feed reports it; nukes get a special INTERCEPTED line).
`__ewDebug.airOps/flyovers/lastEvents` expose it all.

## Firing signatures

What leaves the barrel is data: `FIRE_FX`/`getFireFx` in `constants.ts`, one entry per unit type.

Every gun used to emit the same static orange cone, so a tank's main gun read like a rifle. What
leaves the barrel is now data (`FIRE_FX`/`getFireFx` in `constants.ts`, one entry per unit type):
`flash` size/color, plus per-shot counts of `smoke`, `dust`, `brass` and `sparks`, a camera `shake`
and a `recoil` factor. `fireFx(unit, angle)` in `GameCanvas.tsx`'s tick spawns them at the muzzle
(called from the standard firing path and the sniper's miss — a miss still throws dust and gives his
hide away); `MuzzleFlash` in `GameScene.tsx` flickers and rolls per frame (a static sprite stamped
twice reads as dead), is one draw call (crossed quads merged into one geometry, painted from a
two-cell atlas), and adds a star burst at `size >= 2`, i.e. for the heavy bores.

Three things scale off the weapon rather than being fixed:

- **Cadence → flash window** (`flashTicks`). The flash used to burn for a fixed 8 ticks, which is
  wrong at both ends: the jeep reloads in 14 ticks so its flash was lit 57% of every cycle (a
  constant glow), while artillery's 460-tick cycle made its shot a 2% blink. The window is now ~a
  fifth of the reload, so fast guns strobe and heavy ones linger. Recoil rides the same window.
  Every muzzle-flash gate in `GameScene.tsx` keys off the single `firing` flag — don't reintroduce
  ad-hoc thresholds (`attackCooldown > 35`).
- **Damage → round in flight** (`getRoundFx`, `shotWeight`). Rounds were all the same `3.4x0.65`
  dash in one of two colors; length/girth/color now come from the shot's damage, so a shell is a fat
  glowing slug and a sniper round a pale streak.
- **Range → the flight** (`roundSpeed`, `INDIRECT`, `arcHeight`). Every round used to leave the
  barrel at the same `PROJECTILE_SPEED` and fly dead flat at y=15. Now indirect weapons (artillery,
  mortar) **lob** — the shell climbs and falls over `flightDist` with apex `arcH`, which is the
  whole reason they out-range everything and clear cover — while direct-fire rounds fly flat and
  faster the longer the gun's reach (`roundSpeed` floors at 1.0: reach may only ever make a round
  *faster*, never slower). A selected unit also draws its actual reach as a ground ring, amber and
  wider when it is `isOnHill` (`HILL_RANGE_BONUS`), which is what makes taking the hill legible.

**Round speed is a stat, not a decal** — it changes time-of-flight and therefore hit rates. Run
`scripts/balance-harness.cjs` before/after. Doing so caught a `Math.max(0.9, …)` floor quietly
nerfing every short-range weapon (soldiers 1.49 → 1.25, jeeps 0.93 → 0.36). Also note
`distanceTraveled` must accumulate the round's **own** velocity, never the old constant, or a fast
round out-flies its range.

- **Damage dealt → impact** (`impactFx` in `GameCanvas.tsx`). A direct hit used to spawn *nothing* —
  240 damage and 6 damage landed identically. Impacts now scale with the damage that actually landed
  (after cover/entrenchment, and after the AA multipliers, so it reads the real number), and are
  flavored by the target: steel throws sparks and shards, troops kick dust. Splash weapons
  (artillery, mortar) go through the *explosion* path instead and keep their own FX.

**Everything here must stay on the instanced particle path** — fast weapons fire many times a
second, and a special particle (`isShockwave`, beams, corpses…) costs a React component and a draw
call each. Measured: idle 0, peak ~290–320 in a 48-unit point-blank firefight, against the
`MAX_PARTICLE_INSTANCES` budget of 2048; per shot, 3–4 particles for a rifle and ~15 for a tank; per
hit, 5 for a jeep round and 19 for a shell. `__ewDebug.fxStats` counts particles *created*
(monotonic) — `particles` (alive) decays every tick and cannot tell you how big one shot was.

## Smoke screens

A targeted strike (`UnitType.SMOKE`, `smokesRef`) that blocks ground targeting into and out of a
cloud.

Smoke screens (`UnitType.SMOKE`, `smokesRef`): a targeted strike that blocks ground targeting
into/out of the cloud beyond point-blank range for ~13s (see `smokeBlocked` in the tick; air units
are immune; the CPU drops smoke on the foe's artillery/sniper/mortar cluster to blind it — never on
its own push, which would blind itself).

What one sees of it: [[scenery#Smoke banks]].

## Entrenchment

Foot units under 'hold' orders dig in (`ENTRENCHABLE`, `unit.isEntrenched`).

Entrenchment (`ENTRENCHABLE`, `unit.isEntrenched`): foot units stationary under 'hold' orders for
~6s take 45% less direct fire until they move (explosives via `ignoresCover` bypass it); foxhole
visuals render in `GameScene.tsx`.

## Fog of war

Each side sees only what its units see (`fogOfWar` prop, splash toggle `ewv-fow`, default off).

**Fog of war** (`fogOfWar` prop, splash toggle `ewv-fow`, default off; only active for single-human
matches — hotseat shares a screen, spectate wants the whole field): per-team `Uint8Array` grids
(`FOW_W×FOW_H`, 10px cells; 0 hidden / 1 explored / 2 visible) restamped every 6 ticks from
`getVision(type)` discs (hill ×1.3) + garrisoned strongpoints; own half starts explored, spawn
strips never go dark. **Two choke points enforce it**: `smokeBlocked` (every targeting pass consults
it — symmetric, both sides' units obey; the CPU's strategic reads stay omniscient) and
`fogFilterUnits()` (feeds BOTH the React snapshot and the 3D scene, so hidden units never reach the
renderer). Point-blank (<55px) always sees. Air ordnance aimed into fog scatters
`FOW_BLIND_SCATTER`. Rendering: one `DataTexture` plane above the ground (rows written flipped for
the plane's UV) + minimap darkening. `__ewDebug.fog(team,x,y)`.
