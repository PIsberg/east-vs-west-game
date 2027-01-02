// @lat: [[lat.md/scenery#Scenery#Hills]]
import { MapType, type TerrainObject } from '../types';
import { railX, type Rail } from '../goldTrain';

// ── The shape of a hill ─────────────────────────────────────────────────────
// Two ramps, to the west and to the east, because that is how armies get onto it, a broad
// crown between them, and cliffs on the sides nobody marches over. The rules call everybody
// within 0.7 of its size "on the hill" (GameCanvas, isOnHill), so at that distance one is well
// up already, and at the top of the cliff.
//
// A cliff is made of blocks: rows round the hill, one below the other, cut into cells, each
// with a level top of its own. Who stands on it and what is drawn (components/Hills.tsx) ask the
// same corners, so nobody stands in a rock.

export const HILL_HEIGHT = 40;

/** What the cliffs of a map are made of */
export interface Crag {
    rows: number[];  // where each row of blocks begins and the last one ends, 1 is the foot of the hill
    cell: number;    // how wide a block is, px
    half: number;    // how far round it goes to either side, radians
    jit: number;     // how uneven the blocks are, px up or down
    ragged: number;  // and how far they stand out or in, px
    gaps: number;    // the share of blocks that is turf instead
    north: number;   // how likely it has one on the far side too
    bevel: number;   // how far their edges are worn off, px
    zig?: number;    // every other corner stands out by this share of a row: six-sided columns
}
const rows = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n);
export const CRAG: Record<MapType, Crag> = {
    [MapType.COUNTRYSIDE]: { rows: [0.6, 0.7, 0.79, 0.89], cell: 11, half: 0.78, jit: 2.5, ragged: 2.4, gaps: 0.2, north: 0.4, bevel: 1.5 },
    [MapType.URBAN]:       { rows: [0.54, 0.67, 0.8, 0.93], cell: 17, half: 0.95, jit: 0.7, ragged: 1.8, gaps: 0.1, north: 1, bevel: 0 },
    [MapType.DESERT]:      { rows: [0.58, 0.67, 0.76, 0.85, 0.94], cell: 14, half: 1.02, jit: 0.9, ragged: 2, gaps: 0.07, north: 1, bevel: 0.7 },
    [MapType.ARCHIPELAGO]: { rows: [0.6, 0.71, 0.82, 0.92], cell: 10, half: 0.85, jit: 1.6, ragged: 2.2, gaps: 0.14, north: 0.6, bevel: 1.5 },
    [MapType.WINTER]:      { rows: [0.6, 0.71, 0.81, 0.91], cell: 6.5, half: 0.85, jit: 2, ragged: 1.2, gaps: 0.1, north: 0.5, bevel: 0.6 },
    [MapType.VOLCANO]:     { rows: rows(0.56, 0.95, 6), cell: 5.4, half: 1, jit: 2, ragged: 0.5, gaps: 0.02, north: 0.9, bevel: 0, zig: 0.26 },
    [MapType.MOON]:        { rows: [0.62, 0.75, 0.88], cell: 13, half: 0.8, jit: 2.2, ragged: 2.4, gaps: 0.24, north: 0.6, bevel: 1.1 },
};

/** One cliff: its blocks, row by row. `top` is NaN where there is turf. `corners` is where four blocks meet, x and z from the middle of the hill, one more than there are blocks either way */
export interface Cliff { at: number; half: number; cols: number; rows: number[]; top: Float32Array; corners: Float32Array; seed: number; line: (i: number, a: number) => number } // `line`: where row i begins in this direction
export interface Hill {
    x: number; z: number; r: number; map?: MapType; cliffs: Cliff[];
    edge: (a: number) => number;                 // the foot is no circle: how far out it is in this direction
    swell: (x: number, z: number) => number;     // the hill without its blocks: for what flies over it
    height: (x: number, z: number) => number;
    crag: (x: number, z: number) => boolean;     // bare rock there
}

const smooth = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/** From 0 to 1 at one and the same slope, but for the two ends */
const ramp = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t < 0.2 ? t * t * 3.125 : t > 0.8 ? 1 - (1 - t) ** 2 * 3.125 : (t - 0.1) * 1.25;
/** A number from 0 to 1 of a place's own */
export const chance = (a: number, b: number, c = 0) => { const h = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return h - Math.floor(h); };
const apart = (a: number, b: number) => { const d = (a - b) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };

