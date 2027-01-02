// @lat: [[lat.md/battle-systems#Battle systems#The landmarks]]
import { MapType, Team, type TerrainObject } from './types';
import { CANVAS_HEIGHT, CANVAS_WIDTH, HORIZON_Y } from './constants';

// Landmarks: one thing on every battlefield that is worth more broken than whole.
// It is nobody's, anybody can bring it down once, and the battlefield is another
// one afterwards. Pure data in, data out, like forces.ts: the engine
// (GameCanvas) keeps the state, counts the damage and applies the acts;
// components/Landmarks.tsx draws it.
//
// This is sim state. Random numbers come from the stream the engine hands in.

export type LandmarkKind = 'dam' | 'tower' | 'refinery' | 'ship' | 'sluice' | 'depot' | 'ice';

/** Which map has which. The Countryside has a dam only when it has a river. */
export const landmarkOf = (map: MapType, river: boolean): LandmarkKind => ({
  [MapType.COUNTRYSIDE]: river ? 'dam' as const : 'depot' as const,
  [MapType.URBAN]: 'tower' as const,
  [MapType.DESERT]: 'refinery' as const,
  [MapType.ARCHIPELAGO]: 'ship' as const,
  [MapType.WINTER]: 'ice' as const,
  [MapType.VOLCANO]: 'sluice' as const,
  [MapType.MOON]: 'depot' as const,
}[map]);

/** What it is called, what happens when it goes, and the headline when it does */
export const LANDMARK_TEXT: Record<LandmarkKind, { name: string; icon: string; what: string; fell: string; then: string }> = {
  dam:      { name: 'Dam', icon: '🌊', what: 'Breach it, and the flood takes the bridges and whoever stands by the river. Then the bed is dry, and everybody crosses anywhere.', fell: 'The dam is breached', then: 'Away from the river!' },
  tower:    { name: 'Wall tower', icon: '🗼', what: 'It falls on the side that did not bring it down, and its rubble is a way through the wall that nobody can blow up.', fell: 'The tower is coming down', then: 'And it leaves a hole in the wall' },
  refinery: { name: 'Refinery', icon: '🛢️', what: 'Set it on fire, and for 40 seconds the ground around it burns and nobody sees through the smoke.', fell: 'The refinery is burning', then: 'No guns see through the smoke' },
  ship:     { name: 'Ammunition ship', icon: '🚢', what: 'Run aground with a full hold. When it blows, every bridge on the map goes with it.', fell: 'The ammunition ship blows up', then: 'The wave takes the bridges' },
  sluice:   { name: 'Lava sluice', icon: '🌋', what: 'Break it and the lava runs off elsewhere: for 45 seconds everybody walks across the crust. Then it comes back.', fell: 'The lava runs dry', then: '45 seconds to cross anywhere' },
  depot:    { name: 'Fuel depot', icon: '⛽', what: 'It blows up in one go and throws everybody within reach off his feet.', fell: 'The fuel depot blows up', then: 'Stay clear of the burning drums' },
  ice:      { name: 'Frozen river', icon: '🧊', what: 'Shells and bombs break the ice under whoever is on it. The hole is open water for 50 seconds.', fell: '', then: '' },
};

/** On the Moon the depot is a rocket on its pad */
export const landmarkText = (kind: LandmarkKind, map: MapType) => kind === 'depot' && map === MapType.MOON
  ? { ...LANDMARK_TEXT.depot, name: 'Rocket', icon: '🚀', what: 'Fuelled and ready. It blows up in one go and throws everybody within reach a long way.', fell: 'The rocket blows up' } : LANDMARK_TEXT[kind];

export const LANDMARK_HP = 1800;
/** What a click on it is called on the wire: a focus order for this target */
export const LANDMARK_ID = 'landmark';

