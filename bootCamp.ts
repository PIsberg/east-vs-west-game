// @lat: [[lat.md/modes#Modes#Boot Camp]]
import { Team, UnitType, type Stance, type Unit } from './types';

// Boot Camp: eight orders on a real battlefield with nobody commanding the other
// side. Pure data-in/data-out: `step(drill, sight)` looks at what the HUD already
// knows and says how the drill goes on and which enemies to send in. A new
// lesson is one more entry in LESSONS.

/** What the instructor can see. Built from the 10fps snapshot, the camera and the HUD. */
export interface Sight {
  tick: number;
  units: Unit[];
  score: Record<Team, number>;
  flag: Team | null;
  strikeLock: number;          // seconds until Air Command is ready again
  stance: Stance;              // the whole army's order, which a unit's own one overrides
  selected: boolean;           // some of the recruit's men are selected
  armed: UnitType | null;      // a strike is waiting for its target
  driving: boolean;            // the recruit sits in one of his units
  wheelKills: number;          // what he has destroyed from there
  cam: { dist: number; tx: number; tz: number; az: number; pol: number } | null;
}

export interface Drill {
  lesson: number;              // LESSONS.length = passed
  from: Sight | null;          // how things stood when this lesson (or its latest wave) began
  met: boolean;                // the enemies sent in have shown up
  doneAt: number | null;       // tick at which the lesson was learnt; the praise is up since then
  tries: number;               // waves sent in this lesson
}

/** Where the light falls: something in the HUD, or a spot on the field */
export type Spot = { css: string } | { x: number; y: number } | null;

export interface Lesson {
  id: string;
  title: string;
  text: string;
  touch?: string;              // the same for fingers
  again?: string;              // said when a wave got away and the next one comes
  praise: string;
  foes?: UnitType[];
  learnt: (s: Sight, from: Sight) => boolean;
  spot: (s: Sight) => Spot;
}

const T = UnitType;
const FLAG = { x: 400, y: 275 };
const mine = (s: Sight) => s.units.filter(u => u.team === Team.WEST && u.health > 0);
const theirs = (s: Sight) => s.units.filter(u => u.team === Team.EAST && u.health > 0);
const orderOf = (s: Sight, u: Unit): Stance => u.orders ?? s.stance;
const onFoot = (s: Sight) => mine(s).filter(u => u.type === T.SOLDIER);
const at = (u?: Unit): Spot => u ? { x: u.position.x, y: u.position.y } : null;
const card = (type: UnitType): Spot => ({ css: `[data-unit="${type}"][data-team="WEST"]` });
const heap = (us: Unit[]): Spot => us.length ? { x: us.reduce((n, u) => n + u.position.x, 0) / us.length, y: us.reduce((n, u) => n + u.position.y, 0) / us.length } : null;

