// @lat: [[lat.md/battle-systems#Battle systems#The forces of nature]]
// Forces of nature: once in a while the battlefield itself takes a hand. Every
// map has one, it is announced, it is on nobody's side, and there is something
// to do about it. Pure data in, data out, like goldTrain.ts: the engine
// (GameCanvas) keeps the state, applies the blows and tells everybody;
// components/Forces.tsx draws it.
//
// This is sim state. Random numbers come from the stream the engine hands in.

import { MapType, Team } from './types';
import { CANVAS_HEIGHT, CANVAS_WIDTH, HORIZON_Y } from './constants';

export type ForceKind = 'twister' | 'gas' | 'worm' | 'kraken' | 'avalanche' | 'eruption' | 'flare';

export const FORCE_OF: Record<MapType, ForceKind> = {
  [MapType.COUNTRYSIDE]: 'twister',
  [MapType.URBAN]: 'gas',
  [MapType.DESERT]: 'worm',
  [MapType.ARCHIPELAGO]: 'kraken',
  [MapType.WINTER]: 'avalanche',
  [MapType.VOLCANO]: 'eruption',
  [MapType.MOON]: 'flare',
};

/** What it is called, and what to do about it: the callout and the chip under the scoreboard */
export const FORCE_TEXT: Record<ForceKind, { name: string; icon: string; advice: string; gone: string }> = {
  twister:   { name: 'Twister',   icon: '🌪️', advice: 'Get out of its way: it throws men and grounds aircraft', gone: 'The twister has blown itself out' },
  gas:       { name: 'Gas main',  icon: '💥', advice: 'The street is about to blow. Off the marks!', gone: 'The gas is shut off' },
  worm:      { name: 'Sandworm',  icon: '🪱', advice: 'It hears what moves. Stand still, or get on a hill', gone: 'The worm has gone back to the deep' },
  kraken:    { name: 'Kraken',    icon: '🐙', advice: 'It goes for the bridge. Guns drive it off, for a bounty', gone: 'The kraken sinks back into the strait' },
  avalanche: { name: 'Avalanche', icon: '🏔️', advice: 'Clear the slope! Whoever it catches is buried', gone: 'The snow has settled' },
  eruption:  { name: 'Eruption',  icon: '🌋', advice: 'Lava bombs! Nobody stands on a ring, and the ground burns after', gone: 'The mountain calms down' },
  flare:     { name: 'Solar flare', icon: '☀️', advice: 'Every engine in the sun will stop. Machines into the shade, men carry on', gone: 'The sun has settled: engines restart' },
};

export const FORCE_FIRST = 5600;              // 75 s into the battle
export const FORCE_GAP = 5800, FORCE_GAP_SPREAD = 2400; // 77 to 109 s from the end of one to the next
export const FORCE_WARN = 600;                // 8 s of warning
export const KRAKEN_HP = 2400, KRAKEN_BOUNTY = 300;

/** A blow that has been announced: where, and at which tick it lands */
export interface Spot { x: number; y: number; at: number }

export interface Force {
  kind: ForceKind;
  born: number;  // the warning starts
  live: number;  // it is there
  end: number;
  x: number; y: number;                     // where it is now
  a: number; b: number; c: number;          // the numbers of its path, whatever that is for its kind
  spots: Spot[];                            // still to come, soonest first
  pools: Spot[];                            // lava on the ground; `at` is when it has gone cold
  done: number;                             // blows struck
  last: Spot | null;                        // the latest of them
  hp: number;                               // the kraken's
  hurt: Record<Team, number>;               // who took it (the engine counts the hits)
}

/** One ground unit as a force of nature sees it */
export interface Mark { x: number; y: number; vx: number; vy: number; foot: boolean; moving: boolean; safe: boolean }
export interface Field { marks: Mark[]; bridges: { x: number; y: number; broken: boolean }[]; dry: (x: number, y: number) => boolean }

export type Act =
  // One blow. foot and hull are shares of full health at its centre
  | { act: 'strike'; x: number; y: number; r: number; foot: number; hull: number; bridge: number; look: 'worm' | 'slam' | 'gas' | 'bomb' }
  | { act: 'twist'; x: number; y: number; r: number }                       // every tick under the funnel
  | { act: 'bury'; x0: number; x1: number; y0: number; y1: number }         // the front of the snow passed over this
  | { act: 'scorch'; x: number; y: number; r: number }                      // every tick on a pool of lava
  | { act: 'jam'; to: number }                                              // every tick the sun burns: engines in the open, down to this y
  | { act: 'driven'; team: Team | null };                                   // the kraken has had enough

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const near = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);

