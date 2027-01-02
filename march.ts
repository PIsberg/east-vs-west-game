// @lat: [[lat.md/modes#Modes#The Long March]]
import { MapType, UnitType } from './types';
import { UNIT_CONFIG, VET_KILLS, vetOf } from './constants';
import { mulberry32, deriveSeed, type Rng } from './utils/rng';
import { airless, uselessOn } from './lunar';
import { barredCards, WAR_CARDS, type WarCardId } from './warCards';
import { BOSSES, type BossType } from './bosses';
import { bossOrder, KINDS, onMoon, spend, type Kind } from './endless';
import { holdOut, type Operation, type Wave } from './operations';
import { stepsOf, UPGRADE } from './upgrades';

// The Long March: eight stages to their capital, by a road of your own choosing,
// with one headquarters, one purse, one deck of War Cards and one army. Whoever
// lives through a battle is there for the next, with the rank he earned. Lose
// the headquarters once and the march is over.
//
// Pure data in, data out. Everything about a march follows from its seed and
// from what the player chose: the roads, who stands on them, what is found there.
// App keeps the state and draws the board (components/March.tsx); a battle is an
// Operation like any other, plus the army that walks into it.

const T = UnitType;
export const STAGES = 8, ROWS = 3;
export const LINE = 24;            // what the headquarters can take, for the whole way
const CARRY = 600;                 // of the money left after a battle, this much comes along
export const PLACES = 18;          // how large an army marches; machines take more room than men

export interface Veteran { type: UnitType; kills: number }

// ── The roads ───────────────────────────────────────────────────────────────
export type StopKind = 'battle' | 'elite' | 'event' | 'depot' | 'boss' | 'capital';
export type TwistId = 'lean' | 'storm' | 'grounded' | 'haste' | 'guns';
export const TWISTS: Record<TwistId, { name: string; text: string; moon?: string }> = {
  lean: { name: 'Cut off', text: 'You earn half as much' },
  storm: { name: 'Bad weather', text: 'A storm all the way', moon: 'Meteors all the way' },
  grounded: { name: 'No air cover', text: 'No air strikes and no satellite' },
  haste: { name: 'No rest', text: 'The waves come twice as fast' },
  guns: { name: 'Big guns', text: 'Their barrage reaches past the middle' },
};
export interface Stop {
  stage: number; row: number; kind: StopKind;
  to: number[];                    // rows of the next stage you can go on to
  map?: MapType; foe?: number;     // battles: the ground, and which of KINDS they are
  twist?: TwistId; event?: number;
}
export const isBattle = (k: StopKind) => k !== 'event' && k !== 'depot';

const shuffled = <X,>(list: readonly X[], rnd: Rng) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const PLAN: StopKind[][] = [
  ['battle', 'battle', 'battle'], ['battle', 'event', 'battle'], ['battle', 'depot', 'elite'], ['battle', 'event', 'elite'],
  ['boss'], ['battle', 'event', 'battle'], ['elite', 'depot', 'battle'], ['capital'],
];

/** All the stops of a march, stage by stage */
export function route(seed: number): Stop[][] {
  const rnd = mulberry32(deriveSeed(seed, 300));
  const events = shuffled(EVENTS.map((_, i) => i), rnd), twists = shuffled(Object.keys(TWISTS) as TwistId[], rnd);
  // Every battlefield turns up before one comes back
  let ground: MapType[] = [];
  const next = () => { if (!ground.length) ground = shuffled(Object.values(MapType), rnd); return ground.pop()!; };
  return PLAN.map((kinds, stage) => {
    const early = stage < 2, foes = shuffled(KINDS.map((k, i) => i).filter(i => !early || KINDS[i].from === 0), rnd);
    return shuffled(kinds, rnd).map((kind, row): Stop => {
      const alone = kinds.length === 1;
      const to = stage === STAGES - 1 ? [] : PLAN[stage + 1].length === 1 ? [0] : alone ? [0, 1, 2]
        : [row, row !== 1 ? 1 : rnd() < 0.5 ? 0 : 2].sort((a, b) => a - b);
      if (kind === 'event') return { stage, row, kind, to, event: events.pop() };
      if (kind === 'depot') return { stage, row, kind, to };
      return { stage, row, kind, to, map: kind === 'capital' ? MapType.URBAN : next(), foe: foes[row % foes.length], ...(kind === 'elite' ? { twist: twists.pop() } : {}) };
    });
  });
}

