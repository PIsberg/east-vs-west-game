// @lat: [[lat.md/battle-systems#Battle systems#War Cards]]
// @lat: [[lat.md/battle-systems#Battle systems#War Cards#Hard choices]]
import { MapType, Team, UnitType } from './types';
import { airless } from './lunar';
import { isMechanical, isSuppressible } from './constants';
import { mulberry32, deriveSeed, DOMAIN_CARDS, DOMAIN_WOES, type Rng } from './utils/rng';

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
  | 'quarter' | 'incendiary' | 'stormfront' | 'grenadiers' | 'minefield' | 'headhunters' | 'trench' | 'militia'
  | 'colossus' | 'fortress' | 'steelrain' | 'airship' | 'mole' | 'walker';

export type CardSuit = 'infantry' | 'armor' | 'economy' | 'air' | 'legend' | 'woe';

export interface WarCard {
  id: CardId;
  name: string;
  icon: string;
  suit: CardSuit;
  text: string;
}

// The bad ones have a table of their own, at the end of this file: whoever lists
// WAR_CARDS (the deck, the Long March's spoils) must never come upon one
export type WoeId =
  | 'levy' | 'austerity' | 'nomedals' | 'codebook'
  | 'desertion' | 'fever' | 'boots' | 'thin'
  | 'fuel' | 'barrels' | 'sabotage'
  | 'grounded' | 'roads' | 'spotted';
export type CardId = WarCardId | WoeId;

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
  quarter:      { id: 'quarter', name: 'Quartermaster', icon: '📦', suit: 'economy', text: 'Tanks arrive at your depots too, and each holds two loads more' },
  incendiary:   { id: 'incendiary', name: 'Incendiaries', icon: '🔥', suit: 'infantry', text: 'Your shells and grenades light woods, and fire hardly hurts your own men' },
  stormfront:   { id: 'stormfront', name: 'Storm Front', icon: '⛈️', suit: 'air', text: 'A storm breaks now, and from here on lightning strikes only the enemy' },
  grenadiers:   { id: 'grenadiers', name: 'Grenadiers', icon: '💣', suit: 'infantry', text: 'Your men throw grenades twice as often, with a bigger charge' },
  minefield:    { id: 'minefield', name: 'Minefield', icon: '☠️', suit: 'armor', text: 'Ten mines lie across the middle of the field, now' },
  headhunters:  { id: 'headhunters', name: 'Head Hunters', icon: '🎖️', suit: 'economy', text: 'Every kill pays 25% more' },
  trench:       { id: 'trench', name: 'Trench Works', icon: '🧱', suit: 'infantry', text: 'Men on hold dig in twice as fast, and their holes stop shells as well' },
  militia:      { id: 'militia', name: 'Militia', icon: '🔔', suit: 'infantry', text: 'When they break through, a rifle squad turns out at home, once every 10s' },
  // The last deal is three of these six
  colossus:     { id: 'colossus', name: 'Colossus', icon: '👑', suit: 'legend', text: 'A super-heavy tank: 4x armor, 2x gun, 8 points if it breaks through' },
  fortress:     { id: 'fortress', name: 'Sky Fortress', icon: '🛩️', suit: 'legend', text: 'A free gunship run at their densest troops every 40s' },
  steelrain:    { id: 'steelrain', name: 'Steel Rain', icon: '☄️', suit: 'legend', text: 'Heavy shells fall on their army every 13s' },
  airship:      { id: 'airship', name: 'Airship', icon: '🎈', suit: 'legend', text: 'A Zeppelin that bombs everything it drifts over. 15 points if it gets through' },
  mole:         { id: 'mole', name: 'Iron Mole', icon: '⛏️', suit: 'legend', text: 'A drilling machine that comes up beneath their thickest crowd, again and again. 15 points' },
  walker:       { id: 'walker', name: 'Storm Walker', icon: '🕷️', suit: 'legend', text: 'Six legs and a coil: its lightning jumps from man to man. 20 points if it gets through' },
};

