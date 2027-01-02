// @lat: [[lat.md/battle-systems#Battle systems#The gold train]]
import { Team } from './types';

// The Gold Train: every minute or so a train runs down the front with three
// wagons of gold. Men on foot who get near a wagon help themselves; a mine on
// the track or enough heavy fire throws it off the rails and the rest of the
// gold lies there for whoever fetches it. It is nobody's friend: what stands on
// the track is run over, and rounds stop at its side.
//
// Pure data-in/data-out: where the line runs, where the wagons are, and the
// numbers. The engine owns the state (trainRef, in the checksum).

// ── The line ────────────────────────────────────────────────────────────────
// x as a function of y. On a map with a river it keeps to the bank, so it never
// fights the bridges; elsewhere it bends round the flag in the middle.
export interface Rail { x: number; amp: number; freq: number; phase: number; swing: number }

const NORTH_END = -400, SOUTH_END = 840; // where the engine's river stops, too
const MID = 275;
const field = (r: Rail, y: number) => {
  const t = (y - MID) / 110, k = 1 - t * t;
  return r.x + r.amp * Math.sin(y * r.freq + r.phase) + (k > 0 ? r.swing * k * k * k : 0);
};
export const railX = (r: Rail, y: number): number => {
  if (y >= NORTH_END && y <= SOUTH_END) return field(r, y);
  // Out in the country it follows the same lazy line as the river (River.tsx)
  const end = y < NORTH_END ? NORTH_END : SOUTH_END, prev = end + (y < NORTH_END ? 20 : -20);
  const x = field(r, end), slope = (x - field(r, prev)) / 20, d = Math.abs(y - end);
  return x + slope * 260 * (1 - Math.exp(-d / 260)) + 46 * Math.sin(d / 190) * Math.min(1, d / 300);
};
const bend = (r: Rail, y: number) => (railX(r, y + 2) - railX(r, y - 2)) / 4;

/** Of the lines on offer, the one that stays clear of the flags. Earlier ones win a tie. */
export const pickRail = (options: Rail[], poles: { x: number; y: number }[]): Rail => {
  let best = options[0], bestRoom = -1;
  for (const r of options) {
    const room = Math.min(40, ...poles.map(p => Math.abs(railX(r, p.y) - p.x)));
    if (room > bestRoom) { best = r; bestRoom = room; }
  }
  return best;
};

// ── The train ───────────────────────────────────────────────────────────────
export type CarKind = 'engine' | 'tender' | 'gold' | 'van';
export const CARS: { kind: CarKind; len: number }[] = [
  { kind: 'engine', len: 46 }, { kind: 'tender', len: 22 },
  { kind: 'gold', len: 34 }, { kind: 'gold', len: 34 }, { kind: 'gold', len: 34 },
  { kind: 'van', len: 28 },
];
const COUPLING = 3;
const CAR_CENTRE = CARS.map((c, i) => CARS.slice(0, i).reduce((s, p) => s + p.len + COUPLING, 0) + c.len / 2);
export const TRAIN_LENGTH = CARS.reduce((s, c) => s + c.len + COUPLING, -COUPLING);
export const GOLD_CARS = CARS.flatMap((c, i) => c.kind === 'gold' ? [i] : []);

export const SACK_VALUE = 20;        // dollars
export const SACKS_PER_WAGON = 6;    // three wagons: $360 a train
export const ROB_TICKS = 44;         // one man lifts a sack this often...
export const ROB_REACH = 36;         // ...if he is this close to the wagon
export const TRAIN_HP = 750;
export const TRAIN_MIN_HIT = 20;     // rifle rounds ring off the boiler
export const TRAIN_FIRST_TICKS = 4200;
export const TRAIN_GAP_TICKS = 5200; // after one is through, plus up to TRAIN_GAP_SPREAD
export const TRAIN_GAP_SPREAD = 1800;
export const CRUSH_HALF = 9;         // half the train's width
export const TRAIN_WARN_TICKS = 110; // units near the line heed the whistle this early

export interface GoldTrain {
  id: string;
  dir: 1 | -1;                       // 1: running south
  y: number;                         // the cowcatcher
  hp: number;
  sacks: number[];                   // left on each gold wagon
  taken: Record<Team, number>;       // dollars
  cars: { x: number; y: number }[];  // centres, engine first
}

const START = { north: -620, south: 980 };
const speedAt = (y: number) => {
  // Hurries through the country, takes the battlefield at a walk
  const out = Math.max(0, 70 - y, y - 480);
  return 0.85 + Math.min(1, out / 160) * 0.95;
};

export const placeCars = (rail: Rail, y: number, dir: 1 | -1): { x: number; y: number }[] => {
  const cars: { x: number; y: number }[] = [];
  let yy = y, gone = 0;
  for (const centre of CAR_CENTRE) {
    for (let k = 0; k < 3; k++) {
      const m = bend(rail, yy);
      yy -= dir * ((centre - gone) / 3) / Math.sqrt(1 + m * m);
    }
    gone = centre;
    cars.push({ x: railX(rail, yy), y: yy });
  }
  return cars;
};

export const newTrain = (id: string, rail: Rail, dir: 1 | -1): GoldTrain => {
  const y = dir === 1 ? START.north : START.south;
  return {
    id, dir, y, hp: TRAIN_HP, sacks: GOLD_CARS.map(() => SACKS_PER_WAGON),
    taken: { [Team.WEST]: 0, [Team.EAST]: 0 }, cars: placeCars(rail, y, dir),
  };
};

/** One tick down the line. False once the last wagon is out of sight. */
export const rollTrain = (t: GoldTrain, rail: Rail): boolean => {
  const m = bend(rail, t.y);
  t.y += t.dir * speedAt(t.y) / Math.sqrt(1 + m * m);
  t.cars = placeCars(rail, t.y, t.dir);
  const tail = t.cars[t.cars.length - 1].y;
  return t.dir === 1 ? tail < START.south : tail > START.north;
};

/** Ticks until it reaches y: 0 while it is passing, Infinity once it has. */
export const ticksUntil = (t: GoldTrain, y: number): number => {
  const ahead = (y - t.y) * t.dir;
  if (ahead > 0) return ahead / speedAt((y + t.y) / 2);
  const tail = t.cars[t.cars.length - 1].y - t.dir * CARS[CARS.length - 1].len / 2;
  return (y - tail) * t.dir > -6 ? 0 : Infinity;
};

export const goldLeft = (t: GoldTrain) => t.sacks.reduce((s, n) => s + n, 0) * SACK_VALUE;
