// @lat: [[lat.md/battle-systems#Battle systems#Chain reactions]]
// Chain reactions: fire that runs from tree to tree on the wind, fuel that goes
// off barrel by barrel, and what water does for an electric bolt. Pure data in,
// data out, like forces.ts: the engine (GameCanvas) keeps the trees, the barrels
// and the wind, and does what this file says. All of it is on nobody's side.
//
// This is sim state. Random numbers come from the stream the engine hands in.

import { MapType } from './types';

/** Where the wind blows to (map radians, 0 is east, half pi is south) and how hard, 0 to 1 */
export interface Wind { dir: number; force: number }

export const rollWind = (rnd: () => number): Wind => ({ dir: rnd() * Math.PI * 2, force: 0.25 + rnd() * 0.75 });

/** For the player: the quarter it blows towards */
export const windTo = (w: Wind) => ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][Math.round(((w.dir % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8];

export const FIRE_EVERY = 10;       // ticks between two looks at what a burning tree does to its neighbours
export const FLAMES = 44;           // how far they reach when the air is still
export const LEAP = 78;             // and downwind in a gale: the box worth searching
const HOLD = 0.1;                   // the chance per look that a trunk right beside it catches

/** Nothing burns without air */
export const airFor = (map: MapType) => map !== MapType.MOON;
/** 0: bone dry, 1: too wet to burn at all. The Volcano's fog is ash, which wets nothing */
export const dampness = (weather: string, map: MapType) =>
  weather === 'rain' || weather === 'snow' || weather === 'storm' ? 1 : (weather === 'fog' && map !== MapType.VOLCANO ? 0.5 : 0) + (map === MapType.WINTER ? 0.3 : 0);
export const DOUSE = 0.05;          // the chance per look that the rain puts a tree out before it is lost

/** The chance that a fire takes hold dx, dy away from it, per look. Downwind it reaches almost twice as far, against a strong wind hardly at all */
export const catches = (dx: number, dy: number, wind: Wind, damp: number): number => {
  const d = Math.hypot(dx, dy) || 1, along = (dx * Math.cos(wind.dir) + dy * Math.sin(wind.dir)) / d;
  const reach = FLAMES * (1 + 0.75 * wind.force * along);
  return damp >= 1 || d >= reach ? 0 : (0.012 + HOLD * (1 - d / reach)) * (1 - damp);
};

/** A burning tree, to whoever stands beside it: how near is too near, and what a tick there costs a man (wheels get a third of it) */
export const HEAT = 24, SCORCH = 0.09;
/** Fuel: how far one barrel sets off the next, and the tree beside it. The next one takes a moment, so it runs along the row */
export const FUEL = { reach: 40, trees: 34, fuse: 5, spread: 9 };
/** How a bolt travels when it is wet: in the rain it jumps further, among men standing in a river much further, to more of them, and harder */
export const WET_BOLT = { rain: 1.25, wading: 1.9, hops: 10, harder: 1.4 };
/** Lightning that strikes a river finds everybody standing in it within this */
export const LIGHTNING = { dry: 55, river: 130, sparks: 40 };

/** The woods a map gets, as pairs: one on each side, the second the first turned half round */
export const WOODS: Partial<Record<MapType, number>> = { [MapType.COUNTRYSIDE]: 2, [MapType.WINTER]: 2, [MapType.VOLCANO]: 1, [MapType.ARCHIPELAGO]: 1 };
/** One wood: where its trees stand around the middle, close enough for a fire to walk through */
export const wood = (x: number, y: number, rnd: () => number): { x: number; y: number }[] => {
  const t = [{ x, y }];
  for (let i = 0; i < 60 && t.length < 9; i++) {
    const from = t[Math.floor(rnd() * t.length)], a = rnd() * Math.PI * 2, r = 25 + rnd() * 8;
    const p = { x: from.x + Math.cos(a) * r, y: from.y + Math.sin(a) * r };
    if (Math.abs(p.x - x) < 62 && Math.abs(p.y - y) < 46 && t.every(o => Math.hypot(o.x - p.x, o.y - p.y) > 23)) t.push(p);
  }
  return t;
};
/** A fuel dump: four barrels, close enough to take each other along */
export const dump = (x: number, y: number, rnd: () => number): { x: number; y: number }[] =>
  [[-11, -8], [11, -9], [-10, 10], [12, 9]].map(([dx, dy]) => ({ x: x + dx + (rnd() - 0.5) * 5, y: y + dy + (rnd() - 0.5) * 4 }));