const LEGENDS: WarCardId[] = ['colossus', 'fortress', 'steelrain', 'airship', 'mole', 'walker'];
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
export const ARMOR_HP = 1.25;
export const BAILOUT_CREW = 2;
export const QUARTER_LOADS = 2;       // more in each depot
export const INCENDIARY = { reach: 45, own: 0.3 }; // how near a tree takes fire, and what fire does to one's own
export const STORM_FRONT = { ms: 25000, often: 4 };          // the storm it brings, and how much more often lightning strikes
export const GRENADIERS = { every: 0.5, damage: 1.25 };
export const MINE_LINE = 10;
export const HEAD_MONEY = 1.25;
export const TRENCH = { dig: 0.5, direct: 0.38, blast: 0.65 };
export const MILITIA_TICKS = 750;     // 10s

/** What a side's cards add up to, precomputed so the tick never walks a list. */
export interface CardMods {
  income: number;        // added to the income multiplier
  footReload: number;    // multiplies reload time
  footSpeed: number;
  machineDamage: number;
  machineHp: number;
  groundSpeed: number;
  airRearm: number;      // multiplies the Air Command clock
  extraRifleman: boolean;
  veterans: boolean;
  hospital: boolean;
  bailout: boolean;
  refund: number;        // multiplies what a breakthrough pays back
  leak: boolean;         // the enemy earns more
  mined: boolean;
  deserting: boolean;
  fortress: boolean;
  steelrain: boolean;
  quarter: boolean;
  incendiary: boolean;
  stormfront: boolean;
  grenadiers: boolean;
  bounty: number;        // multiplies what a kill pays
  trench: boolean;
  militia: boolean;
  footHp: number;
  machineSpeed: number;
  machineReload: number; // multiplies reload time
  thin: boolean;         // a man short in every squad
  spotted: boolean;
}
/** How many riflemen a squad has */
export const squadOf = (m: CardMods): number => 3 + (m.extraRifleman ? 1 : 0) - (m.thin ? 1 : 0);
export const cardMods = (owned: CardId[]): CardMods => {
  const has = (id: CardId) => owned.includes(id);
  return {
    income: (has('bonds') ? 0.25 : 0) - (has('austerity') ? WOE.income : 0),
    footReload: has('drill') ? 0.82 : 1,
    footSpeed: has('boots') ? WOE.boots : 1,
    machineDamage: (has('tungsten') ? 1.2 : 1) * (has('barrels') ? WOE.damage : 1),
    machineHp: (has('armor') ? ARMOR_HP : 1) * (has('sabotage') ? WOE.sabotage : 1),
    groundSpeed: has('blitz') ? 1.15 : 1,
    airRearm: (has('airwing') ? 0.6 : 1) * (has('grounded') ? WOE.rearm : 1),
    extraRifleman: has('conscription'),
    veterans: has('cadre'),
    hospital: has('hospital'),
    bailout: has('bailout'),
    refund: has('levy') ? 0 : has('plunder') ? 2 : 1,
    leak: has('codebook'),
    mined: has('roads'),
    deserting: has('desertion'),
    fortress: has('fortress'),
    steelrain: has('steelrain'),
    quarter: has('quarter'),
    incendiary: has('incendiary'),
    stormfront: has('stormfront'),
    grenadiers: has('grenadiers'),
    bounty: (has('headhunters') ? HEAD_MONEY : 1) * (has('nomedals') ? WOE.bounty : 1),
    trench: has('trench'),
    militia: has('militia'),
    footHp: has('fever') ? WOE.fever : 1,
    machineSpeed: has('fuel') ? WOE.fuel : 1,
    machineReload: has('fuel') ? WOE.supply : 1,
    thin: has('thin'),
    spotted: has('spotted'),
  };
};

/** Has deal number `stage` come due? */
export const dealDue = (stage: number, progress: number, tick: number): boolean =>
  stage < DEALS && (progress >= DEAL_PROGRESS[stage] || tick >= DEAL_TICKS[stage]);

const streamFor = (seed: number, team: Team, stage: number): Rng =>
  mulberry32(deriveSeed(seed, DOMAIN_CARDS + stage * 2 + (team === Team.WEST ? 0 : 1)));

/** The cards that would be blanks in this battle: no depots to fill, nothing that burns and no weather on the Moon */
export const barredCards = (map: MapType, depots: boolean): WarCardId[] => [...(depots ? [] : ['quarter' as const]), ...(airless(map) ? ['incendiary' as const, 'stormfront' as const] : [])];

/**
 * The three cards dealt to a side. `banned` is a campaign roster lock: a side
 * without the airbase is not dealt cards that fly. `barred`: see barredCards.
 */
