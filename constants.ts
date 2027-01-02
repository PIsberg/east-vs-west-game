// @lat: [[lat.md/units#Units#Adding a unit type]]
import { UnitType, Team, type Projectile } from './types';

export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 450;

export const HORIZON_Y = 100;
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 1.0;

export const FPS = 60;
export const MILLISECONDS_PER_FRAME = 1000 / FPS;

export const WIN_SCORE = 100;
// Where each side's headquarters stands, just past its own edge. Every quarter of
// a win the enemy gains costs it a stage; the fourth is the end of it.
export const HQ_OUT = 44;
export const HQ_Y = 225;
export const FINALE_MS = 3700; // how long the losing one is watched before the end screen
export const hqStage = (foeProgress: number) => Math.max(0, Math.min(3, Math.floor(foeProgress * 4 + 1e-6)));
export const BASE_HP = 50; // Base HP mode: breakthroughs damage the defender's base instead of scoring

// ── Active abilities (selected-unit specials; tick-based like AIR_OPS) ──────
// Tank Overdrive: sprint with the gun locked — flanking and retreats, not free DPS
export const OVERDRIVE_DURATION_TICKS = 360;   // ~6s
export const OVERDRIVE_COOLDOWN_TICKS = 2100;  // ~35s
export const OVERDRIVE_SPEED_MULT = 1.4;
// Sniper camouflage: motionless under 'hold' in forest cover → untargetable
// beyond point-blank until he fires (the miss-dust already telegraphs the hide)
export const CAMO_DELAY_TICKS = 240;   // ~4s still before the ghillie takes
export const CAMO_REVEAL_TICKS = 150;  // ~2.5s exposed after any shot
// Engineer C4: walks to the nearest demolition target (enemy-half bridge,
// enemy bunker, enemy-held strongpoint), sets a satchel on a short fuse
export const C4_FUSE_TICKS = 300;      // ~5s from plant to blast
export const C4_COOLDOWN_TICKS = 1800; // ~30s per engineer
export const C4_DAMAGE = 600;          // several tank shells' worth of structure
export const C4_RADIUS = 55;

// ── Fog of War ───────────────────────────────────────────────────────────────
// Coarse per-team visibility grid over the 800×450 field. Cell states:
// 0 = hidden, 1 = explored (terrain remembered, units not shown), 2 = visible.
export const FOW_CELL = 10;
export const FOW_W = CANVAS_WIDTH / FOW_CELL;   // 80
export const FOW_H = CANVAS_HEIGHT / FOW_CELL;  // 45
// Air-delivered strikes aimed at ground the team can't see scatter by up to
// this many px — scouting before striking is the counterplay
export const FOW_BLIND_SCATTER = 45;

// Selling a bunker (regroup): the crew walks out unharmed and this fraction
// of the build cost comes back — same rate as the breakthrough refund
export const BUNKER_SELL_REFUND = 0.5;

// ── Capture the Flag mode ────────────────────────────────────────────────────
// Nine flags in a 3×3 spread. Capture is INSTANT — an uncontested unit on a
// flag flips it to its colour on the spot (the mechanic lives in GameCanvas's
// capture loop). Most flags when the clock runs out wins; a tie goes to
// overtime (first flag lead ends it).
export const FLAGS_TICKS = 14400; // ~4 minutes of nominal sim

// Goldmines: two neutral dig sites, seeded per map (point-symmetric about the
// field centre so neither side starts closer — placement lives in GameCanvas's
// terrain effect). Holding one pays this as extra income (same flat-per-tick
// mechanism as the capture points: bonus × MONEY_PER_TICK) — worth more than a
// flank post (0.12), less than the center flag (0.5), so the mid-band has four
// separate fights worth picking.
export const GOLDMINE_BONUS = 0.25;

// Occupiable rubble: a collapsed strongpoint degrades instead of vanishing —
// the mound is still occupiable (half capacity, no defensive fire) but one
// more good hit pounds it to dust for good
export const RUBBLE_HP = 140;

// ── Faction asymmetry (opt-in "Asymmetric" doctrine mode) ────────────────────
// Asymmetry is DATA, not code paths: mild stat multipliers applied once at
// spawn (carried on the unit as dmgMult/reloadMult/speedMult + baked HP) and a
// short exclusives list. Mirrored mode stays the default so the balance
// harness baseline keeps meaning anything. Keep this table SHORT — every row
// is a live balance liability.
// NOTE: damage/reload rows only reach units that fire through the STANDARD
// projectile path. Tesla, flamethrower, medic and anti-air have bespoke fire
// blocks — give them hp/speed rows only, or extend their blocks first.
export interface FactionStatMods { hp?: number; damage?: number; reload?: number; speed?: number }
// @lat: [[lat.md/units#Units#Faction asymmetry]]
export const FACTION_MODS: Record<Team, Partial<Record<UnitType, FactionStatMods>>> = {
  // West: high-tech and mobility — precision optics, better drivetrains
  [Team.WEST]: {
    [UnitType.SNIPER]: { reload: 0.88 },
    [UnitType.JEEP]: { speed: 1.08 },
    [UnitType.HELICOPTER]: { damage: 1.08 },
  },
  // East: heavy armor and area saturation — tougher hulls, heavier shells
  [Team.EAST]: {
    [UnitType.TANK]: { hp: 1.15 },
    [UnitType.ARTILLERY]: { damage: 1.1, reload: 1.12 },
    [UnitType.FLAMETHROWER]: { hp: 1.1 },
  },
};
// Exclusives: what only ONE side may field in asymmetric mode. West owns the
// precision orbit/sea strikes; East owns napalm saturation and the tesla.
export const FACTION_EXCLUSIVES: Record<Team, UnitType[]> = {
  [Team.WEST]: [UnitType.SATELLITE, UnitType.CRUISE],
  [Team.EAST]: [UnitType.TESLA, UnitType.AIRSTRIKE],
};
export const factionAllowed = (team: Team, type: UnitType, asym: boolean): boolean => {
  if (!asym) return true;
  const other = team === Team.WEST ? Team.EAST : Team.WEST;
  return !FACTION_EXCLUSIVES[other].includes(type);
};
// Bought with a second click that says where; everything else musters at its edge
export const TARGETED_TYPES = new Set<UnitType>([
  UnitType.AIRBORNE, UnitType.AIRSTRIKE, UnitType.MISSILE_STRIKE, UnitType.MINE_PERSONAL, UnitType.MINE_TANK, UnitType.OBSTACLE,
  UnitType.NUKE, UnitType.BUNKER, UnitType.GUNBOAT, UnitType.GUNSHIP, UnitType.SATELLITE, UnitType.CRUISE, UnitType.SMOKE,
]);
// May `team` buy this, there? The HUD asks so a bad click does nothing; the sim
// asks again because its answer is the one both lockstep peers agree on.
export const canPlace = (team: Team, type: UnitType, pos?: { x: number; y: number }): boolean => {
  if (type === UnitType.NAPALM || type === UnitType.LEVIATHAN || type === UnitType.ZEPPELIN || type === UnitType.MOLE || type === UnitType.WALKER) return false; // the airstrike's canister and the bosses: not for sale
  if (TARGETED_TYPES.has(type) !== !!pos) return false;
  const ownHalf = !pos || (team === Team.WEST ? pos.x <= 400 : pos.x >= 400);
  if (type === UnitType.BUNKER || type === UnitType.OBSTACLE) return ownHalf;
  if (type === UnitType.NUKE) return !ownHalf || pos!.x === 400;
  return true;
};
// West wheeled hulls shrug off this fraction of the hill climb penalty
export const WEST_WHEELED_HILL_RELIEF = 0.5;

