// @lat: [[lat.md/combat#Combat#Whom a gun picks]]
// @lat: [[lat.md/combat#Combat#Grenades and thrown tracks]]
import { Unit, UnitType } from './types';
import { isBoss } from './bosses';
import { isMechanical, MOVE_CLASS, UNIT_CONFIG } from './constants';

// Whom a gun picks, pure data-in/data-out. Every weapon that chooses for itself
// asks here, so both sides fight by the same rule. They did not for a long time:
// the list of enemies in reach runs from west to east and everybody took the
// first one on it, which for the West was the man in front and for the East the
// one furthest back.

// A purchase can be several men (a squad is three, a paradrop four)
const MEN: Partial<Record<UnitType, number>> = { [UnitType.SOLDIER]: 3, [UnitType.AIRBORNE]: 4 };
const worth = (t: UnitType): number => (UNIT_CONFIG[t].cost || 0) / (MEN[t] ?? 1);

// What one shot has to destroy, in dollars, to count as a perfect one: a tank
// shell into a tank, a rifle round into a marksman
const GOOD_SHOT = 45;
const FOR_WORTH = 0.5;    // a perfect shot is worth half the gun's reach in distance
const FOR_REVENGE = 0.15; // whoever hit me last
const FOR_FLAG = 0.45;    // whoever is running off with a flag (ctf.ts)

/**
 * How much a gun wants this one, lower is better. The nearest enemy is the
 * danger, so distance is what counts most; a shot that is wasted on him (a tank
 * shell on one rifleman) loses against a better one a little further off, such as
 * the one that finishes a wounded tank.
 */
export const appeal = (gun: Unit, foe: Unit, dist: number, range: number): number => {
  const damage = (UNIT_CONFIG[gun.type] as { damage: number }).damage || 0;
  const kill = Math.min(1, damage / Math.max(1, foe.health)) * worth(foe.type);
  return dist / range
    - FOR_WORTH * Math.min(1, kill / GOOD_SHOT)
    - (foe.banner ? FOR_FLAG : 0)
    - (gun.lastAttackerId === foe.id ? FOR_REVENGE : 0);
};

/** The one of `list` with the lowest score, among those `score` gives a number; the first of equals. */
export const choose = (list: Unit[], score: (u: Unit) => number | null): Unit | null => {
  let pick: Unit | null = null, low = Infinity;
  for (const u of list) {
    const s = score(u);
    if (s !== null && s < low) { low = s; pick = u; }
  }
  return pick;
};

// ── Hand grenades ───────────────────────────────────────────────────────────
// A rifle does four damage to a man behind a rock, so two squads in cover used
// to shoot at each other until somebody bought a tank. Now whoever gets close
// enough digs the others out himself. Distances in px, times in ticks.
export const GRENADE = {
  reach: 85, short: 26,    // not further than he can throw, not at his own feet
  blast: 28, damage: 26,   // a rifleman has 20 health; it falls off toward the edge
  bunker: 2.5, house: 60,  // through the slit, and what a held house loses to one
  every: 700, windup: 30,  // nine seconds between two, and the rifle hangs meanwhile
  speed: 2.4, arc: 26,     // slow enough to see it coming
};
export const THROWERS = new Set<UnitType>([UnitType.SOLDIER, UnitType.SPECIAL_FORCES, UnitType.AIRBORNE]);
/**
 * Whom a grenade is for: men a rifle does little to (dug in, in cover, in a
 * bunker), or three and more standing together. `foes` are the ones on foot and
 * the bunkers in reach. Null is no reason to throw one.
 */
export const grenadeFor = (man: Unit, foes: Unit[], reach: number): Unit | null => choose(foes, o => {
  const d = gap(man, o);
  if (d > reach || d < GRENADE.short) return null;
  const dug = o.isInCover || o.isEntrenched || o.type === UnitType.BUNKER;
  const together = foes.filter(f => gap(f, o) < GRENADE.blast * 0.8).length;
  return dug || together >= 3 ? d / reach - together - (dug ? 1 : 0) : null;
});

// ── Thrown tracks ───────────────────────────────────────────────────────────
// A heavy hit in the flank or the back can cost a vehicle a track or an axle: it
// stands where it is, its gun still works, and the crew needs a while. Which
// makes the side of a tank worth driving round for, and a lone tank a bad idea.
export const LAME = {
  bite: 45,        // damage that has to land: a tank shell, a sniper's round, a rocket
  chance: 0.4,
  ms: 5000,        // until the crew has it going again, or an engineer gets there
  mended: 8000,    // and so long nothing happens to it after that
};
/** Can this hit take the wheels from under it? `facing` is what armorFacingMult said: above 1 is flank or rear. */
export const canLame = (u: Unit, damage: number, facing: number, now: number): boolean =>
  isMechanical(u.type) && MOVE_CLASS[u.type] !== undefined && !isBoss(u.type) && facing > 1 &&
  damage >= LAME.bite && u.health > 0 && now >= (u.lamedUntil ?? -Infinity) + LAME.mended;

// ── Charge! ─────────────────────────────────────────────────────────────────
// The one order a player can give men who are pinned behind their rocks: up and
// at them. Nothing pins them while it lasts, but cover does not help them either,
// and they are spent for a good while after.
export const CHARGE = {
  ticks: 225,      // three seconds: about 200 px for a rifleman, a quarter of the field
  every: 1800,     // twenty-four from one charge to the next
  speed: 1.7,
};
export const CHARGERS = new Set<UnitType>([...THROWERS, UnitType.FLAMETHROWER]);
export const charging = (u: Unit, tick: number): boolean => CHARGERS.has(u.type) && (u.abilityUntil ?? 0) > tick;
/** What a unit can do on command, for the panel, the driver's seat and the engine. */
export const abilityOf = (t: UnitType): 'overdrive' | 'c4' | 'charge' | null =>
  t === UnitType.TANK ? 'overdrive' : t === UnitType.ENGINEER ? 'c4' : CHARGERS.has(t) ? 'charge' : null;

export const gap = (a: Pick<Unit, 'position'>, b: Pick<Unit, 'position'>): number => Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
