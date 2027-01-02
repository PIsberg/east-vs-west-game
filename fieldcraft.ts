// @lat: [[lat.md/movement#Movement model#Fieldcraft]]
import { UnitType, type TerrainObject, type Unit, type Vector2D } from './types';

// How men on foot move when somebody shoots at them, pure data-in/data-out; the
// engine applies it (the ground block of the tick in GameCanvas). They used to
// look for cover on one tick in four, walk toward the first tree on the list
// instead of the nearest, and count as covered on whichever side of it they
// happened to stop, with the enemy or without one. Now a man with an enemy near
// him picks a place that has something between the two of them, runs there, shoots
// from it and runs on to the next one while the others keep shooting.

export const CRAFT = {
  alert: 300,              // px: an enemy this near is a reason to look for cover
  dash: 125, holdDash: 60, // how far he runs for it, and how far when he was told to stay
  back: 12, backPinned: 60, // how far back toward his own side, and how far under fire
  pace: 1.2,               // times his speed, from one piece of cover to the next
  room: 17,                // px between two men behind the same thing
  late: 600,               // ticks after which he gives up on a place he cannot get to
  step: 7, lost: 40,       // px: he shifts round the trunk as the enemy moves; further than that and it is no cover any more
  fight: [4500, 9000], pinned: [2500, 3500], look: [700, 1300], // ms he stays, at least and up to so much more: with somebody in reach of his weapon, under fire, with nobody
  turn: 450, runners: 2, near: 110, // while so many near him are running he covers them, and looks again after so many ms
  join: 120, leave: 170,   // px to the place behind a vehicle he would run for, and how far off he has lost it
  file: 4, colossus: 6,    // men behind one vehicle
  stood: 1100,             // ticks a vehicle may stand before the men behind it go on without it
  keepUp: 1.4,             // times his speed, to stay behind it
} as const;

/** Is this something to get behind? Not once it burns or lies flat, and never a house the enemy is in. */
export const shelters = (o: TerrainObject, man: Pick<Unit, 'team'>): boolean => {
  switch (o.type) {
    case 'tree': return o.state !== 'broken' && o.state !== 'burning' && o.state !== 'burnt';
    case 'rock': case 'wreck': case 'crater': return true;
    case 'obstacle': return o.state !== 'broken';
    // A house with room in it takes him in (the garrison pass); its corners are for whoever finds it full
    case 'building': return !o.landmark && o.state !== 'burning' && (o.state === 'burnt' || !o.occupiable || (o.occupant === man.team && (o.garrisonUnits?.length ?? 0) >= (o.capacity ?? 0)));
    default: return false;
  }
};

export const halfW = (o: TerrainObject): number => (o.width || o.size * 2.6) / 2;
export const halfD = (o: TerrainObject): number => (o.height || o.size * 2) / 2;

/**
 * Where he stands behind it: on the far side from the enemy. Behind a house that
 * is the corner nearest to him, close enough to lean round it. A crater he lies in.
 */
export const lee = (o: TerrainObject, foe: Vector2D, man: Vector2D): Vector2D => {
  const dx = o.x - foe.x, dy = o.y - foe.y;
  if (o.type === 'crater') return { x: o.x, y: o.y };
  if (o.type === 'building') {
    const w = halfW(o) + 8, d = halfD(o) + 8; // the wall pushes at 6
    return Math.abs(dx) * d >= Math.abs(dy) * w
      ? { x: o.x + (dx < 0 ? -w : w), y: o.y + (man.y < o.y ? -1 : 1) * Math.max(0, d - 13) }
      : { x: o.x + (man.x < o.x ? -1 : 1) * Math.max(0, w - 13), y: o.y + (dy < 0 ? -d : d) };
  }
  const far = Math.hypot(dx, dy) || 1, r = o.type === 'tree' ? 12 : o.type === 'rock' ? 15 : o.size * 0.8 + 6;
  return { x: o.x + dx / far * r, y: o.y + dy / far * r };
};

export interface Look {
  foe: Vector2D;     // whom he hides from
  dir: 1 | -1;       // which way his side advances
  hold: boolean;     // told to stay
  pinned: boolean;   // hit a moment ago
  range: number;     // of his weapon
  free: (at: Vector2D) => boolean; // nobody there yet, no water on the way, no fire beside it
}
/**
 * The next piece of cover: near him, onward rather than back, and best of all one
 * he can shoot from. Null when there is nothing in reach, and then he walks on.
 */
