// @lat: [[lat.md/modes#Modes#Service record and history]]
// The service record: what a player keeps between battles. Pure data in, data
// out, like campaign.ts; App loads, files and saves, the components only draw.

import { MapType, type GameMode, type UnitType } from './types';

export type Foe = 'easy' | 'normal' | 'hard' | 'brutal' | 'human';

/** What the engine reports about one finished battle, from the human's side */
export interface BattleReport {
  won: boolean;
  map: string;
  mode: GameMode;
  durSec: number;
  shutout: boolean;    // the foe never scored (base mode: own base untouched)
  worstDeficit: number; // deepest hole of the match, as a fraction of a win
  kills: number;
  bestStreak: number;
  heroKills: number;   // kills of the side's best single unit
  wheelKills?: number; // enemies destroyed from the driver's seat
  foeProgress: number; // how far the foe got, as a fraction of a win
  // A special operation, how it went, and whether that was the last of them; an
  // endless battle has the wave it got to instead
  op?: { stars: number; why: string; all?: boolean; wave?: number;
    march?: { line: number; cash: number; army: { type: UnitType; kills: number }[]; gear?: Partial<Record<UnitType, number>>; done?: boolean; oaths?: number } }; // the Long March: what is left, and was it the capital
}

export interface Career {
  xp: number;
  battles: number;
  wins: number;
  streak: number;      // wins in a row, running
  bestStreak: number;
  kills: number;
  mapsWon: string[];
  medals: string[];
  dailies: number;     // daily operations won, one per day
}

export interface Medal { id: string; name: string; icon: string; how: string }

export const RANKS: { name: string; xp: number }[] = [
  { name: 'Recruit', xp: 0 }, { name: 'Private', xp: 100 }, { name: 'Corporal', xp: 300 },
  { name: 'Sergeant', xp: 600 }, { name: 'Staff Sergeant', xp: 1000 }, { name: 'Lieutenant', xp: 1600 },
  { name: 'Captain', xp: 2400 }, { name: 'Major', xp: 3500 }, { name: 'Colonel', xp: 5000 },
  { name: 'Brigadier', xp: 7000 }, { name: 'General', xp: 10000 }, { name: 'Field Marshal', xp: 14000 },
];

const MAP_COUNT = Object.values(MapType).length;
const MEDAL_RULES: (Medal & { earned: (r: BattleReport, c: Career, foe: Foe) => boolean })[] = [
  { id: 'boot-camp', name: 'Boot Camp', icon: '🥾', how: 'Pass Boot Camp', earned: () => false }, // see graduate()
  { id: 'first-win', name: 'Baptism of Fire', icon: '🎖️', how: 'Win a battle', earned: r => r.won },
  { id: 'shutout', name: 'Clean Sheet', icon: '🧹', how: 'Win without the enemy scoring once', earned: r => r.won && r.shutout && r.mode !== 'flags' && !r.op },
  { id: 'lightning', name: 'Lightning War', icon: '⚡', how: 'Win in under 3 minutes', earned: r => r.won && r.durSec < 180 && r.mode !== 'flags' && !r.op },
  { id: 'comeback', name: 'Never Say Die', icon: '🔥', how: 'Win after falling a quarter of the match behind', earned: r => r.won && r.worstDeficit >= 0.25 },
  { id: 'annihilation', name: 'Annihilator', icon: '💀', how: 'Score a 14-kill streak', earned: r => r.bestStreak >= 14 },
  { id: 'ace', name: 'Ace Maker', icon: '⭐', how: 'Raise a single unit to 12 kills', earned: r => r.heroKills >= 12 },
  { id: 'hands-on', name: 'Hands On', icon: '🎮', how: 'Destroy 5 enemies in one battle from the driver\'s seat', earned: r => (r.wheelKills ?? 0) >= 5 },
  { id: 'giant-slayer', name: 'Giant Slayer', icon: '🗡️', how: 'Beat the Hard CPU', earned: (r, _c, foe) => r.won && (foe === 'hard' || foe === 'brutal') },
  { id: 'brutal', name: 'Against All Odds', icon: '🐺', how: 'Beat the Brutal CPU', earned: (r, _c, foe) => r.won && foe === 'brutal' },
  { id: 'flags', name: 'Standard Bearer', icon: '🚩', how: 'Win a battle for the flags', earned: r => r.won && r.mode === 'flags' },
  { id: 'duel', name: 'Pistols at Dawn', icon: '🤝', how: 'Win an online battle', earned: (r, _c, foe) => r.won && foe === 'human' },
  { id: 'tour', name: 'World Tour', icon: '🌍', how: 'Win on every battlefield', earned: (_r, c) => c.mapsWon.length >= MAP_COUNT },
  { id: 'unstoppable', name: 'Unstoppable', icon: '🏆', how: 'Win five battles in a row', earned: (_r, c) => c.streak >= 5 },
  { id: 'old-soldier', name: 'Old Soldier', icon: '🪖', how: 'Fight 25 battles', earned: (_r, c) => c.battles >= 25 },
  { id: 'operative', name: 'Operative', icon: '🎯', how: 'Win all ten Special Operations', earned: r => !!r.op?.all },
  { id: 'long-march', name: 'The Long March', icon: '🥾', how: 'Take their capital at the end of the Long March', earned: r => !!r.op?.march?.done },
  { id: 'oathkeeper', name: 'Oathkeeper', icon: '🔥', how: 'Take their capital at the end of the Long March under three oaths', earned: r => !!r.op?.march?.done && (r.op.march.oaths ?? 0) >= 3 },
  { id: 'dispatch', name: 'Dispatch Rider', icon: '📅', how: 'Win the Daily Operation on three days', earned: (_r, c) => c.dailies >= 3 },
];
export const MEDALS: Medal[] = MEDAL_RULES;

