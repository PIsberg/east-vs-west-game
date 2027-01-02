// @lat: [[lat.md/units#Units#Upgrades]]
import { Team, UnitType } from './types';
import { UNIT_CONFIG } from './constants';

// Upgrades: for money a side makes one kind of unit better for the rest of the battle,
// those in the field and those still to come. Everything one can buy has three steps.
//
// Pure data-in/data-out, like warCards.ts: the engine keeps the levels (sim state, in the
// checksum) and reads `gainAt` where a number is committed, never by changing UNIT_CONFIG.
// What a step does is said once, in its `gain`: the shop's text is made out of it (`tell`).

/** What a kind of unit has gained. Factors, except for the last three */
export interface Gain {
  hp: number; damage: number; speed: number;
  reload: number;   // of the time between two shots: less is better
  work: number;     // what a medic heals and an engineer mends, per go
  blast: number;    // how far it reaches: a blast, a beam, a cloud
  last: number;     // how long a beam or a cloud stays
  rearm: number;    // of the time until Air Command is ready again
  hull: number;     // what the plane that brings it can take
  row: number;      // so many more tank obstacles to a row
  supplies: number; // ms of Rally Horn for whoever gets out
  mercy: number;    // the share of their health one's own keep under one's own bomb
}
const STOCK: Gain = { hp: 1, damage: 1, speed: 1, reload: 1, work: 1, blast: 1, last: 1, rearm: 1, hull: 1, row: 0, supplies: 0, mercy: 0 };
const ADDS: (keyof Gain)[] = ['row', 'supplies', 'mercy'];

export interface Step { name: string; gain: Partial<Gain> }
type Track = [Step, Step, Step];
const step = (name: string, gain: Partial<Gain>): Step => ({ name, gain });

const VESTS = step('Flak vests', { hp: 1.3 }), PLATES = step('Extra plates', { hp: 1.3 }), CREWS = step('Ground crews', { rearm: 0.75 }), ARMORED = step('Armored planes', { hull: 1.6 });
const FOOT: Track = [VESTS, step('Better rounds', { damage: 1.25 }), step('Drill', { reload: 0.8, speed: 1.1 })];
const HULL: Track = [PLATES, step('Hardened shells', { damage: 1.25 }), step('Autoloader and engine', { reload: 0.8, speed: 1.12 })];
const WINGS: Track = [step('Armored cockpit', { hp: 1.3 }), step('Heavier ordnance', { damage: 1.25 }), step('New turbines', { reload: 0.8, speed: 1.1 })];
const MINE: Track = [step('Bigger charge', { damage: 1.25 }), step('Wide blast', { blast: 1.25 }), step('Double charge', { damage: 1.25 })];

const TRACKS: Partial<Record<UnitType, Track>> = {
  [UnitType.SOLDIER]: FOOT,
  [UnitType.SNIPER]: [VESTS, step('Match rounds', { damage: 1.25 }), step('Quick bolt', { reload: 0.75 })],
  [UnitType.SPECIAL_FORCES]: FOOT,
  [UnitType.FLAMETHROWER]: [step('Asbestos coats', { hp: 1.3 }), step('Thicker fuel', { damage: 1.25 }), step('Lighter tanks', { speed: 1.25 })],
  [UnitType.MEDIC]: [VESTS, step('Field dressings', { work: 1.4 }), step('On the double', { speed: 1.25 })],
  [UnitType.ENGINEER]: [VESTS, step('Power tools', { work: 1.4 }), step('On the double', { speed: 1.25 })],
  [UnitType.MORTAR]: [VESTS, step('Heavy bombs', { damage: 1.25 }), step('Drill', { reload: 0.8, speed: 1.1 })],
  [UnitType.MINE_PERSONAL]: MINE,
  [UnitType.JEEP]: [PLATES, step('Heavy machine gun', { damage: 1.25 }), step('Tuned engine', { reload: 0.85, speed: 1.15 })],
  [UnitType.TRANSPORT]: [PLATES, step('Supplies aboard', { supplies: 8000 }), step('Tuned engine', { speed: 1.25 })],
  [UnitType.TANK]: HULL,
  [UnitType.MAMMOTH]: HULL,
  [UnitType.TESLA]: [PLATES, step('Bigger coil', { damage: 1.25 }), step('Second generator', { reload: 0.8, speed: 1.1 })],
  [UnitType.APC]: HULL,
  [UnitType.ARTILLERY]: [step('Gun shield', { hp: 1.4 }), step('Heavy shells', { damage: 1.25 }), step('Drilled crew', { reload: 0.8, speed: 1.15 })],
  [UnitType.ROCKET_LAUNCHER]: [step('Armored cab', { hp: 1.4 }), step('Heavy warheads', { damage: 1.25 }), step('Loading crane', { reload: 0.8, speed: 1.1 })],
  [UnitType.ANTI_AIR]: [PLATES, step('Proximity fuses', { damage: 1.25 }), step('Radar laying', { reload: 0.8, speed: 1.1 })],
  [UnitType.MINE_TANK]: MINE,
  [UnitType.OBSTACLE]: [step('Thicker steel', { hp: 1.3 }), step('Longer rows', { row: 1 }), step('Dug in deep', { hp: 1.3 })],
  [UnitType.BUNKER]: [step('Thicker walls', { hp: 1.3 }), step('Heavy machine guns', { damage: 1.25 }), step('Belt feed', { reload: 0.75 })],
  [UnitType.GUNBOAT]: [PLATES, step('Hardened shells', { damage: 1.25 }), step('Autoloader', { reload: 0.75 })],
  [UnitType.HELICOPTER]: WINGS,
  [UnitType.FIGHTER]: WINGS,
  [UnitType.DRONE]: [step('Tougher frame', { hp: 1.3 }), step('Heavier bombs', { damage: 1.25 }), step('Bigger rotors', { reload: 0.8, speed: 1.1 })],
  [UnitType.AIRBORNE]: [VESTS, step('Better rounds', { damage: 1.25 }), CREWS],
  [UnitType.SMOKE]: [step('More canisters', { last: 1.25 }), step('Wider cloud', { blast: 1.2 }), step('Slow burners', { last: 1.25 })],
  [UnitType.AIRSTRIKE]: [ARMORED, step('Thicker fuel', { damage: 1.25 }), CREWS],
  [UnitType.MISSILE_STRIKE]: [ARMORED, step('Bigger warheads', { damage: 1.2 }), CREWS],
  [UnitType.CRUISE]: [step('Bigger warhead', { damage: 1.2 }), step('Wide blast', { blast: 1.2 }), step('Loading crews', { rearm: 0.75 })],
  [UnitType.GUNSHIP]: [ARMORED, step('Bigger shells', { damage: 1.2 }), CREWS],
  [UnitType.SATELLITE]: [step('Second mirror', { damage: 1.2 }), step('Wider beam', { blast: 1.2 }), step('Bigger cells', { last: 1.3 })],
  [UnitType.NUKE]: [ARMORED, CREWS, step('Shelters', { mercy: 0.5 })],
};