export interface Landmark {
  kind: LandmarkKind;
  x: number; y: number;
  r: number;                      // what hits this close hits it
  hp: number;
  marked: Record<Team, boolean>;  // whose guns have it as their target
  hurt: Record<Team, number>;     // who did how much of it
  fell: number;                   // the tick it went; 0 = it stands
  away?: number;                  // the rocket, once in a while: the tick it took off
  dir: 1 | -1;                    // the way a tower falls
  pools: { x: number; y: number }[]; // burning ground; of a depot: where its drums will go off
}

export const standing = (kind: LandmarkKind, x: number, y: number): Landmark => ({
  kind, x, y, r: kind === 'tower' ? 20 : 34, hp: LANDMARK_HP,
  marked: { [Team.WEST]: false, [Team.EAST]: false }, hurt: { [Team.WEST]: 0, [Team.EAST]: 0 },
  fell: 0, dir: 1, pools: [],
});

// ── Timing ──────────────────────────────────────────────────────────────────

/** The flood: when the wall gives, how long it takes down the field, and when the bed is dry */
export const FLOOD = { from: 45, run: 250, dry: 210, half: 26, beat: 15, foot: 0.16, hull: 0.08 };
export const floodAt = (l: Landmark, tick: number) => HORIZON_Y - 10 + Math.max(0, tick - l.fell - FLOOD.from) / FLOOD.run * (CANVAS_HEIGHT - HORIZON_Y + 30);
/** The tower: how long it takes to fall, and how far it reaches */
export const TOPPLE = { ticks: 95, reach: 185, half: 27 };
/** The lava: when the crust carries, for how long, and how long before the end it cracks */
export const CRUST = { from: 110, ticks: 3375, crack: 600 };
/** The refinery's fires, and the ship's wave */
export const BLAZE_TICKS = 3000, WAVE = { from: 14, ticks: 190, r0: 60, r1: 400 };
export const waveAt = (l: Landmark, tick: number) => WAVE.r0 + Math.max(0, tick - l.fell - WAVE.from) / WAVE.ticks * (WAVE.r1 - WAVE.r0);
const BOOM: Record<'refinery' | 'ship' | 'depot', number> = { refinery: 72, ship: 105, depot: 88 };
export const THROW_R = 165;
/** The drums of a depot: thrown out with the first blast, down by `down`, and then one goes off after the other */
export const DRUMS = { n: 9, down: 52, first: 92, beat: 32 };
export const drumAt = (i: number) => DRUMS.first + i * DRUMS.beat;
/** The ice: what breaks it, for how long, and what the bath costs */
export const ICE = { blow: 25, ticks: 3750, foot: 0.35, stuck: 1800 };

export type LandmarkAct =
  | { act: 'blast'; x: number; y: number; r: number; foot: number; hull: number; look: 'fire' | 'dust' }
  | { act: 'flood'; y0: number; y1: number }                 // the front passed over this
  | { act: 'torrent'; y1: number }                           // it runs, down to here, and drags at whoever is in it
  | { act: 'drain' }                                         // the river is gone for good
  | { act: 'crust' } | { act: 'crack' } | { act: 'melt' }    // the lava: gone, about to be back, back
  | { act: 'wave'; r0: number; r1: number }                  // out from the ship
  | { act: 'throw'; r: number }                              // off their feet, away from it
  | { act: 'scorch'; x: number; y: number; r: number }       // every tick on burning oil
  | { act: 'pall'; x: number; y: number; r: number; ticks: number } // black smoke
  | { act: 'breach' }                                        // a way through the wall
  | { act: 'rubble'; x: number; y: number; size: number };

/** Enough: who brought it down decides where a tower falls */
export const fell = (l: Landmark, tick: number) => {
  l.hp = 0; l.fell = tick;
  l.dir = l.hurt[Team.WEST] >= l.hurt[Team.EAST] ? 1 : -1;
  l.marked = { [Team.WEST]: false, [Team.EAST]: false };
};

