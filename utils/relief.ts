// @lat: [[lat.md/scenery#Scenery#Relief]]
import { MapType, TerrainObject } from '../types';
import { Rail, railX } from '../goldTrain';
import { channelsOf, type Channel } from './channels';
import { CUT_EDGE, CUT_FLOOR, hillOf, type Hill } from './hills';

// The shape of the high ground, in one place. The renderer used to know it
// twice (a cone mesh here, a plateau formula there), so units floated over the
// shoulder of a hill, and everything that knew it not at all (rounds, blasts,
// scorch marks, trees) was drawn at ground level, inside the hill.
//
// Presentation only: the sim's hill rule is "within `size` of the centre" and
// does not care how tall it looks. What a hill looks like is in hills.ts.

const smooth = (t: number) => t * t * (3 - 2 * t);

/** The decks of the bridges that stand (Bridges.tsx): middle, half length, half width, how high they arch, and how much of that is left while one falls */
export interface Span { x: number; z: number; w: number; d: number; rise: number; level: number }
export const SPANS = new Map<string, Span>();
/** Where a road crosses the line, one for each pair of bridge roads that meet there. Roads reach 120 px beyond a bridge (GameScene) */
export const crossingsOf = (rail: Rail | undefined, terrain: TerrainObject[]): { x: number; y: number }[] => {
    const out: { x: number; y: number }[] = []; if (!rail) return out;
    for (const b of terrain) if (b.type === 'bridge' && !b.breach) { const x = railX(rail, b.y); if (Math.abs(x - b.x) < (b.width || 85) / 2 + 118 && out.every(o => Math.abs(o.y - b.y) > 34)) out.push({ x, y: b.y }); }
    return out;
};
/** How high the track stands over the ground: gravel and sleepers, and boards where a road goes over. The train has its own (RAIL_TOP) */
const trackAt = (rail: Rail, over: { y: number }[], x: number, z: number) => {
    const off = Math.abs(railX(rail, z) - x); if (off > 16) return 0;
    if (over.some(c => Math.abs(c.y - z) < 12)) return off < 11 ? 2.4 : 2.4 * (16 - off) / 5;
    return off < 6.5 ? 1.8 : off < 12.5 ? 1.8 * (12.5 - off) / 6 : 0;
};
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

/** How much of what stood there a pit has taken along: the ledges of a hill, for one */
const pitTook = (x: number, z: number): number => {
    let k = 0;
    for (const p of PITS) { const far = p.r * PIT_EDGE; if (Math.abs(x - p.x) > far || Math.abs(z - p.z) > far) continue; const t = intoPit(p, x, z); k = Math.max(k, p.level * (t <= 0.9 ? 1 : t >= 1.3 ? 0 : 1 - smooth((t - 0.9) / 0.4))); }
    return k;
};

export interface Relief {
    key: string;
    rail?: Rail; // the line that is cut through it
    hills: Hill[];
    crag: (x: number, z: number) => boolean;  // bare rock there: nothing grows on it
    swell: (x: number, z: number) => number;  // the hills without their ledges: for what flies over them
    bank: (x: number, z: number) => number;   // what of it is the river's bank
    wade: (x: number, z: number) => number;   // how deep one stands in the river there, 0 on land and on a bridge
    water: (x: number, z: number) => number;  // the same, where it is water and not the sand of a wadi
    bare: (x: number, z: number) => number;   // the ground before anybody shot at it: for what is built once
    land: (x: number, z: number) => number;   // the ground
    height: (x: number, z: number) => number; // what one stands on: the ground, or a bridge over it
    // Upward surface normal, written into `out`
    normal: (x: number, z: number, out: { x: number; y: number; z: number }, reach?: number) => void; // `reach`: how far apart its feet are
}