// ── The march ───────────────────────────────────────────────────────────────
// ── Oaths ───────────────────────────────────────────────────────────────────
// Sworn before the first step, as many as you like, and kept to the last.
export type OathId = 'hunted' | 'hurry' | 'walls' | 'pockets' | 'light' | 'blind' | 'last';
export const OATHS: Record<OathId, { name: string; icon: string; text: string }> = {
  hunted: { name: 'Hunted', icon: '🐺', text: 'Every enemy is 15% stronger' },
  hurry: { name: 'No rest', icon: '⏱️', text: 'The waves come 8 seconds sooner' },
  walls: { name: 'Thin walls', icon: '🏚️', text: 'The headquarters has 14 points, and no repair makes it more' },
  pockets: { name: 'Empty pockets', icon: '🕳️', text: 'No money comes along from one battle to the next' },
  light: { name: 'Light column', icon: '🎒', text: 'The army has 12 places instead of 18' },
  blind: { name: 'Slim pickings', icon: '🎲', text: 'Two things to choose from after a battle, not three' },
  last: { name: 'No way back', icon: '🚫', text: 'A lost battle is the end of the march' },
};
const sworn = (m: March, o: OathId) => !!m.oaths?.includes(o);
/** What the headquarters can have at most */
export const lineOf = (m: March) => sworn(m, 'walls') ? 14 : LINE;
/** What one battle can cost at most. Then the column falls back. Without this a broken line
 *  was the end: 12 of 17 marches fell in one battle, from a headquarters as good as whole */
export const WOUND = 12;
/** They have bled as well: times what the next battle brings. Without it the second try was the
 *  same battle with a smaller army, and nobody the computer led on normal ever came back */
const BLED = 0.8;

export interface March {
  v: 1;
  seed: number;
  phase: 'company' | 'road' | 'stop' | 'spoils' | 'over';
  company: string;
  stage: number;                   // where the column stands; -1 before the first
  been: number[];                  // the row taken at every stage so far
  line: number;
  cash: number;
  cards: WarCardId[];
  army: Veteran[];
  gear?: Partial<Record<UnitType, number>>; // what has been upgraded, and how far (upgrades.ts)
  places: number;
  alarm: number;                   // times what the next battle brings
  kills: number;
  sec: number;
  won?: boolean;
  oaths?: OathId[];
  said?: string;                   // what came of the last thing done
}

export interface Company { id: string; name: string; icon: string; text: string; card: WarCardId; army: Veteran[] }
const crew = (type: UnitType, n = 1, kills = 0): Veteran[] => Array.from({ length: n }, () => ({ type, kills }));
export const COMPANIES: Company[] = [
  { id: 'guard', name: 'The Old Guard', icon: '🪖', text: 'Nine riflemen who have seen it all, and the medic who has patched them up', card: 'hospital', army: [...crew(T.SOLDIER, 9, 3), ...crew(T.MEDIC)] },
  { id: 'column', name: 'Iron Column', icon: '🚜', text: 'A tank, two jeeps and an engineer to keep them running', card: 'bailout', army: [...crew(T.TANK, 1, 3), ...crew(T.JEEP, 2), ...crew(T.ENGINEER)] },
  { id: 'quiet', name: 'The Quiet Ones', icon: '🌙', text: 'Two snipers, two commandos and a mortar. Few, and good', card: 'drill', army: [...crew(T.SNIPER, 2, 3), ...crew(T.SPECIAL_FORCES, 2), ...crew(T.MORTAR)] },
];