// Craters: heavy ordnance gouges the ground. Wheels and tracks wallow across
// a shell hole; infantry treats it as cover (it joins the cover-seek list).
// The field cap evicts the oldest — the WRECK_MAX pattern.
export const CRATER_MAX = 12;
export const CRATER_SLOW = 0.6;

// The Mammoth's launcher. It fires on a clock of its own while the guns go on with what
// is on the ground, two missiles one behind the other: it takes both to bring down a
// helicopter or a plane with a strike, and the plane is gone before the next pair is
// loaded. It neither sees as far as an anti-air gun nor keeps up with one.
// A salvo: `windup` ticks for the rack to come up, then one rocket every `every` ticks.
// Each comes down `wild` px beside the aim at most, and `stray` more for every px of the
// way. `near`: they cannot come down any closer than that. They are slow (a shell does 9 px
// a tick), and one is meant to see them fly.
export const ROCKETS = { salvo: 6, windup: 30, every: 9, near: 120, blast: 36, wild: 8, stray: 0.075, speed: 3.6 };
/** How high one climbs on its way, and how steep the rack has to stand for that */
export const rocketArc = (dist: number) => arcHeight(dist) * 1.2;
export const rocketRise = (dist: number) => Math.atan(Math.PI * rocketArc(dist) / dist);
export const MAMMOTH_POD = { damage: 28, range: 290, pair: 8, every: 135 };