// ── Banks and shallows ──────────────────────────────────────────────────────
// A river lies between banks that stand up a little from the land, and whoever is in it stands
// that much deeper. The water itself is drawn at ground level: what of a man is under it is
// hidden by the ground the water lies on (River.tsx).
const BANK_HIGH = 2.4, WADE = { water: 8.6, ice: 8.6, sand: 3.2, dry: 0 };
/** Where the ice is broken: a stretch of the river each, `open` from 1 down to 0 while it freezes over (River.tsx) */
export const ICE_OPEN = new Map<string, { x: number; z: number; open: number }>();
const openAt = (x: number, z: number) => { let k = 0; for (const h of ICE_OPEN.values()) if (Math.abs(h.x - x) < 60) k += h.open * Math.min(1, Math.max(0, (13 - Math.abs(h.z - z)) / 6)); return Math.min(1, k); };
/** The waterline is no straight edge: how far it moves out at a place. The water's shader does the same sum */
export const shoreline = (z: number, side: number): number => 2 * Math.sin(z * 0.113 + side * 2.1) + 1.5 * Math.sin(z * 0.047 + side * 5.3);
/** How much of the bank stands at a distance from the edge of the channel: 0 in the water and out in the field, 1 on top */
export const bankShape = (d: number): number => d <= -7 || d >= 24 ? 0 : d < 2 ? smooth((d + 7) / 9) : d <= 7 ? 1 : 1 - smooth((d - 7) / 17);
interface Stream { ch: Channel; kind: keyof typeof WADE; coast: boolean }
const streamsOf = (terrain: TerrainObject[], map?: MapType): Stream[] => {
    if (!map || map === MapType.URBAN || map === MapType.VOLCANO || map === MapType.MOON) return [];
    return channelsOf(terrain).map(ch => ({ ch, kind: map === MapType.WINTER ? 'ice' : !terrain.some(t => t.type === 'river' && Math.abs(t.x - ch.xAt(t.y)) < 5) ? 'dry' : map === MapType.DESERT ? 'sand' : 'water', coast: map === MapType.ARCHIPELAGO }));
};