export const TWISTER_R = 44, TWISTER_TICKS = 1050;
export const SNOW_HALF = 95, SNOW_FROM = HORIZON_Y - 30, SNOW_TO = CANVAS_HEIGHT - 45, SNOW_TICKS = 230;
export const BOMB_FLIGHT = 150;
const GAS_SPOTS = 9, GAS_STEP = 38, BOMBS = 14, BOMB_STEP = 52;
export const WORM_R = 36, SLAM_R = 27, REACH = 128, POOL_R = 21;
/** The flare comes over the field from the horizon, and stays this long */
export const FLARE_SWEEP = 90, FLARE_TICKS = 640;
const POOL_TICKS = 420, WORM_FUSE = 85, SLAM_FUSE = 75;

/** Where the twister is at a tick; past its ends as well, which is how it comes and goes */
export const twisterAt = (f: Force, tick: number) => {
  const p = (tick - f.live) / TWISTER_TICKS;
  return { x: clamp(f.a + f.b * Math.sin(p * f.c + f.a), 40, CANVAS_WIDTH - 40), y: HORIZON_Y - 50 + p * (CANVAS_HEIGHT - HORIZON_Y + 110) };
};
/** How far down the slope the snow has come */
export const snowAt = (f: Force, tick: number) => SNOW_FROM + clamp((tick - f.live) / SNOW_TICKS, 0, 1) * (SNOW_TO - SNOW_FROM);

/** How far down the field the flare shines; nowhere before it is there */
export const flareAt = (f: Force, tick: number) => HORIZON_Y - 40 + Math.max(0, tick - f.live) / FLARE_SWEEP * (CANVAS_HEIGHT - HORIZON_Y + 80);

/**
 * What a side that pays attention does about it. `dir` is the way the unit is
 * headed (1 east, -1 west): walk on, wait for it to pass, or step back.
 * The computer's units ask, as often as its difficulty reads the field at all;
 * a player's units do what they are told. `shaded`: an engine the sun cannot see.
 */
export function heed(f: Force, tick: number, x: number, y: number, dir: number, shaded = false): 'go' | 'stand' | 'back' {
  if (f.kind === 'flare') return shaded && tick > f.live - 150 ? 'stand' : 'go';
  if (f.kind === 'worm') return tick > f.live && near(f, { x, y }) < 120 ? 'stand' : 'go';
  const zones: { x: number; half: number }[] =
    f.kind === 'twister' ? (Math.abs(f.y - y) < 120 ? [{ x: twisterAt(f, Math.max(tick, f.live) + 60).x, half: TWISTER_R + 18 }] : [])
    : f.kind === 'avalanche' ? (tick < f.live + SNOW_TICKS && y > snowAt(f, tick) - 5 ? [{ x: f.a, half: SNOW_HALF + 8 }] : [])
    : f.spots.filter(s => Math.abs(s.y - y) < 44 && s.at - tick < 260).map(s => ({ x: s.x, half: 46 }));
  for (const z of zones) {
    const ahead = (z.x - x) * dir;
    if (Math.abs(ahead) < z.half) return ahead < 0 ? 'go' : 'back';
    if (ahead > 0 && ahead < z.half + 30) return 'stand';
  }
  return 'go';
}

