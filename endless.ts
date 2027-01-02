// @lat: [[lat.md/modes#Modes#Endless]]
import { MapType, UnitType } from './types';
import { UNIT_CONFIG } from './constants';
import { mulberry32, deriveSeed, type Rng } from './utils/rng';
import { airless } from './lunar';
import { BOSSES, BOSS_TYPES, type BossType } from './bosses';
import { OPERATIONS, type Group, type Operation, type Wave } from './operations';

// Endless: the director of the Special Operations, and no last wave. Five waves
// make a round: four kinds in an order of the round's own, then a boss. Every
// wave costs more than the one before, and after every third you are dealt a
// hand of War Cards.
//
// Pure data in, data out. A wave is a function of the match seed and its number
// and of nothing else, so the panel can say what is coming before it comes.

const T = UnitType;
const ROUND = 5;
export const HAND_EVERY = 3;       // waves between two hands
export const PURSE_CAP = 2300;     // a richer wave brings no more men, but tougher ones: the field is only so big

/** What a wave may cost, by the shop's prices. The first fifteen grow in step with
 *  what a good economy earns; after that it compounds, so that every run ends. */
export const purseOf = (n: number) => (130 + 58 * n + 5.5 * n * n) * 1.08 ** Math.max(0, n - 14);
/** What you are paid when it comes. By the wave and not by the clock, so a clear field is no loss */
export const payOf = (n: number) => n ? 60 + 14 * n : 0;

export interface Kind {
  say: string;
  sub: string;
  moon?: string;                   // the same advice where nothing burns
  from: number;                    // the first round it turns up in
  mix: [UnitType, number][];       // shares of the purse
}
export const KINDS: Kind[] = [
  { say: 'Infantry', sub: 'On every lane. Jeeps, flame and mortars mow them down', moon: 'On every lane. Jeeps and mortars mow them down', from: 0, mix: [[T.SOLDIER, 0.8], [T.MEDIC, 0.2]] },
  { say: 'Raiders', sub: 'Fast and thin. Tanks and rifles', from: 0, mix: [[T.JEEP, 0.55], [T.FLAMETHROWER, 0.25], [T.SOLDIER, 0.2]] },
  { say: 'Armor', sub: 'Tanks. Artillery, Tesla coils and mines', from: 0, mix: [[T.TANK, 0.7], [T.SOLDIER, 0.3]] },
  { say: 'From the air', sub: 'Anti-air and fighters', from: 0, mix: [[T.HELICOPTER, 0.55], [T.DRONE, 0.25], [T.SOLDIER, 0.2]] },
  { say: 'Siege guns', sub: 'They outrange you. Go and get them', from: 1, mix: [[T.ARTILLERY, 0.25], [T.MORTAR, 0.2], [T.TANK, 0.2], [T.SOLDIER, 0.35]] }, // with more guns than this nobody moves, on either side
  { say: 'Commandos', sub: 'Few, and good. Flame, and anything that explodes', moon: 'Few, and good. Anything that explodes', from: 1, mix: [[T.SPECIAL_FORCES, 0.6], [T.SNIPER, 0.2], [T.FLAMETHROWER, 0.2]] },
  { say: 'Combined arms', sub: 'Some of everything', from: 1, mix: [[T.TANK, 0.3], [T.APC, 0.25], [T.HELICOPTER, 0.2], [T.SOLDIER, 0.15], [T.ANTI_AIR, 0.1]] },
];
/** How much of its health a boss comes with: in the first round, in the second, and from then on, two at a time */
const BOSS_HP: Record<BossType, [number, number, number]> = {
  [T.ZEPPELIN]: [0.45, 0.8, 0.9], [T.LEVIATHAN]: [0.4, 0.8, 0.9], [T.MOLE]: [0.5, 0.95, 1.05], [T.WALKER]: [0.4, 0.75, 0.9],
};
const LANES = ['top', 'mid', 'bot'] as const;

const shuffled = <X,>(list: X[], rnd: Rng) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
/** The bosses in an order of their own, without whoever needs air where there is none */
export const bossOrder = (rnd: Rng, moon: boolean) => shuffled(BOSS_TYPES.filter(t => !moon || t !== T.ZEPPELIN), rnd);
/** Who comes at the end of a round: one, then another one, and from the third round on two together */
const bossesOf = (seed: number, round: number, moon: boolean): BossType[] => {
  const all = bossOrder(mulberry32(deriveSeed(seed, 512 + (round < 2 ? 0 : round))), moon);
  return round < 2 ? [all[round]] : all.slice(0, 2);
};
/** The kind of wave n, the bosses aside */
const kindOf = (seed: number, n: number): Kind => {
  const round = Math.floor(n / ROUND);
  return shuffled(KINDS.filter(k => k.from <= round), mulberry32(deriveSeed(seed, 64 + round)))[n % ROUND];
};
/** As many of it as the money buys, squads whole, spread over the lanes */
const buy = (type: UnitType, money: number, hp: number, rnd: Rng): Group[] => {
  const foot = type === T.SOLDIER, count = Math.max(foot ? 1 : 0, Math.round(money / UNIT_CONFIG[type].cost));
  const out: Group[] = [];
  for (let left = count, lane = Math.floor(rnd() * 3); left > 0; lane++) {
    const n = Math.min(left, foot ? 4 : 3);
    out.push({ type, n: foot ? n * 3 : n, lane: LANES[lane % 3], hp });
    left -= n;
  }
  return out;
};

