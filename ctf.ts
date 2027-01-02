// @lat: [[lat.md/battle-systems#Battle systems#Capture the Flag]]
import { CANVAS_HEIGHT, CANVAS_WIDTH, HORIZON_Y } from './constants';
import { CHARGERS } from './gunnery';
import { Team, UnitType, type GameMode, type Unit, type Vector2D } from './types';

// Capture the Flag, pure data-in/data-out: each side's banner stands in front of
// its own edge. A man on foot takes the enemy's by touching it and carries it
// home; three of them win. The engine calls tend() once a tick and does what the
// deeds say, and sends whom errands() names. Distances in px, times in ticks.

export const CTF = {
  edge: 66,      // how far in front of its own edge a banner stands
  wins: 3,
  ticks: 21600,  // 6:00 on the scoreboard clock. A tie goes on until the next one
  reach: 15,     // near enough to take it, bring it back or set it down at home
  room: 34,      // kept clear of trees, rocks, houses and bunkers round the stand
  back: 1200,    // a banner lying about goes home by itself after 20 s on that clock
  pace: 0.9,     // whoever carries it is no faster than that
  lure: 220,     // men go after the enemy's banner from this far,
  mend: 160,     // and after their own when it lies about,
  crew: 5,       // but no more of them than this; the others fight on
};

/** The two modes that are won with flags. No points in them, so nothing that is paid out in points. */
export const flagBattle = (mode: GameMode): boolean => mode === 'flags' || mode === 'ctf';

/** One side's banner. On its stand unless somebody has it (`carrier`) or it lies about (`down`, since which tick). */
export interface Banner { team: Team; home: Vector2D; x: number; y: number; carrier?: string; down?: number }

export const setOut = (): Banner[] => [Team.WEST, Team.EAST].map(team => {
  const home = { x: team === Team.WEST ? CTF.edge : CANVAS_WIDTH - CTF.edge, y: (HORIZON_Y + CANVAS_HEIGHT) / 2 };
  return { team, home, x: home.x, y: home.y };
});

export const stateOfBanner = (b: Banner): 'home' | 'taken' | 'down' => b.carrier ? 'taken' : b.down !== undefined ? 'down' : 'home';

/** Whoever can carry one: everybody on foot but the mortar crew, who have their hands full. */
export const RUNNERS = new Set<UnitType>([...CHARGERS, UnitType.SNIPER, UnitType.ENGINEER, UnitType.MEDIC]);

const off = (b: Vector2D, u: Unit) => Math.hypot(u.position.x - b.x, u.position.y - b.y);
const goHome = (b: Banner) => { b.x = b.home.x; b.y = b.home.y; b.carrier = b.down = undefined; };

export type Deed =
  | { kind: 'taken'; banner: Banner; man: Unit }
  | { kind: 'scored'; banner: Banner; man: Unit }
  | { kind: 'returned'; banner: Banner; man: Unit } // one of its own side touched it
  | { kind: 'dropped'; banner: Banner }             // its carrier is gone
  | { kind: 'lapsed'; banner: Banner };             // nobody came for it in time

/**
 * What happens to the banners this tick; moves them and says so. `ready` tells
 * whether a man stands on the field with his hands free (not in the air, not
 * aboard something). A side may score while its own banner is away: with armies
 * that march by themselves, two carriers would wait for each other for ever.
 */
export const tend = (banners: Banner[], men: Unit[], ready: (u: Unit) => boolean, tick: number): Deed[] => {
  const deeds: Deed[] = [];
  for (const b of banners) {
    if (b.carrier) {
      const man = men.find(u => u.id === b.carrier);
      if (!man) { b.carrier = undefined; b.down = tick; deeds.push({ kind: 'dropped', banner: b }); continue; }
      b.x = man.position.x; b.y = man.position.y;
      const stand = banners.find(o => o.team === man.team)!.home;
      if (ready(man) && off(stand, man) < CTF.reach) { goHome(b); deeds.push({ kind: 'scored', banner: b, man }); }
      continue;
    }
    const near = men.filter(u => RUNNERS.has(u.type) && off(b, u) < CTF.reach && ready(u));
    const own = b.down !== undefined ? near.find(u => u.team === b.team) : undefined;
    if (own) { goHome(b); deeds.push({ kind: 'returned', banner: b, man: own }); continue; }
    const thief = near.find(u => u.team !== b.team && !banners.some(o => o.carrier === u.id));
    if (thief) { b.carrier = thief.id; b.down = undefined; deeds.push({ kind: 'taken', banner: b, man: thief }); }
    else if (b.down !== undefined && tick - b.down >= CTF.back) { goHome(b); deeds.push({ kind: 'lapsed', banner: b }); }
  }
  return deeds;
};

/**
 * Who has an errand, and where to: the carrier home, whatever his orders are, and
 * the few nearest to a banner that is there for the taking. Their own comes
 * first, for both sides, or the order of the list would favour one of them.
 */
export const errands = (banners: Banner[], men: Unit[], free: (u: Unit) => boolean): Map<string, Vector2D> => {
  const jobs = new Map<string, Vector2D>();
  for (const b of banners) {
    const man = b.carrier && men.find(u => u.id === b.carrier);
    if (man) jobs.set(man.id, banners.find(o => o.team === man.team)!.home);
  }
  for (const own of [true, false]) for (const b of banners) {
    if (b.carrier || (own && b.down === undefined)) continue;
    const at = { x: b.x, y: b.y }, far = own ? CTF.mend : CTF.lure;
    men.filter(u => (u.team === b.team) === own && CHARGERS.has(u.type) && !jobs.has(u.id) && off(b, u) < far && free(u))
      .sort((p, q) => off(b, p) - off(b, q)).slice(0, CTF.crew).forEach(u => jobs.set(u.id, at));
  }
  return jobs;
};