export const UNIT_CONFIG = {
  [UnitType.TANK]: {
    cost: 110,
    health: 240,
    damage: 95,
    speed: 0.62,
    range: 220,
    attackSpeed: 90,
    width: 40,
    height: 25,
    colorWest: '#1d4ed8',
    colorEast: '#b91c1c',
  },
  // Two barrels that take turns, and a launcher on its roof that looks after the sky
  // by itself (MAMMOTH_POD). On the ground it is worth as much as the tanks or the
  // riflemen one gets for the same money, and no more (duel-matrix.cjs); what one pays
  // for is that it comes in one piece and that helicopters keep away from it. Drones do
  // not: they come in numbers, and the launcher has one missile at a time.
  [UnitType.MAMMOTH]: {
    cost: 260,
    health: 540,
    damage: 90,
    speed: 0.4,
    range: 225,
    attackSpeed: 68,
    width: 54,
    height: 36,
    colorWest: '#1d4ed8',
    colorEast: '#b91c1c',
  },
  [UnitType.SOLDIER]: {
    cost: 25,
    health: 20,
    damage: 10,
    bazookaDamage: 25,
    speed: 0.55,
    range: 140,
    attackSpeed: 55,
    width: 16,
    height: 16,
    colorWest: '#3b82f6',
    colorEast: '#ef4444',
  },
  [UnitType.ARTILLERY]: {
    cost: 80,
    health: 45,
    // Trimmed 38 -> 32: now that indirect fire walks its shell onto the densest
    // cluster instead of the nearest man, each shell catches more, and the extra
    // reliable hits pushed artillery well over the efficiency band. Still the
    // long-range siege king — just no longer oppressive.
    damage: 32,
    explosionRadius: 65,
    speed: 0.22,
    deployDistance: 80,
    range: 700,
    attackSpeed: 460,
    width: 35,
    height: 30,
    colorWest: '#1e3a8a',
    colorEast: '#7f1d1d',
  },
  [UnitType.SPECIAL_FORCES]: {
    // Elite shock infantry. At the old 150/80/20 they were badly overpriced —
    // per dollar a plain soldier out-DPS'd and out-HP'd them several times over,
    // and the balance harness had them stuck at ~0.28 kill-value/$ (healthy band
    // 0.5-1.5) across runs. Tougher and harder-hitting now so their $ buys the
    // elite unit it promises, at a slightly lower price.
    cost: 135,
    health: 110,
    damage: 28,
    speed: 0.72,
    range: 180,
    attackSpeed: 20,
    width: 24,
    height: 24,
    colorWest: '#2563eb',
    colorEast: '#dc2626',
  },
  [UnitType.HELICOPTER]: {
    cost: 155,
    health: 100,
    damage: 35,
    speed: 1.6,
    range: 250,
    attackSpeed: 22,
    width: 45,
    height: 20,
    colorWest: '#0e7490', // Cyan-ish
    colorEast: '#be123c', // Rose
    isFlying: true,
  },
  [UnitType.SNIPER]: {
    cost: 90,
    health: 20,
    damage: 95,
    speed: 0.35,
    range: 350,
    attackSpeed: 180,
    width: 16,
    height: 16,
    colorWest: '#15803d', // Green (Camo)
    colorEast: '#991b1b',
  },
  [UnitType.AIRBORNE]: {
    // Paratroopers land alone behind the enemy line and were dying to a man
    // (100% losses, 0.36-0.48 kill-value/$ — the worst in the game). At 28 HP a
    // trooper cost twice a rifleman and was barely tougher than one, so the drop
    // was a way to donate money. Elite now: double a rifleman's HP and damage for
    // roughly double his price, which is what "airborne" is supposed to buy.
    cost: 70,
    health: 40,
    damage: 20,
    speed: 0.6,
    range: 160,
    attackSpeed: 48,
    width: 18,
    height: 18,
    colorWest: '#60a5fa',
    colorEast: '#f87171',
  },
  [UnitType.AIRSTRIKE]: {
    cost: 100,
    health: 40,
    damage: 0,
    speed: 0,
    range: 0,
    attackSpeed: 0,
    width: 0,
    height: 0,
    colorWest: '#f97316',
    colorEast: '#f97316',
  },
  [UnitType.SMOKE]: {
    cost: 70,
    health: 1,
    damage: 0,
    radius: 72,
    speed: 0,
    range: 0,
    attackSpeed: 0,
    width: 0,
    height: 0,
    colorWest: '#9ca3af',
    colorEast: '#9ca3af',
  },
  // The bosses (bosses.ts). Not for sale: the cost is what the computer reckons
  // they are worth on the field.
  [UnitType.LEVIATHAN]: {
    cost: 900,
    health: 3200,
    damage: 110,
    explosionRadius: 55,
    speed: 0.12,
    range: 215,
    attackSpeed: 230,
    width: 74,
    height: 46,
    colorWest: '#1e3a8a',
    colorEast: '#7f1d1d',
  },
  [UnitType.ZEPPELIN]: {
    cost: 900,
    health: 4800,
    damage: 62,
    speed: 0.2,
    range: 150,
    attackSpeed: 44,
    width: 78,
    height: 40,
    colorWest: '#1e3a8a',
    colorEast: '#7f1d1d',
    isFlying: true,
  },
  [UnitType.MOLE]: {
    cost: 700,
    health: 2100,
    damage: 6,
    speed: 0.17,
    range: 130,
    attackSpeed: 12,
    width: 52,
    height: 30,
    colorWest: '#1e3a8a',
    colorEast: '#7f1d1d',
  },
  [UnitType.WALKER]: {
    cost: 900,
    health: 3200,
    damage: 78,
    speed: 0.16,
    range: 185,
    attackSpeed: 570,
    width: 56,
    height: 40,
    colorWest: '#1e3a8a',
    colorEast: '#7f1d1d',
  },
  [UnitType.MISSILE_STRIKE]: {
    cost: 125,
    health: 40,
    damage: 240,
    radius: 65,
    speed: 0,
    range: 0,
    attackSpeed: 0,
    width: 0,
    height: 0,
    colorWest: '#334155',
    colorEast: '#334155',
  },
  [UnitType.NAPALM]: {
    cost: 0,
    health: 300,
    damage: 1.2,
    radius: 100,
    speed: 0,
    range: 0,
    attackSpeed: 0,
    width: 0,
    height: 0,
    colorWest: '#f97316',
    colorEast: '#f97316',
  },
  [UnitType.MINE_PERSONAL]: {
    cost: 20,
    health: 1,
    damage: 70,
    speed: 0,
    triggerRadius: 20,
    explosionRadius: 42,
    width: 10,
    height: 10,
    colorWest: '#1d4ed8',
    colorEast: '#b91c1c',
  },
  [UnitType.MINE_TANK]: {
    cost: 45,
    health: 1,
    speed: 0,
    damage: 180,
    triggerRadius: 25,
    explosionRadius: 55,
    width: 14,
    height: 14,
    colorWest: '#1e3a8a',
    colorEast: '#7f1d1d',
  },
  // A row of three. Everything else about them is in obstacles.ts
  [UnitType.OBSTACLE]: {
    cost: 50,
    health: 120,
    speed: 0,
    damage: 0,
    width: 18,
    height: 18,
    colorWest: '#57534e',
    colorEast: '#a8a29e',
  },
  [UnitType.DRONE]: {
    cost: 45,
    health: 25,
    damage: 35,
    speed: 2.2,
    range: 30,
    attackSpeed: 45,
    width: 16,
    height: 16,
    colorWest: '#6366f1',
    colorEast: '#f43f5e',
    isFlying: true
  },
  [UnitType.ANTI_AIR]: {
    cost: 80,
    health: 55,
    damage: 60,
    speed: 0.58,
    range: 400,
    attackSpeed: 50,
    width: 30,
    height: 20,
    colorWest: '#0f766e',
    colorEast: '#991b1b',
  },
  [UnitType.GUNBOAT]: {
    cost: 145,
    health: 170,
    damage: 30,
    speed: 0, // anchored on water — a river-borne gun platform
    range: 260,
    attackSpeed: 75,
    width: 34,
    height: 16,
    colorWest: '#155e75',
    colorEast: '#7f1d1d',
  },
  // Six rockets, one after the other, over everybody's head (ROCKETS). Deadly for whoever
  // stands still: a firing line, a battery, a bunker, men dug in. Who marches has moved on
  // by the time they come down, and who gets close is under them.
  [UnitType.ROCKET_LAUNCHER]: {
    cost: 130,
    health: 55,
    damage: 30,            // each of the six
    explosionRadius: 60,   // how wide a salvo lies. What one of them does is ROCKETS.blast
    speed: 0.5,
    range: 430,
    attackSpeed: 560,
    width: 38,
    height: 24,
    colorWest: '#1d4ed8',
    colorEast: '#b91c1c',
  },
  [UnitType.TESLA]: {
    cost: 165,
    health: 200,
    damage: 110,     // primary bolt; arc jumps fall off from here (TESLA_CHAIN_FALLOFF)
    speed: 0.44,
    range: 150,
    // One forking chain per shot now, not a 5-round burst — so it recharges a
    // little faster to keep the coil's cadence lively (was 200).
    attackSpeed: 130,
    width: 32,
    height: 24,
    colorWest: '#0ea5e9', // Sky Blue
    colorEast: '#6366f1', // Indigo
  },
  [UnitType.NUKE]: {
    cost: 2500,
    health: 40,
    damage: 1000,
    radius: 3000,
    speed: 0,
    range: 0,
    attackSpeed: 0,
    width: 0,
    height: 0,
    colorWest: '#65a30d',
    colorEast: '#65a30d',
  },
  [UnitType.FLAMETHROWER]: {
    // Short-ranged and fragile, it kept dying on the approach before its (strong,
    // cover-ignoring) flame could do any work. A little tougher so it survives to
    // close the distance — and it now burns garrisons out of buildings, giving it
    // a clear role beside its anti-infantry/anti-cover work.
    cost: 70,
    health: 66,
    damage: 8,
    speed: 0.55,
    range: 100,
    attackSpeed: 10,
    width: 18,
    height: 18,
    colorWest: '#c2410c',
    colorEast: '#991b1b',
  },
  [UnitType.MEDIC]: {
    cost: 45,
    health: 32, // a field medic that folds to a single burst never delivers any
    damage: 0,
    healAmount: 9,
    speed: 0.58,
    range: 90,
    attackSpeed: 42,
    width: 16,
    height: 16,
    colorWest: '#15803d',
    colorEast: '#b91c1c',
  },
  [UnitType.ENGINEER]: {
    cost: 55,
    health: 28,
    damage: 0,
    speed: 0.5,
    range: 80, // mine detection radius
    attackSpeed: 80, // disarm time
    width: 16,
    height: 16,
    colorWest: '#ca8a04',
    colorEast: '#b45309',
  },
  [UnitType.APC]: {
    cost: 95,
    health: 150,
    damage: 24,
    speed: 0.80,
    range: 165,
    attackSpeed: 52,
    width: 44,
    height: 26,
    colorWest: '#1e3a8a',
    colorEast: '#7f1d1d',
  },
  [UnitType.BUNKER]: {
    cost: 155,
    health: 360,
    damage: 28,
    speed: 0,
    range: 260,
    attackSpeed: 36,
    width: 32,
    height: 32,
    colorWest: '#374151',
    colorEast: '#374151',
  },
  [UnitType.GUNSHIP]: {
    cost: 225,
    health: 100,
    damage: 45,
    radius: 75,
    speed: 0,
    range: 0,
    attackSpeed: 0,
    width: 0,
    height: 0,
    colorWest: '#1e293b',
    colorEast: '#1e293b',
  },
  [UnitType.MORTAR]: {
    // The infantry's own indirect fire — deliberately NOT a cut-price artillery.
    // At 75/240/320 it was a strictly-worse ARTILLERY (half the range, a smaller
    // blast, for $5 less) and sat dead last on efficiency (~0.42). Its identity
    // is now cheap + RAPID + mobile: it lobs far more often than a howitzer, a
    // foot team that wades rivers a towed gun can't cross, at the cost of short
    // reach and a small blast. Artillery stays the expensive long-range siege
    // piece; the mortar is forward harassment you can spam.
    // The blast went from 42 to 56 when men began to open out with an enemy near
    // (fieldcraft.ts): a shell caught one man where it used to catch three, and
    // over all duels the mortar fell from -0.44 to -0.62. This puts it back.
    cost: 58,
    health: 28,
    damage: 26,
    explosionRadius: 56,
    speed: 0.34,
    range: 320,
    attackSpeed: 175,
    width: 16,
    height: 16,
    colorWest: '#365314',
    colorEast: '#7f1d1d',
  },
  [UnitType.JEEP]: {
    cost: 60,
    health: 70,
    // The mounted gun did a limp 8/shot, so a jeep zipped to the front and died
    // without threatening anything (~0.44 efficiency, 84% losses). Bumped to 13 so
    // its speed actually buys a fast harasser that chews infantry, not a taxi with
    // a pea-shooter. Still the one-seat taxi that rushes an engineer forward.
    damage: 13,
    speed: 1.15,
    range: 150,
    attackSpeed: 14,
    capacity: 1, // one seat: the fastest way to get an engineer (or any foot unit) forward

    width: 32,
    height: 20,
    colorWest: '#1d4ed8',
    colorEast: '#b91c1c',
  },
  [UnitType.TRANSPORT]: {
    cost: 70,
    health: 160,
    damage: 0,
    speed: 0.90,
    range: 0,
    attackSpeed: 0,
    capacity: 6,
    width: 38,
    height: 24,
    colorWest: '#1e3a8a',
    colorEast: '#7f1d1d',
  },
  [UnitType.SATELLITE]: {
    // Was $350 / radius 48: the priciest non-nuke strike with the SMALLEST
    // footprint (cruise 90, napalm 100), so it killed fewer units than a $100
    // napalm run — measured at 0.39 value-per-dollar against every other
    // strike's 0.75-1.31. Widened the beam (area x2) and cut the price.
    cost: 260,
    health: 0,
    damage: 3.5, // per tick while the beam is active
    radius: 68,
    speed: 0,
    range: 0,
    attackSpeed: 0,
    width: 0,
    height: 0,
    colorWest: '#7dd3fc',
    colorEast: '#7dd3fc',
  },
  [UnitType.CRUISE]: {
    cost: 200,
    health: 0,
    damage: 300,
    radius: 90,
    speed: 0,
    range: 0,
    attackSpeed: 0,
    width: 0,
    height: 0,
    colorWest: '#334155',
    colorEast: '#334155',
  },
  [UnitType.FIGHTER]: {
    cost: 140,
    health: 70,
    damage: 30,
    speed: 2.6,
    range: 200,
    attackSpeed: 30,
    width: 40,
    height: 18,
    colorWest: '#0e7490',
    colorEast: '#be123c',
    isFlying: true,
  },
};