export const newMarch = (seed: number): March => ({ v: 1, seed: seed >>> 0, phase: 'company', company: '', stage: -1, been: [], line: LINE, cash: 0, cards: [], army: [], places: PLACES, alarm: 1, kills: 0, sec: 0 });
export function enlist(m: March, id: string, oaths: OathId[] = []): March {
  const c = COMPANIES.find(x => x.id === id);
  if (!c || m.phase !== 'company') return m;
  const on: March = { ...m, phase: 'road', company: c.id, cards: [c.card], army: c.army.map(v => ({ ...v })), oaths: (Object.keys(OATHS) as OathId[]).filter(o => oaths.includes(o)) };
  return { ...on, line: lineOf(on), places: sworn(on, 'light') ? 12 : PLACES };
}
export const stopOf = (m: March): Stop | null => m.stage < 0 ? null : route(m.seed)[m.stage][m.been[m.stage]];
/** Where the column can go from here */
export function openRoads(m: March): Stop[] {
  if (m.phase !== 'road') return [];
  const r = route(m.seed), here = stopOf(m);
  return here ? here.to.map(row => r[m.stage + 1][row]) : r[0];
}
export function goTo(m: March, row: number): March {
  if (!openRoads(m).some(s => s.row === row)) return m;
  return { ...m, phase: 'stop', stage: m.stage + 1, been: [...m.been, row], said: undefined };
}

// ── The army ────────────────────────────────────────────────────────────────
const MARCHES = new Set([T.SOLDIER, T.SNIPER, T.SPECIAL_FORCES, T.FLAMETHROWER, T.MEDIC, T.ENGINEER, T.MORTAR, T.JEEP, T.TANK, T.MAMMOTH, T.APC, T.TRANSPORT, T.ANTI_AIR, T.ARTILLERY, T.ROCKET_LAUNCHER, T.HELICOPTER]);
const MACHINES = new Set([T.JEEP, T.TANK, T.MAMMOTH, T.APC, T.TRANSPORT, T.ANTI_AIR, T.ARTILLERY, T.ROCKET_LAUNCHER, T.HELICOPTER]);
/** Concrete, coils, boats and mines stay where they are */
export const canMarch = (type: UnitType) => MARCHES.has(type);
export const isMachine = (type: UnitType) => MACHINES.has(type);
/** Places it takes up: one man is one, a machine three, and a Mammoth two machines */
const bulk = (type: UnitType) => type === T.MAMMOTH ? 6 : isMachine(type) ? 3 : 1;
export const roomOf = (army: Veteran[]) => army.reduce((n, v) => n + bulk(v.type), 0);
const worth = (v: Veteran) => UNIT_CONFIG[v.type].cost / (v.type === T.SOLDIER ? 3 : 1) * (1 + Math.min(12, v.kills) / 6);
/** The best of them, as many as there is room for */
export function best(army: Veteran[], places: number): Veteran[] {
  const out: Veteran[] = [];
  let room = places;
  for (const v of [...army].sort((a, b) => worth(b) - worth(a))) {
    const need = bulk(v.type);
    if (need <= room) { out.push(v); room -= need; }
  }
  return out;
}
export interface Arrival { type: UnitType; kills: number; x: number; y: number; squad: number | null }
/** Where they stand when the battle begins: machines in front, riflemen in threes behind */
export function camp(army: Veteran[]): Arrival[] {
  const out: Arrival[] = [], TOP = 150, DEEP = 260;
  const rank = (list: Veteran[], x: number, per: number) => list.forEach((v, i) => {
    const row = Math.floor(i / per), inRow = Math.min(per, list.length - row * per);
    out.push({ ...v, x: x - row * 26, y: TOP + DEEP * (i % per + 0.5) / inRow, squad: null });
  });
  rank(army.filter(v => isMachine(v.type)), 118, 5);
  rank(army.filter(v => !isMachine(v.type) && v.type !== T.SOLDIER), 78, 6);
  const men = army.filter(v => v.type === T.SOLDIER), squads = Math.ceil(men.length / 3);
  men.forEach((v, i) => {
    const q = Math.floor(i / 3), col = Math.floor(q / 5);
    out.push({ ...v, x: 52 - col * 24, y: TOP + DEEP * (q % 5 + 0.5) / Math.min(5, squads - col * 5) + (i % 3 - 1) * 13, squad: q });
  });
  return out;
}

// ── A battle on the way ─────────────────────────────────────────────────────
/** What one wave may cost at a stage, before the wave's own share. Tuned with
 *  scripts/march-harness.cjs: see there before you touch it */
export const purseAt = (stage: number) => Math.min(3000, 520 + 440 * stage);
/** Times all of it, bosses included: the dial `--crowd` turns. With 1 and the falling back, the
 *  normal computer took the capital in 6 of 12 marches; with this in 4 of 12, the hard one in 7 of 12 */
