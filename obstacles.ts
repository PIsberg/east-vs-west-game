// @lat: [[lat.md/units#Units#Tank obstacles]]
import { CANVAS_HEIGHT, HORIZON_Y } from './constants';
import { Team, UnitType, type TerrainObject, type Vector2D } from './types';

// Tank obstacles, pure data-in/data-out; the engine applies it. A purchase is a row of
// them across the field, in the buyer's own half: steel hedgehogs for the West, concrete
// teeth for the East. They hold the enemy's vehicles and nobody else. His drivers go round
// a row if there is a way round, and if there is none they push until it gives, which
// takes a lorry much longer than a tank. So a row is time, and whoever lays it needs
// somebody there to use it. Men walk between them, and lie down behind them.

export const OBSTACLES = {
  row: 3, gap: 26,     // pieces to a row, and px from one to the next: nothing with wheels fits between
  size: 9, health: 120,
  lay: 225,            // ticks until it stands; before that it holds nobody
  most: 12,            // standing per side
  away: 34,            // px from an enemy, or one could lay them under his tracks
  seen: 62,            // px from which a driver sees one, and that is late
  detour: 150,         // px he goes out of his way for it
  cut: 45, torch: 55,  // what an engineer takes off one with every go of his torch, and how near he has to be
  debris: 720,         // ticks the pieces count as lying there
} as const;

/** How hard a hull pushes, in health a tick */
const PUSH = { foot: 0, wheeled: 0.35, tracked: 0.7 } as const, HEAVY = 2.5;
export const pushOf = (type: UnitType, move: keyof typeof PUSH, colossus?: boolean): number => colossus || type === UnitType.MAMMOTH ? HEAVY : PUSH[move];

export const stands = (o: TerrainObject): boolean => o.type === 'obstacle' && o.state !== 'broken';
/** Is this in the way of a vehicle of that side? */
export const bars = (o: TerrainObject, team: Team, tick: number): boolean => stands(o) && o.owner !== team && tick >= (o.ready ?? 0);

/** Where the pieces of a row come to stand: across the field, a little out of line */
export const rowAt = (at: Vector2D, row: number = OBSTACLES.row): Vector2D[] =>
  Array.from({ length: row }, (_, i) => ({ x: at.x + (i % 2 ? 5 : -2), y: at.y + (i - (row - 1) / 2) * OBSTACLES.gap }));

/** Is there room for one? The water, the road to a bridge, houses and whatever else stands there say no */
export const fits = (at: Vector2D, things: TerrainObject[]): boolean =>
  at.y > HORIZON_Y + 12 && at.y < CANVAS_HEIGHT - 8 && !things.some(o => {
    const dx = Math.abs(o.x - at.x), dy = Math.abs(o.y - at.y);
    switch (o.type) {
      case 'river': return dx < (o.width ?? 40) / 2 + 8 && dy < (o.height ?? 22) / 2 + 8;
      case 'bridge': return dx < (o.width ?? 60) / 2 + 44 && dy < (o.height ?? 40) / 2 + 10;
      case 'building': return dx < (o.width || o.size * 2.6) / 2 + 12 && dy < (o.height || o.size * 2) / 2 + 12;
      case 'obstacle': return stands(o) && Math.hypot(dx, dy) < 17;
      case 'rock': return Math.hypot(dx, dy) < 22;
      case 'wreck': case 'crate': case 'barrel': return o.state !== 'broken' && Math.hypot(dx, dy) < o.size + 8;
      case 'tree': return o.state !== 'broken' && Math.hypot(dx, dy) < 11;
      default: return false;
    }
  });

/**
 * Round a row, or several that stand close enough to be one: the y to steer for, or null if
 * there is no way round worth the drive, and then he pushes. `clear`: how far off he keeps.
 */
export const wayRound = (at: Vector2D, block: TerrainObject, things: TerrainObject[], team: Team, tick: number, clear: number): number | null => {
  let up = block.y, down = block.y;
  const wall = things.filter(o => Math.abs(o.x - block.x) < 60 && bars(o, team, tick));
  for (let grown = true; grown;) {
    grown = false;
    for (const o of wall) {
      if (o.y < up && up - o.y < clear * 2) { up = o.y; grown = true; }
      if (o.y > down && o.y - down < clear * 2) { down = o.y; grown = true; }
    }
  }
  const over = up - clear - 2, under = down + clear + 2;
  const climb = over > HORIZON_Y + 12 ? at.y - over : Infinity, dive = under < CANVAS_HEIGHT - 12 ? under - at.y : Infinity;
  return Math.min(climb, dive) > OBSTACLES.detour ? null : climb < dive ? over : under;
};

/**
 * What is left of a move once the obstacles in its way have had their say, and which of
 * them it pushes against. `reach`: half the width of the hull. It slides along them, so
 * whoever touches the end of a row gets round it.
 */
export const shoulder = (at: Vector2D, move: Vector2D, reach: number, things: TerrainObject[], team: Team, tick: number): { move: Vector2D; against: TerrainObject[] } => {
  const against: TerrainObject[] = [], clear = OBSTACLES.size + reach;
  let { x, y } = move;
  if (!x && !y) return { move, against };
  for (const o of things) {
    if (!bars(o, team, tick)) continue;
    const dx = o.x - at.x, dy = o.y - at.y, d = Math.hypot(dx, dy) || 1, into = (x * dx + y * dy) / d; // how fast he drives at it
    if (into <= 0 || d - into > clear) continue;
    const give = Math.min(into, clear - (d - into));
    x -= dx / d * give; y -= dy / d * give;
    against.push(o);
  }
  // Wedged between two he would be pushed out of one into the other
  if (against.length > 1) { const k = x * move.x + y * move.y; if (k < 0.5 * (move.x ** 2 + move.y ** 2)) { x = 0; y = 0; } }
  return { move: { x, y }, against };
};