export const UPGRADE = {
  max: 3,
  // What the first step costs: a bit, and a share of the unit's price. A man or a machine a third
  // better is worth about a sixth more of them (Lanchester), so a step pays for itself once one
  // spends six times its price on the kind after it
  base: 40, share: 0.5, cap: 400,
  steps: [1, 1.4, 1.8],
  // The computer: how many times a step's price it must have spent on the kind before, and
  // what it keeps back for the next unit
  proven: 2.5, reserve: 120,
};

/** The three steps of a kind, or nothing for what is not for sale */
export const stepsOf = (type: UnitType): Track | undefined => TRACKS[type];
export const upgradable = Object.keys(TRACKS) as UnitType[];

// Worked out once: the tick asks for these for every unit
const GAINS: Partial<Record<UnitType, Gain[]>> = {};
for (const type of upgradable) {
  const at = [STOCK];
  for (const s of TRACKS[type]!) {
    const g = { ...at[at.length - 1] };
    for (const [k, v] of Object.entries(s.gain) as [keyof Gain, number][]) g[k] = ADDS.includes(k) ? g[k] + v : g[k] * v;
    at.push(g);
  }
  GAINS[type] = at;
}
/** What a kind is at a level, all its steps together */
export const gainAt = (type: UnitType, level = 0): Gain => GAINS[type]?.[level] ?? STOCK;

/** What the next step costs, or null when there is none */
export function upgradePrice(type: UnitType, level = 0): number | null {
  if (!TRACKS[type] || level >= UPGRADE.max) return null;
  return Math.round((UPGRADE.base + UPGRADE.share * Math.min(UPGRADE.cap, (UNIT_CONFIG[type] as { cost: number }).cost)) * UPGRADE.steps[level] / 5) * 5;
}

const pct = (k: number) => Math.round(Math.abs(k - 1) * 100) + '%';
const SAYS: Record<keyof Gain, (v: number) => string> = {
  hp: v => `+${pct(v)} health`, damage: v => `+${pct(v)} damage`, speed: v => `+${pct(v)} speed`,
  reload: v => `${pct(v)} less time to reload`, work: v => `${pct(v)} more with every go`,
  blast: v => `${pct(v)} wider`, last: v => `lasts ${pct(v)} longer`,
  rearm: v => `Air Command is ready ${pct(v)} sooner after it`, hull: v => `the plane can take ${pct(v)} more`,
  row: () => 'one more in every row', supplies: v => `whoever gets out is faster for ${v / 1000}s`,
  mercy: v => `your own come through it with ${Math.round(v * 100)}% of their health`,
};
/** What a step does, in words */
export const tell = (s: Step): string => (Object.entries(s.gain) as [keyof Gain, number][]).map(([k, v]) => SAYS[k](v)).join(', ');

/**
 * What a computer with so much money would upgrade next, or null. It goes by what it has
 * bought so far, which is the best guess at what it will buy: `spent` is dollars per kind.
 */
export function wish(spent: Partial<Record<UnitType, number>>, levels: Partial<Record<UnitType, number>>, money: number, may: (t: UnitType) => boolean): UnitType | null {
  let best: UnitType | null = null, most = UPGRADE.proven;
  for (const type of upgradable) {
    const price = upgradePrice(type, levels[type]);
    if (price === null || money < price + UPGRADE.reserve || !may(type)) continue;
    const worth = (spent[type] ?? 0) / price;
    if (worth > most) { most = worth; best = type; }
  }
  return best;
}

export type Levels = Record<Team, Partial<Record<UnitType, number>>>;
