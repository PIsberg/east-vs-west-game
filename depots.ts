// @lat: [[lat.md/battle-systems#Battle systems#Depots]]
// Depots: a flag you hold is where your next men arrive. Supplies come up to it
// one load at a time, fewer the further it is from home, none while the enemy
// stands beside it or holds a flag behind it, and what lies there goes up when it
// is hit. Pure data in, data out, like forces.ts: the engine (GameCanvas) keeps
// the state, counts who is near and puts the men on the field;
// components/Depots.tsx draws the piles. App asks frontFor as well, to say where
// the next purchase will turn up.
//
// This is sim state.

import { Team, UnitType } from './types';
import { CANVAS_WIDTH, UNIT_CONFIG, getMoveClass, isSuppressible } from './constants';
import { isBoss } from './bosses';

export type Lane = 'top' | 'mid' | 'bot';
/** The flags in the order of the lanes: the upper post, the centre, the lower post */
export const DEPOT_LANES: Lane[] = ['top', 'mid', 'bot'];

export interface Depot {
  x: number;                    // the flag
  gx: number;                   // where the goods lie and the men arrive: behind it
  gy: number;
  owner: Team | null;
  stock: number;                // purchases that can still arrive here
  next: number;                 // the tick the next load is due
  hp: number;                   // what it takes to set the ammunition off
  foe: boolean;                 // an enemy on the ground is too near: shut
  blown: number;                // nothing arrives until this tick, because it went up
}

export const LOAD_TICKS = 420;  // one load in 5.6 s
export const NEAR = 105;        // an enemy on the ground within this shuts it
export const CARE = 75;         // the wounded this near an open one mend, as they do at home
export const POUCHES_MS = 10000; // whoever arrives at one fires and walks as if the Rally Horn had been blown, for this long
export const DEPOT_HP = 150;    // two shells, or one missile
export const BLOWN_TICKS = 1500; // 20 s until the road is clear again

export const newDepot = (x: number): Depot => ({ x, gx: x, gy: 0, owner: null, stock: 0, next: 0, hp: DEPOT_HP, foe: false, blown: 0 });

/** How far it is from that side's own edge, 0 to 1 */
const away = (team: Team, x: number) => (team === Team.WEST ? x : CANVAS_WIDTH - x) / CANVAS_WIDTH;
/** What fits in: the post on your own side fills up, the centre holds less, and theirs is on a shoestring */
export const roomFor = (team: Team, x: number) => { const d = away(team, x); return d < 0.45 ? 5 : d < 0.55 ? 4 : 2; };

/** The enemy holds a flag between this one and home: nothing gets through */
export const cutOff = (all: Depot[], i: number) => {
  const d = all[i];
  return !!d.owner && all.some(o => o.owner && o.owner !== d.owner && away(d.owner!, o.x) < away(d.owner!, d.x) - 0.02);
};

export type DepotState = 'none' | 'open' | 'shut' | 'cut' | 'blown';
export const stateOf = (all: Depot[], i: number, tick: number): DepotState => {
  const d = all[i];
  return !d.owner ? 'none' : tick < d.blown ? 'blown' : d.foe ? 'shut' : cutOff(all, i) ? 'cut' : 'open';
};

/** One tick for one depot. `foe`: somebody of the other side is within NEAR of it. `more`: loads a card makes room for */
export const supply = (all: Depot[], i: number, owner: Team | null, foe: boolean, tick: number, more = 0) => {
  const d = all[i];
  if (d.owner !== owner) { d.owner = owner; d.stock = 0; d.hp = DEPOT_HP; d.next = tick + LOAD_TICKS; }
  d.foe = foe;
  if (stateOf(all, i, tick) !== 'open') { d.next = Math.max(d.next, tick + LOAD_TICKS / 2); return; }
  if (tick >= d.next) {
    if (d.stock < roomFor(d.owner!, d.x) + more) d.stock++;
    d.hp = DEPOT_HP;
    d.next = tick + LOAD_TICKS;
  }
};

/** Who comes up the road: men, and what runs on wheels. Tracks and guns start at home, unless a card says otherwise */
export const travels = (type: UnitType, all = false): boolean => {
  const c = UNIT_CONFIG[type] as { speed?: number; isFlying?: boolean };
  return !!c.speed && !c.isFlying && (isSuppressible(type) ? type !== UnitType.AIRBORNE : getMoveClass(type) === 'wheeled' || (all && getMoveClass(type) === 'tracked')) &&
    !isBoss(type);
};

/** Where the next purchase arrives: the depot in that lane, or without one the furthest forward that has something. -1: at home. A depot that is cut off still hands out what it has */
export const frontFor = (all: Depot[], team: Team, lane: Lane | undefined, tick: number): number => {
  let best = -1;
  all.forEach((d, i) => {
    const s = stateOf(all, i, tick);
    if (d.owner !== team || d.stock < 1 || (s !== 'open' && s !== 'cut') || (lane && DEPOT_LANES[i] !== lane)) return;
    if (best < 0 || away(team, d.x) > away(team, all[best].x)) best = i;
  });
  return best;
};

/** The ammunition goes up: how wide, and what it does to a man and to a hull in the middle of it */
export const upInSmoke = (stock: number) => ({ r: 44 + stock * 6, foot: 12 + stock * 5, hull: 30 + stock * 18 });