export const dealCards = (seed: number, team: Team, stage: number, owned: WarCardId[], banned: UnitType[] = [], barred: WarCardId[] = []): WarCardId[] => {
  const rng = streamFor(seed, team, stage);
  const airLocked = banned.includes(UnitType.GUNSHIP) || banned.includes(UnitType.AIRSTRIKE);
  const ok = (id: WarCardId) => !owned.includes(id) && !barred.includes(id) && !(airLocked && (id === 'airwing' || id === 'fortress' || id === 'airship'));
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
      case 'grenadiers': return 0.5 + foot * 0.07;
      case 'headhunters': return stage === 0 ? 1.5 : 1;
      case 'trench': return 0.4 + foot * 0.03; // it seldom holds for long
      case 'incendiary': return 0.9;
      case 'quarter': case 'minefield': case 'militia': return 1.1;
      default: return 1.2;
    }
  };
  const scored = offer.map(id => want(id) * (0.75 + rng() * 0.5));
  return scored.indexOf(Math.max(...scored));
};
/** Ticks a computer side "thinks" before it plays, so its pick is an event you see. */
export const CPU_PICK_DELAY = 200;

// ── Hard choices ─────────────────────────────────────────────────────────────
// Between the good deals both sides are dealt three cards of which every one is
// bad, and keep one. What makes it a choice is that they hurt in different places:
// whoever fights with tanks shrugs at a fever, whoever is broke at a levy.

export const WOE = {
  cash: 400, income: 0.2, leak: 0.2, bounty: 0.7,
  fever: 0.8, boots: 0.75, desert: 3 /* every third man */, desertEvery: 375 /* 5s */,
  fuel: 0.75, supply: 1.25, damage: 0.7, sabotage: 0.75,
  rearm: 1.6, mines: 6, mineEvery: 600 /* 8s */, minesMax: 14,
  shells: 1350 /* every 18s */,
} as const;

/** Where it hurts. A hand holds three cards from three of these. */
export type WoeField = 'money' | 'men' | 'machines' | 'front';
export const WOES: Record<WoeId, WarCard & { field: WoeField }> = {
  levy:      { id: 'levy', field: 'money', name: 'War Levy', icon: '🧾', suit: 'woe', text: '$400 is due now, and breakthroughs pay nothing back' },
  austerity: { id: 'austerity', field: 'money', name: 'Empty Treasury', icon: '📉', suit: 'woe', text: '20% less base income for the rest of the war' },
  nomedals:  { id: 'nomedals', field: 'money', name: 'No Medals', icon: '🥀', suit: 'woe', text: 'Every kill pays 30% less' },
  codebook:  { id: 'codebook', field: 'money', name: 'Codebook Sold', icon: '📕', suit: 'woe', text: 'The enemy earns 20% more base income for the rest of the war' },
  desertion: { id: 'desertion', field: 'men', name: 'Desertion', icon: '🏃', suit: 'woe', text: 'Every third man on foot goes home now, and one more every 5s' },
  fever:     { id: 'fever', field: 'men', name: 'Trench Fever', icon: '🤒', suit: 'woe', text: 'Your foot troops lose 20% HP, now and later' },
  boots:     { id: 'boots', field: 'men', name: 'Worn Boots', icon: '🥾', suit: 'woe', text: 'Foot troops march 25% slower' },
  thin:      { id: 'thin', field: 'men', name: 'Thin Ranks', icon: '👥', suit: 'woe', text: 'Rifle squads march a man short, at the same price' },
  fuel:      { id: 'fuel', field: 'machines', name: 'Supply Shortage', icon: '⛽', suit: 'woe', text: 'Your machines drive and reload 25% slower' },
  barrels:   { id: 'barrels', field: 'machines', name: 'Worn Barrels', icon: '🪫', suit: 'woe', text: 'Your machines hit 30% weaker' },
  sabotage:  { id: 'sabotage', field: 'machines', name: 'Sabotage', icon: '🧨', suit: 'woe', text: 'Your machines lose 25% HP, now and later' },
  grounded:  { id: 'grounded', field: 'front', name: 'Grounded', icon: '🛬', suit: 'woe', text: 'Air Command starts rearming now, and takes 60% longer from here on' },
  roads:     { id: 'roads', field: 'front', name: 'Mined Roads', icon: '🚧', suit: 'woe', text: 'Six enemy mines lie in your half, and every 8s one more' },
  spotted:   { id: 'spotted', field: 'front', name: 'Spotted', icon: '🔭', suit: 'woe', text: 'Enemy shells fall on your thickest crowd every 18s' },
};
export const isWoe = (id: string): id is WoeId => id in WOES;
export const cardOf = (id: string): WarCard => isWoe(id) ? WOES[id] : WAR_CARDS[id as WarCardId];