// Rounds used to be stepped by TWO loops in the same tick, so their real speed
// was always double this number. Unifying the loops into one resolver halved
// every time-of-flight, so the base doubles to keep flight times where they were.
export const PROJECTILE_SPEED = 12;
export const MONEY_PER_TICK = 0.15;
// 2000 bought a ~20-unit opening all-in whose winner snowballed the match
export const INITIAL_MONEY = 1200;

export const HILL_RANGE_BONUS = 1.3;
export const HILL_RELOAD_BONUS = 0.8;

// Team commands
export const INCOME_UPGRADE_BASE_COST = 250; // level N costs N * base
export const INCOME_UPGRADE_BONUS = 0.25;    // +25% income per level
export const INCOME_UPGRADE_MAX = 3;
export const RALLY_COST = 150;
export const RALLY_DURATION_MS = 8000;
export const RALLY_COOLDOWN_MS = 50000;      // measured from activation
export const RALLY_RELOAD_MULT = 1.45;       // cooldowns tick 45% faster
export const RALLY_SPEED_MULT = 1.25;

// Match point: a side this close to winning (85 of 100 points, or the foe's
// base down to 15% HP) puts the match on a knife edge. It is announced once per
// side, the march goes to its tension layer, and the side about to lose gets a
// free LAST STAND: the rally surge (same multipliers) for longer, at no cost
// and without touching its rally cooldown. A runaway lead then has to finish
// the job through a counter-punch rather than coast across the line.
export const MATCH_POINT_FRAC = 0.85;
export const LAST_STAND_MS = 12000;

// ── Firing signatures ───────────────────────────────────────────────────────
// What actually leaves the barrel. Every gun used to emit the same orange cone,
// so a tank's main gun read like a rifle. Now the weight of a shot is in the
// muzzle: heavy bores blow smoke, kick dust off the ground and shove the
// camera; automatics spit brass; the sniper barely disturbs the air (a wisp of
// dust is the only tell). Counts are per shot — keep them small, every one of
// these is an instanced particle and fast weapons fire many times a second.
export interface FireFx {
  flash: number;        // muzzle-flash scale
  flashColor?: string;  // default is the hot orange of burning propellant
  smoke: number;        // puffs shoved out of the bore
  dust: number;         // ground kicked up by the muzzle blast
  brass: number;        // ejected casings
  sparks: number;       // burning propellant flecks
  shake: number;        // camera kick
  recoil: number;       // how far the whole weapon rocks back (GameScene)
  out?: number;         // px from the middle of the unit to its muzzle
  alt?: number;         // and how high that is
}