const CROWD = 1.15;
const BOSS_HP: Record<BossType, number> & { gate: number } = { gate: 0.9, [T.ZEPPELIN]: 1.2, [T.LEVIATHAN]: 1.5, [T.MOLE]: 1.6, [T.WALKER]: 1.35 };
const seedAt = (m: March, at: Stop) => deriveSeed(m.seed, 400 + at.stage * ROWS + at.row);
/** What is waiting at the gate, and the two of them in their capital: the road map names them, and battleOf sends them */
export const bossesAt = (m: March, at: Stop): BossType[] => !at.map || (at.kind !== 'boss' && at.kind !== 'capital') ? []
  : bossOrder(mulberry32(deriveSeed(seedAt(m, at), 2)), airless(at.map)).slice(0, at.kind === 'capital' ? 2 : 1);
export const bossNames = (m: March, at: Stop) => bossesAt(m, at).map(t => `the ${BOSSES[t].name}`).join(' and ');
const FLIES: WarCardId[] = ['airwing', 'fortress', 'airship', ...barredCards(MapType.MOON, true)];
const LAST = { say: 'Their last reserves', sub: 'Nothing comes after this' };

export function battleOf(m: March): Operation | null {
  const at = stopOf(m);
  if (!at?.map || at.foe === undefined) return null;
  const { map, stage } = at, moon = airless(map), seed = seedAt(m, at), bosses = bossesAt(m, at);
  const main: Kind = KINDS[at.foe], rnd = mulberry32(deriveSeed(seed, 1)), boss = at.kind === 'boss', capital = at.kind === 'capital';
  const others = KINDS.filter((k, i) => i !== at.foe && k.from <= (stage < 2 ? 0 : 1));
  const hard = at.kind === 'elite', count = capital ? 5 : boss || hard ? 4 : 3, fast = at.twist === 'haste';
  const alarm = m.alarm * (sworn(m, 'hunted') ? 1.15 : 1), sooner = sworn(m, 'hurry') ? 8 : 0;
  const waves = Array.from({ length: count }, (_, n): Wave => {
    const kind = n % 2 && n < count - 1 ? others[Math.floor(rnd() * others.length)] : main;
    const purse = purseAt(stage) * (0.7 + 0.3 * n) * (hard ? 1.2 : 1) * alarm;
    const w: Wave = { after: n ? Math.max(10, (fast ? 15 : 30) - sooner) : 25, say: `${kind.say}`, sub: moon ? kind.moon ?? kind.sub : kind.sub, send: spend(kind, purse, rnd), ...(at.twist === 'storm' ? { weather: ['storm', 45] as Wave['weather'] } : {}) };
    if (n === count - 1 && !boss && !capital) Object.assign(w, LAST);
    // The boss comes with half an escort, and in the capital there are two of them, one after the other
    const which = n === 2 ? bosses[0] : capital && n === 4 ? bosses[1] : undefined;
    if (which) {
      w.after += 8; w.say = BOSSES[which].name; w.sub = 'And an escort';
      w.send = [{ type: which, hp: (boss ? BOSS_HP.gate : BOSS_HP[which]) * alarm }, ...spend(KINDS[0], purse * 0.4, rnd)];
    }
    return moon ? onMoon(w) : w;
  });
  return {
    id: 'march', name: `March, stage ${stage + 1}${boss || capital ? `: ${stopName(at).toLowerCase()}` : ''}`, icon: '🥾', map, seed, level: 2, march: true,
    brief: main.sub, goal: `Beat back ${count} waves`, tip: '', stars: ['', '', ''],
    cash: 550 + 35 * stage + m.cash, crowd: CROWD, income: at.twist === 'lean' ? 0.5 : 1, line: lineOf(m), lineNow: m.line, lineMin: sworn(m, 'last') ? 0 : Math.max(0, m.line - WOUND),
    trains: 80, forces: true, landmarks: true, grounded: at.twist === 'grounded', ...(at.twist === 'guns' ? { shells: 440 } : {}),
    cards: m.cards.filter(id => !moon || !FLIES.includes(id)), army: m.army.filter(v => !benched(m.army, map).includes(v)), gear: m.gear,
    wave: n => waves[n] ?? null, waves: count,
    judge: (s, run, op) => holdOut(s, run, op, capital ? 'Their capital is yours' : 'The road is open'),
  };
}
/** Whoever needs air to fight or fly stays behind on the Moon, and is back afterwards */
export const benched = (army: Veteran[], map: MapType) => army.filter(v => uselessOn(map).includes(v.type));
const KIND_NAME: Record<StopKind, string> = { battle: 'Battle', elite: 'Hard road', event: 'On the road', depot: 'Depot', boss: 'The gatekeeper', capital: 'Their capital' };
export const stopName = (s: Stop) => s.kind === 'event' ? EVENTS[s.event!].name : KIND_NAME[s.kind];

