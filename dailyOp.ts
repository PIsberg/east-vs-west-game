// @lat: [[lat.md/modes#Modes#The Daily Operation]]
import { MapType, Team, UnitType, type GameMode } from './types';
import type { CpuPersonaId } from './components/GameCanvas';
import type { WarCardId } from './warCards';
import { mulberry32, deriveSeed, DOMAIN_DAILY } from './utils/rng';

// The Daily Operation: one battle a day, the same for everyone. The UTC date is
// the only input, so there is no server and nothing to download; the seed also
// fixes terrain and weather. Pure data in, data out, like campaign.ts.

/** A piece of war gear both sides start with, or a rule both sides fight under */
export interface Twist {
  id: string;
  text: string;
  gear?: WarCardId;
  banned?: UnitType[];
  money?: number;
  fog?: boolean;
  asymmetry?: boolean;
}

const AIR = [
  UnitType.HELICOPTER, UnitType.FIGHTER, UnitType.DRONE, UnitType.AIRBORNE, UnitType.AIRSTRIKE,
  UnitType.MISSILE_STRIKE, UnitType.CRUISE, UnitType.GUNSHIP, UnitType.NUKE,
];
const DUG_IN = [UnitType.BUNKER, UnitType.TESLA, UnitType.ARTILLERY, UnitType.MORTAR, UnitType.GUNBOAT, UnitType.MINE_TANK, UnitType.MINE_PERSONAL, UnitType.OBSTACLE];

const GEAR: Twist[] = [
  { id: 'titans', text: 'Both sides open with a Colossus', gear: 'colossus' },
  { id: 'steel-rain', text: 'Shells rain on both armies', gear: 'steelrain' },
  { id: 'veterans', text: 'Every recruit arrives with a star', gear: 'cadre' },
  { id: 'crowds', text: 'Rifle squads are four strong', gear: 'conscription' },
  { id: 'survivors', text: 'Destroyed vehicles leave 2 riflemen', gear: 'bailout' },
  { id: 'hurry', text: 'Ground forces move 15% faster', gear: 'blitz' },
];
const RULES: Twist[] = [
  { id: 'grounded', text: 'No aircraft, no air strikes', banned: AIR },
  { id: 'open-war', text: 'No bunkers, guns, mines or obstacles', banned: DUG_IN },
  { id: 'rich', text: 'Triple starting funds', money: 3 },
  { id: 'broke', text: 'A third of the starting funds', money: 1 / 3 },
  { id: 'fog', text: 'Fog of war', fog: true },
  { id: 'asymmetric', text: 'Asymmetric armies', asymmetry: true },
];
const FIRST = ['Iron', 'Silent', 'Burning', 'Northern', 'Crimson', 'Broken', 'Midnight', 'Golden', 'Rolling', 'Bitter', 'Copper', 'Restless'];
const SECOND = ['Badger', 'Thunder', 'Harvest', 'Lantern', 'Anvil', 'Falcon', 'River', 'Hammer', 'Orchard', 'Wolf', 'Bridge', 'Comet'];
const MAPS = Object.values(MapType) as MapType[];
const FOES: CpuPersonaId[] = ['balanced', 'ivan', 'anna', 'kenji', 'frederick'];

const DAY = 86_400_000;
const DAY_ONE = Date.UTC(2026, 11, 24) / DAY;

export interface DailyOp {
  no: number;          // 1 on the first day; also what a run of days counts
  name: string;
  seed: number;
  map: MapType;
  mode: Exclude<GameMode, 'flags' | 'ctf'>;
  persona: CpuPersonaId;
  twists: Twist[];
  gear: WarCardId;
  banned: UnitType[];
  money: number;
  fog: boolean;
  asymmetry: boolean;
}

export function dailyOp(nowMs: number): DailyOp {
  const no = Math.floor(nowMs / DAY) - DAY_ONE + 1;
  const rnd = mulberry32(deriveSeed(no, DOMAIN_DAILY));
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
  // Maps rotate in shuffled blocks of all of them, so none repeats two days
  // running within a block and a week sees every one
  const block = mulberry32(deriveSeed(Math.floor((no - 1) / MAPS.length), DOMAIN_DAILY + 1));
  const order = [...MAPS];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(block() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const gear = pick(GEAR), rule = pick(RULES);
  return {
    no, name: `${pick(FIRST)} ${pick(SECOND)}`, seed: deriveSeed(no, DOMAIN_DAILY + 2),
    map: order[(((no - 1) % MAPS.length) + MAPS.length) % MAPS.length],
    mode: rnd() < 0.6 ? 'points' : 'basehp', persona: pick(FOES),
    twists: [gear, rule], gear: gear.gear!, banned: rule.banned ?? [], money: rule.money ?? 1,
    fog: !!rule.fog, asymmetry: !!rule.asymmetry,
  };
}

export const PAR_SEC = 480;
/** One star for winning, one for doing it inside eight minutes, one for keeping
 *  the enemy under half of the way to theirs */
export const rateDaily = (won: boolean, durSec: number, foeProgress: number) =>
  won ? 1 + (durSec <= PAR_SEC ? 1 : 0) + (foeProgress < 0.5 ? 1 : 0) : 0;

export interface DailyLog { no: number; stars: number; durSec: number; tries: number; run: number; lastWon: number }
const KEY = 'ewv-daily';
export function loadDaily(): DailyLog {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d && ['no', 'stars', 'durSec', 'tries', 'run', 'lastWon'].every(k => Number.isFinite(d[k]))) return d;
  } catch { /* unreadable: start over */ }
  return { no: 0, stars: 0, durSec: 0, tries: 0, run: 0, lastWon: 0 };
}
export function saveDaily(d: DailyLog) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ } }

/** File an attempt: today's best (stars, then speed), tries, and the run of days won */
export function fileDaily(log: DailyLog, op: DailyOp, stars: number, durSec: number): DailyLog {
  const today = log.no === op.no ? log : { ...log, no: op.no, stars: 0, durSec: 0, tries: 0 };
  const better = stars > today.stars || (stars > 0 && stars === today.stars && durSec < today.durSec);
  const firstWin = stars > 0 && today.lastWon !== op.no;
  return {
    ...today, tries: today.tries + 1,
    ...(better ? { stars, durSec } : {}),
    ...(firstWin ? { run: today.lastWon === op.no - 1 ? today.run + 1 : 1, lastWon: op.no } : {}),
  };
}

/** The run as of today: a missed day ends it */
export const currentRun = (log: DailyLog, no: number) => log.lastWon >= no - 1 ? log.run : 0;
export const starRow = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
export const shareText = (op: DailyOp, log: DailyLog) => [
  `East vs West, Daily Operation #${op.no}: ${op.name}`,
  `${starRow(log.stars)} ${log.stars ? clock(log.durSec) : 'not taken'} · ${log.tries} ${log.tries === 1 ? 'try' : 'tries'}${log.run > 1 ? ` · ${log.run} days running` : ''}`,
  op.twists.map(t => t.text).join(' + '),
  'https://pisberg.github.io/east-vs-west-game/',
].join('\n');

export const dailySides = (op: DailyOp): Record<Team, UnitType[]> => ({ [Team.WEST]: op.banned, [Team.EAST]: op.banned });
