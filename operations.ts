// @lat: [[lat.md/modes#Modes#Special operations]]
import { MapType, Team, UnitType } from './types';
import { CANVAS_HEIGHT, HORIZON_Y } from './constants';
import { isBoss } from './bosses';
import type { WarCardId } from './warCards';
import type { Rng } from './utils/rng';

// Special Operations: battles with an order of their own instead of "first to a
// hundred". Nobody commands the other side. A script sends it in, wave by wave,
// and says when the order is carried out or can no longer be.
//
// Pure data in, data out. The engine shows the director the field a few times a
// second (Sight), `direct` answers with the wave that is due and how the order
// stands, and the engine puts that on the field. Every enemy that breaks through
// damages your headquarters (`line`), like in base-HP mode; at zero it is lost.
// A new operation is one more entry in OPERATIONS.

const T = UnitType;

export interface Group {
  type: UnitType;
  n?: number;
  lane?: 'top' | 'mid' | 'bot';    // where along the edge; anywhere if left out
  at?: { x: number; y: number };   // or a spot on the field
  hold?: boolean;                  // stands where it is put
  tag?: string;                    // the script asks after it by this name
  hp?: number;                     // times its usual health
  team?: Team;                     // East unless said otherwise
}
export interface Wave {
  after: number;                   // seconds after the one before (the first: after the start)
  say: string;                     // the headline
  sub?: string;
  send: Group[];
  firm?: boolean;                  // comes on its time, not sooner because the field is clear
  weather?: ['rain' | 'snow' | 'fog' | 'storm', number];
  pay?: number;                    // a bonus for you when it comes
  hand?: boolean;                  // and a hand of War Cards
  mend?: number;                   // and this much of the headquarters repaired
}

export interface Man { type: UnitType; team: Team; x: number; y: number; tag?: string }
/** What the director can see. `gone` is every tagged unit that left the field, and how. */
export interface Sight {
  sec: number;
  men: Man[];
  flag: Team | null;               // who holds the one in the middle
  robbed: number;                  // gold lifted by the West, dollars
  line: number;
  gone: { tag: string; type: UnitType; through: boolean; x: number; sec: number }[];
  bosses: number;                  // theirs, up or coming down
  // The landmark, where there is one: how much of it is left, and is it gone or away
  landmark: { hp: number; fell: boolean; away: boolean } | null;
  swept: number;                   // of theirs, killed by its fall
}
export interface Run { wave: number; launched: number; clear: number | null; held: number; seen: number }
export const newRun = (): Run => ({ wave: 0, launched: 0, clear: null, held: 0, seen: 0 });

export interface Verdict { won: boolean; stars: number; why: string }
/** How the order stands: `done` of 1, in words, and the verdict once there is one */
export interface Standing { done: number; note: string; over?: Verdict }

export interface Operation {
  id: string;
  name: string;
  icon: string;
  map: MapType;
  seed: number;
  level: 1 | 2 | 3;
  brief: string;                   // what is going on
  goal: string;                    // the order, in one line
  tip: string;
  stars: [string, string, string];
  cash: number;                    // opening funds
  crowd: number;                   // times the numbers and the boss's health in the waves below; the one dial for how hard it is
  income: number;                  // times the usual
  line: number;                    // what the headquarters can take
  limit?: number;                  // seconds until time is up
  field?: Group[];                 // there from the start
  trains?: number;                 // seconds between gold trains; none if left out
  forces?: boolean;
  grounded?: boolean;              // no air strikes and no satellite
  shells?: number;                 // how far from their edge the barrage before a wave reaches (OUTPOST); 0 where you have to go there
  wave: (n: number, rnd: Rng) => Wave | null; // the n-th, from 0; null: that was the last
  waves?: number;                  // how many there are, for the counter
  endless?: boolean;               // no last wave (endless.ts): War Cards, and the wave is the score
  // A battle on the Long March (march.ts): what the column brings along
  march?: boolean;
  lineNow?: number;                // what is left of the headquarters; all of it if left out
  lineMin?: number;                // down to this the column falls back and the battle is lost, the headquarters is not; 0 if left out
  cards?: WarCardId[];             // the West's, in play from the start
  army?: { type: UnitType; kills: number }[];
  gear?: Partial<Record<UnitType, number>>; // what has been upgraded on the way (upgrades.ts)
  landmarks?: boolean;             // the map has its landmark (landmarks.ts)
  // It is yours to look after: their guns are on it, and yours cannot harm it. What the panel says about it
  guard?: { name: string; icon: string; text: string };
  launchAt?: number;               // seconds until it takes off, if it is still there
  judge: (s: Sight, run: Run, op: Operation) => Standing;
}

