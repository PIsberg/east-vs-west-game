// @lat: [[lat.md/units#Units#Driving a unit by hand]]
// Taking the wheel: the one unit a side drives by hand. Pure data in, data out.
// The engine keeps a Helm per side as sim state and moves and fires that unit
// from it; the driver's seat (components/DriverSeat.tsx) only sends commands.
import { Team, UnitType, type Unit, type Vector2D } from './types';
import { UNIT_CONFIG } from './constants';

/** A human in the seat is worth something, or nobody would leave the map for it. */
export const HAND_SPEED = 1.4;
export const HAND_REVERSE = 0.65;  // of that, backing away from what you aim at
export const HAND_RELOAD = 0.7;
export const HAND_RANGE = 1.15;
export const HAND_GRIT = 0.4;      // part of every wound that is shrugged off

export interface Helm {
  id: string | null;               // the unit being driven
  mx: number; my: number;          // where to go, in hundredths of full speed, map axes
  aim: number;                     // map angle in thousandths of a radian
  reach: number;                   // how far out the crosshair lies, px
  fire: boolean;
  hp: number;                      // its health a tick ago, for HAND_GRIT
  kills: number;                   // scored from the seat over the whole battle
}
export const newHelm = (): Helm => ({ id: null, mx: 0, my: 0, aim: 0, reach: 0, fire: false, hp: 0, kills: 0 });

/** What the seat sends: whole numbers, because it goes over the wire and into the sim. */
export interface Stick { mx: number; my: number; aim: number; reach: number; fire: boolean }
const whole = (n: unknown, max: number) => Number.isInteger(n) && Math.abs(n as number) <= max;
export const isStick = (s: Stick): boolean =>
  whole(s.mx, 100) && whole(s.my, 100) && Math.hypot(s.mx, s.my) <= 101 && whole(s.aim, 3142) && whole(s.reach, 1000) && s.reach >= 0 && typeof s.fire === 'boolean';
export const sameStick = (a: Stick, b: Stick) => a.mx === b.mx && a.my === b.my && a.aim === b.aim && a.reach === b.reach && a.fire === b.fire;

// Drones and mines have no seat, a tesla coil neither moves nor aims
const NO_SEAT = new Set<UnitType>([UnitType.DRONE, UnitType.TESLA, UnitType.MINE_PERSONAL, UnitType.MINE_TANK, UnitType.NAPALM, UnitType.LEVIATHAN, UnitType.ZEPPELIN, UnitType.MOLE, UnitType.WALKER]);
/** Guns that fire where the driver aims. Everybody else with a seat (medic, engineer, flamer, anti-air) works by himself. */
export const HAND_AIMED = new Set<UnitType>([
  UnitType.SOLDIER, UnitType.AIRBORNE, UnitType.SPECIAL_FORCES, UnitType.SNIPER, UnitType.MORTAR,
  UnitType.TANK, UnitType.MAMMOTH, UnitType.APC, UnitType.JEEP, UnitType.TRANSPORT, UnitType.ARTILLERY, UnitType.ROCKET_LAUNCHER,
  UnitType.BUNKER, UnitType.GUNBOAT, UnitType.HELICOPTER, UnitType.FIGHTER,
]);
export const canDrive = (u: Unit, now: number): boolean =>
  !NO_SEAT.has(u.type) && u.health > 0 && !u.boarded && !u.scored && !u.buildUntil && !(u.type === UnitType.AIRBORNE && now - (u.spawnTime || 0) < 3000);

const FUN: Partial<Record<UnitType, number>> = {
  [UnitType.MAMMOTH]: 7, [UnitType.TANK]: 6, [UnitType.HELICOPTER]: 5, [UnitType.APC]: 4, [UnitType.ROCKET_LAUNCHER]: 4, [UnitType.FIGHTER]: 4, [UnitType.JEEP]: 3.5, [UnitType.SPECIAL_FORCES]: 3.5, [UnitType.GUNBOAT]: 2, [UnitType.SNIPER]: 2,
};
/** The seat to offer when nobody was picked: the best machine near the front, or the next one after `after`. */
export function pickSeat(units: Unit[], team: Team, now: number, after?: string | null): Unit | null {
  const worth = (u: Unit) => (FUN[u.type] ?? 1) * 70 + (team === Team.WEST ? u.position.x : -u.position.x) * 0.5 + (u.id === after ? 1e6 : 0);
  const free = units.filter(u => u.team === team && canDrive(u, now)).sort((a, b) => worth(b) - worth(a));
  if (!after) return free[0] ?? null;
  const i = free.findIndex(u => u.id === after);
  return free[i + 1] ?? free.find(u => u.id !== after) ?? null;
}
/** Tab through the seats in a fixed order: along the front, nearest the enemy first. */
export function nextSeat(units: Unit[], team: Team, now: number, from: string): Unit | null {
  const line = units.filter(u => u.team === team && (u.id === from || canDrive(u, now))).sort((a, b) => (team === Team.WEST ? b.position.x - a.position.x : a.position.x - b.position.x) || (a.id < b.id ? -1 : 1));
  if (line.length < 2) return null;
  return line[(line.findIndex(u => u.id === from) + 1) % line.length];
}

const off = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/**
 * Who the crosshair is on. A flat gun takes the nearest enemy along its line of
 * fire, a lobbed one whoever stands where it points. The sim fires at the answer
 * and the crosshair turns red on it, so the two can never disagree.
 */
export function markOf(shooter: Unit, stick: { aim: number; reach: number }, range: number, lobbed: boolean, units: Unit[], canSee: (o: Unit) => boolean): Unit | null {
  const aim = stick.aim / 1000;
  const px = shooter.position.x + Math.cos(aim) * stick.reach, py = shooter.position.y + Math.sin(aim) * stick.reach;
  let best: Unit | null = null, bestD = Infinity;
  for (const o of units) {
    if (o.team === shooter.team || o.health <= 0 || o.boarded || o.type === UnitType.NAPALM || o.type === UnitType.MINE_PERSONAL || o.type === UnitType.MINE_TANK) continue;
    const dx = o.position.x - shooter.position.x, dy = o.position.y - shooter.position.y, d = Math.hypot(dx, dy);
    if (d > range) continue;
    const miss = lobbed ? Math.hypot(o.position.x - px, o.position.y - py) : d;
    if (miss >= bestD || (lobbed ? miss > 26 : off(Math.atan2(dy, dx), aim) > Math.max(0.055, Math.atan((UNIT_CONFIG[o.type].width * 0.7) / Math.max(1, d)))) || !canSee(o)) continue;
    best = o; bestD = miss;
  }
  return best;
}

/** What the driver's seat and the chase camera share, frame by frame. Drawn, never simulated. */
export interface Chase {
  id: string;
  yaw: number;    // map angle the camera looks along
  pitch: number;  // how far it looks down
  hit: Vector2D | null; // where the crosshair meets the ground
  blast: number;  // radius to draw there (lobbed weapons), 0 = none
  red: boolean;   // an enemy is in the sights
  kick: number;   // recoil, spent by the camera
}