/** So much money's worth of a kind. Past the cap it buys tougher men, not more */
export const spend = (kind: Kind, money: number, rnd: Rng, tough = Math.max(1, money / PURSE_CAP)) => kind.mix.flatMap(([type, share]) => buy(type, Math.min(money, PURSE_CAP) * share, tough, rnd));

export function endlessWave(seed: number, n: number, moon = false): Wave {
  const rnd = mulberry32(deriveSeed(seed, 1024 + n)), purse = purseOf(n), tough = Math.max(1, purse / PURSE_CAP);
  const common = { pay: payOf(n), hand: n > 0 && n % HAND_EVERY === 0, mend: n > 0 && n % ROUND === 0 ? 4 : 0 };
  if (n % ROUND === ROUND - 1) {
    const round = Math.floor(n / ROUND), who = bossesOf(seed, round, moon), more = Math.max(0, round - 2);
    return {
      ...common, after: 38, say: who.map(t => BOSSES[t].name).join(' and '), sub: 'And an escort',
      send: [...who.map((type): Group => ({ type, hp: BOSS_HP[type][Math.min(round, 2)] * (1 + 0.35 * more) })), ...spend(KINDS[0], purse * 0.45, rnd, tough)],
    };
  }
  const kind = kindOf(seed, n);
  return { ...common, after: n ? 30 : 25, say: `Wave ${n + 1}: ${kind.say}`, sub: kind.sub, send: spend(kind, purse, rnd) };
}

// Where there is no air, others come instead, for the same money
const STAND_IN: Partial<Record<UnitType, UnitType>> = { [T.HELICOPTER]: T.FIGHTER, [T.DRONE]: T.FIGHTER, [T.FLAMETHROWER]: T.SPECIAL_FORCES };
export const onMoon = (w: Wave): Wave => ({
  ...w,
  sub: KINDS.find(k => k.sub === w.sub)?.moon ?? w.sub,
  send: w.send.map(g => {
    const type = STAND_IN[g.type];
    return type ? { ...g, type, ...(g.n ? { n: Math.max(1, Math.round(g.n * UNIT_CONFIG[g.type].cost / UNIT_CONFIG[type].cost)) } : {}) } : g;
  }),
});

const ID = 'endless:';
/** An endless battle as the engine takes it: an operation without a last wave */
export function endless(map: MapType, seed: number): Operation {
  const wave = (n: number) => airless(map) ? onMoon(endlessWave(seed, n, true)) : endlessWave(seed, n);
  const op: Operation = {
    id: ID + map, name: 'Endless', icon: '♾️', map, seed, level: 2, endless: true,
    brief: 'Wave after wave, each worse than the last.', goal: 'Hold out for as long as you can', tip: '', stars: ['', '', ''],
    cash: 1000, crowd: 1, income: 1, line: 20, trains: 80, forces: true,
    wave,
    judge: (s, run) => {
      const next = wave(run.wave).say.replace(/^Wave \d+: /, '');
      return {
        done: run.wave % ROUND / ROUND, note: `Next: ${next}`,
        over: s.line <= 0 ? { won: false, stars: 0, why: 'The headquarters has fallen' } : undefined,
      };
    },
  };
  return op;
}

/** By the name in ?op= and in the rematch note */
export function findOperation(id: string | null, seed: number): Operation | null {
  if (id?.startsWith(ID)) {
    const map = Object.values(MapType).find(m => ID + m === id);
    return map ? endless(map, seed) : null;
  }
  return OPERATIONS.find(o => o.id === id) ?? null;
}

// ── The record, per battlefield ─────────────────────────────────────────────
export type EndlessLog = Partial<Record<MapType, { wave: number; sec: number; tries: number }>>;
const KEY = 'ewv-endless';
export function loadEndless(): EndlessLog {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (o && typeof o === 'object') return Object.fromEntries(Object.values(MapType).filter(m => Number.isFinite(o[m]?.wave) && Number.isFinite(o[m]?.sec) && Number.isFinite(o[m]?.tries)).map(m => [m, o[m]]));
  } catch { /* unreadable: start over */ }
  return {};
}
export function saveEndless(log: EndlessLog) { try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* ignore */ } }
export function fileEndless(log: EndlessLog, map: MapType, wave: number, sec: number): { log: EndlessLog; record: boolean; before: number } {
  const was = log[map] ?? { wave: 0, sec: 0, tries: 0 }, record = wave > was.wave;
  return { record, before: was.wave, log: { ...log, [map]: { wave: Math.max(wave, was.wave), sec: record ? sec : was.sec, tries: was.tries + 1 } } };
}