/** What cannot be bought. Waves come in a heap, and one bomb would settle the matter. */
export const notHere = (op: Operation): UnitType[] => op.grounded ? [T.NUKE, T.AIRSTRIKE, T.MISSILE_STRIKE, T.CRUISE, T.GUNSHIP, T.SATELLITE, T.AIRBORNE] : [T.NUKE];

const men = (n: number, lane?: Group['lane'], rest: Partial<Group> = {}): Group => ({ type: T.SOLDIER, n, lane, ...rest });
const some = (type: UnitType, n = 1, lane?: Group['lane'], rest: Partial<Group> = {}): Group => ({ type, n, lane, ...rest });
const at = (type: UnitType, x: number, y: number, rest: Partial<Group> = {}): Group => ({ type, at: { x, y }, hold: true, ...rest });
const list = (waves: Wave[]) => ({ wave: (n: number) => waves[n] ?? null, waves: waves.length });
const RAID_TOP = { x: 470, y: 135 }, RAID_LOW = { x: 470, y: 415 };
const truck = (k: number, after: number, sub: string, raid: Group[]): Wave => ({ after, firm: true, say: `Truck ${k} of 4`, sub, send: [some(T.TRANSPORT, 1, 'mid', { team: Team.WEST, tag: 'truck', hp: 1.5 }), ...raid] });
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

const lost = (s: Sight, op: Operation): Verdict | undefined => s.line <= 0 ? { won: false, stars: 0, why: 'The headquarters has fallen' }
  : s.line <= (op.lineMin ?? 0) ? { won: false, stars: 0, why: 'The column falls back' }
  : op.limit && s.sec >= op.limit ? { won: false, stars: 0, why: 'Time is up' } : undefined;
const foes = (s: Sight) => s.men.filter(m => m.team === Team.EAST && m.type !== T.MINE_TANK && m.type !== T.MINE_PERSONAL);
/** Everything has been sent and nothing of it is left */
const spent = (s: Sight, run: Run, op: Operation) => run.wave >= (op.waves ?? Infinity) && s.sec - run.launched > 4 && !foes(s).length && !s.bosses;
/** Two marks to beat, the first star being the win itself */
const grade = (second: boolean, third: boolean) => 1 + (second ? 1 : 0) + (third ? 1 : 0);
export const holdOut = (s: Sight, run: Run, op: Operation, why: string): Standing => {
  const whole = op.waves!, left = foes(s).length;
  return {
    done: Math.min(1, run.wave / whole - (left ? 0.5 / whole : 0)),
    note: run.wave < whole ? `Wave ${run.wave} of ${whole}` : `The last wave: ${left} left`,
    over: lost(s, op) ?? (spent(s, run, op) ? { won: true, stars: grade(s.line >= op.line / 2, s.line >= op.line), why } : undefined),
  };
};