/** What the engine says about a battle on the way */
export interface Fought { won: boolean; line: number; cash: number; army: Veteran[]; gear?: March['gear']; kills: number; sec: number }
export function fought(m: March, f: Fought): March {
  const at = stopOf(m);
  if (m.phase !== 'stop' || !at || !isBattle(at.kind)) return m;
  const after = { ...m, kills: m.kills + f.kills, sec: m.sec + f.sec, alarm: 1 };
  if (!f.won && f.line <= 0) return { ...after, phase: 'over', won: false, line: 0, army: [] };
  const all = [...f.army.filter(v => canMarch(v.type)), ...benched(m.army, at.map!)], army = best(all, m.places);
  const left = all.length - army.length;
  const on = { ...after, line: Math.max(1, Math.min(lineOf(m), f.line)), cash: sworn(m, 'pockets') ? 0 : Math.min(CARRY, Math.max(0, Math.floor(f.cash))), army, gear: f.gear ?? m.gear };
  // Driven back to where the road forks: nothing gained, and every way is open again
  if (!f.won) return { ...on, alarm: BLED, phase: 'road', stage: m.stage - 1, been: m.been.slice(0, -1), said: `Driven back. ${army.length ? `${army.length} got away` : 'Nobody got away but the staff'}, and the headquarters is down to ${on.line}.` };
  return {
    ...on,
    phase: at.kind === 'capital' ? 'over' : 'spoils', ...(at.kind === 'capital' ? { won: true } : {}),
    said: left ? `${army.length} march on. There was no room for ${left} more, who stay as the garrison.` : army.length ? `${army.length} march on.` : 'Nobody is left to march on but the staff.',
  };
}