// @lat: [[lat.md/combat#Combat#Firing signatures]]
export const FIRE_FX: Partial<Record<UnitType, FireFx>> = {
  // It lets go of a bomb: no muzzle, no brass
  [UnitType.DRONE]:     { flash: 0, smoke: 0, dust: 0, brass: 0, sparks: 0, shake: 0, recoil: 0, alt: 25 },
  // Heavy bores: the shot is an event
  [UnitType.ARTILLERY]: { flash: 7, smoke: 7, dust: 9, brass: 0, sparks: 5, shake: 3.4, recoil: 5, out: 30, alt: 30 },
  [UnitType.TANK]:      { flash: 4, smoke: 5, dust: 6, brass: 0, sparks: 4, shake: 2.0, recoil: 4, out: 31, alt: 13 },
  [UnitType.ROCKET_LAUNCHER]: { flash: 0, smoke: 0, dust: 0, brass: 0, sparks: 0, shake: 0.8, recoil: 1, out: 12, alt: 24 },
  [UnitType.MAMMOTH]:   { flash: 4.6, smoke: 5, dust: 6, brass: 0, sparks: 4, shake: 2.2, recoil: 4, out: 40, alt: 18 },
  [UnitType.LEVIATHAN]: { flash: 9, smoke: 9, dust: 10, brass: 0, sparks: 6, shake: 4.5, recoil: 5 },
  [UnitType.GUNBOAT]:   { flash: 3.4, smoke: 4, dust: 0, brass: 0, sparks: 3, shake: 1.4, recoil: 3, out: 21, alt: 8 },
  [UnitType.MORTAR]:    { flash: 1.6, smoke: 5, dust: 3, brass: 0, sparks: 2, shake: 0.6, recoil: 2 },
  [UnitType.BUNKER]:    { flash: 2.2, smoke: 2, dust: 1, brass: 2, sparks: 2, shake: 0.7, recoil: 1.5, out: 22, alt: 17 },
  // Automatics: brass, not thunder
  [UnitType.ANTI_AIR]:  { flash: 2.2, flashColor: '#fde68a', smoke: 1, dust: 0, brass: 4, sparks: 3, shake: 0.4, recoil: 1, out: 14, alt: 17 },
  [UnitType.APC]:       { flash: 1.8, smoke: 1, dust: 0, brass: 3, sparks: 2, shake: 0.3, recoil: 1, out: 20, alt: 17 },
  [UnitType.JEEP]:      { flash: 1.3, smoke: 0, dust: 0, brass: 3, sparks: 1, shake: 0.15, recoil: 0.8, out: 11, alt: 15 },
  [UnitType.SPECIAL_FORCES]: { flash: 1.5, smoke: 0, dust: 0, brass: 4, sparks: 2, shake: 0.15, recoil: 0.8 },
  [UnitType.SOLDIER]:   { flash: 1, smoke: 0, dust: 0, brass: 2, sparks: 1, shake: 0, recoil: 0.6 },
  // The sniper's tell is dust lifted off the ground, not a flash
  [UnitType.SNIPER]:    { flash: 1.5, flashColor: '#fff7ed', smoke: 1, dust: 3, brass: 1, sparks: 0, shake: 0.25, recoil: 1.2 },
  // Aircraft: nothing to kick dust off, and rockets leave their own trail
  [UnitType.HELICOPTER]: { flash: 2, smoke: 2, dust: 0, brass: 0, sparks: 2, shake: 0.35, recoil: 1, out: 4, alt: 40 },
  [UnitType.FIGHTER]:   { flash: 1.7, smoke: 0, dust: 0, brass: 0, sparks: 1, shake: 0.3, recoil: 1, out: 10, alt: 44 },
};
export const DEFAULT_FIRE_FX: FireFx = { flash: 1, smoke: 0, dust: 0, brass: 1, sparks: 1, shake: 0, recoil: 0.5 };
export const getFireFx = (t: UnitType): FireFx => FIRE_FX[t] ?? DEFAULT_FIRE_FX;

// How long the muzzle flash stays lit, in ticks — scaled to the weapon's cadence.
// A fixed window (it was 8 ticks for everything) is wrong at both ends: the jeep
// reloads in 14 ticks, so its flash burned for 57% of every cycle and read as a
// constant glow, while artillery's 460-tick cycle reduced its shot to a 1.7%
// blink. Holding the duty cycle at roughly a fifth makes fast weapons strobe and
// heavy ones linger. Recoil rides the same window, so a howitzer heaves where a
// jeep twitches.
export const flashTicks = (t: UnitType): number => {
  const cadence = (UNIT_CONFIG[t] as any)?.attackSpeed ?? 30;
  return Math.max(3, Math.min(14, cadence * 0.22));
};

// How heavy a single shot is, 0 (rifle round) → 1 (tank shell). Derived from the
// unit's own damage so it stays true if the balance numbers move — the whole
// point is that what you see matches what the shot actually does.
export const shotWeight = (t: UnitType): number => {
  const dmg = (UNIT_CONFIG[t] as any)?.damage ?? 10;
  return Math.max(0, Math.min(1, dmg / 70));
};

// ── Rounds in flight ────────────────────────────────────────────────────────
// Every projectile used to be the same 3.4x0.65 streak in one of two colors, so
// a tank shell and a rifle bullet were indistinguishable mid-air. Fat, slow,
// glowing shells now read differently from a supersonic sniper streak.
const ROUND_COLOR: Partial<Record<UnitType, string>> = {
  [UnitType.SNIPER]: '#e0f2fe',     // a pale supersonic streak
  [UnitType.ANTI_AIR]: '#fef08a',   // flak tracer
  [UnitType.ARTILLERY]: '#fb923c',  // a shell you can see coming
  [UnitType.TANK]: '#fdba74',
  [UnitType.MAMMOTH]: '#fdba74',
  [UnitType.MORTAR]: '#fca5a5',
  [UnitType.BUNKER]: '#fdba74',
  [UnitType.GUNBOAT]: '#fdba74',
};
// ── Reach ───────────────────────────────────────────────────────────────────
// Range was the one stat that never showed up in the shot: every round left the
// barrel at the same speed (6) and flew dead flat, so a mortar bomb lobbed 320px
// and a rifle bullet crossing 140px looked identical.
//
// Indirect weapons LOB — the shell climbs and falls, which is the whole reason
// they out-range everything and shoot over cover. Direct-fire guns shoot flat,
// and the longer the reach the faster the round, so a long shot doesn't crawl
// across the field (at a flat speed of 6, a sniper's 350px shot hung in the air
// for a full second).
export const INDIRECT = new Set<UnitType>([UnitType.ARTILLERY, UnitType.MORTAR, UnitType.ROCKET_LAUNCHER]);

export const roundSpeed = (t: UnitType): number => {
  if (t === UnitType.ROCKET_LAUNCHER) return ROCKETS.speed;
  if (INDIRECT.has(t)) return PROJECTILE_SPEED * 0.75;   // a lobbed bomb hangs
  const r = (UNIT_CONFIG[t] as any)?.range ?? 200;
  // Floor at 1.0, never below: reach may only ever make a round FASTER. A floor
  // of 0.9 quietly slowed every short-range weapon in the game (the balance run
  // caught soldiers 1.49 -> 1.25 and jeeps 0.93 -> 0.36 off the back of it),
  // which is a stat nerf nobody asked for.
  return PROJECTILE_SPEED * Math.max(1.0, Math.min(1.9, r / 220));
};

// How high a lobbed round climbs: proportional to how far it has to go, capped
// so it never leaves the readable band above the field.
export const arcHeight = (dist: number): number => Math.min(90, 20 + dist * 0.22);

// ── Suppression ─────────────────────────────────────────────────────────────
// Being shot at cost a soldier nothing but HP: he walked through a machine gun's
// beaten zone at full speed, shooting just as straight, and only the rounds that
// actually connected mattered. Volume of fire now does what volume of fire does —
// it makes men keep their heads down. Rounds landing NEAR a foot soldier (hit or
// near miss) pin him: he moves slower and works his weapon slower until he has
// had a moment without incoming. Vehicles are unmoved by it; so is a bunker.
export const SUPPRESSION_MS = 1100;          // how long a burst keeps him down
export const SUPPRESSION_RADIUS = 42;        // a round landing this close is close enough
export const SUPPRESSION_SPEED_MULT = 0.55;  // he crawls
export const SUPPRESSION_RELOAD_MULT = 1.45; // and is slower to shoot back
export const isSuppressible = (t: UnitType): boolean =>
  MOVE_CLASS[t] === undefined &&              // foot units only
  t !== UnitType.BUNKER && t !== UnitType.GUNBOAT &&
  t !== UnitType.MINE_PERSONAL && t !== UnitType.MINE_TANK && t !== UnitType.NAPALM &&
  !(UNIT_CONFIG[t] as any)?.isFlying;

