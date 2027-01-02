// @lat: [[lat.md/scenery#Scenery#The river]]
import type { TerrainObject } from '../types';

// ── Channels ────────────────────────────────────────────────────────────────
// The engine lays a river as a column of segments a little longer than the
// field. A channel is that column in order, carried on past both ends so the
// water runs out into the hills instead of stopping dead behind the treeline.

export interface Channel {
    pts: { x: number; z: number }[]; // north to south
    width: number;
    xAt: (z: number) => number;
}

const NORTH = -1700, SOUTH = 1250;
/** Where the straits of the archipelago open into the sea, north and south. The land, the water in them and the sea all ask this */
export const COAST = [10, 505] as const;

const buildChannel = (segs: TerrainObject[]): Channel => {
    const core = [...segs].sort((a, b) => a.y - b.y).map(s => ({ x: s.x, z: s.y }));
    // Leave each end on the bearing it had, easing into a lazy meander
    const carry = (end: { x: number; z: number }, prev: { x: number; z: number }, dir: number, limit: number) => {
        const slope = (end.x - prev.x) / 20;
        const out: { x: number; z: number }[] = [];
        for (let d = 40; Math.abs(d) <= Math.abs(limit - end.z); d += 40)
            out.push({ x: end.x + slope * 260 * (1 - Math.exp(-d / 260)) + 46 * Math.sin(d / 190) * Math.min(1, d / 300), z: end.z + dir * d });
        return out;
    };
    const north = carry(core[0], core[1] ?? core[0], -1, NORTH).reverse();
    const south = carry(core[core.length - 1], core[core.length - 2] ?? core[0], 1, SOUTH);
    const pts = [...north, ...core, ...south];
    const xAt = (z: number) => {
        if (z <= pts[0].z) return pts[0].x;
        let lo = 0, hi = pts.length - 1;
        if (z >= pts[hi].z) return pts[hi].x;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].z <= z) lo = m; else hi = m; }
        const t = (z - pts[lo].z) / (pts[hi].z - pts[lo].z || 1);
        return pts[lo].x + (pts[hi].x - pts[lo].x) * t;
    };
    return { pts, width: segs[0].width || 65, xAt };
};

// Rivers never move, so the same Channel objects are handed back for as long
// as the segments are the same (the terrain array itself is replaced often).
let lastKey = '', lastChannels: Channel[] = [];
export const channelsOf = (terrain: TerrainObject[]): Channel[] => {
    const groups: TerrainObject[][] = [];
    for (const seg of terrain) {
        if (seg.type !== 'river' && seg.type !== 'bed') continue; // dry or not, it runs where it ran
        // Segments whose X is within 150px of a group's first belong to it
        const grp = groups.find(g => Math.abs(g[0].x - seg.x) < 150);
        if (grp) grp.push(seg); else groups.push([seg]);
    }
    const key = groups.map(g => `${g.length}:${g[0].x.toFixed(2)}:${g[g.length - 1].x.toFixed(2)}:${g[0].width}`).join('|');
    if (key !== lastKey) { lastKey = key; lastChannels = groups.filter(g => g.length > 1).map(buildChannel); }
    return lastChannels;
};