export const OPERATIONS: Operation[] = [
  {
    id: 'line', name: 'Hold the Line', icon: '🛡️', map: MapType.COUNTRYSIDE, seed: 11, level: 1,
    brief: 'The army has pulled out and left you the road. Seven waves are on it.',
    goal: 'Beat back seven waves', tip: 'Set your army to Hold. Men who stand still dig in, and tanks shoot straighter than they charge.',
    stars: ['Hold out', 'With half the headquarters standing', 'Let nobody through'],
    cash: 900, crowd: 2, income: 1, line: 20,
    ...list([
      { after: 25, say: 'First wave', sub: 'Riflemen, straight down the road', send: [men(9, 'mid')] },
      { after: 32, say: 'Second wave', sub: 'Jeeps in front', send: [some(T.JEEP, 2, 'mid'), men(12)] },
      { after: 36, say: 'Third wave', sub: 'Tanks', send: [some(T.TANK, 3, 'mid'), men(6, 'mid')] },
      { after: 36, say: 'Fourth wave', sub: 'On both flanks, with fire', send: [men(9, 'top'), some(T.FLAMETHROWER, 2, 'top'), men(9, 'bot'), some(T.FLAMETHROWER, 2, 'bot')] },
      { after: 40, say: 'Fifth wave', sub: 'Something moves in the fog', weather: ['fog', 40], send: [some(T.JEEP, 3), some(T.APC, 2), some(T.MORTAR, 2)] },
      { after: 40, say: 'Sixth wave', sub: 'Helicopters', send: [some(T.HELICOPTER, 2), men(9), some(T.TANK, 2)] },
      { after: 45, say: 'Last wave', sub: 'Everything they have', send: [some(T.TANK, 5), men(12), some(T.ARTILLERY, 2), some(T.MEDIC, 1)] },
    ]),
    judge: (s, run, op) => holdOut(s, run, op, 'The road is still yours'),
  },
  {
    id: 'robbery', name: 'The Great Train Robbery', icon: '🚂', map: MapType.WINTER, seed: 12, level: 1,
    brief: 'Their pay rolls through the snow, one train after another. They know that you know.',
    goal: 'Lift $700 off the trains in five minutes', tip: 'Only men on foot can carry gold. Have them wait at the track, and mine it to stop the train for good.',
    stars: ['In five minutes', 'In four', 'In three'],
    cash: 700, crowd: 1.6, income: 0.8, line: 30, limit: 300, trains: 18,
    wave: n => ({
      after: n ? 28 : 15, say: ['The guard', 'More guards', 'Guards'][Math.min(2, n)], sub: 'They want that gold for themselves',
      send: [men(6 + 3 * (n % 3), (['mid', 'top', 'bot'] as const)[n % 3]), ...(n % 2 ? [some(T.JEEP, 1 + (n >> 2))] : []), ...(n > 2 ? [some(T.TANK, 1 + (n >> 2), 'mid')] : [])],
    }),
    judge: (s, _run, op) => ({
      done: Math.min(1, s.robbed / 700), note: `$${s.robbed} of $700`,
      over: s.robbed >= 700 ? { won: true, stars: grade(s.sec <= 240, s.sec <= 180), why: `$${s.robbed} in ${mmss(s.sec)}` } : lost(s, op),
    }),
  },
  {
    id: 'convoy', name: 'Worm Sign', icon: '🚚', map: MapType.DESERT, seed: 13, level: 2,
    brief: 'Four trucks of water for the other side of the desert. There are guns on the way, and something under it.',
    goal: 'Bring two of four trucks across', tip: 'Clear the road before the first truck starts. A truck obeys orders like any unit: on Hold, the worm cannot hear it.',
    stars: ['Two trucks', 'Three trucks', 'All four'],
    cash: 1300, crowd: 2.6, income: 1, line: 30, forces: true, shells: 0,
    field: [
      men(6, undefined, { at: { x: 430, y: 200 }, hold: true, tag: 'ambush' }), at(T.MORTAR, 560, 190, { tag: 'ambush' }), at(T.TANK, 540, 300, { tag: 'ambush' }),
      at(T.TESLA, 640, 250, { tag: 'ambush' }), men(6, undefined, { at: { x: 610, y: 350 }, hold: true, tag: 'ambush' }), at(T.MORTAR, 660, 330, { tag: 'ambush' }),
      ...[[470, 250], [500, 285], [585, 262], [680, 290]].map(([x, y]) => at(T.MINE_TANK, x, y)),
    ],
    ...list([
      { after: 22, firm: true, say: 'They have seen you', sub: 'A patrol down the road', send: [men(12, 'mid'), some(T.TANK, 1)] },
      truck(1, 33, 'Raiders in the dunes, north of the road', [some(T.JEEP, 1, undefined, { at: RAID_TOP }), men(6, undefined, { at: RAID_TOP })]),
      { after: 20, firm: true, say: 'Armor on the road', send: [some(T.TANK, 2, 'mid'), men(9, 'mid')] },
      truck(2, 20, 'Raiders again, from the south', [some(T.JEEP, 2, undefined, { at: RAID_LOW }), men(6, undefined, { at: RAID_LOW })]),
      { after: 20, firm: true, say: 'They bring guns', send: [some(T.MORTAR, 2), some(T.APC, 1, 'mid'), men(9)] },
      truck(3, 20, 'North of the road', [some(T.JEEP, 2, undefined, { at: RAID_TOP }), some(T.FLAMETHROWER, 2, undefined, { at: RAID_TOP })]),
      { after: 20, firm: true, say: 'All they have left', send: [some(T.TANK, 3, 'mid'), some(T.HELICOPTER, 1), men(9)] },
      truck(4, 20, 'From both sides', [some(T.JEEP, 2, undefined, { at: RAID_TOP }), men(6, undefined, { at: RAID_LOW }), some(T.FLAMETHROWER, 1, undefined, { at: RAID_LOW })]),
    ]),
    judge: (s, run, op) => {
      const trucks = s.gone.filter(g => g.tag === 'truck'), home = trucks.filter(g => g.through).length, dead = trucks.length - home;
      const all = trucks.length === 4;
      return {
        done: Math.min(1, home / 2), note: `${home} across, ${dead} lost, ${4 - trucks.length} to go`,
        over: lost(s, op) ?? (dead > 2 ? { won: false, stars: 0, why: 'Three trucks lost' } : all ? { won: home >= 2, stars: home - 1, why: `${home} trucks across` } : undefined),
      };
    },
  },
  {
    id: 'leviathan', name: 'The Beast of Steel', icon: '⚓', map: MapType.URBAN, seed: 14, level: 2,
    brief: 'They have put a battleship on tracks, and it is coming down the main street.',
    goal: 'Destroy the Leviathan', tip: 'Tanks on Hold, in one line, all shooting at once. Whoever gets behind it does nearly three times the damage.',
    stars: ['Destroy it', 'Before it crosses the middle', 'With nobody else through'],
    cash: 1300, crowd: 1.5, income: 1, line: 26,
    wave: n => n === 0 ? { after: 25, say: 'The vanguard', sub: 'It is not far behind them', send: [men(9, 'mid'), some(T.JEEP, 2)] }
      : n === 1 ? { after: 30, say: 'Engineers and guns', sub: 'They clear the road for it', send: [men(6), some(T.APC, 1, 'mid'), some(T.MORTAR, 1)] }
      : n === 2 ? { after: 30, firm: true, say: 'Leviathan', send: [some(T.LEVIATHAN, 1, 'mid', { tag: 'boss' }), some(T.TANK, 1, 'top'), some(T.TANK, 1, 'bot'), men(6)] }
      : { after: 26, firm: true, say: 'Its escort', send: [men(6), some(n % 2 ? T.ANTI_AIR : T.JEEP, 1)] },
    judge: (s, run, op) => {
      const it = s.gone.find(g => g.tag === 'boss'), up = s.men.some(m => m.tag === 'boss');
      return {
        done: it ? 1 : 0, note: it ? 'It is down' : up ? 'It is on the field' : `Expected in ${Math.max(0, Math.round(run.wave < 2 ? 85 - s.sec : 30 - (s.sec - run.launched)))}s`,
        over: it ? it.through ? { won: false, stars: 0, why: 'It went through' } : { won: true, stars: grade(it.x > 400, s.line >= op.line), why: `Destroyed ${it.x > 400 ? 'on their side' : 'on your side'} of the field` } : lost(s, op),
      };
    },
  },
  {
    id: 'zeppelins', name: 'Night of the Zeppelins', icon: '🎈', map: MapType.ARCHIPELAGO, seed: 15, level: 2,
    brief: 'Four airships are on their way to your headquarters, and the rain hides them until late.',
    goal: 'Bring them down before they are over your head', tip: 'Anti-air shoots them down, fighters do it faster. Tanks and rifles cannot reach them. Keep the army out from under.',
    stars: ['Hold out', 'Not one airship through', 'Nobody through at all'],
    cash: 1200, crowd: 1.4, income: 1.1, line: 28,
    ...list([
      { after: 30, say: 'Engines over the water', send: [some(T.ZEPPELIN, 1, 'mid', { hp: 0.4, tag: 'ship' }), men(6)] },
      { after: 42, say: 'Landing party', sub: 'Over the bridges', weather: ['rain', 60], send: [men(12), some(T.JEEP, 2), some(T.DRONE, 2)] },
      { after: 34, say: 'The second one', send: [some(T.ZEPPELIN, 1, 'top', { hp: 0.6, tag: 'ship' }), some(T.HELICOPTER, 1)] },
      { after: 42, say: 'Armor', sub: 'Tanks behind the airships', send: [some(T.TANK, 3), men(6), some(T.ANTI_AIR, 1)] },
      { after: 36, say: 'Two at once', send: [some(T.ZEPPELIN, 1, 'top', { hp: 0.6, tag: 'ship' }), some(T.ZEPPELIN, 1, 'bot', { hp: 0.8, tag: 'ship' }), some(T.HELICOPTER, 1), men(6)] },
    ]),
    judge: (s, run, op) => {
      const h = holdOut(s, run, op, 'The sky is empty'), ships = s.gone.filter(g => g.tag === 'ship'), by = ships.filter(g => g.through).length;
      if (h.over?.won) h.over.stars = grade(!by, !by && s.line >= op.line);
      return { ...h, done: ships.length / 4, note: `${ships.length - by} of 4 airships down${by ? `, ${by} through` : ''}` };
    },
  },
  {
    id: 'bastion', name: 'One Flag, One Hill', icon: '🚩', map: MapType.COUNTRYSIDE, seed: 16, level: 2,
    brief: 'Headquarters wants a photograph of that flag, and it has to be yours for as long as the exposure takes.',
    goal: 'Hold the middle flag for 150 seconds in all', tip: 'The clock runs while the flag is blue, and it stays blue until they take it. They shell the hill before every wave: men in a house or a bunker sit that out, a crowd does not.',
    stars: ['In six minutes', 'In four and a half', 'In three and a half'],
    cash: 1000, crowd: 2, income: 0.8, line: 30, limit: 360, shells: 460,
    field: [men(9, undefined, { at: { x: 415, y: 265 }, hold: true, tag: 'fort' }), at(T.TANK, 470, 235, { tag: 'fort' }), at(T.MORTAR, 520, 300, { tag: 'fort' })],
    wave: n => {
      const kinds: Group[][] = [
        [men(9, 'mid')], [some(T.JEEP, 2, 'mid'), men(6, 'mid')], [some(T.FLAMETHROWER, 3, 'mid'), men(6, 'top')], [some(T.TANK, 2, 'mid'), men(6, 'mid')],
        [some(T.MORTAR, 2), men(9, 'bot')], [some(T.APC, 2, 'mid'), some(T.TANK, 1, 'mid')], [some(T.HELICOPTER, 2), men(9, 'mid')],
      ];
      return { after: n ? 25 : 20, firm: true, say: ['They want it back', 'Again', 'Still not enough', 'Tanks for the flag', 'Mortars', 'Armor', 'From the air'][n % 7], send: [...kinds[n % 7], ...(n > 6 ? kinds[(n + 3) % 7] : [])] };
    },
    judge: (s, run, op) => ({
      done: Math.min(1, run.held / 150), note: `Held ${Math.floor(run.held)} of 150 seconds${s.flag === Team.EAST ? ', it is theirs' : ''}`,
      over: run.held >= 150 ? { won: true, stars: grade(s.sec <= 270, s.sec <= 210), why: `The picture was taken at ${mmss(s.sec)}` } : lost(s, op),
    }),
  },
  {
    id: 'highwater', name: 'High Water', icon: '🌊', map: MapType.COUNTRYSIDE, seed: 1, level: 2, landmarks: true,
    brief: 'Thirteen tanks and carriers on one road, and hardly anything you have will stop them. Upstream there is a dam.',
    goal: 'Stop the column, by water if you can', tip: 'Have tanks, guns or mortars wait on Hold within reach of the dam, and press Open fire shortly before the column is at the bridges. It takes some breaking, so shoot it half down before they come and call your guns off.',
    stars: ['Hold out', 'Drown six of them', 'Drown twelve'],
    cash: 1200, crowd: 1, income: 1, line: 22,
    ...list([
      { after: 22, say: 'Scouts', sub: 'They are looking for the crossing', send: [men(9, 'mid')] },
      { after: 32, say: 'The vanguard', sub: 'Jeeps, and men behind them', send: [some(T.JEEP, 3), men(9)] },
      { after: 48, firm: true, say: 'The column', sub: 'Thirteen machines. The water needs a few seconds to get here', send: [some(T.TANK, 4, 'mid', { hp: 3.5 }), some(T.TANK, 3, 'top', { hp: 3.5 }), some(T.TANK, 3, 'bot', { hp: 3.5 }), some(T.APC, 3, 'mid', { hp: 3.5 })] },
      { after: 50, say: 'The second column', sub: 'With no river in the way they come anywhere', send: [some(T.TANK, 4), men(12)] },
      { after: 36, say: 'The rearguard', sub: 'That is all of them', send: [some(T.TANK, 3), some(T.HELICOPTER, 2), men(12), some(T.MORTAR, 2)] },
    ]),
    judge: (s, run, op) => {
      const h = holdOut(s, run, op, `${s.swept} of them went down the river`);
      if (h.over?.won) h.over.stars = grade(s.swept >= 6, s.swept >= 12);
      return s.swept ? { ...h, note: `${h.note}, ${s.swept} drowned` } : h;
    },
  },
  {
    id: 'caldera', name: 'Into the Caldera', icon: '🌋', map: MapType.VOLCANO, seed: 17, level: 3,
    brief: 'Three heavy guns behind the lava, dug in among bunkers. The smoke keeps your planes on the ground, and the mountain is on nobody\'s side.',
    goal: 'Silence the three guns in seven minutes', tip: 'The guns outrange you, so do not wait for them. The rock arch cannot be shot away, and helicopters need no bridge.',
    stars: ['In seven minutes', 'In five and a half', 'In four'],
    cash: 1400, crowd: 1.5, income: 1.1, line: 30, limit: 420, forces: true, shells: 0, grounded: true,
    field: [
      ...[165, 265, 375].map(y => at(T.ARTILLERY, 725, y, { tag: 'gun', hp: 8 })),
      ...[165, 265, 375].flatMap(y => [at(T.BUNKER, 600, y), at(T.ANTI_AIR, 700, y + 30), men(6, undefined, { at: { x: 640, y: y - 20 }, hold: true, tag: 'fort' })]),
      at(T.TESLA, 660, 215), at(T.TESLA, 660, 320), at(T.TANK, 555, 215, { tag: 'fort' }), at(T.TANK, 555, 320, { tag: 'fort' }), at(T.MORTAR, 690, 265, { tag: 'fort' }),
    ],
    wave: n => ({ after: n ? 38 : 45, firm: true, say: ['Relief', 'Reinforcements'][Math.min(1, n)], sub: 'For the garrison', send: [men(6), n % 3 === 2 ? some(T.TANK, 1 + (n > 5 ? 1 : 0)) : n % 3 ? some(T.JEEP, 1) : some(T.FLAMETHROWER, 2)] }),
    judge: (s, _run, op) => {
      const left = s.men.filter(m => m.tag === 'gun').length, down = s.gone.filter(g => g.tag === 'gun').length;
      return {
        done: down / 3, note: `${left} ${left === 1 ? 'gun' : 'guns'} still firing`,
        over: down >= 3 ? { won: true, stars: grade(s.sec <= 330, s.sec <= 240), why: `Silent after ${mmss(s.sec)}` } : lost(s, op),
      };
    },
  },
  {
    id: 'liftoff', name: 'Lift-off', icon: '🚀', map: MapType.MOON, seed: 4, level: 3, landmarks: true,
    brief: 'The last rocket home is on its pad and needs four and a half minutes. Everybody on the other side has heard the countdown.',
    goal: 'Keep the rocket standing until it leaves', tip: 'Their tanks and guns shoot at the rocket as soon as they can reach it, so stop them on the far side of the chasm. Blow up a bridge, and their machines have to take the other one.',
    stars: ['It takes off', 'With half of it unharmed', 'With hardly a scratch'],
    cash: 1300, crowd: 2.4, income: 1.1, line: 30, launchAt: 270,
    guard: { name: 'Rocket', icon: '🚀', text: 'Their guns shoot at it as soon as it is in reach. If it goes, everybody stays.' },
    wave: n => {
      const kinds: [string, Group[]][] = [
        ['They have heard the countdown', [men(9, 'mid'), some(T.JEEP, 2)]], ['Tanks', [some(T.TANK, 2, 'mid'), men(6)]], ['Guns', [some(T.ARTILLERY, 2), men(6, 'top')]],
        ['Commandos', [some(T.SPECIAL_FORCES, 3, 'bot'), some(T.JEEP, 2)]], ['Fighters, and tanks below', [some(T.FIGHTER, 2), some(T.TANK, 2)]], ['A whole battery', [some(T.ARTILLERY, 2), some(T.MORTAR, 3), men(9)]],
        ['Leviathan', [some(T.LEVIATHAN, 1, 'mid', { hp: 0.6 }), men(6)]], ['Armor', [some(T.TANK, 4), men(9)]],
      ];
      const [say, send] = kinds[n % kinds.length];
      return { after: n ? 27 : 22, firm: true, say, sub: 'After the rocket', send: n < kinds.length ? send : [...send, ...kinds[(n + 3) % kinds.length][1]] };
    },
    judge: (s, _run, op) => {
      const l = s.landmark, left = Math.max(0, op.launchAt! - s.sec);
      return {
        done: Math.min(1, s.sec / op.launchAt!), note: l?.away ? 'It is away' : `T minus ${mmss(left)}`,
        over: l?.away ? s.sec >= op.launchAt! + 7 ? { won: true, stars: grade(l.hp >= 0.5, l.hp >= 0.9), why: `Everybody is on the way home, with ${Math.round(l.hp * 100)}% of the rocket` } : undefined
          : !l || l.fell ? { won: false, stars: 0, why: 'The rocket is gone' } : lost(s, op),
      };
    },
  },
  {
    id: 'legends', name: 'Legends of War', icon: '👑', map: MapType.WINTER, seed: 18, level: 3,
    brief: 'Everything they ever built, on one road, in one night.',
    goal: 'Survive eight waves and both of their legends', tip: 'Start with the economy, you will need it. Anti-air for the airship and a line of tanks for the battleship, and in the end both at the same time.',
    stars: ['Survive', 'With half the headquarters standing', 'Untouched'],
    cash: 1500, crowd: 1.5, income: 1.3, line: 40,
    ...list([
      { after: 25, say: 'It begins', send: [men(12), some(T.JEEP, 2)] },
      { after: 34, say: 'Armor', send: [some(T.TANK, 3), men(9)] },
      { after: 36, say: 'From the air', send: [some(T.HELICOPTER, 2), some(T.DRONE, 2), men(9)] },
      { after: 38, say: 'Airship', weather: ['snow', 45], send: [some(T.ZEPPELIN, 1, 'mid', { hp: 0.7 }), men(9)] },
      { after: 42, say: 'Shock troops', send: [some(T.SPECIAL_FORCES, 3), some(T.FLAMETHROWER, 4), some(T.APC, 2)] },
      { after: 40, say: 'Battleship', send: [some(T.LEVIATHAN, 1, 'mid', { hp: 0.8 }), some(T.TANK, 2)] },
      { after: 50, say: 'Artillery', sub: 'They soften you up for the end', send: [some(T.ARTILLERY, 3), some(T.TANK, 3), men(12), some(T.MEDIC, 2)] },
      { after: 48, firm: true, say: 'Both of them', send: [some(T.LEVIATHAN, 1, 'mid'), some(T.ZEPPELIN, 1, 'top', { hp: 0.8 }), some(T.TANK, 2), men(9), some(T.HELICOPTER, 1)] },
    ]),
    judge: (s, run, op) => holdOut(s, run, op, 'They will sing about this one'),
  },
];