// ── Armor facing ────────────────────────────────────────────────────────────
// A tank took the same damage in the engine deck as in the glacis, so there was
// no reward for getting behind one — a flanking helicopter or a drone that came
// in from the rear may as well have driven up the front. Armor is thick where it
// faces the enemy: hits from the flank and (especially) the rear bite harder.
// Infantry are unaffected — a rifleman has no armor to angle.
export const ARMOR_REAR_MULT = 1.6;
export const ARMOR_FLANK_MULT = 1.25;

/** Damage multiplier for a round arriving on `roundDir` at a target facing `facing` (radians). */
export const armorFacingMult = (roundDir: number, facing: number): number => {
  // A round that travels in the same direction the target faces came from BEHIND it.
  let d = Math.abs(roundDir - facing) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  if (d < Math.PI / 3) return ARMOR_REAR_MULT;        // within 60° of "up its back"
  if (d < (2 * Math.PI) / 3) return ARMOR_FLANK_MULT; // broadside
  return 1;                                          // it is looking right at you
};

/**
 * The way a ground unit faces (radians on the map): along its travel, or toward
 * the enemy while it stands. The armor rule and the picture both ask this one, so
 * the flank you see is the flank you hit. Standing includes the slow drift every
 * unit has: a tank told to hold used to count as facing whichever way it swayed.
 */
export const facingOf = (u: { team: Team; type: UnitType; vel?: { x: number; y: number }; byHand?: boolean; aim?: number }): number => {
  if (!u.vel || Math.hypot(u.vel.x, u.vel.y) <= Math.max(0.2, ((UNIT_CONFIG[u.type] as any).speed || 0) * 0.3)) {
    return u.byHand && u.aim !== undefined ? u.aim : u.team === Team.WEST ? 0 : Math.PI;
  }
  const course = Math.atan2(u.vel.y, u.vel.x);
  // A driver who backs away from what he aims at keeps his front plate to it
  return u.byHand && u.aim !== undefined && Math.cos(course - u.aim) < -0.4 ? Math.atan2(-u.vel.y, -u.vel.x) : course;
};

// ── The fallen ──────────────────────────────────────────────────────────────
/** How long a boat takes to go under */
export const SINK_TICKS = 420;
export const FALLEN_LIFE = 330;  // ticks a fallen soldier lies there, sinking away over the last ones
export const FALLEN_MAX = 20;    // each is a whole animated model

// ── Accuracy ────────────────────────────────────────────────────────────────
// A shot at the very edge of a weapon's envelope used to be exactly as deadly as
// a point-blank one, so there was never a reason to close the distance — you
// simply parked at max range and won. Rounds now wander with distance: the
// angular error grows with how deep into its own envelope the shot is. Aimed
// weapons hold a tight group; a jeep's machine gun sprays.
// (Radians of half-spread at MAX range. At 200px, 0.12 rad ~ 24px of lateral
// error, which is a clean miss on an infantryman.)
const SPREAD_AT_MAX: Partial<Record<UnitType, number>> = {
  [UnitType.SNIPER]: 0.02,          // he has a 30% flat miss already; the rifle itself is exact
  [UnitType.TANK]: 0.05,
  [UnitType.MAMMOTH]: 0.05,
  [UnitType.LEVIATHAN]: 0.05,
  [UnitType.BUNKER]: 0.05,          // braced, on a mount
  [UnitType.GUNBOAT]: 0.06,
  [UnitType.ANTI_AIR]: 0.06,
  [UnitType.SPECIAL_FORCES]: 0.07,  // elite marksmanship
  [UnitType.HELICOPTER]: 0.10,
  [UnitType.FIGHTER]: 0.10,
  [UnitType.SOLDIER]: 0.12,
  [UnitType.APC]: 0.13,
  [UnitType.JEEP]: 0.16,            // firing on the move, off a bouncing mount
};
// Artillery and mortar already carry their own scatter, and Tesla/flamethrower
// do not fire a round at all.
// `rnd` is a uniform [0,1) sample the CALLER draws from the seeded sim stream —
// this function affects hit resolution, so a hidden Math.random here would be
// an invisible lockstep desync. No default on purpose.
export const spreadAtRange = (t: UnitType, dist: number, range: number, rnd: number): number => {
  const s = SPREAD_AT_MAX[t];
  if (!s || range <= 0) return 0;
  const reach = Math.max(0, Math.min(1, dist / range));
  return (rnd - 0.5) * 2 * s * reach;
};

/** `trail`: it draws a line behind it, this many pixels long, and the eye can follow it back to the muzzle */
export interface RoundFx { len: number; girth: number; color: string; trail?: number; burst?: number } // `burst`: so many of them in a row, for one that is counted
export const DEFAULT_ROUND_FX: RoundFx = { len: 3.4, girth: 0.65, color: '#fbbf24' };
// A hand grenade: a pale dot with its fuse lit, as long as it is thick
export const GRENADE_FX: RoundFx = { len: 0.95, girth: 0.8, color: '#fef3c7' };
const SNIPER_FX: RoundFx = { len: 4, girth: 0.34, color: ROUND_COLOR[UnitType.SNIPER]!, trail: 130 };
const BOMB_FX: RoundFx = { len: 1.25, girth: 0.6, color: '#ffc58a' }; // it goes up and comes down where one can look at it
const MG_FX: RoundFx = { len: 2.6, girth: 0.34, color: '#ffd98a', burst: 2 };
const AUTOCANNON_FX: RoundFx = { len: 3.4, girth: 0.52, color: '#ffc878', burst: 3 };
const MINIGUN_FX: RoundFx = { len: 2.4, girth: 0.3, color: '#ffcf70', burst: 3 };
export const getRoundFx = (t: UnitType): RoundFx => {
  if (t === UnitType.SPECIAL_FORCES) return MINIGUN_FX;
  if (t === UnitType.JEEP) return MG_FX;
  if (t === UnitType.APC || t === UnitType.FIGHTER) return AUTOCANNON_FX;
  if (t === UnitType.SNIPER) return SNIPER_FX;
  if (t === UnitType.MORTAR) return BOMB_FX;
  const w = shotWeight(t);
  return {
    // A rifle's is a thread of light, a shell's a slug: at half a man's girth the
    // small ones hid whoever fired them
    len: 3 + w * 2.8,
    girth: 0.26 + w * 1.64,
    color: ROUND_COLOR[t] ?? (w > 0.5 ? '#fdba74' : '#fde68a'),
  };
};