// ── What a battle leaves ────────────────────────────────────────────────────
export type Spoil = { kind: 'card'; id: WarCardId } | { kind: 'cash'; n: number } | { kind: 'mend'; n: number } | { kind: 'men'; army: Veteran[]; text: string };
const LEGENDS = (Object.keys(WAR_CARDS) as WarCardId[]).filter(id => WAR_CARDS[id].suit === 'legend');
// Nothing is paid back for a breakthrough on the march, and there are no depots, so these two would be blanks
const COMMON = (Object.keys(WAR_CARDS) as WarCardId[]).filter(id => WAR_CARDS[id].suit !== 'legend' && id !== 'plunder' && id !== 'quarter');
/** Some cards do their work when they are played, and here they are played in every battle */
export const cardText = (id: WarCardId) => ({
  chest: 'Every battle starts with $400 more', minefield: 'Ten mines lie across the middle in every battle', stormfront: 'Every battle that has air begins in a storm, and its lightning finds only them', reserve: 'A tank and two rifle squads join every battle', colossus: 'A super-heavy tank fights in every battle, and never marches with you',
  airship: 'A Zeppelin of your own flies in every battle that has air', mole: 'An Iron Mole of your own digs in every battle', walker: 'A Storm Walker of your own walks in every battle', bonds: '+25% base income', armor: 'All your machines have 25% more HP',
} as Partial<Record<WarCardId, string>>)[id] ?? WAR_CARDS[id].text;
const RECRUITS: { army: Veteran[]; text: string }[] = [
  { army: crew(T.SOLDIER, 6, 3), text: 'Six veteran riflemen' }, { army: crew(T.TANK, 1, 3), text: 'A veteran tank' }, { army: [...crew(T.SNIPER, 1, 3), ...crew(T.MEDIC, 2)], text: 'A sniper and two medics' },
  { army: crew(T.HELICOPTER), text: 'A helicopter' }, { army: [...crew(T.ANTI_AIR), ...crew(T.ENGINEER)], text: 'An anti-air gun and an engineer' },
];
export function spoils(m: March): Spoil[] {
  const at = stopOf(m);
  if (m.phase !== 'spoils' || !at) return [];
  const rnd = mulberry32(deriveSeed(m.seed, 500 + at.stage * ROWS + at.row));
  const from = (list: WarCardId[]): Spoil[] => shuffled(list, rnd).filter(id => !m.cards.includes(id)).map(id => ({ kind: 'card', id }));
  const common = from(COMMON), legends = from(LEGENDS), big = at.kind !== 'battle';
  const other: Spoil[] = shuffled<Spoil>([{ kind: 'cash', n: big ? 500 : 300 }, { kind: 'mend', n: big ? 9 : 6 }, { kind: 'men', ...RECRUITS[Math.floor(rnd() * RECRUITS.length)] }], rnd);
  // Worn down, there is always a way to patch up
  if (m.line <= lineOf(m) / 3) other.sort((a, b) => Number(b.kind === 'mend') - Number(a.kind === 'mend'));
  const deal = at.kind === 'boss' ? [...legends.slice(0, 2), other[0]] : at.kind === 'elite' ? [...legends.slice(0, 1), ...common.slice(0, 1), other[0]] : [...common.slice(0, 2), other[0]];
  return [...deal, ...common.slice(2), ...other.slice(1)].slice(0, sworn(m, 'blind') ? 2 : 3);
}
const mend = (m: March, n: number) => Math.min(lineOf(m), m.line + n);
const join = (m: March, men: Veteran[]): March => ({ ...m, army: best([...m.army, ...men], m.places) });
export function take(m: March, i: number): March {
  const s = spoils(m)[i];
  if (!s) return m;
  const on: March = { ...m, phase: 'road', said: undefined };
  return s.kind === 'card' ? { ...on, cards: [...m.cards, s.id] } : s.kind === 'cash' ? { ...on, cash: m.cash + s.n } : s.kind === 'mend' ? { ...on, line: mend(m, s.n) } : join(on, s.army);
}

