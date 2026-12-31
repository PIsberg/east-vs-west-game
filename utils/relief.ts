import { TerrainObject } from '../types';
import { Rail, railX } from '../goldTrain';

// The shape of the high ground, in one place. The renderer used to know it
// twice (a cone mesh here, a plateau formula there), so units floated over the
// shoulder of a hill, and everything that knew it not at all (rounds, blasts,
// scorch marks, trees) was drawn at ground level, inside the hill.
//
// Presentation only: the sim's hill rule is "within `size` of the centre" and
// does not care how tall it looks.

export const HILL_HEIGHT = 40;

interface HillShape {
    x: number; z: number; r: number;
    // phases of the lobes that keep the foot of the hill from being a circle
    c2: number; s2: number; c3: number; s3: number; ph: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

const heightOf = (h: HillShape, x: number, z: number): number => {
    const dx = x - h.x, dz = z - h.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d >= h.r * 1.1) return 0;
    const c = d > 0.001 ? dx / d : 1, s = d > 0.001 ? dz / d : 0;
    const lobe2 = (c * c - s * s) * h.c2 + 2 * c * s * h.s2;
    const lobe3 = c * (4 * c * c - 3) * h.c3 + s * (3 - 4 * s * s) * h.s3;
    const t = d / (h.r * (1 + 0.05 * lobe2 + 0.05 * lobe3));
    if (t >= 1) return 0;
    const dome = t <= 0.28 ? 1 : 1 - smooth((t - 0.28) / 0.72);
    // A crown that is not a billiard table, fading out toward the foot
    const roll = 1 + 0.07 * dome * Math.sin(x * 0.085 + h.ph) * Math.sin(z * 0.1 + h.ph * 1.7);
    return HILL_HEIGHT * dome * roll;
};

/** The decks of the bridges that stand (Bridges.tsx): middle, half length, half width, how high they arch, and how much of that is left while one falls */
export interface Span { x: number; z: number; w: number; d: number; rise: number; level: number }
export const SPANS = new Map<string, Span>();
const deckAt = (x: number, z: number) => {
    let top = 0;
    for (const s of SPANS.values()) {
        const t = (x - s.x) / s.w, off = Math.abs(z - s.z) - s.d;
        if (t > -1 && t < 1 && off < 3 && s.level > 0) top = Math.max(top, s.rise * s.level * 0.5 * (1 + Math.cos(Math.PI * t)) * (off <= 0 ? 1 : 1 - off / 3));
    }
    return top;
};

/** A hole somebody blew into the ground, or that has always been there (Craters.tsx keeps the list). `keep`: what stands in it or beside it, whose foot stays where it was */
export interface Pit { x: number; z: number; r: number; deep: number; rim: number; level: number; turn: number; keep: [x: number, z: number, r: number][] }
export const PITS: Pit[] = [];
export const PIT_EDGE = 1.38; // times its radius: beyond that the ground is what it was
/** How far into it a place is: 0 in the middle, 1 at the lip. The lip is no circle */
export const intoPit = (p: Pit, x: number, z: number) => { const dx = x - p.x, dz = z - p.z, a = Math.atan2(dz, dx) + p.turn; return Math.hypot(dx, dz) / (p.r * (1 + 0.05 * Math.sin(a * 2) + 0.045 * Math.sin(a * 3 + 1) + 0.025 * Math.sin(a * 7 + 2))); };
export const pitAt = (x: number, z: number): number => {
    let low = 0, high = 0;
    for (const p of PITS) {
        const far = p.r * PIT_EDGE; if (x > p.x + far || x < p.x - far || z > p.z + far || z < p.z - far) continue;
        const t = intoPit(p, x, z); if (t >= PIT_EDGE - 0.1) continue;
        let k = p.level; for (const [kx, kz, kr] of p.keep) { const d = Math.hypot(x - kx, z - kz); if (d < kr + 7) k *= d <= kr ? 0 : smooth((d - kr) / 7); }
        if (t < 1) low = Math.min(low, -p.deep * k * (t < 0.22 ? 1 : 1 - smooth((t - 0.22) / 0.78)));
        if (t > 0.8) high = Math.max(high, p.rim * k * smooth(t < 1.02 ? (t - 0.8) / 0.22 : (PIT_EDGE - 0.1 - t) / (PIT_EDGE - 1.12)));
    }
    return low + high * Math.max(0, 1 + low / 3);
};