const EARLY = 5;                   // the field has been clear this long: the next wave need not wait
export const LOOK_TICKS = 15;      // how often the engine asks
/** A wave comes behind shells on whoever stands this near their edge, and in a
 *  hurry. Without it the best defence was to line up where they line up. */
export const OUTPOST = 300, WAVE_SURGE_MS = 7000;

/** One look at the field: whom to send in, and how the order stands */
export function direct(op: Operation, was: Run, s: Sight, rnd: Rng): { run: Run; send: Wave | null; standing: Standing; next: number | null } {
  const run: Run = { ...was, held: was.held + (s.flag === Team.WEST ? s.sec - was.seen : 0), seen: s.sec };
  const clear = !foes(s).some(m => !m.tag || m.tag === 'boss' || m.tag === 'ship') && !s.bosses;
  run.clear = clear ? run.clear ?? s.sec : null;
  const coming = op.wave(run.wave, rnd);
  let send: Wave | null = null, next: number | null = null;
  if (coming) {
    const due = run.launched + coming.after;
    const early = !coming.firm && run.wave > 0 && run.clear !== null && s.sec - run.clear >= EARLY && s.sec - run.launched > EARLY * 2;
    if (s.sec >= due || early) { send = coming; run.wave++; run.launched = s.sec; run.clear = null; }
    else next = Math.max(0, Math.ceil(due - s.sec));
  }
  return { run, send, next, standing: op.judge(s, run, op) };
}