/** One tick after it fell. Changes `l`, and says what that does to the field. */
export function crumble(l: Landmark, tick: number, rnd: () => number): LandmarkAct[] {
  const out: LandmarkAct[] = [], t = tick - l.fell;
  const boom = (kind: 'refinery' | 'ship' | 'depot') => out.push({ act: 'blast', x: l.x, y: l.y, r: BOOM[kind], foot: 1.15, hull: 0.75, look: 'fire' });
  switch (l.kind) {
    case 'dam': {
      if (t === FLOOD.from) out.push({ act: 'flood', y0: HORIZON_Y - 60, y1: floodAt(l, tick) });
      else if (t > FLOOD.from && t <= FLOOD.from + FLOOD.run) out.push({ act: 'flood', y0: floodAt(l, tick - 1), y1: floodAt(l, tick) });
      if (t > FLOOD.from + 15 && t < FLOOD.from + FLOOD.run + FLOOD.dry && t % FLOOD.beat === 0) out.push({ act: 'torrent', y1: floodAt(l, tick) - 25 });
      if (t === FLOOD.from + FLOOD.run + FLOOD.dry) out.push({ act: 'drain' });
      break;
    }
    case 'sluice':
      if (t === CRUST.from) out.push({ act: 'crust' });
      if (t === CRUST.from + CRUST.ticks - CRUST.crack) out.push({ act: 'crack' });
      if (t === CRUST.from + CRUST.ticks) out.push({ act: 'melt' });
      break;
    case 'tower':
      if (t === TOPPLE.ticks) {
        for (let d = 26; d <= TOPPLE.reach; d += 26) out.push({ act: 'blast', x: l.x + l.dir * d, y: l.y, r: TOPPLE.half, foot: 1.2, hull: 0.85, look: 'dust' });
        // Rubble to both sides of what is now a road, so it is cover and not a plug
        for (let i = 0; i < 7; i++) out.push({ act: 'rubble', x: l.x + l.dir * (44 + i * 22), y: l.y + (i % 2 ? 1 : -1) * (25 + rnd() * 9), size: 9 + rnd() * 8 });
        out.push({ act: 'breach' });
      }
      break;
    case 'refinery':
      if (t === 1) {
        boom('refinery');
        for (let i = 0; i < 8; i++) { const a = i * 0.785 + rnd() * 0.5, d = i ? 34 + rnd() * 44 : 0; l.pools.push({ x: l.x + Math.cos(a) * d, y: Math.max(HORIZON_Y + 12, Math.min(CANVAS_HEIGHT - 12, l.y + Math.sin(a) * d * 0.8)) }); }
        for (const s of [-1, 0, 1]) out.push({ act: 'pall', x: l.x + s * 62, y: l.y + (rnd() - 0.5) * 30, r: 52, ticks: BLAZE_TICKS });
      }
      if (t === 30 || t === 62) out.push({ act: 'blast', x: l.x + (t === 30 ? 40 : -44), y: l.y + (t === 30 ? 14 : -12), r: 46, foot: 0.9, hull: 0.5, look: 'fire' });
      if (t < BLAZE_TICKS) for (const p of l.pools) out.push({ act: 'scorch', x: p.x, y: p.y, r: 23 });
      break;
    case 'ship':
      if (t === 1) boom('ship');
      if (t > WAVE.from && t <= WAVE.from + WAVE.ticks) out.push({ act: 'wave', r0: waveAt(l, tick - 1), r1: waveAt(l, tick) });
      break;
    case 'depot':
      if (t === 1) {
        boom('depot'); out.push({ act: 'throw', r: THROW_R });
        for (let i = 0; i < DRUMS.n; i++) { const a = rnd() * 6.283, d = 24 + rnd() * 70; l.pools.push({ x: l.x + Math.cos(a) * d, y: l.y + Math.sin(a) * d }); } // one can see where they come down
      }
      for (const [i, p] of l.pools.entries()) if (t === drumAt(i)) out.push({ act: 'blast', x: p.x, y: p.y, r: 25, foot: 0.6, hull: 0.22, look: 'fire' });
      break;
  }
  return out;
}

/** One unit as the computer weighs it up */
export interface Weight { x: number; y: number; team: Team; worth: number }

