# CPU opponent

A side-agnostic AI commander in `components/GameCanvas.tsx` (search `// CPU AI`), configured via
`cpuTeam` and `cpuDifficulty`, chosen on the splash screen.

## What it buys

Each cycle it reads the foe's units, weighs the counters it can afford and now and then rolls for a
special tactic.

It runs inside `tick()` on a spawn-interval timer that speeds up when losing. Each cycle it does
threat analysis of the foe's units (air/armor/infantry/mine counts), builds a weighted priority map
of affordable counter-units, and occasionally fires special tactics (missile strike at enemy
clusters, airborne drops behind lines, defensive minefields, and an **airstrike on a garrisoned
enemy strongpoint** — its only use of the airstrike, and the counter to an occupiable house the foe
has dug into). When adding a unit type, consider adding it to the CPU's counter-pick/composition
weights so the computer player uses it.

It keeps at most `CPU_BATTERY_MAX` artillery pieces and as many mortars (half again for a persona
that favours them): guns outlive everything else, and an uncapped commander ended up owning nothing
but guns.

## Difficulty vs personality

Two orthogonal tables: difficulty is *competence*, personality is *taste*.

They compose: a persona biases what gets built, difficulty governs whether the reads behind it are
correct.

`CPU_DIFFICULTY` (easy/normal/hard/brutal): scales spawn cadence, special-tactic frequency, income
bonus, `counterSmart` (chance per cycle to read the foe's composition and counter-pick — easy mostly
builds blind from the general pool), `commands` (economy-upgrade/rally eagerness — easy never uses
them), and `stanceIQ` (hard and brutal: dynamically switches its army stance — retreats to regroup
when badly outmatched, holds when slightly weaker, advances when stronger; the stances-prop sync
effect preserves CPU-steered stances), and `saves` (hard: what it picked from the pool it saves for,
`savingRef`, up to `CPU_SAVE_TICKS`, unless a foe is within `CPU_ALARM` of its edge, and never in an
operation, where only the harness has a commander; without it the more income a level gets, the more
riflemen it buys).

**Whether a level is harder than the one below has to be measured**:
`match-harness.cjs "--query=west=normal&east=hard"` and the other way round, 42 matches each. Hard
was not, for months. December 2026: Hard over Normal 52 of 84, Brutal over Hard 28 of 42 and over
Normal 34 of 42.

**Commander personalities** (`CPU_PERSONALITY`/`CpuPersonaId`, splash picker, persisted in
`ewv-prefs`): personality is *taste*, difficulty is *competence*. Each persona multiplies the
counter-pick weight map (after the reads, floored at 0.3 by table convention — a specialist
under-invests in answers it dislikes, never blinds itself), scales each special-tactic roll and
command eagerness, breaks stance ties by doctrine (never overriding a retreat read), and `bunker`
gates a persona-only bunker-pour tactic (Frederick). 'random' resolves once per mount so a match
keeps its commander; spectate pins `balanced` so the balance harness stays comparable.
`__ewDebug.cpuPersona` exposes it.

How a commander talks and looks is separate: [[interface#Commanders on the radio]].

## Assaults

On Normal and Hard the commander attacks as one body, announced eight seconds ahead, in the lane
where its foe is thinnest.

`assault.ts` is pure: when a side has the men for one, in which lane (`plan`: where the foe is
thinnest), who stands where (`placeOf`), when it counts as beaten off. The CPU block of the tick
runs the phases (`assaultRef`: wait, gather, push), `CPU_DIFFICULTY.assault` is the pace, 0 for
Easy. A man who belongs to one has `unit.muster` (his place, while they gather) and `unit.sent`
(until when); `bound(unit)` is what keeps him, and anybody on a charge, out of houses, bunkers,
lifts, cover and hills on the way. **Whatever makes a unit stop by itself has to ask it.** To
measure: `match-harness.cjs --query=assaults=EAST` lets only that side mount any (`none`: nobody).
`__ewDebug.assault()/callAssault()`, smoke60.

The CPU block announces it (headline, radio cue `assault`), holds them at the meeting place and then
sends them in, riflemen charging (`gunnery.ts`). Shooting the crowd to pieces before or during it
ends it (`repelled`).
