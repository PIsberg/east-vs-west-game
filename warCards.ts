import { Team, UnitType } from './types';
import { isMechanical, isSuppressible } from './constants';
import { mulberry32, deriveSeed, DOMAIN_CARDS, type Rng } from './utils/rng';

// War Cards: three times a match both sides are dealt three cards and keep one.
// The fight does not stop while you choose.
//
// Pure data-in/data-out, like campaign.ts. The engine owns the state and calls
// in from the tick, so everything here must be a function of its arguments:
// offers come from the match seed (never the sim's own rng stream, so a match
// with cards off draws exactly the numbers it always did).

export type WarCardId =
  | 'conscription' | 'drill' | 'hospital' | 'cadre'
  | 'armor' | 'tungsten' | 'bailout' | 'reserve'
  | 'blitz' | 'bonds' | 'chest' | 'plunder' | 'airwing'
  | 'colossus' | 'fortress' | 'steelrain' | 'airship';

export type CardSuit = 'infantry' | 'armor' | 'economy' | 'air' | 'legend';

export interface WarCard {
  id: WarCardId;
  name: string;
  icon: string;
  suit: CardSuit;
  text: string;
}

export const WAR_CARDS: Record<WarCardId, WarCard> = {
  conscription: { id: 'conscription', name: 'Conscription', icon: '🪖', suit: 'infantry', text: 'Rifle squads march with a 4th man, free' },
  drill:        { id: 'drill', name: 'Drill Sergeant', icon: '🎯', suit: 'infantry', text: 'Foot troops reload 18% faster' },
  hospital:     { id: 'hospital', name: 'Field Hospitals', icon: '⛑️', suit: 'infantry', text: 'Foot troops heal anywhere once out of fire' },
  cadre:        { id: 'cadre', name: 'Elite Cadre', icon: '⭐', suit: 'infantry', text: 'New units arrive as veterans' },
  armor:        { id: 'armor', name: 'Reactive Armor', icon: '🛡️', suit: 'armor', text: 'All your machines gain 25% HP, now and later' },
  tungsten:     { id: 'tungsten', name: 'Tungsten Rounds', icon: '💥', suit: 'armor', text: 'Your machines hit 20% harder' },
  bailout:      { id: 'bailout', name: 'Bail Out', icon: '🔧', suit: 'armor', text: 'Destroyed vehicles leave 2 riflemen fighting' },
  reserve:      { id: 'reserve', name: 'Strategic Reserve', icon: '🚛', suit: 'armor', text: 'A tank and two rifle squads arrive now' },
  blitz:        { id: 'blitz', name: 'Blitz Orders', icon: '⚡', suit: 'infantry', text: 'All ground forces move 15% faster' },
  bonds:        { id: 'bonds', name: 'War Bonds', icon: '📈', suit: 'economy', text: '+25% base income for the rest of the war' },
  chest:        { id: 'chest', name: 'War Chest', icon: '💰', suit: 'economy', text: '$400 on the table, right now' },
  plunder:      { id: 'plunder', name: 'Plunder', icon: '🏴', suit: 'economy', text: 'Breakthroughs pay back twice as much' },
  airwing:      { id: 'airwing', name: 'Air Wing', icon: '✈️', suit: 'air', text: 'Air Command rearms 40% faster' },
  // The last deal is three of these four
  colossus:     { id: 'colossus', name: 'Colossus', icon: '👑', suit: 'legend', text: 'A super-heavy tank: 4x armor, 2x gun, 8 points if it breaks through' },
  fortress:     { id: 'fortress', name: 'Sky Fortress', icon: '🛩️', suit: 'legend', text: 'A free gunship run at their densest troops every 40s' },
  steelrain:    { id: 'steelrain', name: 'Steel Rain', icon: '☄️', suit: 'legend', text: 'Heavy shells fall on their army every 13s' },
  airship:      { id: 'airship', name: 'Airship', icon: '🎈', suit: 'legend', text: 'A Zeppelin that bombs everything it drifts over. 15 points if it gets through' },
};

const LEGENDS: WarCardId[] = ['colossus', 'fortress', 'steelrain', 'airship'];
const COMMON = (Object.keys(WAR_CARDS) as WarCardId[]).filter(id => !LEGENDS.includes(id));

/** A deal opens when either side is this far toward winning... */
export const DEAL_PROGRESS = [0.12, 0.38, 0.62];
/** ...or, in a slow match, at this tick. First deal ~36s in, last ~3.6 min. */
export const DEAL_TICKS = [2700, 9000, 16200];
export const DEALS = DEAL_PROGRESS.length;