/** Like DEAL_PROGRESS and DEAL_TICKS, in the gaps between those */
export const WOE_PROGRESS = [0.25, 0.5];
export const WOE_TICKS = [5850, 12600];
/** Their stage numbers start here, out of the way of the good deals (an endless battle has many) */
export const WOE_STAGE = 1000;
/** Nobody waits a bad hand out: after 15s its first card counts */
export const WOE_ANSWER = 1125;
export const woeDue = (n: number, progress: number, tick: number): boolean =>
  n < WOE_PROGRESS.length && (progress >= WOE_PROGRESS[n] || tick >= WOE_TICKS[n]);

const STRIKES = [UnitType.AIRSTRIKE, UnitType.AIRBORNE, UnitType.MISSILE_STRIKE, UnitType.CRUISE, UnitType.NUKE, UnitType.GUNSHIP];
/** Would it hurt this side at all? A blank in a bad hand is the way out of it. */
export const bites = (id: WoeId, army: UnitType[], banned: UnitType[] = []): boolean => {
  switch (id) {
    case 'desertion': return army.filter(isSuppressible).length >= 6;
    case 'sabotage': return army.filter(isMechanical).length >= 2;
    case 'fuel': case 'barrels': return !banned.includes(UnitType.TANK);
    case 'thin': return !banned.includes(UnitType.SOLDIER);
    case 'grounded': return !STRIKES.every(s => banned.includes(s));
    default: return true;
  }
};
const woeStream = (seed: number, team: Team, n: number): Rng =>
  mulberry32(deriveSeed(seed, DOMAIN_WOES + n * 2 + (team === Team.WEST ? 0 : 1)));

export const dealWoes = (seed: number, team: Team, n: number, owned: CardId[], army: UnitType[], banned: UnitType[] = []): WoeId[] => {
  const rng = woeStream(seed, team, n);
  const shuffled = <T,>(list: T[]) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const deck = shuffled((Object.keys(WOES) as WoeId[]).filter(id => !owned.includes(id) && bites(id, army, banned)));
  const hand = shuffled<WoeField>(['money', 'men', 'machines', 'front']).flatMap(f => deck.find(id => WOES[id].field === f) ?? []);
  return hand.slice(0, 3);
};

/** Which one the computer takes. Easy shuts its eyes; the others look at what they have. */
export const woePick = (seed: number, team: Team, n: number, offer: WoeId[], smart: boolean, army: UnitType[], money: number): number => {
  const rng = woeStream(seed ^ 0x5bd1e995, team, n);
  if (!smart) return Math.floor(rng() * offer.length);
  const foot = army.filter(isSuppressible).length, machines = army.filter(isMechanical).length, left = n === 0 ? 1 : 0.7; // what lasts hurts less the later it comes
  const pain = (id: WoeId): number => {
    switch (id) {
      case 'levy': return money > 500 ? 1 : 1.4;
      case 'codebook': return 1.5 * left;
      case 'austerity': return 1.5 * left;
      case 'nomedals': return 1.2 * left;
      case 'desertion': return 0.6 * left + foot * 0.07;
      case 'fever': return (0.6 + foot * 0.06) * left;
      case 'boots': return (0.7 + foot * 0.07) * left;
      case 'thin': return 1.3 * left;
      case 'fuel': return (0.4 + machines * 0.12) * left;
      case 'barrels': return (0.5 + machines * 0.16) * left;
      case 'sabotage': return (0.4 + machines * 0.16) * left;
      case 'grounded': return 0.7 * left;
      case 'roads': return 1.2 * left;
      case 'spotted': return 2 * left;
    }
  };
  const scored = offer.map(id => pain(id) * (0.8 + rng() * 0.4));
  return scored.indexOf(Math.min(...scored));
};