// ── Stops without a battle ──────────────────────────────────────────────────
export interface Choice {
  say: string;
  gives: string;                   // what it does, said before it is chosen
  can?: (m: March) => boolean;
  then: (m: March, rnd: Rng) => March;
  said: string;
}
interface Event { name: string; icon: string; text: string; choices: Choice[] }
const promote = (army: Veteran[]) => army.map(v => ({ ...v, kills: Math.max(v.kills, VET_KILLS[Math.min(2, vetOf(v.kills))]) }));
const lose = (army: Veteran[], n: number, of: (v: Veteran) => boolean) => {
  const gone = new Set(army.filter(of).sort((a, b) => worth(a) - worth(b)).slice(0, n));
  return army.filter(v => !gone.has(v));
};
const aCard = (m: March, rnd: Rng): March => {
  const id = shuffled(COMMON.filter(c => !m.cards.includes(c)), rnd)[0];
  return id ? { ...m, cards: [...m.cards, id] } : { ...m, cash: m.cash + 400 };
};
const machines = (m: March) => m.army.filter(v => isMachine(v.type)).length;
export const EVENTS: Event[] = [
  { name: 'A field hospital', icon: '⛺', text: 'It was left in a hurry. The kettle is still warm, and so are two of the medics.', choices: [
    { say: 'Take the medics along', gives: 'Two medics join', then: m => join(m, crew(T.MEDIC, 2)), said: 'They brought the kettle.' },
    { say: 'Take the stores', gives: 'Headquarters +4', then: m => ({ ...m, line: mend(m, 4) }), said: 'Bandages, planks and forty tins of peaches.' }] },
  { name: 'White flag', icon: '🏳️', text: 'Nine riflemen step out of the wood with their hands up. They have had enough of the other side, and they would like to join this one.', choices: [
    { say: 'Take them in', gives: 'Nine riflemen join. Somebody will come looking: the next enemy is 20% stronger', then: m => ({ ...join(m, crew(T.SOLDIER, 9)), alarm: m.alarm * 1.2 }), said: 'They know all the songs, only with other words.' },
    { say: 'Keep the rifles, send the men home', gives: '+$250', then: m => ({ ...m, cash: m.cash + 250 }), said: 'One of them waved for a long time.' }] },
  { name: 'A tank in a ditch', icon: '🚜', text: 'The crew has gone. The engine has not, and somebody painted eight little marks on the gun.', choices: [
    { say: 'Pull it out', gives: '-$200. A tank with two stars joins', can: m => m.cash >= 200, then: m => ({ ...join(m, crew(T.TANK, 1, 7)), cash: m.cash - 200 }), said: 'It starts at the third try.' },
    { say: 'Strip it for parts', gives: 'Headquarters +3', then: m => ({ ...m, line: mend(m, 3) }), said: 'There is always a use for armor plate.' }] },
  { name: 'The bridge is out', icon: '🌉', text: 'The map says bridge. The river says otherwise.', choices: [
    { say: 'Build a new one', gives: '-$250', can: m => m.cash >= 250, then: m => ({ ...m, cash: m.cash - 250 }), said: 'It will not win a prize, but everybody is across.' },
    { say: 'Ford it', gives: 'The two cheapest machines are lost, or four men if you have none', then: m => ({ ...m, army: machines(m) ? lose(m.army, 2, v => isMachine(v.type)) : lose(m.army, 4, () => true) }), said: 'The river kept its share.' },
    { say: 'Go the long way round', gives: 'They have time to prepare: the next enemy is 25% stronger', then: m => ({ ...m, alarm: m.alarm * 1.25 }), said: 'Eleven hours, and it rained.' }] },
  { name: 'A village with a band', icon: '🎺', text: 'They have waited years for somebody to win this war, and they do not much mind who.', choices: [
    { say: 'Stay the night', gives: 'Headquarters +6, but the next enemy is 15% stronger', then: m => ({ ...m, line: mend(m, 6), alarm: m.alarm * 1.15 }), said: 'Everybody danced, even the staff.' },
    { say: 'March through with flags', gives: 'Six riflemen join', then: m => join(m, crew(T.SOLDIER, 6)), said: 'Half the football team came along.' }] },
  { name: 'The retired general', icon: '🎖️', text: 'He sits on his porch with a map on his knees. He was beaten here twice, he says, and knows exactly how.', choices: [
    { say: 'Pay for a lesson', gives: '-$300. A War Card, whichever he thinks of', can: m => m.cash >= 300, then: (m, rnd) => aCard({ ...m, cash: m.cash - 300 }, rnd), said: 'He drew it in the sand with his stick.' },
    { say: 'Ask for his bodyguard', gives: 'Two commandos join', then: m => join(m, crew(T.SPECIAL_FORCES, 2)), said: 'He says he never needed them on the porch.' }] },
  { name: 'The road is mined', icon: '💣', text: 'One sign, one goat, and a great many small mounds of earth.', choices: [
    { say: 'Send the engineers ahead', gives: 'Needs an engineer. He sells what he digs up: +$200', can: m => m.army.some(v => v.type === T.ENGINEER), then: m => ({ ...m, cash: m.cash + 200 }), said: 'He counted sixty-one.' },
    { say: 'Straight through', gives: 'One machine is lost, or three men if you have none', then: m => ({ ...m, army: machines(m) ? lose(m.army, 1, v => isMachine(v.type)) : lose(m.army, 3, () => true) }), said: 'The goat knew a better way.' },
    { say: 'Round it', gives: 'The next enemy is 20% stronger', then: m => ({ ...m, alarm: m.alarm * 1.2 }), said: 'The goat came along for a while.' }] },
  { name: 'A sleeping train', icon: '🚂', text: 'A gold train in a siding, with one guard in it, and he snores.', choices: [
    { say: 'Rob it', gives: '+$500, and the whole country hears of it: the next enemy is 30% stronger', then: m => ({ ...m, cash: m.cash + 500, alarm: m.alarm * 1.3 }), said: 'He is still asleep, as far as anybody knows.' },
    { say: 'Borrow a wagon', gives: 'Room for 6 more in the army', then: m => ({ ...m, places: m.places + 6 }), said: 'It says "coal" on the side. Nobody will ask.' }] },
  { name: 'The staff school', icon: '🏫', text: 'Rows of desks, a blackboard, and a colonel who has not heard that term is over.', choices: [
    { say: 'Send everybody to class', gives: 'The whole army goes up one rank', then: m => ({ ...m, army: promote(m.army) }), said: 'They passed. He passed all of them, all his life.' },
    { say: 'Copy the blackboard', gives: 'A War Card, but the headquarters loses 3 while you wait', can: m => m.line > 3, then: (m, rnd) => aCard({ ...m, line: m.line - 3 }, rnd), said: 'Half of it was a recipe for soup.' }] },
];
export const DEPOT: Choice[] = [
  { say: 'Repair the headquarters', gives: 'Headquarters +10', then: m => ({ ...m, line: mend(m, 10) }), said: 'New roof, new flag, new windows.' },
  { say: 'Drill', gives: 'The whole army goes up one rank', then: m => ({ ...m, army: promote(m.army) }), said: 'Left, right, and again from the start.' },
  { say: 'Recruit', gives: 'Room for 6 more, and a tank and a rifle squad join', then: m => join({ ...m, places: m.places + 6 }, [...crew(T.TANK), ...crew(T.SOLDIER, 3)]), said: 'There was a queue.' },
];
/** What can be done at a stop without a battle */
export const choices = (m: March): Choice[] => {
  const at = m.phase === 'stop' ? stopOf(m) : null;
  return at?.kind === 'event' ? EVENTS[at.event!].choices : at?.kind === 'depot' ? DEPOT : [];
};
export function decide(m: March, i: number): March {
  const c = choices(m)[i];
  if (!c || (c.can && !c.can(m))) return m;
  return { ...c.then(m, mulberry32(deriveSeed(m.seed, 600 + m.stage))), phase: 'road', said: c.said };
}

