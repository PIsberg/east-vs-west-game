import { Unit, UnitType } from './types';
import { UNIT_CONFIG } from './constants';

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

export const gap = (a: Unit, b: Unit): number => Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
