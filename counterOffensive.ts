// @lat: [[lat.md/game-loop#Game loop#Counter-offensives]]
import { UnitType } from './types';

// Two rules that keep a battle open to the end. Pure data in, data out, like
// warCards.ts; GameCanvas applies them inside the tick.
//
// Why they exist: whoever won the first big fight used to win the match. The
// winner's army stood at the loser's door and shot every reinforcement as it
// arrived, so 25 of 25 CPU-vs-CPU matches ended with the loser on 0 to 2
// points, decided after a sixth of the playing time (scripts/match-harness.cjs).

/** A counter-offensive is called each time the foe gets this much closer to
 *  winning, in percent of a win: at 25, 50 and 75 points against you */
export const COUNTER_STEP = 25;
/** ...unless you are nearly level: help is for the side that is behind */
export const COUNTER_MIN_GAP = 10;

/** The battle group. It arrives together, which is the whole point: the same
 *  units bought one at a time die one at a time. */
export const COUNTER_FORCE: UnitType[] = [
  UnitType.TANK, UnitType.TANK, UnitType.TANK, UnitType.ANTI_AIR, UnitType.JEEP,
  UnitType.MEDIC, UnitType.SOLDIER, UnitType.SOLDIER, UnitType.SOLDIER,
];
/** The barrage that opens it: one shell on each of the foe's forward units */
export const COUNTER_BARRAGE = { shells: 16, damage: 240, radius: 55, reach: 440, firstTick: 40, gapTicks: 7 };
export const COUNTER_SURGE_MS = 12000;   // the rally surge, free
export const COUNTER_PUSH_TICKS = 1500;  // a CPU commander attacks for this long, whatever the odds

/**
 * How many counter-offensives the losing side should have had by now, given
 * how far the foe has come and how far it has come itself (percent of a win).
 * `called` is what it has had. Steps passed while nearly level are used up.
 */
export function counterDue(called: number, foe: number, own: number): { called: number; launch: boolean } {
  const due = Math.min(Math.ceil(100 / COUNTER_STEP) - 1, Math.floor(foe / COUNTER_STEP));
  if (due <= called || foe >= 100) return { called, launch: false };
  return { called: due, launch: foe - own >= COUNTER_MIN_GAP };
}

/** Late breakthroughs count for more. Times are on the scoreboard clock. */
export const ESCALATION = [{ atSec: 180, mult: 2 }, { atSec: 360, mult: 3 }];
export const ESCALATION_TEXT = ESCALATION.map(e => `${e.mult === 2 ? 'double' : 'triple'} after ${Math.floor(e.atSec / 60)}:${String(e.atSec % 60).padStart(2, '0')}`);
export const escalationAt = (clockMs: number) =>
  ESCALATION.reduce((m, e) => clockMs >= e.atSec * 1000 ? e.mult : m, 1);
