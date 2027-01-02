// @lat: [[lat.md/scenery#Scenery#Landmarks up close]]
import { HORIZON_Y } from '../constants';
import type { Channel } from './channels';
import { railX, type Rail } from '../goldTrain';

// ── The reservoir behind the dam ────────────────────────────────────────────
// The land it lies in, as a height: an embankment with a basin in it that is open towards the
// wall. The dam builds its ground out of it (components/Dam.tsx), and the woods keep off it.

/** How high the wall is, the rim of the basin, and the water when it is full and when it is gone */
export const DAM_H = 42, RIM = 39.5, FULL = 36.5, EMPTY = 4.6;
/** How far the wall reaches from the middle where nothing is in its way, and the basin back from it */
export const WING = 66, BACK = 158;
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface Basin {
    x: number; z: number;
    ends: [west: number, east: number]; // the wall stops short of the railway, which passes at its foot
    endAt: (z: number, side: number) => number; // and so does the wall that goes back from there
    track: (z: number) => number; 
    shore: (z: number, side: number) => number; height: (x: number, z: number) => number;
}
const made = new WeakMap<Channel, { rail?: Rail, basin: Basin }>();
export const basinOf = (ch: Channel, rail?: Rail): Basin => {
    const old = made.get(ch); if (old && old.rail === rail) return old.basin;
    const z0 = HORIZON_Y + 2, x0 = ch.xAt(HORIZON_Y);
    const track = (z: number) => rail ? railX(rail, z0 + z) - x0 : 1e5;
    const by = track(0) < 0 ? -1 : 1, endAt = (z: number, side: number) => side === by ? Math.min(WING, Math.abs(track(z)) - 13) : WING;
    const ends = [-1, 1].map(s => Math.min(endAt(-8, s), endAt(0, s), endAt(10, s))) as Basin['ends'], end = (side: number) => ends[side < 0 ? 0 : 1];
    /** How far the waterline is from the middle on that side. `z` counts from the wall, backwards is negative */
    const shore = (z: number, side: number) => {
        const s = Math.max(0, Math.min(1, (-z - 40) / (BACK - 40))), wild = smooth(0, 0.12, s), at = endAt(Math.max(z, -64), side) - 4.5;
        const w = at * Math.sqrt(1 - s) + (44 * Math.sin(Math.PI * Math.pow(s, 0.8)) + 4 * Math.sin(z * 0.11 + side * 2) + 2.5 * Math.sin(z * 0.23 + side * 5)) * wild * Math.min(1, (1 - s) * 6);
        if (side !== by) return w;
        const back = smooth(-38, -60, z); return Math.max(0, Math.min(w, at + (Math.abs(track(z)) - 38 - at) * back));
    };
    /** The ground at a place, from the wall: below the field's own where it is not his business */
    const height = (x: number, z: number) => {
        const side = x < 0 ? -1 : 1, ax = Math.abs(x), d = z < -BACK ? Math.hypot(ax, -BACK - z) : ax - shore(z, side);
        if (d <= 0) return RIM - (RIM - (z > -30 ? 5.6 : 5.6 - 3.6 * smooth(-30, -75, z))) * smooth(0, z > -40 ? 16 : 40, -d);
        let h = RIM * (1 - smooth(9, 105, d)) * (0.93 + 0.07 * Math.sin(x * 0.06) * Math.cos(z * 0.05));
        if (side === by) { const off = Math.abs(track(z)) - ax; h *= z > -60 && end(side) < WING ? 0 : off < 0 ? 0 : smooth(9, 30, off); } // it falls off towards the tracks, and there is none beyond them
        else if (ax > end(side) - 1) h *= smooth(-2, -46, z);
        return h - 0.8;
    };
    const basin = { x: x0, z: z0, ends, endAt, track, shore, height }; made.set(ch, { rail, basin });
    return basin;
};