export const COLOSSUS = { hp: 4, damage: 2, speed: 0.8, scale: 1.65, points: 8 };
export const FORTRESS_TICKS = 3000;   // 40s on the match clock (75 ticks/s)
export const STEEL_RAIN_TICKS = 975;  // 13s
export const STEEL_RAIN = { shells: 3, damage: 45, radius: 38, spread: 34 };
export const COLOSSUS_BOUNTY = 250;   // what bringing it down is worth
export const CHEST_CASH = 400;
export const BAILOUT_CREW = 2;

/** What a side's cards add up to, precomputed so the tick never walks a list. */
export interface CardMods {
  income: number;        // added to the income multiplier
  footReload: number;    // multiplies reload time
  machineDamage: number;
  machineHp: number;
  groundSpeed: number;
  airRearm: number;      // multiplies the Air Command clock
  extraRifleman: boolean;
  veterans: boolean;
  hospital: boolean;
  bailout: boolean;
  plunder: boolean;
  fortress: boolean;
  steelrain: boolean;
}
export const cardMods = (owned: WarCardId[]): CardMods => {
  const has = (id: WarCardId) => owned.includes(id);
  return {
    income: has('bonds') ? 0.25 : 0,
    footReload: has('drill') ? 0.82 : 1,
    machineDamage: has('tungsten') ? 1.2 : 1,
    machineHp: has('armor') ? 1.25 : 1,
    groundSpeed: has('blitz') ? 1.15 : 1,
    airRearm: has('airwing') ? 0.6 : 1,
    extraRifleman: has('conscription'),
    veterans: has('cadre'),
    hospital: has('hospital'),
    bailout: has('bailout'),
    plunder: has('plunder'),
    fortress: has('fortress'),
    steelrain: has('steelrain'),
  };
};

/** Has deal number `stage` come due? */
export const dealDue = (stage: number, progress: number, tick: number): boolean =>
  stage < DEALS && (progress >= DEAL_PROGRESS[stage] || tick >= DEAL_TICKS[stage]);

const streamFor = (seed: number, team: Team, stage: number): Rng =>
  mulberry32(deriveSeed(seed, DOMAIN_CARDS + stage * 2 + (team === Team.WEST ? 0 : 1)));

/**
 * The three cards dealt to a side. `banned` is a campaign roster lock: a side
 * without the airbase is not dealt cards that fly.
 */
export const dealCards = (seed: number, team: Team, stage: number, owned: WarCardId[], banned: UnitType[] = []): WarCardId[] => {
  const rng = streamFor(seed, team, stage);
  const airLocked = banned.includes(UnitType.GUNSHIP) || banned.includes(UnitType.AIRSTRIKE);
  const ok = (id: WarCardId) => !owned.includes(id) && !(airLocked && (id === 'airwing' || id === 'fortress' || id === 'airship'));
  const shuffled = (list: WarCardId[]) => {
    const a = list.filter(ok);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // Three deals a match. An endless one goes on dealing: every third hand is legends again
  if (stage % DEALS !== DEALS - 1) return [...shuffled(COMMON), ...(stage < DEALS ? [] : shuffled(LEGENDS))].slice(0, 3);
  // Last deal: the legends, topped up from the common deck if one is locked
  return [...shuffled(LEGENDS), ...shuffled(COMMON)].slice(0, 3);
};

/**
 * Which card the computer keeps. Easy takes one blind; the others weigh the
 * deal against the army they actually have. Returns an index into `offer`.
 */
export const cpuPick = (seed: number, team: Team, stage: number, offer: WarCardId[], smart: boolean, army: UnitType[]): number => {
  const rng = streamFor(seed ^ 0x5bd1e995, team, stage);
  if (!smart) return Math.floor(rng() * offer.length);
  const foot = army.filter(isSuppressible).length;
  const machines = army.filter(isMechanical).length;
  const want = (id: WarCardId): number => {
    switch (id) {
      case 'conscription': return 1.1 + foot * 0.05;
      case 'drill': case 'hospital': return 0.6 + foot * 0.09;
      case 'armor': case 'tungsten': return 0.6 + machines * 0.16;
      case 'bailout': return 0.4 + machines * 0.12;
      case 'bonds': return stage === 0 ? 1.7 : 0.9;
      case 'cadre': return 1.4;
      case 'reserve': return army.length < 6 ? 2 : 1;
      case 'chest': return army.length < 6 ? 1.7 : 1;
      case 'blitz': return 1.1;
      case 'plunder': return 1;
      case 'airwing': return 0.8;
      default: return 1.2;
    }
  };
  const scored = offer.map(id => want(id) * (0.75 + rng() * 0.5));
  return scored.indexOf(Math.max(...scored));
};
/** Ticks a computer side "thinks" before it plays, so its pick is an event you see. */
export const CPU_PICK_DELAY = 200;
