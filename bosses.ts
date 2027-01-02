// @lat: [[lat.md/battle-systems#Battle systems#The bosses]]
import { Team, UnitType, type Vector2D } from './types';

// The bosses: a land battleship, an airship, a drilling machine and a walker that
// throws lightning. Nobody can buy one. They come with a mission (operations.ts),
// an endless wave, out of the war cards or from a test.
//
// Rules only, pure data in, data out: which guns still work, how fast it goes,
// where it steers, how it dies. The engine (driveBoss, and driveMole and
// driveWalker for the two that have a rhythm of their own) moves it,
// fires for it and keeps what is dying in `throesRef`. Bosses have their own
// branch in the unit loop because next to nothing of what a unit does applies to
// them: they do not steer round things, take cover, queue at bridges or heed a
// train. What they meet, they drive over.

export type BossType = UnitType.LEVIATHAN | UnitType.ZEPPELIN | UnitType.MOLE | UnitType.WALKER;
export const BOSS_TYPES: BossType[] = [UnitType.LEVIATHAN, UnitType.ZEPPELIN, UnitType.MOLE, UnitType.WALKER];
export const isBoss = (t: UnitType): t is BossType => (BOSS_TYPES as UnitType[]).includes(t);

export interface BossFacts {
  name: string;
  coming: string;                     // said when it arrives: what it is and what hurts it
  points: number;                     // breaking through
  bounty: number;                     // bringing it down, dollars
  /** What its army reads when it drops into stage 1 and stage 2 */
  stages: [string, string];
  pace: [number, number, number];     // speed by stage
  blast: { damage: number; radius: number }; // when it finally goes up, to everybody near
}
export const BOSSES: Record<BossType, BossFacts> = {
  [UnitType.LEVIATHAN]: {
    name: 'Leviathan', coming: 'a land battleship: hold a line of tanks against it', points: 25, bounty: 400,
    stages: ['half its guns are silent', 'guns dead, engines at full ahead'],
    pace: [1, 1, 1.7], blast: { damage: 170, radius: 105 },
  },
  [UnitType.ZEPPELIN]: {
    name: 'Zeppelin', coming: 'anti-air, fighters and helicopters bring it down', points: 15, bounty: 400,
    stages: ['one gunner out, leaking gas', 'it burns: get out from under it'],
    pace: [1, 1, 1.25], blast: { damage: 140, radius: 92 },
  },
  [UnitType.MOLE]: {
    name: 'Iron Mole', coming: 'it comes up under a crowd: spread out, leave the ring, hit it while it is up', points: 15, bounty: 350,
    stages: ['nobody left inside to climb out', 'its drill is broken: it stays up'],
    pace: [1, 1, 1], blast: { damage: 120, radius: 78 },
  },
  [UnitType.WALKER]: {
    name: 'Storm Walker', coming: 'its lightning jumps from man to man: spread out, bring tanks, strike while the coil is dark', points: 20, bounty: 400,
    stages: ['one coil gone: it charges slowly', 'it leaks lightning at its own feet'],
    pace: [1, 1, 0.7], blast: { damage: 150, radius: 95 },
  },
};

/** 0 in good order, 1 below two thirds, 2 below one third of its health */
export const bossStage = (health: number, max: number): 0 | 1 | 2 => health > max * 2 / 3 ? 0 : health > max / 3 ? 1 : 2;

export interface Gun { every: number; range: number; damage: number; at: 'foot' | 'ground' | 'air' | 'any'; spread: number; as: UnitType; from: number }
/** The guns beside the main one, by stage. `as`: whose round it looks like. `from`: how high it leaves. */
export const gunsOf = (t: BossType, stage: 0 | 1 | 2): Gun[] => {
  const mg: Gun = { every: 12, range: 130, damage: 5, at: 'ground', spread: 0.14, as: UnitType.JEEP, from: 24 };
  if (t === UnitType.WALKER) return []; // it has its coil
  if (t === UnitType.MOLE) return stage === 0 ? [{ ...mg, damage: 6 }, { ...mg, every: 13, damage: 6 }] : [{ ...mg, damage: 6 }];
  if (t === UnitType.LEVIATHAN) {
    const flak: Gun = { every: 40, range: 235, damage: 34, at: 'air', spread: 0.05, as: UnitType.ANTI_AIR, from: 40 };
    return stage === 0 ? [mg, { ...mg, every: 13 }, flak] : stage === 1 ? [{ ...mg, every: 14 }, flak] : [];
  }
  const gunner: Gun = { every: 15, range: 150, damage: 6, at: 'any', spread: 0.12, as: UnitType.JEEP, from: ZEPPELIN_ALT - 14 };
  return stage === 0 ? [gunner, gunner] : stage === 1 ? [gunner] : [];
};