/** Something is coming. Null if there is nothing here for it (no bridge left to go for). */
export function raise(kind: ForceKind, tick: number, rnd: () => number, field: Field): Force | null {
  const live = tick + FORCE_WARN;
  const f: Force = {
    kind, born: tick, live, end: live, x: CANVAS_WIDTH / 2, y: HORIZON_Y, a: 0, b: 0, c: 0,
    spots: [], pools: [], done: 0, last: null, hp: 0, hurt: { [Team.WEST]: 0, [Team.EAST]: 0 },
  };
  // It comes where the crowd is, give or take: a force nobody stands in the way of is only weather
  const crowd = thickest(field.marks, 85, () => 1) ?? { x: CANVAS_WIDTH / 2, y: (HORIZON_Y + CANVAS_HEIGHT) / 2 };
  if (kind === 'twister') {
    f.a = clamp(crowd.x + (rnd() - 0.5) * 130, 210, CANVAS_WIDTH - 210); f.b = 60 + rnd() * 70; f.c = 4 + rnd() * 3;
    f.end = live + TWISTER_TICKS;
    Object.assign(f, twisterAt(f, live));
  } else if (kind === 'avalanche') {
    f.a = f.x = clamp(crowd.x + (rnd() - 0.5) * 120, 170, CANVAS_WIDTH - 170);
    f.end = live + SNOW_TICKS + 60;
  } else if (kind === 'gas') {
    // One street from end to end, and it goes up like a fuse
    const y = clamp(crowd.y + (rnd() - 0.5) * 60, HORIZON_Y + 45, CANVAS_HEIGHT - 45), tilt = (rnd() - 0.5) * 60, back = rnd() < 0.5;
    for (let i = 0; i < GAS_SPOTS; i++) {
      const k = back ? GAS_SPOTS - 1 - i : i;
      f.spots.push({ x: 100 + k * 75 + (rnd() - 0.5) * 18, y: clamp(y + tilt * (k / (GAS_SPOTS - 1) - 0.5) + (rnd() - 0.5) * 16, HORIZON_Y + 20, CANVAS_HEIGHT - 20), at: live + i * GAS_STEP });
    }
    f.end = live + GAS_SPOTS * GAS_STEP + 40;
  } else if (kind === 'worm') {
    f.x = 200 + rnd() * (CANVAS_WIDTH - 400); f.y = rnd() < 0.5 ? HORIZON_Y + 12 : CANVAS_HEIGHT - 12;
    f.a = live;            // it listens from then on
    f.end = live + 2100;
  } else if (kind === 'kraken') {
    const up = field.bridges.filter(b => !b.broken);
    if (!up.length) return null;
    const busy = (b: { x: number; y: number }) => field.marks.reduce((n, m) => n + (near(m, b) < 120 ? 1 : 0), 0) + rnd() * 1.5;
    const b = up.map(q => ({ q, n: busy(q) })).sort((p, q) => q.n - p.n)[0].q;
    f.y = b.y + (b.y > (HORIZON_Y + CANVAS_HEIGHT) / 2 ? -54 : 54);
    const wet = Array.from({ length: 31 }, (_, i) => b.x - 60 + i * 4).filter(x => !field.dry(x, f.y)); // midstream
    f.x = wet.length ? wet.reduce((s, x) => s + x, 0) / wet.length : b.x;
    f.a = b.x; f.b = b.y;
    f.hp = KRAKEN_HP;
    f.end = live + 1250;
  } else if (kind === 'flare') {
    f.end = live + FLARE_TICKS;
  } else {
    f.a = live;            // the next bomb
    f.end = live + BOMBS * BOMB_STEP + BOMB_FLIGHT + POOL_TICKS;
  }
  return f;
}

// Where the most is standing (or, for the worm, moving) within `r` of a mark
const thickest = (marks: Mark[], r: number, weight: (m: Mark) => number): (Mark & { n: number }) | null => {
  let best: (Mark & { n: number }) | null = null;
  for (const m of marks) {
    if (!weight(m)) continue;
    let n = 0;
    for (const o of marks) if (near(m, o) < r) n += weight(o);
    if (!best || n > best.n) best = { ...m, n };
  }
  return best;
};
// Where it will be if it just walks on: the ring lies ahead of it, so stopping is an answer
const ahead = (m: Mark, ticks: number) => ({ x: clamp(m.x + m.vx * ticks, 30, CANVAS_WIDTH - 30), y: clamp(m.y + m.vy * ticks, HORIZON_Y + 12, CANVAS_HEIGHT - 12) });