const buildRelief = (key: string, hills: TerrainObject[], rail: Rail | undefined, streams: Stream[], bridges: TerrainObject[], map?: MapType, stands: TerrainObject[] = [], rings: { x: number; y: number; r: number }[] = []): Relief => {
    const shapes = hills.map(h => hillOf(h, map, rail, stands, rings));
    const bank = (x: number, z: number) => {
        let top = 0;
        for (const { ch, coast } of streams) {
            const off = x - ch.xAt(z), side = off < 0 ? -1 : 1, d = Math.abs(off) - ch.width / 2; if (d > 28 || d < -11) continue;
            let k = bankShape(d + shoreline(z, side)) * (0.68 + 0.32 * Math.sin(z * 0.031 + side * 1.4)); if (!k) continue;
            // Level where a road or the railway goes through it, and flat where the strait meets the sea
            for (const b of bridges) { const far = Math.abs(z - b.y) - (b.height || 40) / 2; if (far < 20 && Math.abs(x - b.x) < (b.width || 85)) k *= far <= 3 ? 0 : smooth((far - 3) / 17); }
            if (rail) { const r = Math.abs(railX(rail, z) - x); if (r < 20) k *= r <= 10 ? 0 : smooth((r - 10) / 10); }
            if (coast) k *= 0.7 * smooth(Math.min(1, Math.max(0, Math.min(z - 36, 494 - z) / 26))); // beyond that the country goes on (Landscape.tsx)
            top = Math.max(top, BANK_HIGH * k);
        }
        return top;
    };
    const wade = (x: number, z: number) => {
        for (const { ch, kind } of streams) {
            const off = x - ch.xAt(z), d = Math.abs(off) - ch.width / 2 + shoreline(z, off < 0 ? -1 : 1);
            if (d < -1 && WADE[kind]) return (kind === 'ice' && !ICE_OPEN.size) || deckAt(x, z) > 0.05 ? 0 : WADE[kind] * smooth(Math.min(1, (-1 - d) / 14)) * (kind === 'ice' ? openAt(x, z) : 1);
        }
        return 0;
    };
    const near = (h: Hill, x: number, z: number) => Math.abs(x - h.x) <= h.r * 1.1 && Math.abs(z - h.z) <= h.r * 1.1;
    const cutting = (top: number, x: number, z: number) => {
        if (top <= 0 || !rail) return top;
        const off = Math.abs(railX(rail, z) - x);
        return off >= CUT_EDGE ? top : off <= CUT_FLOOR ? 0 : top * smooth((off - CUT_FLOOR) / (CUT_EDGE - CUT_FLOOR));
    };
    const bare = (x: number, z: number) => {
        let top = streams.length ? bank(x, z) : 0;
        for (const h of shapes) if (near(h, x, z)) top = Math.max(top, h.height(x, z));
        return cutting(top, x, z);
    };
    const swell = (x: number, z: number) => { let top = 0; for (const h of shapes) if (near(h, x, z)) top = Math.max(top, h.swell(x, z)); return cutting(top, x, z); };
    const land = (x: number, z: number) => {
        if (!PITS.length) return bare(x, z);
        const pit = pitAt(x, z), took = shapes.length ? pitTook(x, z) : 0; if (!pit && !took) return bare(x, z);
        const off = rail ? Math.abs(railX(rail, z) - x) : 99; // nobody drives a train over a hole
        return bare(x, z) * (1 - took) + (took ? Math.max(swell(x, z), streams.length ? bank(x, z) : 0) * took : 0) + pit * (off < 12 ? 0 : off < 24 ? smooth((off - 12) / 12) : 1);
    };
    // Whatever arches over it hides the hole: a deck is only asked where there is one
    const roads = crossingsOf(rail, bridges);
    const height = (x: number, z: number) => { const deck = Math.max(deckAt(x, z), rail ? trackAt(rail, roads, x, z) : 0), ground = land(x, z); return deck > 0 ? Math.max(ground, deck) : ground; };
    return {
        key,
        rail,
        hills: shapes,
        crag: (x, z) => shapes.some(h => near(h, x, z) && h.crag(x, z)),
        swell,
        bank,
        wade,
        water: (x, z) => streams[0]?.kind === 'sand' ? 0 : wade(x, z),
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
let last: Relief = buildRelief('', [], undefined, [], []);
/** `rings`: circles one fights over. What is painted on the ground there needs ground, so no ledge of a hill reaches in */
export const reliefOf = (terrain: TerrainObject[], map?: MapType, rings: { x: number; y: number; r: number }[] = []): Relief => {
    const round = rings.map(c => `${Math.round(c.x)},${Math.round(c.y)}`).join();
    let r = BY_ARRAY.get(terrain);
    if (r && r.key.endsWith(round)) return r;
    const hills = terrain.filter(t => t.type === 'hill');
    const rail = terrain.find(t => t.type === 'rail')?.rail;
    const streams = streamsOf(terrain, map), bridges = terrain.filter(t => t.type === 'bridge');
    const key = `${map}:` + streams.map(s => `${s.kind}${s.ch.xAt(200).toFixed(1)}`).join() + bridges.map(b => Math.round(b.y)).join() + hills.map(h => `${h.x.toFixed(1)},${h.y.toFixed(1)},${h.size.toFixed(1)}`).join('|') + (rail ? `/${rail.x.toFixed(1)},${rail.swing}` : '') + '/' + round;
    if (key !== last.key) last = buildRelief(key, hills, rail, streams, bridges, map, terrain.filter(t => t.type === 'tree' || t.type === 'rock' || t.type === 'barrel' || t.type === 'crate' || t.type === 'building'), rings);
    r = last;
    // An array that is still being filled must not pin an empty answer
    if (terrain.length) BY_ARRAY.set(terrain, r);
    return r;
};