export const MAIN_GUN_TIRED = 1.5;    // reload of the Leviathan's big turret once it is in stage 2
export const LEVIATHAN_CRUSH = 34;    // what lies this near its middle is under it
export const CRUSH_FOOT = 6;          // health a tick
export const CRUSH_MACHINE = 2.6;
/** Its plates: thick in front, thin behind, where the engines are */
export const LEVIATHAN_ARMOR = { front: 0.8, flank: 1.3, rear: 2.2 };
/** The Mole's: the drill in front stops nearly anything, and behind it is a thin tube */
export const MOLE_ARMOR = { front: 0.6, flank: 1.3, rear: 1.7 };
/** What a direct hit is worth. `facingMult` is what armorFacingMult says about an ordinary vehicle, `dark` whether the Walker's coil is out */
export const plateMult = (t: UnitType, facingMult: number, dark = false): number => {
  if (t === UnitType.WALKER) return dark ? WALKER.bare : WALKER.shield;
  if (t !== UnitType.LEVIATHAN && t !== UnitType.MOLE) return facingMult;
  const a = t === UnitType.MOLE ? MOLE_ARMOR : LEVIATHAN_ARMOR;
  return facingMult <= 1 ? a.front : facingMult < 1.5 ? a.flank : a.rear;
};

export const ZEPPELIN_ALT = 78;
export const BOMB = { every: 44, reach: 40, damage: 62, radius: 40, fall: 36 };
export const ZEPPELIN_LINGER = 0.4;   // it takes its time over a target
export const ZEPPELIN_BURN = 1.1;     // health a tick once it is on fire

/**
 * Where the airship steers, as a sideways speed: over the thickest of what is
 * ahead of it. `marks` are the enemy's ground units.
 */
export function zeppelinDrift(x: number, y: number, dir: number, marks: Vector2D[], speed: number): number {
  let best = 0, to = y;
  for (const m of marks) {
    const ahead = (m.x - x) * dir;
    if (ahead < -20 || ahead > 260) continue;
    let n = 0;
    for (const o of marks) if (Math.abs(o.x - m.x) < 50 && Math.abs(o.y - m.y) < 40) n++;
    const worth = n / (1 + ahead / 130);
    if (worth > best) { best = worth; to = m.y; }
  }
  return Math.max(-speed, Math.min(speed, (to - y) * 0.03));
}

/** A boss that is done for: the battleship blows up piece by piece, the airship comes down */
export interface Throes { id: string; type: BossType; team: Team; x: number; y: number; vx: number; vy: number; rot: number; at: number }
export const THROES_TICKS = 150;
export const THROES_POP = 14;         // a smaller explosion this often until then

/** What a side pays with a card gets a smaller one than a mission sends */
export const CARD_ZEPPELIN_HP = 0.5;
export const CARD_BOSS_HP = 0.5;

// ── The Iron Mole ───────────────────────────────────────────────────────────
// Up, where it can be hit; down, where nothing reaches it; then a ring on the
// ground, and out it comes. The ring does not move once it is there.
export const MOLE = {
  up: 640,             // ticks it fights on the surface, 8.5 s
  dive: 80,            // going down, guns silent
  warn: 115,           // the ring, 1.5 s
  dash: 4.4,           // times its pace, underground
  most: 640,           // longer than this it does not hold its breath
  reach: 320,          // how far ahead it hears a crowd
  ring: 48, foot: 75, hull: 80, house: 260,
  crew: 3,             // riflemen who climb out with it
  shore: 135,          // the ground near the far edge is concrete: it walks the rest
  half: 24,            // what stands this near its middle is under it
};
export interface Dig { phase: 'up' | 'dive' | 'under' | 'warn'; until: number; x: number; y: number; hp: number }
/** Nothing reaches it, and nobody sees more than the mound */
export const buried = (u: { dig?: Dig }): boolean => u.dig?.phase === 'under' || u.dig?.phase === 'warn';
/** Where it wants to come up: under the thickest crowd ahead of it, else a stretch further on */
export function moleMark(x: number, y: number, dir: number, marks: Vector2D[]): Vector2D {
  let best = 0, at: Vector2D = { x: x + dir * 170, y };
  for (const m of marks) {
    const ahead = (m.x - x) * dir;
    if (ahead < -60 || ahead > MOLE.reach) continue;
    let n = 0;
    for (const o of marks) if (Math.hypot(o.x - m.x, o.y - m.y) < MOLE.ring) n++;
    const worth = n / (1 + Math.max(0, ahead) / 500);
    if (worth > best) { best = worth; at = { x: m.x, y: m.y }; }
  }
  return at;
}

// ── The Storm Walker ────────────────────────────────────────────────────────
// Its coil charges, holds, and goes off at the first who comes near enough; the
// bolt jumps from one to the next, further in rain and in water (wildfire.ts).
// Then it is dark for a while, stands still, and takes three times as much from a gun. A shell from above does not care.
export const WALKER = {
  charge: 300, dark: 270,
  reach: 185, hops: 7, jump: 60, damage: 78, fade: 0.86, hull: 1.1, house: 130,
  tired: 1.6,          // times the charge, with one coil gone
  shield: 0.45, bare: 1.5,
  step: 44, stamp: 13, weight: 28, // a foot comes down this often, on whoever is that near, that hard
  leak: { every: 55, r: 48, damage: 15 },
  kindle: 0.35,        // how likely a tree beside somebody it struck takes fire
};
export interface Coil { phase: 'charge' | 'full' | 'dark'; until: number }