/** One tick of it. Changes `f`, and says what that does to the field. */
export function step(f: Force, tick: number, rnd: () => number, field: Field): Act[] {
  const out: Act[] = [];
  const land = (r: number, foot: number, hull: number, bridge: number, look: 'worm' | 'slam' | 'gas' | 'bomb') => {
    while (f.spots.length && f.spots[0].at <= tick) {
      const s = f.spots.shift()!;
      f.last = s; f.done++;
      out.push({ act: 'strike', x: s.x, y: s.y, r, foot, hull, bridge, look });
      if (look === 'bomb') f.pools.push({ x: s.x, y: s.y, at: tick + POOL_TICKS });
    }
  };
  switch (f.kind) {
    case 'twister':
      Object.assign(f, twisterAt(f, Math.max(tick, f.live)));
      if (tick >= f.live) out.push({ act: 'twist', x: f.x, y: f.y, r: TWISTER_R });
      break;
    case 'avalanche':
      if (tick >= f.live && tick <= f.live + SNOW_TICKS) {
        const y0 = f.y = snowAt(f, tick - 1), y1 = snowAt(f, tick);
        out.push({ act: 'bury', x0: f.a - SNOW_HALF, x1: f.a + SNOW_HALF, y0: tick === f.live ? y0 - 40 : y0, y1 });
        f.y = y1;
      }
      break;
    case 'gas':
      if (f.spots.length) { f.x = f.spots[0].x; f.y = f.spots[0].y; }
      land(40, 0.9, 0.42, 0, 'gas');
      break;
    case 'worm': {
      land(WORM_R, 1.05, 0.62, 0, 'worm');
      if (f.last?.at === tick) { f.a = tick + 230; if (f.done >= 3) f.end = tick + 220; }
      if (tick < f.a || f.spots.length || f.end - tick < 230) break;
      const prey = thickest(field.marks, 52, m => m.moving && !m.safe ? (m.foot ? 1 : 3) : 0);
      if (!prey) { // nobody moves: it circles, and gives up in the end
        const w = tick * 0.011;
        f.x = clamp(f.x + Math.cos(w) * 0.7, 40, CANVAS_WIDTH - 40); f.y = clamp(f.y + Math.sin(w) * 0.5, HORIZON_Y + 12, CANVAS_HEIGHT - 12);
        break;
      }
      const d = near(prey, f);
      if (d < 40) { Object.assign(f, ahead(prey, WORM_FUSE)); f.spots.push({ x: f.x, y: f.y, at: tick + WORM_FUSE }); }
      else { const v = Math.min(1.9, d); f.x += (prey.x - f.x) / d * v; f.y += (prey.y - f.y) / d * v; }
      break;
    }
    case 'kraken': {
      if (tick < f.live) break;
      land(SLAM_R, 1.05, 0.5, 115, 'slam');
      if (f.hp <= 0) {
        f.spots = []; f.end = tick;
        out.push({ act: 'driven', team: f.hurt[Team.WEST] === f.hurt[Team.EAST] ? null : f.hurt[Team.WEST] > f.hurt[Team.EAST] ? Team.WEST : Team.EAST });
        break;
      }
      if (!f.spots.length && f.end - tick > 160 && (tick - f.live) % 130 === 40) {
        const prey = thickest(field.marks.filter(m => near(m, f) < REACH), 30, m => m.foot ? 1 : 2.5);
        // Every other blow is for the bridge, whoever stands around
        const at = prey && f.done % 2 === 0 ? ahead(prey, SLAM_FUSE) : { x: f.a + (rnd() - 0.5) * 50, y: f.b };
        f.spots.push({ x: at.x, y: at.y, at: tick + SLAM_FUSE });
      }
      break;
    }
    case 'flare':
      f.y = Math.min(CANVAS_HEIGHT + 40, flareAt(f, tick));
      if (tick >= f.live) out.push({ act: 'jam', to: f.y });
      break;
    case 'eruption':
      if (tick >= f.a && tick < f.live + BOMBS * BOMB_STEP) {
        f.a += BOMB_STEP;
        // Two in three are meant for somebody, the rest fall where they fall
        const at = field.marks.length && rnd() < 0.66 ? field.marks[Math.floor(rnd() * field.marks.length)] : null, m = at && ahead(at, BOMB_FLIGHT);
        for (let i = 0; i < 8; i++) {
          const x = clamp(m ? m.x + (rnd() - 0.5) * 46 : 90 + rnd() * (CANVAS_WIDTH - 180), 30, CANVAS_WIDTH - 30);
          const y = clamp(m ? m.y + (rnd() - 0.5) * 46 : HORIZON_Y + 25 + rnd() * (CANVAS_HEIGHT - HORIZON_Y - 50), HORIZON_Y + 12, CANVAS_HEIGHT - 12);
          if (!field.dry(x, y)) continue;
          f.spots.push({ x, y, at: tick + BOMB_FLIGHT });
          break;
        }
      }
      land(34, 0.9, 0.36, 0, 'bomb');
      f.pools = f.pools.filter(p => p.at > tick);
      for (const p of f.pools) out.push({ act: 'scorch', x: p.x, y: p.y, r: POOL_R });
      break;
  }
  return out;
}