// ── What is kept ────────────────────────────────────────────────────────────
const KEY = 'ewv-march', LOG = 'ewv-march-log';
export interface MarchLog { tries: number; wins: number; best: number; oaths: number }  // best: stages behind you, STAGES for the capital; oaths: the most it was taken under
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
export function loadMarch(): March | null {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) || 'null');
    const ok = m?.v === 1 && num(m.seed) && num(m.line) && num(m.cash) && num(m.places) && num(m.alarm) && num(m.stage) && ['company', 'road', 'stop', 'spoils', 'over'].includes(m.phase)
      && Array.isArray(m.been) && m.been.length === m.stage + 1 && m.stage < STAGES && m.been.every((r: unknown, i: number) => num(r) && !!PLAN[i][r])
      && Array.isArray(m.cards) && m.cards.every((c: string) => c in WAR_CARDS) && Array.isArray(m.army) && m.army.every((v: Veteran) => v && canMarch(v.type) && num(v.kills))
      && (m.gear === undefined || (typeof m.gear === 'object' && m.gear !== null && Object.entries(m.gear).every(([t, n]) => !!stepsOf(t as UnitType) && Number.isInteger(n) && (n as number) >= 0 && (n as number) <= UPGRADE.max)))
      && (m.oaths === undefined || (Array.isArray(m.oaths) && m.oaths.every((o: string) => o in OATHS)));
    return ok ? m : null;
  } catch { return null; }
}
export function saveMarch(m: March | null) { try { if (m) localStorage.setItem(KEY, JSON.stringify(m)); else localStorage.removeItem(KEY); } catch { /* ignore */ } }
export function loadMarchLog(): MarchLog {
  try {
    const o = JSON.parse(localStorage.getItem(LOG) || 'null');
    if (o && num(o.tries) && num(o.wins) && num(o.best)) return { ...o, oaths: num(o.oaths) ? o.oaths : 0 };
  } catch { /* unreadable: start over */ }
  return { tries: 0, wins: 0, best: 0, oaths: 0 };
}
/** Called once, when a march is over */
export function fileMarch(log: MarchLog, m: March): MarchLog {
  const next = { tries: log.tries + 1, wins: log.wins + (m.won ? 1 : 0), best: Math.max(log.best, m.won ? STAGES : m.stage), oaths: Math.max(log.oaths, m.won ? m.oaths?.length ?? 0 : 0) };
  try { localStorage.setItem(LOG, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}