/**
 * What it is worth to `me` that this goes now: whom of the enemy's it would
 * catch, less whom of mine, and what the change is good for. The computer aims
 * its guns at it from +3 on and stops below 0.
 */
export function appetite(l: Landmark, me: Team, field: Weight[], riverX: (y: number) => number, riverHalf: number): number {
  const dir = me === Team.WEST ? 1 : -1;
  const caught = (x: number, y: number): number => {
    switch (l.kind) {
      case 'dam': return Math.abs(x - riverX(y)) < riverHalf + FLOOD.half + 10 ? 1 : 0;
      case 'tower': return (x - l.x) * dir > 5 && (x - l.x) * dir < TOPPLE.reach + 10 && Math.abs(y - l.y) < TOPPLE.half + 12 ? 1.2 : 0;
      case 'refinery': return Math.hypot(x - l.x, y - l.y) < 90 ? 0.9 : 0;
      case 'ship': return Math.hypot(x - l.x, y - l.y) < 110 ? 1 : 0;
      case 'depot': { const d = Math.hypot(x - l.x, y - l.y); return d < 92 ? 1 : d < THROW_R ? 0.25 : 0; }
      default: return 0;
    }
  };
  let gain = 0, mine = 0, theirs = 0;
  for (const u of field) {
    if (u.team === me) { mine += u.worth; gain -= 1.2 * u.worth * caught(u.x, u.y); }
    else { theirs += u.worth; gain += u.worth * caught(u.x, u.y); }
  }
  const lead = (mine - theirs) / Math.max(6, mine + theirs); // -1..1
  // An open river is for whoever is stronger, broken bridges are for whoever is not
  if (l.kind === 'sluice' || l.kind === 'dam') gain += 9 * lead;
  if (l.kind === 'ship') gain -= 7 * lead;
  return gain;
}

/** Where one can stand: free of the flag, the line and the bridges. The engine says what is free. */
export const spotFor = (kind: LandmarkKind, terrain: TerrainObject[], rnd: () => number, free: (x: number, y: number, room: number, dig?: boolean) => boolean): { x: number; y: number } => {
  const river = terrain.filter(t => t.type === 'river'), mid = CANVAS_WIDTH / 2;
  const at = (y: number) => river.length ? river.reduce((a, b) => Math.abs(a.y - y) < Math.abs(b.y - y) ? a : b).x : mid;
  if (kind === 'dam' || kind === 'sluice') return { x: at(HORIZON_Y), y: HORIZON_Y + 2 };
  if (kind === 'tower') return { x: at(200), y: rnd() < 0.5 ? HORIZON_Y + 58 : CANVAS_HEIGHT - 57 };
  const swing = kind === 'ship' ? 22 : kind === 'refinery' ? 150 : 110;
  const top = rnd() < 0.5;
  // Room all round if there is any; further from the middle, and tighter, if not
  for (let i = 0; i < 900; i++) {
    const x = mid + (rnd() - 0.5) * 2 * swing * (1 + i / 400), up = Math.floor(i / 60) % 2 ? !top : top;
    const deep = 52 + i / 12, y = up ? HORIZON_Y + 38 + rnd() * deep : CANVAS_HEIGHT - 38 - rnd() * deep;
    if (free(x, y, i < 240 ? 44 : i < 480 ? 34 : i < 700 ? 26 : 14)) return { x, y };
  }
  // Never by luck alone: between a shore and a railway the strip may be a step wide.
  // Then a little nearer to the water, and at last where a hill is (the engine levels it).
  for (const [room, dig] of [[14, false], [0, false], [-8, false], [-8, true]] as const) for (let dx = 0; dx <= 90; dx++) for (const x of [mid - dx, mid + dx]) for (const up of [top, !top]) for (let deep = 0; deep < 90; deep += 6) {
    const y = up ? HORIZON_Y + 38 + deep : CANVAS_HEIGHT - 38 - deep;
    if (free(x, y, room, dig)) return { x, y };
  }
  return { x: mid, y: top ? HORIZON_Y + 50 : CANVAS_HEIGHT - 50 };
};