// ── Impacts ─────────────────────────────────────────────────────────────────
// A direct hit used to spawn nothing at all — 240 damage and 6 damage landed
// identically, with only a sound and the red flash to tell you. The impact is
// now scaled by the damage actually dealt (after cover/entrenchment), and
// flavored by what it lands on: steel throws bright sparks and shards, troops
// kick up dust. Counts stay small — every one is an instanced particle.
export const IMPACT_SHAKE_MIN_DAMAGE = 40;   // below this a hit does not move the camera

// One $70 paradrop puts a stick of this many troopers on the ground. Keep it in
// step with the harness cost table (scripts/balance-harness.cjs divides the buy
// price by the stick size) or paratrooper efficiency reads wrong.
export const AIRBORNE_STICK = 4;
/** How high a unit that flies is drawn. The airship is ZEPPELIN_ALT in bosses.ts */
export const ALTITUDE: Partial<Record<UnitType, number>> = { [UnitType.DRONE]: 30, [UnitType.HELICOPTER]: 36, [UnitType.FIGHTER]: 44 };
/** To and from the sky: how far above the usual 15 a round is by now */
export const climbOf = (p: Projectile) => p.flightDist && (p.altFrom || p.altTo) ? (p.altFrom ?? 15) - 15 + ((p.altTo ?? 15) - (p.altFrom ?? 15)) * Math.min(1, p.distanceTraveled / p.flightDist) : 0;
/** and how far above that line a lobbed one is */
export const lobOf = (p: Projectile) => p.arcH && p.flightDist ? Math.sin(Math.PI * Math.min(1, p.distanceTraveled / p.flightDist)) * p.arcH : 0;
/** How high a plane that carries out a strike is drawn. Paratroopers leave from there */
export const flyAltitude = (t: UnitType) => t === UnitType.AIRBORNE ? 150 : 120;

// Field repairs: units near their own edge patch up slowly when not under fire
export const OWN_EDGE_MARGIN = 12;           // a unit never leaves the field on its own side
export const REPAIR_ZONE = 90;               // distance from own edge
export const REPAIR_PER_TICK = 0.06;         // ~3.6 HP/s
export const REPAIR_COMBAT_LOCKOUT_MS = 2500;

// Engineer field repairs: he is the only way to put HP back into armor out in
// the field (the edge-zone trickle above means dragging a hurt tank all the way
// home). Works under fire and anywhere on the map — that is what you pay for.
export const ENGINEER_REPAIR = 12;           // HP per repair action (~9 HP/s at his 80-tick cadence)
export const ENGINEER_REPAIR_RANGE = 70;     // must be alongside the machine
// A machine is anything with an engine or poured out of concrete: every vehicle,
// plus the two emplacements. Aircraft are excluded — he cannot reach them.
/** The rank a unit's kills have earned it: 0 to 3 stars */
export const VET_KILLS = [3, 7, 12];
export const vetOf = (kills: number) => VET_KILLS.filter(k => kills >= k).length;

export const isMechanical = (t: UnitType): boolean =>
  MOVE_CLASS[t] !== undefined || t === UnitType.BUNKER || t === UnitType.GUNBOAT;

// ── Locomotion ───────────────────────────────────────────────────────────────
// Every ground unit belongs to a movement class. The class decides how it takes
// terrain (hills, water) and how it handles: tracks turn slowly but shrug off
// slopes, wheels are quick on the flat and bog down on a hill, boots go
// anywhere. Speeds in UNIT_CONFIG are tuned within the class, not against it.
export type MoveClass = 'foot' | 'wheeled' | 'tracked';

// @lat: [[lat.md/movement#Movement model#Locomotion classes]]
export const MOVE_CLASS: Partial<Record<UnitType, MoveClass>> = {
  [UnitType.TANK]: 'tracked',
  [UnitType.MAMMOTH]: 'tracked',
  [UnitType.ROCKET_LAUNCHER]: 'wheeled',
  [UnitType.APC]: 'tracked',
  [UnitType.ARTILLERY]: 'tracked',
  [UnitType.TESLA]: 'tracked',
  [UnitType.LEVIATHAN]: 'tracked',
  [UnitType.MOLE]: 'tracked',
  [UnitType.WALKER]: 'tracked',
  [UnitType.JEEP]: 'wheeled',
  [UnitType.TRANSPORT]: 'wheeled',
  [UnitType.ANTI_AIR]: 'wheeled',
};
// Everything else on the ground walks.
export const getMoveClass = (t: UnitType): MoveClass => MOVE_CLASS[t] ?? 'foot';

// Fog-of-war vision radius (px). Defaults by locomotion class; the scouts,
// optics and anchored watchposts see further.
const VISION_OVERRIDES: Partial<Record<UnitType, number>> = {
  [UnitType.JEEP]: 200,
  [UnitType.DRONE]: 240,
  [UnitType.FIGHTER]: 200,
  [UnitType.HELICOPTER]: 190,
  [UnitType.SNIPER]: 180,
  [UnitType.SPECIAL_FORCES]: 150,
  [UnitType.BUNKER]: 170,
  [UnitType.GUNBOAT]: 170,
  [UnitType.LEVIATHAN]: 240,
  [UnitType.ZEPPELIN]: 260,
  [UnitType.MOLE]: 170,
  [UnitType.WALKER]: 240,
};
export const getVision = (t: UnitType): number =>
  VISION_OVERRIDES[t] ?? (getMoveClass(t) === 'foot' ? 110 : 140);

export const CLASS_PROFILE: Record<MoveClass, {
  hill: number;     // speed multiplier while climbing a hill
  wade: number;     // speed multiplier fording an unbridged river (0 = can't)
  steer: number;    // heading lerp per tick — low = heavy, wide turns
  radius: number;   // body radius used for obstacle clearance
  sepRadius: number;
  sepStr: number;
}> = {
  foot:    { hill: 0.85, wade: 0.45, steer: 0.55, radius: 9,  sepRadius: 32, sepStr: 0.09 },
  wheeled: { hill: 0.55, wade: 0,    steer: 0.30, radius: 17, sepRadius: 56, sepStr: 0.065 },
  tracked: { hill: 0.75, wade: 0,    steer: 0.20, radius: 21, sepRadius: 60, sepStr: 0.07 },
};

// Winter map: the river is frozen — foot units walk straight across the ice
// (no bridge detour) at this speed multiplier. Quicker than fording open water,
// slower than a road march; the crossing is where infantry is caught in the open.
export const ICE_CROSS_MULT = 0.8;
// Lava (Volcano): what a tick in it costs, as a share of full health (a second
// or so to live), and how slowly anybody wades out of it
export const LAVA_BURN = 0.012;
export const LAVA_DRAG = 0.15;

