// @lat: [[lat.md/cpu-ai#CPU opponent#Assaults]]
import { CANVAS_HEIGHT, CANVAS_WIDTH, HORIZON_Y, UNIT_CONFIG } from './constants';
import { gap } from './gunnery';
import { Team, UnitType, type Unit } from './types';

// The computer's assaults, pure data-in/data-out; the engine applies them (the
// CPU block of the tick in GameCanvas). A computer commander used to send
// whatever it had just bought up the field by itself, so its army arrived one by
// one and died one by one. Now it picks the lane where its enemy is thinnest,
// says so, gathers its fighters there and sends them in together, with whistles.
// The announcement is the player's chance: dig in there, shell the crowd while it
// stands about, or go where the crowd came from.

export const ASSAULT = {
  gather: 600,            // ticks between the announcement and the whistle: eight seconds
  push: 900,              // and twelve in which this side neither digs in nor falls back
  surge: 8000,            // ms of rally that come with the whistle, free, as in a counter-offensive
  retry: 300,             // not enough men, or busy: look again after four seconds
  men: 6, value: 300,     // fewer than that would only be a sacrifice
  reach: 260,             // how far off a unit is still called in
  charge: 170,            // how close the enemy has to be for the men to start running
  broken: 0.3,            // so few left, and it was beaten off
};
export const LANES = ['at the top', 'in the middle', 'at the bottom'] as const;
/** Who goes along. Guns, medics and aircraft go about their own business. */
const JOINS = new Set<UnitType>([UnitType.SOLDIER, UnitType.SPECIAL_FORCES, UnitType.FLAMETHROWER, UnitType.AIRBORNE, UnitType.TANK, UnitType.MAMMOTH, UnitType.APC, UnitType.JEEP]);

export interface Assault { phase: 'wait' | 'gather' | 'push'; until: number; lane: 0 | 1 | 2; x: number; y: number; men: Unit[] }
export const idle = (until: number): Assault => ({ phase: 'wait', until, lane: 1, x: 0, y: 0, men: [] });

const laneY = (lane: number) => HORIZON_Y + 50 + (CANVAS_HEIGHT - HORIZON_Y - 100) * (2 * lane + 1) / 6;
const costOf = (u: Unit): number => (UNIT_CONFIG[u.type] as any).cost / (u.type === UnitType.SOLDIER ? 3 : 1);
const upField = (me: Team, x: number) => me === Team.WEST ? x : CANVAS_WIDTH - x;

/** Fit to go: a fighter, not shot to pieces, and nobody at its throat. */
export const fit = (u: Unit, foes: Unit[]): boolean =>
  JOINS.has(u.type) && u.health > u.maxHealth * 0.35 && !u.boarded && !u.byHand && !foes.some(f => gap(u, f) < 130);

/** Where to gather and with whom, or null if it is not worth it. `foes` without the mines: it cannot see those. */
export const plan = (me: Team, mine: Unit[], foes: Unit[]): Pick<Assault, 'lane' | 'x' | 'y' | 'men'> | null => {
  const able = mine.filter(u => fit(u, foes));
  if (able.length < ASSAULT.men) return null;
  const mean = (f: (u: Unit) => number) => able.reduce((s, u) => s + f(u), 0) / able.length;
  // On its own half, level with where most of them are already
  const depth = Math.max(80, Math.min(CANVAS_WIDTH / 2 - 60, mean(u => upField(me, u.position.x))));
  const x = me === Team.WEST ? depth : CANVAS_WIDTH - depth;
  // The thinnest lane, unless everybody would have to cross the field for it
  const weight = [0, 1, 2].map(l =>
    foes.reduce((s, f) => s + (Math.abs(f.position.y - laneY(l)) < 60 ? costOf(f) * (f.type === UnitType.BUNKER ? 2 : 1) : 0), 0) + mean(u => Math.abs(u.position.y - laneY(l))) * 1.5);
  const lane = weight.indexOf(Math.min(...weight)) as 0 | 1 | 2, y = laneY(lane);
  const men = able.filter(u => gap(u, { position: { x, y } }) < ASSAULT.reach);
  return men.length >= ASSAULT.men && men.reduce((s, u) => s + costOf(u), 0) >= ASSAULT.value ? { lane, x, y, men } : null;
};

/**
 * His place in the crowd: five abreast, the next rank behind them. Whoever is
 * further up the field already waits there and only moves over: walking back to
 * the others gave away the ground they had taken.
 */
export const placeOf = (a: Pick<Assault, 'x' | 'y'>, me: Team, i: number, u: Unit) => {
  const x = a.x - (me === Team.WEST ? 1 : -1) * Math.floor(i / 5) * 18;
  return { x: upField(me, u.position.x) > upField(me, x) ? u.position.x : x, y: a.y + (i % 5 - 2) * 17 };
};

/** Who of them is still in it: alive, or already through. */
export const stillUp = (a: Assault): number => a.men.filter(u => u.health > 0 || u.scored).length;
export const beaten = (a: Assault): boolean => a.phase !== 'wait' && stillUp(a) <= a.men.length * ASSAULT.broken;