const TOP = HORIZON_Y + 45, DEEP = CANVAS_HEIGHT - 45 - TOP;
export interface Arrival { team: Team; type: UnitType; x: number; y: number; squad: number | null; hold?: boolean; tag?: string; hp?: number }
/** Who stands where: riflemen in ranks of three, machines side by side behind the edge */
export function muster(groups: Group[], rnd: Rng, crowd = 1): Arrival[] {
  const out: Arrival[] = [];
  let squad = 0;
  for (const g of groups) {
    const team = g.team ?? Team.EAST, dir = team === Team.WEST ? -1 : 1, edge = team === Team.WEST ? 30 : 770, foot = g.type === T.SOLDIER;
    const boss = isBoss(g.type), theirs = team === Team.EAST && !g.hold; // a garrison is there by count
    const n = !theirs || boss ? g.n ?? 1 : foot ? Math.round((g.n ?? 1) * crowd / 3) * 3 : Math.max(1, Math.round((g.n ?? 1) * crowd));
    const hp = boss ? (g.hp ?? 1) * crowd : g.hp;
    const gap = foot ? 13 : 34, files = foot ? 3 : Math.max(1, Math.min(4, n)), ranks = Math.ceil(n / files);
    const third = g.lane === 'top' ? 0 : g.lane === 'mid' ? 1 : g.lane === 'bot' ? 2 : Math.floor(rnd() * 3);
    const cy = g.at?.y ?? TOP + DEEP * (third + 0.3 + rnd() * 0.4) / 3;
    for (let k = 0; k < n; k++) {
      const rank = Math.floor(k / files), file = k % files;
      if (foot && k % 3 === 0) squad++;
      const y = cy + (file - (files - 1) / 2) * gap + (foot ? rnd() * 4 : 0);
      out.push({
        team, type: g.type, squad: foot ? squad : null, hold: g.hold, tag: g.tag, hp,
        // Behind the edge there is room for a rank or two; the rest starts ahead of them
        x: g.at ? g.at.x + (rank - (ranks - 1) / 2) * 15 : edge + dir * 20 - dir * rank * (foot ? 15 : 32),
        y: Math.max(TOP - 25, Math.min(TOP + DEEP + 20, y)),
      });
    }
  }
  return out;
}

