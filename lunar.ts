// @lat: [[lat.md/map-system#Map system#The chasm on the Moon]]
import { MapType, UnitType, type TerrainObject } from './types';

// The Moon: a battlefield with a sixth of the weight and none of the air. What
// that does to a battle, pure data in, data out, like forces.ts. The engine
// (GameCanvas) applies it, components/Moon.tsx draws it.
//
// It comes down to three rules the player can work with. Men leap the chasm
// anywhere, machines need its bridges and fall when one is shot from under them.
// Whatever lobs a shell lobs it further. And nothing that burns, floats, hovers
// or hangs from a parachute is for sale.

/** Is there no air here? */
export const airless = (map: MapType) => map === MapType.MOON;

/** Rotors, propellers, wings, parachutes, fire, smoke; and nothing sails a chasm */
const NEEDS_AIR = [
  UnitType.HELICOPTER, UnitType.DRONE, UnitType.GUNSHIP, UnitType.CRUISE, UnitType.AIRBORNE,
  UnitType.FLAMETHROWER, UnitType.AIRSTRIKE, UnitType.SMOKE, UnitType.GUNBOAT, UnitType.ZEPPELIN,
];
const NONE: UnitType[] = [];
/** What a battlefield has no use for, whoever is buying */
export const uselessOn = (map: MapType): UnitType[] => airless(map) ? NEEDS_AIR : NONE;

/** A lobbed shell flies further on the Moon, and higher */
export const LOB = { range: 1.35, height: 1.9 };
/** Men bound along; wheels and tracks have less to grip with */
export const STRIDE = { foot: 1.15, wheeled: 0.92, tracked: 0.92 };

// ── The leap ────────────────────────────────────────────────────────────────
/** On his way over the chasm: from where, to where, since which tick */
export interface Leap { x0: number; y0: number; x1: number; y1: number; from: number; ticks: number }
const LEAP_SPEED = 1.35, LEAP_HIGH = 0.42, BANK = 8;

/** Off the edge at (x, y), headed `dir` (1 east, -1 west), over a piece of chasm */
export const leapFrom = (x: number, y: number, dir: 1 | -1, gap: TerrainObject, tick: number): Leap => {
  const x1 = gap.x + dir * (gap.width! / 2 + BANK);
  return { x0: x, y0: y, x1, y1: y, from: tick, ticks: Math.max(12, Math.round(Math.abs(x1 - x) / LEAP_SPEED)) };
};
/** Where he is. `t` reaches 1 when he lands. */
export const leapAt = (l: Leap, tick: number) => {
  const t = Math.max(0, Math.min(1, (tick - l.from) / l.ticks));
  return { x: l.x0 + (l.x1 - l.x0) * t, y: l.y0 + (l.y1 - l.y0) * t, t };
};

/** How high he is when he has got as far as (x, y) */
export const leapHeight = (l: Leap, x: number, y: number) => {
  const dx = l.x1 - l.x0, dy = l.y1 - l.y0, far = Math.hypot(dx, dy) || 1;
  const t = Math.max(0, Math.min(1, ((x - l.x0) * dx + (y - l.y0) * dy) / (far * far)));
  return 4 * t * (1 - t) * far * LEAP_HIGH;
};

/** Thrown off his feet by something at (cx, cy), `far` pixels from where he stood */
export const hurled = (x: number, y: number, cx: number, cy: number, far: number, tick: number): Leap => {
  const d = Math.hypot(x - cx, y - cy) || 1;
  return { x0: x, y0: y, x1: x + (x - cx) / d * far, y1: y + (y - cy) / d * far * 0.8, from: tick, ticks: Math.round(18 + far * 0.55) };
};

/** How long a machine is seen falling before it is gone */
export const FALL_TICKS = 62;

// ── Meteors ─────────────────────────────────────────────────────────────────
// What a storm is where there is no weather. Shares of full health at the centre.
export const METEOR = { chance: 0.014, flight: 80, r: 30, foot: 0.55, hull: 0.22, crater: 9 };
export interface Meteor { x: number; y: number; at: number }

// ── Shade ───────────────────────────────────────────────────────────────────
// A solar flare (forces.ts) kills every engine it shines on. What stands in the
// shadow of something keeps running. The sun is in the south-east (Weather.tsx),
// so shadows fall to the north-west.
export interface Shade { x: number; y: number; r: number }
export const shadeOf = (t: TerrainObject): Shade | null => {
  const r = t.type === 'hill' ? t.size * 0.62
    : t.type === 'building' && t.state !== 'burnt' ? Math.max(t.width ?? t.size * 2.6, t.height ?? t.size * 2) * 0.62
    : t.type === 'rock' && t.size >= 18 ? t.size * 1.15 : 0;
  if (!r) return null;
  const off = t.type === 'hill' ? t.size * 0.5 : r * 0.75;
  return { x: t.x - off * 0.72, y: t.y - off * 0.7, r };
};
export const shadesOf = (terrain: TerrainObject[]): Shade[] => terrain.map(shadeOf).filter((s): s is Shade => !!s);
export const inShade = (shades: Shade[], x: number, y: number) => shades.some(s => Math.hypot(s.x - x, s.y - y) < s.r);