const FOE_MULT: Record<Foe, number> = { easy: 1, normal: 1.5, hard: 2, brutal: 2.5, human: 2 };
const MEDAL_XP = 75;
const DAILY_XP = 100;
const KEY = 'ewv-career';

export const newCareer = (): Career => ({ xp: 0, battles: 0, wins: 0, streak: 0, bestStreak: 0, kills: 0, mapsWon: [], medals: [], dailies: 0 });

export function loadCareer(): Career {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (c && Number.isFinite(c.xp) && Array.isArray(c.medals) && Array.isArray(c.mapsWon)) return { ...newCareer(), ...c };
  } catch { /* unreadable: start over */ }
  return newCareer();
}
export function saveCareer(c: Career) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* ignore */ } }

export function rankOf(xp: number) {
  let index = 0;
  while (index + 1 < RANKS.length && xp >= RANKS[index + 1].xp) index++;
  const floor = RANKS[index].xp;
  const next = RANKS[index + 1]?.xp ?? null;
  return { index, name: RANKS[index].name, next, frac: next === null ? 1 : (xp - floor) / (next - floor) };
}

export interface Debriefing { before: Career; after: Career; gains: { label: string; xp: number }[]; medals: Medal[] }

/** File one battle: the new record, what it paid and why, and any medals */
export function fileReport(before: Career, r: BattleReport, foe: Foe, firstDailyWin = false, title?: string): Debriefing {
  const endless = r.op?.wave !== undefined; // ends when you fall, so it is neither won nor lost
  const after: Career = {
    ...before,
    battles: before.battles + 1,
    wins: before.wins + (r.won ? 1 : 0),
    streak: r.won ? before.streak + 1 : endless ? before.streak : 0,
    kills: before.kills + r.kills,
    dailies: before.dailies + (firstDailyWin ? 1 : 0),
    mapsWon: r.won && !before.mapsWon.includes(r.map) ? [...before.mapsWon, r.map] : before.mapsWon,
  };
  after.bestStreak = Math.max(before.bestStreak, after.streak);
  const medals = MEDAL_RULES.filter(m => !before.medals.includes(m.id) && m.earned(r, after, foe));
  after.medals = [...before.medals, ...medals.map(m => m.id)];
  const gains = [
    { label: title ?? `${r.won ? 'Victory' : 'Battle fought'} vs ${foe === 'human' ? 'a human' : foe}`, xp: Math.round((r.won ? 100 : 40) * FOE_MULT[foe]) },
    { label: `Wave ${r.op?.wave ?? 0}`, xp: endless ? Math.min(150, r.op!.wave! * 10) : 0 },
    { label: `${r.kills} kills`, xp: Math.min(60, r.kills) },
    { label: `${after.streak} wins in a row`, xp: r.won ? Math.min(50, Math.max(0, after.streak - 1) * 10) : 0 },
    { label: 'Daily Operation', xp: firstDailyWin ? DAILY_XP : 0 },
    ...medals.map(m => ({ label: m.name, xp: MEDAL_XP })),
  ].filter(g => g.xp > 0);
  after.xp = before.xp + gains.reduce((n, g) => n + g.xp, 0);
  return { before, after, gains, medals };
}

/** Boot Camp is no battle: it leaves only its medal, and pays for that once */
export function graduate(before: Career): Debriefing {
  const medal = MEDALS.find(m => m.id === 'boot-camp')!;
  if (before.medals.includes(medal.id)) return { before, after: before, gains: [], medals: [] };
  return { before, after: { ...before, xp: before.xp + MEDAL_XP, medals: [...before.medals, medal.id] }, gains: [{ label: medal.name, xp: MEDAL_XP }], medals: [medal] };
}