// @lat: [[lat.md/game-loop#Game loop#The tick loop]]
// ── Game tempo ───────────────────────────────────────────────────────────────
// Uniform sim-rate multiplier: the loop runs this many ticks per rAF frame
// (fractional ticks carry over between frames). Everything — movement, reload,
// projectiles, income — speeds up TOGETHER, so relative balance is untouched;
// the game simply plays out ~25% faster. Distinct from the 2x speed toggle,
// which multiplies on top. Tune HERE for pacing, never via UNIT_CONFIG speeds
// (those are tuned relative to each other within move classes).
export const GAME_TEMPO = 1.25;
// Frames closer together than this come from a screen faster than 60 Hz, and carry
// their share of the ticks instead of a full helping (runFrame in GameCanvas.tsx)
export const FAST_FRAME_MS = 14.5;
// Online both machines count frames too, and the slower one sets the pace for both. But never
// below this share of it, or one old laptop would bring the other player's battle to a crawl
export const ONLINE_MIN_PACE = 0.5;

// Sim-clock resolution: how many milliseconds of SIMULATION time one tick
// represents. Chosen so sim-time tracks the wall clock at 1× speed (60 fps ×
// GAME_TEMPO ticks/frame) — every *_MS constant keeps the meaning it was tuned
// with, but timers now freeze under pause, double under 2×, and are identical
// on every lockstep client. Gameplay code reads simNow(), never Date.now().
export const SIM_MS_PER_TICK = 1000 / (60 * GAME_TEMPO);

// ── Air Command ──────────────────────────────────────────────────────────────
// All air-delivered ordnance shares ONE readiness clock per team: after any
// strike the squadron rearms before the next can launch. This paces the game's
// most disruptive purchases — no back-to-back strike chains deleting an army —
// without touching their damage. Tick-based so pause/speed behave.
export const AIR_OPS_COOLDOWN_TICKS = 1350; // ~22s between air operations
export const AIR_OPS_NUKE_TICKS = 3600;     // ~60s of silence after a nuke

// ── Wrecks ───────────────────────────────────────────────────────────────────
// A destroyed ground vehicle stays on the field as a burning hulk: infantry
// take cover behind it like a rock, vehicles steer around it. It burns hard,
// then smolders, then sinks away. Life is in ticks (60/s at 1x speed).
export const WRECK_LIFE_TICKS = 3000;    // ~50s on the field
// One-shot blast lifetime in ticks. Shared by the engine (spawns with this life)
// and FireFx.tsx (derives the burn progress from it) — they must agree.
export const FIREBALL_LIFE = 40;

// Kill streaks: this many kills by one side inside the window earn a callout.
// A squad is three men, so anything under five would fire on every firefight.
export const STREAK_WINDOW_TICKS = 240; // 4s
export const STREAK_TIERS = [
  { kills: 5, title: 'Onslaught' },
  { kills: 9, title: 'Massacre' },
  { kills: 14, title: 'Annihilation' },
] as const;
export const WRECK_SMOLDER_TICKS = 2300; // below this remaining life the fire dies down
export const WRECK_MAX = 10;             // field cap — the oldest hulk is cleared first

// Obstacle avoidance: units look ahead along their heading, and when something
// blocks the path they commit to rounding it on one side for a while (flip-
// flopping between sides every tick is what pinned tanks against buildings).
export const AVOID_LOOKAHEAD = 74;      // px scanned ahead of a vehicle
export const AVOID_COMMIT_MS = 1100;    // how long a chosen side sticks
export const STUCK_SAMPLE_TICKS = 24;   // progress is sampled this often
export const STUCK_MIN_PROGRESS = 3;    // px of travel expected per sample
export const STUCK_ESCALATE = 2;        // stalled samples before flipping side

// ── Bunkers ──────────────────────────────────────────────────────────────────
// A bunker isn't dropped ready-made: it goes up over a few seconds, and while
// the concrete is curing it can't shoot and isn't at full strength. Place it
// behind the line, or lose it.
export const BUNKER_BUILD_MS = 9000;
export const BUNKER_BUILD_START_HP = 0.35;  // fraction of max HP at the moment it's placed

// Infantry can man it. Each soldier inside adds firepower, but only up to a
// point — the firing slits run out.
export const BUNKER_GARRISON_MAX = 4;
export const BUNKER_GARRISON_DAMAGE = 0.25;  // +25% damage per soldier inside
export const BUNKER_GARRISON_RELOAD = 0.07;  // and 7% faster reload each
export const BUNKER_GARRISON_RANGE = 30;     // how close a soldier must be to climb in
export const BUNKER_CALL_RANGE = 150;        // infantry told to hold within this walk over and man it

// APC: an assault carrier, not a coffin. It puts its squad on the ground the
// moment it makes contact rather than hauling them to their death.
export const APC_SQUAD = 3;
export const APC_DEPLOY_RANGE = 240;    // enemy within this → drop the ramp
export const APC_DEPLOY_HP = 0.55;      // or when it's taken a beating

// Tesla coil — its bolt forks. A single shot now arcs from the primary target
// through a knot of nearby troops, each jump weaker than the last, so one coil
// clears a squad instead of dumping its whole charge into a lone rifleman (the
// old 5-shot burst overkilled a 20-HP man five times over and did nothing to
// the mob beside him). Infantry-only, as before.
// A fighter's rounds against other aircraft. Without it three fighters lost to
// three helicopters every time (scripts/duel-matrix.cjs), the one fight they exist for.
export const FIGHTER_VS_AIR = 2.5;
export const HELI_VS_FIGHTER = 0.5; // a door gun does not keep up with a jet
export const TESLA_CHAIN_MAX = 6;        // primary target + up to 3 arc jumps
export const TESLA_CHAIN_FALLOFF = 0.65;  // each jump lands 60% of the previous hit
export const TESLA_CHAIN_RADIUS = 68;    // an arc reaches the next man within this

// Occupiable buildings: contested strongpoints riflemen can garrison. The house
// soaks fire for the men inside, so it carries a lot of HP — several tank shells'
// worth — and only occupied houses can be destroyed (an empty one is permanent
// cover). Capacity and HP both scale with the footprint.
export const OCCUPIABLE_PER_MAP = 4;         // strongpoints seeded into each map's contested band
export const BUILDING_HP_PER_SIZE = 26;      // structural HP ≈ size × this (size ~20–42 → ~520–1100 HP)
export const BUILDING_ENTRY_RANGE = 34;      // a rifleman this close to a free/friendly house files inside
export const BUILDING_FIRE_RANGE = 175;      // the garrison shoots out to here
export const BUILDING_FIRE_COOLDOWN = 30;    // ticks between defensive volleys (~0.5s)
export const BUILDING_MAX_GUNS = 6;          // windows that can fire at once — volley size cap
export const BUILDING_GARRISON_DAMAGE = 11;  // damage per firing window (rifle-grade)
export const BUILDING_COLLAPSE_SURVIVE = 0.3; // fraction of the garrison that scrambles clear when it falls
export const BUILDING_NAPALM_BURN = 2.8;     // structural HP an airstrike's fire eats per tick (×300-tick burn ≈ levels a house)
// Capacity tiers by footprint size — a small house shelters a squad, a large one a platoon.
export const buildingCapacity = (size: number): number =>
  Math.max(5, Math.min(30, Math.round((size - 12) * 1.05)));