export const pickCover = (man: Unit, things: TerrainObject[], look: Look): { o: TerrainObject; at: Vector2D } | null => {
  const { x, y } = man.position, reach = look.hold ? CRAFT.holdDash : CRAFT.dash, back = look.pinned ? CRAFT.backPinned : look.hold ? CRAFT.holdDash : CRAFT.back;
  let best: { o: TerrainObject; at: Vector2D } | null = null, low = Infinity;
  for (const o of things) {
    if (o.id === man.lastCoverId || Math.abs(o.x - x) > reach + 60 || Math.abs(o.y - y) > reach + 60 || !shelters(o, man)) continue;
    const at = lee(o, look.foe, man.position), run = Math.hypot(at.x - x, at.y - y), onward = (at.x - x) * look.dir;
    if (run > reach || onward < -back) continue;
    // Past the enemy is no cover from him
    if ((look.foe.x - at.x) * look.dir < 12 && (look.foe.x - x) * look.dir > 12) continue;
    const score = run - (look.hold || look.pinned ? 0 : onward * 0.6) - (Math.hypot(look.foe.x - at.x, look.foe.y - at.y) < look.range ? 25 : 0);
    if (score < low && look.free(at)) { low = score; best = { o, at }; }
  }
  return best;
};

// ── Behind a tank ───────────────────────────────────────────────────────────
// Nothing is reckoned for it: a round flies into whatever stands in its way, so a
// man in the shadow of a hull is as safe from flat fire as he looks. From the
// side, and from a shell or a grenade that comes down among them, he is not.
export const SHIELDS = new Set<UnitType>([UnitType.TANK, UnitType.MAMMOTH, UnitType.APC]);
/** Who walks behind one. A marksman and a mortar have no business that far up. */
export const FOLLOWS = new Set<UnitType>([UnitType.SOLDIER, UnitType.SPECIAL_FORCES, UnitType.AIRBORNE, UnitType.FLAMETHROWER, UnitType.ENGINEER, UnitType.MEDIC]);
export const seats = (hull: Unit): number => hull.colossus || hull.type === UnitType.MAMMOTH ? CRAFT.colossus : CRAFT.file;
/** Place number `n` behind it, seen from the enemy: two files, the second one half a step back. */
export const placeBehind = (hull: Unit, foe: Vector2D, n: number): Vector2D => {
  const dx = hull.position.x - foe.x, dy = hull.position.y - foe.y, d = Math.hypot(dx, dy) || 1;
  const back = hull.width * 0.5 + 15 + Math.floor(n / 2) * 17 + (n % 2) * 7, side = n % 2 ? 9 : -7;
  return { x: hull.position.x + dx / d * back - dy / d * side, y: hull.position.y + dy / d * back + dx / d * side };
};

// ── Elbow room ──────────────────────────────────────────────────────────────
// One burst, one grenade, one shell: a heap of men is worth all three. On the
// march they keep a little apart; with an enemy near they open out sideways, and a
// column becomes a line. Never faster than a man can walk: the push used to be
// four times a rifleman's speed, and whoever stood too close was flung aside.
export const ELBOW = {
  stand: { r: 22, deep: 1 },   // told to hold: only off each other's feet
  march: { r: 32, deep: 1 },
  fight: { r: 50, deep: 0.25 }, // `deep`: how much of it counts up and down the field
  push: 0.05, most: 0.75,      // a px too near, and times his speed for all neighbours together
} as const;
export const elbow = (man: Vector2D, mates: Vector2D[], how: 'stand' | 'march' | 'fight', speed: number): Vector2D => {
  const { r, deep } = ELBOW[how], fight = how === 'fight';
  let x = 0, y = 0;
  for (const o of mates) {
    const dx = man.x - o.x, dy = man.y - o.y, d = Math.hypot(dx, dy);
    if (d >= r || d <= 0.1) continue;
    // One behind the other: `dy` is next to nothing, and it still has to become a line
    const side = Math.abs(dy) > 1 ? dy : dx < 0 ? 1 : -1, len = fight ? Math.hypot(dx * deep, side) || 1 : d;
    x += dx * deep / len * (r - d) * ELBOW.push;
    y += (fight ? side : dy) / len * (r - d) * ELBOW.push;
  }
  const all = Math.hypot(x, y), most = speed * ELBOW.most;
  return all > most ? { x: x / all * most, y: y / all * most } : { x, y };
};

// ── Round the corner ────────────────────────────────────────────────────────
/** How far a house reaches to either side of somebody who walks along (dirX, dirY). */
export const breadth = (o: TerrainObject, dirX: number, dirY: number): number => halfW(o) * Math.abs(dirY) + halfD(o) * Math.abs(dirX);
/**
 * The corner he cuts on that side of it (+1 or -1), an arm's length from the wall:
 * of the four the one that sticks out furthest as he sees the house, so that the way
 * there is always clear. Beside the house that is already the next one. His heading
 * has no say in it: it sways, and at the corner it sent him back and forth.
 */
export const cornerOf = (o: TerrainObject, from: Vector2D, side: number): Vector2D => {
  const w = halfW(o) + 9, d = halfD(o) + 9, bx = o.x - from.x, by = o.y - from.y;
  let best = { x: o.x, y: o.y }, most = -Infinity;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const at = { x: o.x + sx * w, y: o.y + sy * d }, dx = at.x - from.x, dy = at.y - from.y;
    const out = Math.atan2(bx * dy - by * dx, bx * dx + by * dy) * side;
    if (out > most) { most = out; best = at; }
  }
  return best;
};