// ── What the player has done with them ──────────────────────────────────────
export type OpLog = Record<string, { stars: number; sec: number; tries: number }>;
const KEY = 'ewv-operations';
export function loadOps(): OpLog {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (o && typeof o === 'object' && !Array.isArray(o)) return Object.fromEntries(Object.entries(o).filter(([, v]: [string, any]) => v && Number.isFinite(v.stars) && Number.isFinite(v.sec) && Number.isFinite(v.tries))) as OpLog;
  } catch { /* unreadable: start over */ }
  return {};
}
export function saveOps(log: OpLog) { try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* ignore */ } }
export function fileOp(log: OpLog, id: string, stars: number, sec: number): OpLog {
  const was = log[id] ?? { stars: 0, sec: 0, tries: 0 };
  const better = stars > was.stars || (stars > 0 && stars === was.stars && sec < was.sec);
  return { ...log, [id]: { stars: better ? stars : was.stars, sec: better ? sec : was.sec, tries: was.tries + 1 } };
}
/** The first two are open; every one won opens another */
export const isOpen = (log: OpLog, index: number) => index < 2 + OPERATIONS.filter(o => (log[o.id]?.stars ?? 0) > 0).length;
export const opStars = (log: OpLog) => OPERATIONS.reduce((n, o) => n + (log[o.id]?.stars ?? 0), 0);