export interface Relief {
    key: string;
    rail?: Rail; // the line that is cut through it
    bare: (x: number, z: number) => number;   // the ground before anybody shot at it: for what is built once
    land: (x: number, z: number) => number;   // the ground
    height: (x: number, z: number) => number; // what one stands on: the ground, or a bridge over it
    // Upward surface normal, written into `out`
    normal: (x: number, z: number, out: { x: number; y: number; z: number }, reach?: number) => void; // `reach`: how far apart its feet are
}

// The railway goes through a hill in a cutting, not over it
const CUT_FLOOR = 14, CUT_EDGE = 40;

const buildRelief = (key: string, hills: TerrainObject[], rail?: Rail): Relief => {
    const shapes: HillShape[] = hills.map(h => {
        const p = Math.abs(Math.sin(h.x * 12.9898 + h.y * 78.233) * 43758.5453) % (Math.PI * 2);
        return { x: h.x, z: h.y, r: h.size, c2: Math.cos(p), s2: Math.sin(p), c3: Math.cos(p * 2.3), s3: Math.sin(p * 2.3), ph: p };
    });
    const bare = (x: number, z: number) => {
        let top = 0;
        for (const h of shapes) {
            const dx = x - h.x, dz = z - h.z, reach = h.r * 1.1;
            if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
            top = Math.max(top, heightOf(h, x, z));
        }
        if (top > 0 && rail) {
            const off = Math.abs(railX(rail, z) - x);
            if (off < CUT_EDGE) top *= off <= CUT_FLOOR ? 0 : smooth((off - CUT_FLOOR) / (CUT_EDGE - CUT_FLOOR));
        }
        return top;
    };
    const land = (x: number, z: number) => {
        if (!PITS.length) return bare(x, z);
        const pit = pitAt(x, z); if (!pit) return bare(x, z);
        const off = rail ? Math.abs(railX(rail, z) - x) : 99; // nobody drives a train over a hole
        return bare(x, z) + pit * (off < 12 ? 0 : off < 24 ? smooth((off - 12) / 12) : 1);
    };
    // Whatever arches over it hides the hole: a deck is only asked where there is one
    const height = (x: number, z: number) => { const deck = deckAt(x, z), ground = land(x, z); return deck > 0 ? Math.max(ground, deck) : ground; };
    return {
        key,
        rail,
        bare,
        land,
        height,
        normal: (x, z, out, e = 3) => {
            const gx = (height(x + e, z) - height(x - e, z)) / (2 * e);
            const gz = (height(x, z + e) - height(x, z - e)) / (2 * e);
            const len = Math.sqrt(gx * gx + 1 + gz * gz);
            out.x = -gx / len; out.y = 1 / len; out.z = -gz / len;
        },
    };
};

// The engine replaces the terrain array whenever a prop breaks or a wreck
// burns out, but the hills in it never change, so the same Relief object is
// handed back for as long as the hills are the same ones.
const BY_ARRAY = new WeakMap<TerrainObject[], Relief>();
let last: Relief = buildRelief('', []);
export const reliefOf = (terrain: TerrainObject[]): Relief => {
    let r = BY_ARRAY.get(terrain);
    if (r) return r;
    const hills = terrain.filter(t => t.type === 'hill');
    const rail = terrain.find(t => t.type === 'rail')?.rail;
    const key = hills.map(h => `${h.x.toFixed(1)},${h.y.toFixed(1)},${h.size.toFixed(1)}`).join('|') + (rail ? `/${rail.x.toFixed(1)},${rail.swing}` : '');
    if (key !== last.key) last = buildRelief(key, hills, rail);
    r = last;
    // An array that is still being filled must not pin an empty answer
    if (terrain.length) BY_ARRAY.set(terrain, r);
    return r;
};