export const LESSONS: Lesson[] = [
  {
    id: 'buy', title: 'Buy a squad',
    text: 'Welcome, recruit. The lit card is a rifle squad. Click it.',
    touch: 'Welcome, recruit. The lit card is a rifle squad. Tap it.',
    praise: 'Three riflemen, and they already know which way the enemy is.',
    learnt: s => onFoot(s).length > 0,
    spot: () => card(T.SOLDIER),
  },
  {
    id: 'hold', title: 'Give an order',
    text: 'They march until somebody stops them. Click one of your men, then Hold.',
    touch: 'They march until somebody stops them. Tap one of your men, then Hold.',
    praise: 'They stand. Leave them there for a while and they dig in.',
    learnt: s => mine(s).some(u => orderOf(s, u) === 'hold'),
    spot: s => !onFoot(s).length ? card(T.SOLDIER) : s.selected ? { css: '[data-order="hold"]' } : at(onFoot(s)[0]),
  },
  {
    id: 'look', title: 'Look around',
    text: 'Hold the right mouse button and drag to turn the view. The wheel zooms.',
    touch: 'One finger turns the view, two fingers zoom.',
    praise: 'Good eyes. The button with the little house brings the whole field back.',
    learnt: (s, from) => !!s.cam && !!from.cam && Math.abs(s.cam.az - from.cam.az) + Math.abs(s.cam.pol - from.cam.pol) + Math.abs(s.cam.dist / from.cam.dist - 1) + Math.abs(s.cam.tx - from.cam.tx) / 400 > 0.12,
    spot: () => null,
  },
  {
    id: 'flag', title: 'Take the flag',
    text: 'The flag in the middle pays half as much again to whoever holds it. Attack until your men stand in the circle, then Hold until it turns blue.',
    praise: 'Ours. Watch your money now.',
    learnt: s => s.flag === Team.WEST,
    spot: s => {
      const inside = mine(s).filter(u => Math.hypot(u.position.x - FLAG.x, u.position.y - FLAG.y) < 55);
      if (inside.length) return inside.some(u => orderOf(s, u) === 'hold') ? FLAG : s.selected ? { css: '[data-order="hold"]' } : at(inside[0]);
      // Nobody left who could still walk to it: a fresh squad will
      const coming = onFoot(s).filter(u => u.position.x < FLAG.x);
      if (!coming.length) return card(T.SOLDIER);
      const idle = coming.find(u => orderOf(s, u) !== 'advance');
      return !idle ? FLAG : s.selected ? { css: '[data-order="advance"]' } : at(idle);
    },
  },
  {
    id: 'tank', title: 'Stop a tank',
    text: 'Enemy tank. Rest the mouse on a card and it tells you whom that unit beats. Helicopters eat tanks.',
    touch: 'Enemy tank. Every unit beats some and fears others. Helicopters eat tanks.',
    again: 'That one got through. Here comes the next. A helicopter, recruit!',
    praise: 'Scrap metal. The right unit is worth three of the wrong ones.',
    foes: [T.TANK],
    learnt: (s, from) => !theirs(s).some(u => u.type === T.TANK) && s.score[Team.EAST] === from.score[Team.EAST],
    spot: s => mine(s).some(u => u.type === T.HELICOPTER || u.type === T.DRONE) ? at(theirs(s).find(u => u.type === T.TANK)) : card(T.HELICOPTER),
  },
  {
    id: 'strike', title: 'Call an air strike',
    text: 'Infantry, a whole heap of them. Click Napalm, then the spot where it should land.',
    touch: 'Infantry, a whole heap of them. Tap Napalm, then the spot where it should land.',
    again: 'More of them. Napalm first, then the target.',
    praise: 'On its way. After a strike the planes need time to rearm.',
    foes: [T.SOLDIER, T.SOLDIER, T.SOLDIER, T.SOLDIER],
    learnt: s => s.strikeLock > 0,
    spot: s => s.armed ? heap(theirs(s)) : card(T.AIRSTRIKE),
  },
  {
    id: 'wheel', title: 'Take the wheel',
    text: 'Any unit of yours can be your own. Press F to climb in. W, A, S and D drive, the mouse aims, the left button fires. Shoot that truck yourself.',
    touch: 'Any unit of yours can be your own. Tap Drive to climb in. The left thumb drives, the right one aims, the red button fires. Shoot that truck yourself.',
    again: 'Your men were quicker, or it got away. This next one is yours.',
    praise: 'Now that is leading from the front. F again, and you are back on the hill.',
    foes: [T.TRANSPORT],
    learnt: (s, from) => s.wheelKills > from.wheelKills,
    spot: s => s.driving ? null : mine(s).length ? { css: '[data-testid="take-wheel"]' } : card(T.TANK),
  },
  {
    id: 'score', title: 'Break through',
    text: 'Every man who reaches the far edge scores, a tank counts three. A hundred points win a battle. Bring me five.',
    praise: 'Five points. That is all there is to it, and then somebody shoots back.',
    learnt: (s, from) => s.score[Team.WEST] >= from.score[Team.WEST] + 5,
    spot: s => mine(s).length < 3 ? card(T.TANK) : null,
  },
];

const PRAISE_TICKS = 210; // 2.8 s
const REST_TICKS = 150;   // between a lost wave and the next

export const newDrill = (): Drill => ({ lesson: 0, from: null, met: false, doneAt: null, tries: 0 });
export const passed = (d: Drill) => d.lesson >= LESSONS.length;

/** One look at the field: how the drill goes on, and whom to send in */
export function step(d: Drill, s: Sight): { drill: Drill; send: UnitType[] } {
  const stay = { drill: d, send: [] as UnitType[] };
  if (passed(d)) return stay;
  const lesson = LESSONS[d.lesson];
  if (d.doneAt !== null) {
    return s.tick - d.doneAt < PRAISE_TICKS ? stay : { drill: { ...newDrill(), lesson: d.lesson + 1 }, send: [] };
  }
  if (!d.from) return { drill: { ...d, from: s, tries: 1 }, send: lesson.foes ?? [] };
  const met = d.met || !lesson.foes || theirs(s).length > 0;
  if (!met) return stay;
  if (lesson.learnt(s, d.from)) return { drill: { ...d, met, doneAt: s.tick }, send: [] };
  // The wave is gone and nothing was learnt from it: send another
  if (lesson.foes && !theirs(s).length && s.tick - d.from.tick > REST_TICKS) return { drill: { ...d, from: s, met: false, tries: d.tries + 1 }, send: lesson.foes };
  return met === d.met ? stay : { drill: { ...d, met }, send: [] };
}

/** The recruit has had enough of this one */
export const skip = (d: Drill): Drill => passed(d) ? d : { ...newDrill(), lesson: d.lesson + 1 };