// Where the railway goes through it
export const CUT_FLOOR = 14, CUT_EDGE = 40;

/** `stands`: what is on it from the start, `rings`: what is painted on the ground. There it has no blocks */
export const hillOf = (t: TerrainObject, map?: MapType, rail?: Rail, stands: TerrainObject[] = [], rings: { x: number; y: number; r: number }[] = []): Hill => {
    const p = Math.abs(Math.sin(t.x * 12.9898 + t.y * 78.233) * 43758.5453) % (Math.PI * 2), r = t.size, luck = p / (Math.PI * 2);
    const c2 = Math.cos(p), s2 = Math.sin(p), c3 = Math.cos(p * 2.3), s3 = Math.sin(p * 2.3);
    const edge = (a: number) => 1 + 0.05 * (Math.cos(2 * a) * c2 + Math.sin(2 * a) * s2) + 0.05 * (Math.cos(3 * a) * c3 + Math.sin(3 * a) * s3);
    const plan = map && CRAG[map], cliffs: Cliff[] = [];
    // South is where the player looks from. The ramps stay free
    if (plan) for (const side of [1, -1]) {
        const mine = chance(luck, side); if (side < 0 && mine > plan.north) continue;
        const half = plan.half * (side > 0 ? 1 : 0.8) * (0.86 + 0.28 * chance(luck, side, 1)), at = side * Math.PI / 2 + (chance(luck, side, 2) - 0.5) * 2 * Math.max(0, 1.14 - half);
        const cols = Math.max(3, Math.round(2 * half * r * 0.76 / plan.cell)), seed = luck * 97 + side * 13, sway = (plan.rows[1] - plan.rows[0]) * 0.24, line = (i: number, a: number) => plan.rows[i] + sway * (Math.sin(a * 5 + seed + i * 2.4) + 0.7 * Math.sin(a * 11 - seed * 2 + i * 4.1)) * (i ? 1 : 0.6);
        const n = plan.rows.length - 1, corners = new Float32Array((n + 1) * (cols + 1) * 2);
        for (let i = 0; i <= n; i++) for (let k = 0; k <= cols; k++) {
            const luck = (q: number) => chance(seed + q, i * 57 + 3, k) - 0.5, a = at - half + (k + luck(1) * 0.5) / cols * 2 * half;
            const d = (line(i, a) + luck(2) * 2 * plan.ragged / r + (i > 0 && i < n ? (k % 2 ? 1 : -1) * (plan.zig ?? 0) * (plan.rows[1] - plan.rows[0]) : 0)) * r * edge(a);
            corners[(i * (cols + 1) + k) * 2] = Math.cos(a) * d; corners[(i * (cols + 1) + k) * 2 + 1] = Math.sin(a) * d;
        }
        cliffs.push({ at, half, cols, rows: plan.rows, top: new Float32Array(cols * n), corners, seed, line });
    }
    // How much of a cliff the side of the hill is in this direction, without the blocks
    const steep = (a: number) => { let w = 0; for (const c of cliffs) w = Math.max(w, 1 - smooth((Math.abs(apart(a, c.at)) - c.half * 0.72) / (c.half * 0.36))); return w; };
    const at = (d: number, a: number, x: number, z: number) => {
        const e = d / (r * edge(a)); if (e >= 1) return 0;
        const w = steep(a), dome = (1 - w) * (1 - ramp((e - 0.42) / 0.58)) + w * (e < 0.58 ? 1 : e < 0.94 ? 1 - 0.86 * ramp((e - 0.58) / 0.36) : 0.14 * (1 - ramp((e - 0.94) / 0.06)));
        // A crown that is not a billiard table, fading out toward the foot
        return HILL_HEIGHT * dome * (1 + 0.06 * dome * Math.sin(x * 0.085 + p) * Math.sin(z * 0.1 + p * 1.7));
    };
    const swell = (x: number, z: number) => { const dx = x - t.x, dz = z - t.y, d = Math.hypot(dx, dz); return d >= r * 1.1 ? 0 : at(d, Math.atan2(dz, dx), x, z); };
    for (const c of cliffs) for (let i = 0; i + 1 < c.rows.length; i++) for (let k = 0; k < c.cols; k++) {
        const a = c.at - c.half + (k + 0.5) / c.cols * 2 * c.half, e = (c.line(i, a) + c.line(i + 1, a)) / 2, d = e * r * edge(a), x = t.x + Math.cos(a) * d, z = t.y + Math.sin(a) * d;
        const rim = Math.abs(apart(a, c.at)) / c.half, gone = chance(c.seed, i * 31 + k) < plan!.gaps + (rim > 0.8 ? (rim - 0.8) * 3 : 0) || (!!rail && Math.abs(railX(rail, z) - x) < CUT_EDGE + 5)
            || rings.some(o => Math.hypot(o.x - x, o.y - z) < o.r + 3 + plan!.cell * 0.5) || stands.some(o => Math.abs(o.x - x) < 30 && Math.hypot(o.x - x, o.y - z) < (o.type === 'tree' ? 3 : 9) + plan!.cell * 0.6);
        // Level tops, the first row hardly lower than the crown
        const h = at(d - (i ? 0.1 : 0.5) * (c.rows[i + 1] - c.rows[i]) * r, a, x, z);
        c.top[i * c.cols + k] = gone ? NaN : Math.max(1, h + (chance(c.seed, k, i + 7) - 0.5) * 2 * plan!.jit * (i ? 1 : 0.5));
    }
    // How far inside a block a spot is, px: the way to its nearest side, negative when it is outside
    const inside = (c: Cliff, i: number, k: number, x: number, z: number) => {
        const w = c.cols + 1, l = [i * w + k, i * w + k + 1, (i + 1) * w + k + 1, (i + 1) * w + k]; let least = Infinity;
        for (let j = 0; j < 4; j++) {
            const p = l[j] * 2, q = l[(j + 1) % 4] * 2, ax = c.corners[p], az = c.corners[p + 1], bx = c.corners[q] - ax, bz = c.corners[q + 1] - az;
            least = Math.min(least, (bz * (x - ax) - bx * (z - az)) / (Math.hypot(bx, bz) || 1));
        }
        return least;
    };
    /** Goes through the blocks a spot can be on or right beside */
    const blocks = (x: number, z: number, d: number, a: number, visit: (h: number, deep: number) => void) => {
        const e = d / (r * edge(a));
        for (const c of cliffs) {
            const n = c.rows.length - 1, v = Math.floor((apart(a, c.at) + c.half) / (2 * c.half) * c.cols); if (v < -1 || v > c.cols || e < c.rows[0] - 0.14 || e > c.rows[n] + 0.14) continue;
            let u = 0; while (u < n - 1 && e >= c.line(u + 1, a)) u++;
            for (let i = Math.max(0, u - 1); i <= Math.min(n - 1, u + 1); i++) for (let k = Math.max(0, v - 1); k <= Math.min(c.cols - 1, v + 1); k++) { const h = c.top[i * c.cols + k]; if (h === h) visit(h, inside(c, i, k, x, z)); }
        }
    };
    const height = (x: number, z: number) => {
        const dx = x - t.x, dz = z - t.y, d = Math.hypot(dx, dz); if (d >= r * 1.1) return 0;
        const a = Math.atan2(dz, dx), base = at(d, a, x, z); if (!cliffs.length) return base;
        // On a block one stands level. Over its edge it is a step of two pixels, not a wall, or whoever climbs it jumps
        let sum = 0, all = 0; blocks(dx, dz, d, a, (h, deep) => { const w = smooth(deep / 2 + 0.5); sum += h * w; all += w; });
        return all >= 1 ? sum / all : sum + base * (1 - all);
    };
    const crag = (x: number, z: number) => {
        const dx = x - t.x, dz = z - t.y, d = Math.hypot(dx, dz); if (d >= r * 1.1 || !cliffs.length) return false;
        let on = false; blocks(dx, dz, d, Math.atan2(dz, dx), (_, deep) => { on ||= deep > 0; }); return on;
    };
    return { x: t.x, z: t.y, r, map, cliffs, edge, swell, height, crag };
};
