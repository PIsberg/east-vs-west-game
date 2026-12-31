import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BUILDING_FIRE_RANGE, BUILDING_MAX_GUNS, UNIT_CONFIG } from '../constants';
import { MapType, Particle, Team, TerrainObject, Unit, UnitType } from '../types';
import { burnAt } from './FireFx';
import { lcg } from './groundTexture';
import { AIR, Bit, bitOf, Blasts, carry, COMING, fly, GEO, HOME, hurl, isThere, LIES, lost, Piece, recall, seedOf, settle, Shape, show, thick } from './loose';
import { DEPTH, type V3 } from './kit';

// ── The houses one can hold ─────────────────────────────────────────────────
// Four on every map, and what is built depends on the country; in the city there are blocks
// of flats besides, which nobody can hold. Like the bridges they are
// made of loose pieces: whatever hits a wall knocks out the stones it hits, the roof goes
// tile by tile, and at the end it all comes down and leaves the corners and the chimney
// standing over a heap. Whoever moves in kicks out the panes, piles up sandbags and runs up
// a flag; there is a man at a window for every man in the house, he looks for whom to shoot
// at, and the shots come out of his window. For the eye only.

type HouseShape = Exclude<Shape, 'stone'>;
interface HousePiece extends Piece {
    shape: HouseShape;
    stub?: boolean; // still stands when the house has come down, but not when the ruin has
    gear?: boolean; // brought by whoever moves in
    heap?: boolean; // what is left lying there
    pane?: number;  // the glass of that window
    soot: number;   // how black a fire makes it
}
interface Opening { x: number; y: number; z: number; out: number } // its sill, and which way it looks
export interface House { pieces: HousePiece[]; windows: Opening[]; high: number; pole: V3; mound: number; mast?: V3 /* what a lamp blinks on */; out: Set<HousePiece> /* panes that are broken and bags that were blown away, for when the scene is built anew */ }

const STOREY = 22; // a man is 19 high
type Put = (o: Partial<HousePiece> & Pick<HousePiece, 'size' | 'at' | 'color'>) => void;
interface Masonry { row: number; col: number; run: [number, number]; thick: number; tones: string[]; trim: string; glass: string; door: string; shape?: HouseShape; shutter?: string; bond?: number }

// The four sides: which way they look, and where a point of the wall is
const SIDES = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const;
const onSide = (s: number, w: number, d: number, u: number, y: number, out: number): V3 => s === 0 ? [u, y, d / 2 + out] : s === 1 ? [-u, y, -d / 2 - out] : s === 2 ? [w / 2 + out, y, -u] : [-w / 2 - out, y, u];
const YAW = [0, Math.PI, Math.PI / 2, -Math.PI / 2];

/** Four walls with their windows and a door, in courses of random length */
const walls = (put: Put, windows: Opening[], rnd: () => number, m: Masonry, w: number, d: number, h: number, o: { x?: number, z?: number, y?: number, door?: boolean, parapet?: number, storeys?: number, gap?: number } = {}) => {
    const { x = 0, z = 0, y = 0, door = true, parapet = 0, storeys = Math.max(1, Math.round(h / STOREY)), gap = 17 } = o, rows = Math.round((h + parapet) / m.row), rh = (h + parapet) / rows, storey = h / storeys;
    const pick = () => m.tones[Math.floor(rnd() * m.tones.length)];
    for (let s = 0; s < 4; s++) {
        const len = s < 2 ? w : d - 2 * m.thick, cols = Math.max(3, Math.round(len / m.col)), cw = len / cols, open = new Set<string>();
        const at = (u: number, v: number, out: number): V3 => { const p = onSide(s, w, d, u, v, out); return [p[0] + x, p[1] + y, p[2] + z]; };
        const n = Math.max(1, Math.floor(len / gap)), uOf = (c: number) => (c + 0.5) * cw - len / 2, way = door && s === 0 ? Math.floor(cols * 0.32) : -1;
        for (let f = 0; f < storeys; f++) {
            const r0 = Math.round((f * storey + storey * 0.42) / rh), r1 = Math.max(r0 + 1, Math.round((f * storey + storey * 0.84) / rh)), wh = (r1 - r0) * rh, y0 = r0 * rh;
            for (let i = 0; i < n; i++) {
                const c = Math.min(cols - 2, Math.max(1, Math.round((i + 0.5) * cols / n - 0.5)));
                if (open.has(r0 + ',' + c) || (f === 0 && way >= 0 && Math.abs(c - way) < 2)) continue;
                for (let r = r0; r < r1; r++) open.add(r + ',' + c);
                const u = uOf(c), rot: V3 = [0, YAW[s], 0], soot = 0.5 + rnd() * 0.4, id = windows.length, sill = at(u, y0, 0);
                windows.push({ x: sill[0], y: sill[1], z: sill[2], out: Math.atan2(SIDES[s][1], SIDES[s][0]) });
                put({ size: [cw, wh, 0.4], at: at(u, y0 + wh / 2, -m.thick * 0.55), rot, color: m.glass, pane: id, soot: 0.3 });
                put({ size: [0.6, wh, 0.7], at: at(u, y0 + wh / 2, -m.thick * 0.45), rot, color: m.trim, pane: id, soot });
                put({ size: [cw + 1.8, 1.1, 1.8], at: at(u, y0 - 0.3, 0.5), rot, color: m.trim, skin: true, soot });
                put({ size: [cw + 1.4, 1.2, 1.2], at: at(u, y0 + wh + 0.3, 0.3), rot, color: m.trim, skin: true, soot: 1 });
                if (m.shutter) for (const k of [-1, 1]) put({ size: [cw * 0.46, wh, 0.6], at: at(u + k * cw * 0.78, y0 + wh / 2, 0.45), rot: [0, YAW[s] - k * 0.16, 0], color: m.shutter, skin: true, soot });
                // Sandbags on the sill of whoever shoots from here
                if (f === 0) for (const k of [-1, 1]) put({ shape: 'bag', size: [cw * 0.52, 2.2, 3], at: at(u + k * cw * 0.25, y0 + 1.1, -0.2), rot: [0, YAW[s] + rnd() * 0.2, 0], color: '#a08a5f', gear: true, soot: 0.6 });
            }
        }
        if (way >= 0) {
            const tall = Math.round(16 / rh);
            for (let r = 0; r < tall; r++) { open.add(r + ',' + way); }
            const u = uOf(way), high = tall * rh;
            put({ size: [cw, high, 0.8], at: at(u, high / 2, -m.thick * 0.5), rot: [0, YAW[s], 0], color: m.door, skin: true, soot: 0.6 });
            put({ size: [0.8, 0.8, 0.8], at: at(u + cw * 0.3, high * 0.48, 0), rot: [0, 0, 0], color: '#d8b04a', skin: true, soot: 0.4 });
            put({ size: [cw + 2.4, 1.4, 2], at: at(u, high + 0.5, 0.6), rot: [0, YAW[s], 0], color: m.trim, skin: true, soot: 1 });
            for (const k of [-1, 1]) put({ size: [1.2, high, 1.4], at: at(u + k * (cw / 2 + 0.5), high / 2, 0.3), rot: [0, YAW[s], 0], color: m.trim, stub: true, soot: 0.6 });
            put({ size: [cw + 4, 1.4, 5], at: at(u, 0.5, 2.4), rot: [0, YAW[s], 0], color: '#8d867a', firm: true, soot: 0.3 });
        }
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols;) {
            if (open.has(r + ',' + c)) { c++; continue; }
            let n = 1; const most = m.run[0] + Math.floor(rnd() * (m.run[1] - m.run[0] + 1));
            while (n < most && c + n < cols && !open.has(r + ',' + (c + n))) n++;
            const u = (c + n / 2) * cw - len / 2, v = (r + 0.5) * rh, edge = Math.abs(u) / (len / 2), stands = h * (0.1 + 0.5 * edge ** 5 + 0.1 * rnd());
            const size: V3 = m.shape === 'log' ? [rh * 1.12, n * cw + (s < 2 && (c === 0 || c + n === cols) ? 3 : 0), rh * 1.12] : [n * cw + (m.bond ?? 0.02), rh + (m.bond ?? 0.02), m.thick + rnd() * 0.5];
            put({ shape: m.shape ?? 'box', size, at: at(u, v, -m.thick / 2), rot: m.shape === 'log' ? [0, YAW[s], Math.PI / 2] : [0, YAW[s], 0], color: pick(), skin: v > stands, stub: v <= stands, soot: 0.25 + 0.6 * (v / h) + 0.2 * rnd() });
            c += n;
        }
    }
};
/** Two slopes, the ridge along the longer side, and the walls under the gables */
const gable = (put: Put, windows: Opening[], rnd: () => number, w: number, d: number, h: number, o: { pitch: number, tiles: string[], thick: number, board: string[], trim: string, tile?: number, wide?: number, ragged?: number, lap?: number }) => {
    const along = w >= d, L = Math.max(w, d), half = Math.min(w, d) / 2, a = Math.atan(o.pitch), rise = half * o.pitch, down = (half + 4) / Math.cos(a), rows = Math.round(down / (o.tile ?? 6.5)), rl = down / rows, cols = Math.round((L + 7) / (o.wide ?? 7.5)), cw = (L + 7) / cols;
    const at = (x: number, y: number, z: number): V3 => along ? [x, y, z] : [z, y, -x], yaw = along ? 0 : Math.PI / 2, pick = (l: string[]) => l[Math.floor(rnd() * l.length)], wild = () => (rnd() - 0.5) * (o.ragged ?? 0);
    for (const s of [-1, 1]) {
        for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) {
            const m = (k + 0.5) * rl;
            put({ size: [cw - 0.12, o.thick, rl + 1.6], at: at((i + 0.5) * cw - L / 2 - 3.5, h + rise - m * Math.sin(a) + o.thick * 0.6 + 0.8, s * m * Math.cos(a)), rot: [s * (a - (o.lap ?? 0.09)) + wild(), yaw + wild(), wild()], color: pick(o.tiles), skin: true, soot: 0.8 + rnd() * 0.3 });
        }
        for (let i = 0; i <= cols; i += 2) put({ size: [1.2, 1.4, down], at: at(Math.max(-L / 2, Math.min(L / 2, i * cw - L / 2 - 3.5)), h + rise - down / 2 * Math.sin(a) - 0.6, s * down / 2 * Math.cos(a)), rot: [s * a, yaw, 0], color: '#4d3826', soot: 1 });
        for (const e of [-1, 1]) put({ size: [1, 2.4, down], at: at(e * (L / 2 + 3.6), h + rise - down / 2 * Math.sin(a) + 0.4, s * down / 2 * Math.cos(a)), rot: [s * a, yaw, 0], color: o.trim, skin: true, soot: 1 });
    }
    for (let i = 0; i < cols; i++) put({ shape: 'log', size: [2.6, cw + 0.2, 2.6], at: at((i + 0.5) * cw - L / 2 - 3.5, h + rise + o.thick + 0.7, 0), rot: [0, yaw, Math.PI / 2], color: pick(o.tiles), skin: true, soot: 1 });
    const n = Math.max(5, Math.round(2 * half / 3.6)), bw = 2 * half / n, mid = (n - 1) / 2;
    for (const e of [-1, 1]) {
        const roomy = rise > 15 && n > 8; // a window up there
        for (let i = 0; i < n; i++) {
            const z = (i - mid) * bw, high = (half - Math.abs(z)) * o.pitch + 0.4, hole = roomy && Math.abs(i - mid) < 1.1;
            if (!hole) { put({ size: [1.6, high, bw - 0.08], at: at(e * (L / 2 - 1), h + high / 2, z), rot: [0, yaw, 0], color: pick(o.board), skin: true, soot: 0.9 }); continue; }
            put({ size: [1.6, high - 11, bw - 0.08], at: at(e * (L / 2 - 1), h + 11 + (high - 11) / 2, z), rot: [0, yaw, 0], color: pick(o.board), skin: true, soot: 0.9 });
        }
        if (roomy) { const p = at(e * L / 2, h + 2, 0), q = at(e, 0, 0); windows.push({ x: p[0], y: p[1], z: p[2], out: Math.atan2(q[2], q[0]) }); put({ size: [1.4, 1.2, bw * 3 + 1.5], at: at(e * (L / 2 + 0.2), h + 1.6, 0), rot: [0, yaw, 0], color: o.trim, skin: true, soot: 1 }); }
    }
    for (let i = 0; i < 6; i++) put({ size: [L / 6 - 0.2, 0.8, 2 * half - 5], at: at((i + 0.5) * L / 6 - L / 2, h - 0.6, 0), rot: [0, yaw, 0], color: i % 2 ? '#5d4630' : '#544029', soot: 1 });
    return { rise, at, L, half };
};
/** Slabs to walk on */
const flat = (put: Put, rnd: () => number, w: number, d: number, h: number, tones: string[], x = 0, z = 0) => {
    const nx = Math.max(2, Math.round(w / 10)), nz = Math.max(2, Math.round(d / 10));
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) put({ size: [w / nx + 0.03, 1.4, d / nz + 0.03], at: [x + (i + 0.5) * w / nx - w / 2, h, z + (k + 0.5) * d / nz - d / 2], color: tones[Math.floor(rnd() * tones.length)], skin: true, soot: 0.7 + rnd() * 0.3 });
};
const chimney = (put: Put, rnd: () => number, x: number, z: number, top: number, tones: string[], cap: string) => {
    const n = Math.round(top / 4.2);
    for (let i = 0; i < n; i++) put({ size: [6.4 - i / n * 1.6, top / n + 0.02, 6.4 - i / n * 1.6], at: [x, (i + 0.5) * top / n, z], color: tones[Math.floor(rnd() * tones.length)], stub: i < n * 0.68, skin: i >= n * 0.68, soot: 0.6 });
    put({ size: [6.6, 1.3, 6.6], at: [x, top + 0.6, z], color: cap, skin: true, soot: 0.6 });
    for (const k of [-1, 1]) put({ shape: 'log', size: [1.9, 3, 1.9], at: [x + k * 1.4, top + 2.6, z], color: '#a4553a', skin: true, soot: 0.8 });
};

// The water tank on its legs, and a box with a fan in it
const waterTank = (put: Put, x: number, y: number, z: number) => {
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put({ size: [0.9, 7, 0.9], at: [x + a * 3.4, y + 4, z + b * 3.4], color: '#3f454d', skin: true, soot: 0.8 });
    for (let i = 0; i < 3; i++) put({ shape: 'log', size: [12, 3.4, 12], at: [x, y + 9.2 + i * 3.4, z], color: i % 2 ? '#8a6a48' : '#7c5e3f', skin: true, soot: 0.9 });
    put({ shape: 'log', size: [13, 1, 13], at: [x, y + 16.4, z], color: '#4b525b', skin: true, soot: 0.9 });
};
const cooler = (put: Put, x: number, y: number, z: number) => { put({ size: [7, 5, 6], at: [x, y + 3.2, z], color: '#c3c8cf', skin: true, soot: 0.8 }); put({ shape: 'log', size: [4.4, 0.6, 4.4], at: [x, y + 5.9, z], color: '#4a5058', skin: true, soot: 0.8 }); };

/** A city block nobody can hold: flats over shops. No gun hurts it, but its windows burst, and what is as big as a house drives through it */
const flats = (put: Put, rnd: () => number, w: number, d: number, seed: number) => {
    const kind = seed % 4, storeys = 30 + seed % 40 < 48 ? 2 : 3, h = storeys * STOREY, pick = (l: string[]) => l[Math.floor(rnd() * l.length)]; let pane = 0;
    const [tones, trim] = ([[['#a5644c', '#9b5b45', '#ad6c53'], '#d8cfbd'], [['#b3b8bf', '#a9aeb6'], '#7d858f'], [['#cdbb9c', '#c4b190', '#d4c4a7'], '#efe6d2'], [['#8d98a8', '#8390a1'], '#d5dae0']] as [string[], string][])[kind];
    const sign = pick(['#b3372f', '#2f6b58', '#2c5aa0', '#d39a2c']);
    const wall = (ww: number, dd: number, y: number, x: number, z: number, street: boolean, stub: boolean) => {
        for (let s = 0; s < 4; s++) {
            const len = s < 2 ? ww : dd - 3, n = Math.max(2, Math.round(len / 10)), bw = len / n;
            for (let i = 0; i < n; i++) {
                const u = (i + 0.5) * bw - len / 2, at = (v: number, out: number): V3 => { const p = onSide(s, ww, dd, u, y + v, out); return [p[0] + x, p[1], p[2] + z]; }, rot: V3 = [0, YAW[s], 0], shop = street && s === 0;
                put({ shape: shop ? 'shop' : 'bay', size: [bw + 0.04, STOREY + 0.04, 3], at: at(STOREY / 2, -1.5), rot, color: pick(tones), skin: true, stub: stub && (i === 0 || i === n - 1) && rnd() < 0.8, soot: 0.6 });
                const lit = rnd() < 0.05, g = [bw * 0.52, STOREY * 0.44, bw * 0.79, STOREY * 0.65]; pane++;
                if (shop && i === Math.floor(n / 2)) { put({ size: [bw * 0.6, 14, 0.8], at: at(7.4, -0.9), rot, color: '#3a4149', skin: true, soot: 0.6 }); continue; }
                put({ size: [shop ? g[2] : g[0], shop ? g[3] : g[1], 0.35], at: at(STOREY * (shop ? 0.42 : 0.6), -1.6), rot, color: lit ? '#e9c27a' : pick(['#3d566e', '#35495e', '#48647d', '#2f4053']), pane, soot: 0.3 });
                if (!shop) put({ size: [0.5, g[1], 0.6], at: at(STOREY * 0.6, -1.3), rot, color: trim, pane, soot: 0.4 });
                if (shop && i % 2 === seed % 2) for (let k = 0; k < 3; k++) put({ size: [bw * 0.3, 0.6, 7], at: [x + u + (k - 1) * bw * 0.3, y + 16.6, z + dd / 2 + 3.4], rot: [0.34, 0, 0], color: k % 2 ? '#efe9dc' : sign, skin: true, soot: 0.8 });
                if (kind === 2 && !street && s === 0 && i % 2 === 0) { put({ size: [bw, 0.9, 5], at: at(0.4, 2.5), rot, color: trim, skin: true, soot: 0.7 }); put({ size: [bw, 4.4, 0.4], at: at(3.4, 4.8), rot, color: '#4a5563', skin: true, soot: 0.7 }); } // balconies
            }
            const m = Math.max(2, Math.round(len / 16)); for (let i = 0; i < m; i++) { const u = (i + 0.5) * len / m - len / 2, p = onSide(s, ww, dd, u, y + STOREY - 0.7, 0.5); put({ size: [len / m + (s < 2 ? 0.3 : 0.6), 1.5, 1.7], at: [p[0] + x, p[1], p[2] + z], rot: [0, YAW[s], 0], color: trim, skin: true, soot: 0.8 }); }
        }
        for (let i = 0; i < 4; i++) put({ size: [(ww - 6) / 4 - 0.1, 1.2, dd - 6], at: [x + (i - 1.5) * (ww - 6) / 4, y + STOREY - 1, z], color: '#5a5650', skin: true, soot: 1 });
    };
    const lid = (ww: number, dd: number, y: number, x: number, z: number) => {
        flat(put, rnd, ww - 3, dd - 3, y, ['#7c838d', '#747b85', '#858c96'], x, z);
        for (let s = 0; s < 4; s++) { const len = s < 2 ? ww + 1 : dd - 2, n = Math.max(2, Math.round(len / 18)); for (let i = 0; i < n; i++) { const p = onSide(s, ww, dd, (i + 0.5) * len / n - len / 2, y + 2, -0.7); put({ size: [len / n + 0.03, 4, 2], at: [p[0] + x, p[1], p[2] + z], rot: [0, YAW[s], 0], color: trim, skin: true, soot: 0.8 }); } }
    };
    put({ size: [w + 10, 0.8, d + 10], at: [0, 0.4, 0], color: '#737a84', firm: true, soot: 0.3 });
    for (let f = 0; f < storeys; f++) wall(w, d, f * STOREY, 0, 0, f === 0, f === 0);
    lid(w, d, h, 0, 0);
    let top = h; const set = 30 + seed % 40 > 58 && Math.min(w, d) > 44, sx = -w * 0.12, sz = -d * 0.1; // one more storey, set back
    if (set) { wall(w * 0.6, d * 0.6, h, sx, sz, false, false); lid(w * 0.6, d * 0.6, h + STOREY, sx, sz); top += STOREY; }
    if (kind === 0) { // brick: the tank, and a fire escape down the front
        waterTank(put, set ? sx : w * 0.2, top, set ? sz : -d * 0.18);
        for (let f = 1; f < storeys; f++) { const y = f * STOREY + 1, x = w * 0.3; put({ size: [13, 0.5, 5], at: [x, y, d / 2 + 3], color: '#3a3f46', skin: true, soot: 0.7 }); put({ size: [13, 0.5, 0.4], at: [x, y + 5, d / 2 + 5.3], color: '#3a3f46', skin: true, soot: 0.7 }); for (const k of [-1, 1]) put({ size: [0.4, 5, 0.4], at: [x + k * 6.3, y + 2.5, d / 2 + 5.3], color: '#3a3f46', skin: true, soot: 0.7 }); if (f > 1) for (const k of [-1, 1]) put({ size: [0.4, Math.hypot(STOREY, 10), 0.8], at: [x, y - STOREY / 2, d / 2 + 3 + k * 0.9], rot: [0, 0, 0.43], color: '#3a3f46', skin: true, soot: 0.7 }); }
    } else if (kind === 1) for (const [k, l] of [[-0.25, 0.15], [0.05, 0.15], [0.28, -0.22]]) cooler(put, set ? sx + k * w * 0.4 : k * w, top, set ? sz + l * d * 0.4 : l * d);
    else if (kind === 3) { // a sign on the roof
        const n = 5, sw = Math.min(46, (set ? w * 0.6 : w) * 0.8), bx = set ? sx : 0, bz = set ? sz + d * 0.2 : d * 0.22;
        for (const k of [-1, 0, 1]) put({ size: [0.9, 17, 0.9], at: [bx + k * sw * 0.42, top + 8.5, bz - 1.2], color: '#3f454d', skin: true, soot: 0.8 });
        for (let i = 0; i < n; i++) put({ size: [sw / n + 0.02, 10, 0.8], at: [bx + (i + 0.5) * sw / n - sw / 2, top + 11, bz], color: i === 0 || i === n - 1 ? sign : i % 2 ? '#f1ead9' : '#e6dcc4', skin: true, soot: 0.7 });
    }
    return { high: top, mast: kind === 2 ? [set ? sx : -w * 0.2, top, set ? sz : d * 0.15] as V3 : undefined, waste: [tones[0], '#8b8f96', '#77736c'] };
};

const raise = (map: MapType, w: number, d: number, seed: number, held: boolean): House => {
    const rnd = lcg(seed), pieces: HousePiece[] = [], windows: Opening[] = [], kind = Math.floor(rnd() * 3), roomy = Math.min(w, d);
    const put: Put = o => { pieces.push({ shape: 'box', rot: [0, 0, 0], soot: 0.5, ...o }); };
    const pick = (l: string[]) => l[Math.floor(rnd() * l.length)];
    let high = 0, pole: V3 = [0, 0, 0], waste = ['#8d8578', '#7a7267', '#9c9385'];
    const inside = map === MapType.MOON ? 0.68 : 1; // a dome has no corners
    put({ size: [(w - 1) * inside, 0.6, (d - 1) * inside], at: [0, 0.3, 0], color: '#3b3128', firm: true, soot: 0.4 });

    let mast: V3 | undefined;
    if (!held) ({ high, mast, waste } = flats(put, rnd, w, d, seed));
    else if (map === MapType.URBAN) {
        const storeys = 2 + kind % 2, h = storeys * STOREY, brick = seed % 2 === 0, tones = brick ? ['#9c5f49', '#8f5541', '#a86a52', '#965a45'] : ['#a9b0ba', '#9da4ae', '#b4bac3', '#a2a9b3'];
        walls(put, windows, rnd, { row: 4.4, col: 7, run: [1, 3], thick: 2.6, tones, trim: brick ? '#d9d2c3' : '#6d7580', glass: '#31475c', door: '#3d4a57', bond: 0 }, w, d, h, { parapet: 4.4, gap: 14 });
        flat(put, rnd, w - 5, d - 5, h, ['#6f757e', '#666c75', '#787f88']);
        for (let f = 1; f <= storeys; f++) for (let s = 0; s < 4; s++) { const len = s < 2 ? w + 1.6 : d + 1.6, n = Math.round(len / 13); for (let i = 0; i < n; i++) put({ size: [len / n, 1.6, 1.6], at: onSide(s, w, d, (i + 0.5) * len / n - len / 2, f * STOREY - 0.6, 0.4), rot: [0, YAW[s], 0], color: brick ? '#d2cabb' : '#7f8792', skin: true, soot: 0.8 }); }
        for (let f = 1; f < storeys; f++) for (let i = 0; i < 5; i++) put({ size: [(w - 6) / 5 - 0.1, 1.4, d - 6], at: [(i - 2) * (w - 6) / 5, f * STOREY - 0.8, 0], color: '#5a5650', soot: 1 }); // the floors one sees through a hole
        waterTank(put, -w * 0.24, h, -d * 0.2);
        for (const k of [0, 1]) cooler(put, w * 0.22, h, -d * 0.24 + k * 9);
        for (let i = 0; i < 5; i++) put({ size: [2.9, 0.7, 8], at: [-w * 0.18 + (i - 2) * 2.9, 17.4, d / 2 + 4], rot: [0.32, 0, 0], color: i % 2 ? '#e9e4d8' : (seed >> 2) % 2 ? '#b3372f' : '#2f6b58', skin: true, soot: 0.8 });
        high = h + 6; pole = [w * 0.3, h, d * 0.28]; waste = brick ? ['#8a5140', '#7b4a3a', '#8f8a82'] : ['#8d939c', '#7b818a', '#9aa0a8'];
    } else if (map === MapType.DESERT) {
        const h = STOREY, mud = ['#d3a873', '#cb9f69', '#dab27f', '#c79a64'], m: Masonry = { row: 4.4, col: 7, run: [2, 4], thick: 3.4, tones: mud, trim: '#7d5a3a', glass: '#2b3338', door: '#3f7f86', shutter: kind ? '#3f7f86' : undefined, bond: 0 };
        walls(put, windows, rnd, m, w, d, h, { parapet: 4.4, gap: 21 });
        flat(put, rnd, w - 6, d - 6, h, mud);
        const uw = w * 0.46, ud = d * 0.56, ux = w * 0.24 * (kind % 2 ? -1 : 1), uz = -d * 0.17; // a room on the roof
        const up: HousePiece[] = [], put2: Put = o => up.push({ shape: 'box', rot: [0, 0, 0], soot: 0.7, ...o });
        walls(put2, windows, rnd, { ...m, shutter: undefined }, uw, ud, 17, { x: ux, z: uz, y: h, door: false, parapet: 2.6, storeys: 1, gap: 20 });
        flat(put2, rnd, uw - 6, ud - 6, h + 17, mud, ux, uz);
        for (const p of up) pieces.push({ ...p, stub: false, skin: p.gear || p.pane !== undefined ? p.skin : true });
        for (let i = 0; i < 6; i++) for (const s of [-1, 1]) put({ shape: 'log', size: [1.7, 5, 1.7], at: [(i - 2.5) * w / 6.4, h - 1.4, s * (d / 2 + 1.6)], rot: [Math.PI / 2, 0, 0], color: '#6f5135', skin: true, soot: 1 });
        for (let i = 0; i < 8; i++) put({ size: [2.4, 0.5, 13], at: [w * 0.22 + (i - 3.5) * 2.4, 15.6, d / 2 + 6], rot: [0.28, 0, 0], color: i % 2 ? '#efe3c8' : '#b5533a', skin: true, soot: 0.9 }); // an awning, jars in its shade
        for (const k of [-1, 1]) put({ shape: 'log', size: [1, 14, 1], at: [w * 0.22 + k * 8.6, 7, d / 2 + 11.6], color: '#6f5135', skin: true, soot: 0.9 });
        for (let i = 0; i < 3; i++) put({ shape: 'bag', size: [4, 5.4 - i, 4], at: [w * 0.1 + i * 5.4, 2.6 - i * 0.5, d / 2 + 4], color: ['#a55b38', '#b96c44', '#934f30'][i], skin: true, soot: 0.3 });
        for (let i = 0; i < 6; i++) put({ size: [5, 0.7, 0.8], at: [ux * 0.1 - 3, h + 3 + i * 3, uz + ud / 2 + 2.6 - i * 0.35], color: '#8a6a42', skin: true, soot: 0.9 });
        for (const k of [-1, 1]) put({ size: [0.8, 20, 0.9], at: [ux * 0.1 - 3 + k * 2.6, h + 9.6, uz + ud / 2 + 1.7], rot: [-0.115, 0, 0], color: '#7d5c38', skin: true, soot: 0.9 });
        high = h + 22; pole = [ux, h + 17, uz]; waste = ['#c0935f', '#b08553', '#cda270'];
    } else if (map === MapType.ARCHIPELAGO) {
        const h = 20, wood = ['#a88f6c', '#9b825f', '#b59c78', '#8f7755'];
        walls(put, windows, rnd, { row: 6.6, col: 3.6, run: [1, 1], thick: 1.6, tones: wood, trim: '#6a5138', glass: '#28444a', door: '#6b4a2c', bond: -0.14, shutter: ['#3b8c8a', '#c95d3f', '#e0b04a'][kind] }, w, d, h, { gap: 19 });
        const g = gable(put, windows, rnd, w, d, h, { pitch: 0.92, tiles: ['#a9935f', '#9f8957', '#b39d69', '#978253', '#ab9764'], thick: 3.2, board: wood, trim: '#7c6640', tile: 7, wide: 3.6, ragged: 0.07, lap: 0.2 });
        for (const s of [0, 1, 2, 3]) { const len = s < 2 ? w + 12 : d, n = Math.round(len / 5); for (let i = 0; i < n; i++) put({ size: [len / n - 0.3, 0.9, 6], at: onSide(s, w, d, (i + 0.5) * len / n - len / 2, 1.6, 3), rot: [0, YAW[s], 0], color: pick(['#a08863', '#8f7853', '#ab936e']), firm: true, soot: 0.5 }); }
        for (const x of [-1, 0, 1]) for (const z of [-1, 1]) put({ shape: 'log', size: [2, x ? h + 1 : 8, 2], at: [x * (w / 2 + 4.6), x ? h / 2 : 4, z * (d / 2 + 4.6)], color: '#6f5a3e', stub: true, soot: 0.8 });
        put({ size: [9, 5.6, 0.8], at: [w * 0.2, 6, d / 2 + 6], rot: [-0.2, 0, 0], color: '#e9e0c8', skin: true, soot: 0.8 }); put({ shape: 'log', size: [6.4, 1.6, 6.4], at: [w * 0.38, 7, d / 2 + 0.9], rot: [Math.PI / 2, 0, 0], color: '#d8552f', skin: true, soot: 0.6 });
        high = h + g.rise; pole = [0, h + g.rise, 0]; waste = ['#9b8560', '#c0a25a', '#8a7350'];
    } else if (map === MapType.WINTER) {
        const h = STOREY, log = ['#80603f', '#745536', '#8c6b48', '#6a4d30'];
        walls(put, windows, rnd, { row: 3.7, col: 8, run: [2, 4], thick: 3.6, tones: log, trim: '#e8dcc6', glass: '#3a5468', door: '#7c2f28', shape: 'log', shutter: ['#7c2f28', '#2f5d4a', '#34557c'][kind] }, w, d, h, { gap: 22 });
        const g = gable(put, windows, rnd, w, d, h, { pitch: 0.8, tiles: ['#eef4f8', '#e3ecf2', '#f6f9fb'], thick: 3, board: ['#6f5134', '#7b5b3c'], trim: '#5b422a', tile: 8, ragged: 0.03, lap: 0.02 });
        const [cx, , cz] = g.at(g.L * 0.27, 0, g.half * 0.36);
        chimney(put, rnd, cx, cz, h + g.rise + 5, ['#8b8f96', '#7c8087', '#999da4'], '#f2f6f9');
        for (let i = 0; i < 9; i++) put({ shape: 'log', size: [3, 8, 3], at: [w / 2 + 3, 1.6 + Math.floor(i / 3) * 2.7, -d * 0.18 + (i % 3 - 1) * 3 + Math.floor(i / 3) * 1.2], rot: [0, 0, Math.PI / 2], color: pick(['#a37e52', '#8d6a43', '#b48e60']), firm: i < 3, skin: i >= 3, soot: 0.6 });
        high = h + g.rise; pole = [0, h + g.rise + 2, 0]; waste = ['#8f959c', '#6f5a45', '#dfe7ed'];
    } else if (map === MapType.MOON) {
        // A pressure dome out of panels round a frame, an airlock in front
        const rx = w / 2 + 1, rz = d / 2 + 1, ry = roomy * 0.5 + 5, rings = 6;
        for (let k = 0; k < rings; k++) {
            const phi = (k + 0.5) * Math.PI / 2 / rings, n = Math.max(5, Math.round(22 * Math.cos(phi)));
            for (let i = 0; i < n; i++) {
                const th = (i + 0.5) / n * Math.PI * 2, c = Math.cos(phi), at: V3 = [rx * c * Math.cos(th), ry * Math.sin(phi), rz * c * Math.sin(th)], nx = c * Math.cos(th) / rx, ny = Math.sin(phi) / ry, nz = c * Math.sin(th) / rz, l = Math.hypot(nx, ny, nz), yaw = Math.atan2(nx, nz);
                const seen = k === 1 && i % 3 === 1, size: V3 = [2 * Math.PI * Math.hypot(rx * Math.sin(th), rz * Math.cos(th)) * c / n * 1.06, Math.PI / 2 * (rx + ry) / 2 / rings * 1.12, 1.5], rot: V3 = [-Math.asin(ny / l), yaw, 0];
                if (seen) { windows.push({ x: at[0], y: at[1] - 4, z: at[2], out: Math.atan2(nz, nx) }); put({ size: [size[0], size[1], 0.6], at, rot, color: '#ffcf7a', pane: windows.length - 1, soot: 0.8 }); }
                else put({ size, at, rot, color: k === 3 && i % 2 ? '#d98a3a' : pick(['#eceff3', '#dfe3e8', '#f4f6f8']), skin: k > 0 || rnd() < 0.5, stub: false, soot: 0.7 + rnd() * 0.3 });
            }
        }
        for (let i = 0; i < 22; i++) { const th = (i + 0.5) / 22 * Math.PI * 2; put({ size: [2 * Math.PI * Math.hypot(rx * Math.sin(th), rz * Math.cos(th)) / 22 + 0.6, 5, 3], at: [(rx + 0.6) * Math.cos(th), 2, (rz + 0.6) * Math.sin(th)], rot: [0, Math.atan2(Math.cos(th) / rx, Math.sin(th) / rz), 0], color: i % 2 ? '#aab0b9' : '#989ea8', stub: true, soot: 0.5 }); }
        for (const k of [-1, 1]) for (let i = 0; i < 3; i++) put({ size: [1.6, 17 / 3, 12], at: [k * 6.5, (i + 0.5) * 17 / 3, rz + 4], color: i === 1 ? '#e0a52a' : '#c8cdd5', stub: i < 2, skin: i === 2, soot: 0.6 });
        put({ size: [15, 1.8, 13], at: [0, 17.8, rz + 4], color: '#dfe3e8', skin: true, soot: 0.8 }); put({ size: [11.4, 15, 1], at: [0, 7.8, rz + 8.6], color: '#4d5663', skin: true, soot: 0.6 }); put({ size: [4, 3, 0.4], at: [0, 11, rz + 9.3], color: '#9fe0ff', skin: true, soot: 0.6 });
        for (let i = 0; i < 6; i++) put({ size: [5.4, 0.5, 8], at: [-rx - 8 + (i % 3 - 1) * 5.8, 6.6 + (i < 3 ? 2.2 : -2.2), (i < 3 ? -4 : 4)], rot: [0.5, 0, 0], color: '#26498c', skin: true, soot: 0.6 });
        put({ shape: 'log', size: [1.4, 6, 1.4], at: [-rx - 8, 3, 0], color: '#8f96a1', stub: true, soot: 0.6 });
        high = ry + 2; pole = [0, ry, 0]; waste = ['#c9ced6', '#a9afb8', '#e6e9ee'];
    } else {
        // Countryside and Volcano: walls of stone, brick or timber and plaster, a tiled roof, a chimney
        const ash = map === MapType.VOLCANO, h = STOREY + (kind === 1 ? 2 : 0), framed = !ash && kind === 0;
        const tones = ash ? ['#57504c', '#4b4542', '#635b56', '#433d3b'] : [['#ead9b4', '#e3d1a9', '#efe0bf'], ['#a8634a', '#9a573f', '#b4705a', '#a15d46'], ['#a8a090', '#988f80', '#b6ae9d', '#8d8577']][kind];
        walls(put, windows, rnd, { row: 4.4, col: 7, run: framed ? [2, 4] : [1, 3], thick: 2.8, tones, trim: ash ? '#2f2927' : framed ? '#5d4129' : '#e6dcc6', glass: ash ? '#8a4a22' : '#33495c', door: ash ? '#5c2f22' : ['#5b3b22', '#2f5a45', '#6d2f26'][kind], shutter: ash ? undefined : ['#3f6b4a', '#e6dcc6', '#3b5f86'][kind], bond: framed ? 0.02 : -0.16 }, w, d, h, { gap: 19 });
        if (framed) for (let s = 0; s < 4; s++) { // timbers over the plaster
            const len = s < 2 ? w : d, beam = (u: number, y: number, l: number, turn: number, stub = false) => put({ size: [l, 1.7, 1], at: onSide(s, w, d, u, y, 0.25), rot: [0, YAW[s], turn], color: '#5d4129', skin: !stub, stub, soot: 1 });
            const n = Math.round(len / 14); for (let i = 0; i < n; i++) for (const y of [0.8, h * 0.4 - 1.6, h - 0.8]) beam((i + 0.5) * len / n - len / 2, y, len / n, 0, y < 1);
            for (const e of [-1, 1]) { beam(e * (len / 2 - 0.8), h * 0.25, h / 2, Math.PI / 2, true); beam(e * (len / 2 - 0.8), h * 0.75, h / 2, Math.PI / 2); beam(e * (len / 2 - 4.6), h * 0.7, h * 0.62, e * 1.1); }
        }
        const g = gable(put, windows, rnd, w, d, h, { pitch: ash ? 0.55 : 0.72, tiles: ash ? ['#7d4c36', '#6d4232', '#8b5a3e', '#5e4a42'] : [['#a9472f', '#9c402a', '#b75439', '#a34a35'], ['#59616c', '#4f5762', '#646c77'], ['#7a5636', '#6d4c2f', '#86613e']][kind], thick: 1.5, board: ash ? ['#4a3a32', '#41332c'] : framed ? ['#6b4c31', '#61442b'] : ['#8a6a48', '#7f6141'], trim: ash ? '#2f2927' : '#54391f' });
        const [cx, , cz] = g.at(g.L * 0.29, 0, g.half * 0.36);
        chimney(put, rnd, cx, cz, h + g.rise + 4, ash ? ['#4b4542', '#57504c'] : ['#9b5a43', '#8d4f3a', '#a7654e'], '#8d867a');
        high = h + g.rise; pole = [0, h + g.rise + 1, 0]; waste = ash ? ['#4b4542', '#3d3735', '#5b534f'] : tones;
    }

    // What those who move in bring along: a breastwork before the door and one at a corner
    const bags = (cx: number, cz: number, r: number, from: number, to: number) => { for (let c = 0; c < 3; c++) { const n = Math.round(Math.abs(to - from) * r / 5) + 1 - c % 2; for (let i = 0; i < n; i++) { const a = from + (to - from) * (n < 2 ? 0.5 : i / (n - 1)) * (c % 2 ? 0.94 : 1); put({ shape: 'bag', size: [5.4, 2.5, 3.4], at: [cx + Math.cos(a) * r, 1.2 + c * 2.1, cz + Math.sin(a) * r], rot: [0, Math.PI / 2 - a + (rnd() - 0.5) * 0.2, 0], color: pick(['#a8916a', '#9a8460', '#b39c73', '#8f7a57']), gear: true, soot: 0.5 }); } } };
    const doorX = map === MapType.MOON ? 0 : -w * 0.16;
    if (mast) put({ shape: 'log', size: [0.9, 15, 0.9], at: [mast[0], mast[1] + 7.5, mast[2]], color: '#8b9099', skin: true, soot: 0.6 });
    if (held) bags(doorX, d / 2 + (map === MapType.MOON ? 9 : 3), 15, 0.35, Math.PI - 0.35);
    if (held) bags(-w / 2, -d / 2, 9, Math.PI * 0.95, Math.PI * 1.55); if (held) bags(w / 2, d / 2, 9, -0.05, Math.PI * 0.55);
    // And the heap it leaves
    const mound = Math.min(held ? 12 : 15, high * 0.26);
    for (let i = 0; i < Math.max(34, Math.min(90, w * d / 75)); i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.92, s = 5 + rnd() * 8; put({ size: [s, s * (0.5 + rnd() * 0.4), s * (0.6 + rnd() * 0.5)], at: [Math.cos(a) * r * w * 0.46, mound * (1 - r * r) * 0.72 - 0.6, Math.sin(a) * r * d * 0.46], rot: [rnd() - 0.5, rnd() * 6, rnd() - 0.5], color: pick(waste), heap: true, soot: 0.4 + rnd() * 0.4 }); }
    return { pieces, windows, high, pole, mound, mast, out: new Set() };
};
const PLANS = new WeakMap<TerrainObject, House>();
export const houseOf = (t: TerrainObject, map: MapType): House => { let p = PLANS.get(t); if (!p) PLANS.set(t, p = raise(map, t.width || 57, t.height || 44, seedOf(t), !!t.occupiable)); return p; };

// ── The cloth of the flags ──────────────────────────────────────────────────

export const FLAG_TIME = { value: 0 };
const FLAG = (() => { const g = new THREE.PlaneGeometry(13, 8, 12, 3).translate(6.9, 0, 0); return g; })();
const flagMaterial = () => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, forceSinglePass: true });
    m.onBeforeCompile = s => {
        s.uniforms.uFlag = FLAG_TIME;
        s.vertexShader = 'uniform float uFlag;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
            float fly = position.x * 0.075, beat = uFlag * 7.0 - position.x * 0.62 + instanceMatrix[3][0];
            transformed.z += sin(beat) * fly * 1.5; transformed.y += sin(beat * 0.5) * fly * 0.5 - fly * fly * 1.1;`)
            .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(vec3(-cos(uFlag * 7.0 - position.x * 0.62 + instanceMatrix[3][0]) * 0.55, 0.0, 1.0));');
    };
    return m;
};

// ── Who is in it, and what the war does to it ───────────────────────────────

export interface Rifleman { geometry: THREE.BufferGeometry; material: THREE.Material; muzzle: V3 }
interface Post { up: number; want: boolean; aim: number; kick: number; flash: number }
interface Live { t: TerrainObject; plan: House; bits: Bit<HousePiece>[]; skin: number; y: number; ruin: boolean; dust: boolean; dug: boolean; posts: Post[]; nests: Opening[]; first: number; cd: number; look: number; flag: number; char: number; busy: number; flames: { obj: THREE.Object3D; out: () => void }[]; low: number }
const MATRIX = new THREE.Matrix4(), POS = new THREE.Vector3(), ROT = new THREE.Quaternion(), SCALE = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), TINT = new THREE.Color(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const MEN = 9; // at most so many show themselves at once
/** Out of `n` stones, how many a house in that state still has */
const standing = (n: number, t: TerrainObject) => Math.round(n * (0.5 + 0.5 * Math.max(0, Math.min(1, (t.health ?? 1) / (t.maxHealth || 1)))));

export const Houses = ({ terrain, units, particles, mapType, fx, ground, men, scale, flash, paint }: { terrain: TerrainObject[], units: Unit[], particles: Particle[], mapType: MapType, fx: 'high' | 'low', ground: (x: number, z: number) => number, men: Record<'W' | 'E', Rifleman>, scale: number, flash: { geometry: THREE.BufferGeometry, material: THREE.Material }, paint: (team: Team) => string }) => {
    const live = useRef({ units, particles }); live.current = { units, particles };
    const mine = terrain.filter(t => t.type === 'building' && !t.landmark), key = mapType + mine.map(t => t.id).join();
    const box = useRef<THREE.InstancedMesh>(null), log = useRef<THREE.InstancedMesh>(null), bag = useRef<THREE.InstancedMesh>(null), bay = useRef<THREE.InstancedMesh>(null), shop = useRef<THREE.InstancedMesh>(null), mesh = { box, log, bag, bay, shop };
    const west = useRef<THREE.InstancedMesh>(null!), east = useRef<THREE.InstancedMesh>(null!), shots = useRef<THREE.InstancedMesh>(null!), cloth = useRef<THREE.InstancedMesh>(null!), group = useRef<THREE.Group>(null!);
    const blasts = useRef(new Blasts()).current;
    const made = useMemo(() => {
        const n = { box: 0, log: 0, bag: 0, bay: 0, shop: 0 }; let first = 0;
        const list = mine.map((t): Live => {
            const plan = houseOf(t, mapType), w = t.width || 57, d = t.height || 44, bits = plan.pieces.map(p => bitOf(p, n[p.shape]++));
            if (t.occupiable) bits.push(bitOf<HousePiece>({ shape: 'log', size: [1, 20, 1], at: [plan.pole[0], plan.pole[1] + 9, plan.pole[2]], rot: [0, 0, 0], color: '#6b6560', soot: 0.5 }, n.log++)); // its flagpole, always the last one
            const y = Math.min(ground(t.x, t.y), ground(t.x - w / 2, t.y - d / 2), ground(t.x + w / 2, t.y - d / 2), ground(t.x - w / 2, t.y + d / 2), ground(t.x + w / 2, t.y + d / 2));
            // The scene is built anew when somebody changes the effects: what is down is down
            const dust = !!t.occupiable && t.state === 'burnt', ruin = t.state === 'burnt' || !!t.isRubble, dug = t.occupant != null;
            for (const o of bits) if (plan.out.has(o.p) || (o.p.heap ? !ruin : o.p.gear ? !dug || ruin : ruin && !o.p.firm && !(o.p.stub && !dust))) lost(o);
            const skin = bits.filter(o => o.p.skin), hx = (t.hit?.x ?? t.x) - t.x, hz = (t.hit?.y ?? t.y) - t.y;
            if (!ruin) skin.map(o => [Math.hypot(o.p.at[0] - hx, o.p.at[2] - hz), o] as const).sort((p, q) => p[0] - q[0]).slice(0, skin.length - standing(skin.length, t)).forEach(([, o]) => lost(o));
            // Behind what is left of the walls one can still lie
            const nests = [0, 1, 2, 3, 4, 5].map(i => { const a = i * Math.PI / 3 + 0.4; return { x: Math.cos(a) * w * 0.33, z: Math.sin(a) * d * 0.33, y: plan.mound * 0.5 + 0.5, out: a }; });
            const l: Live = { t, plan, bits, skin: skin.length, y, ruin, dust, dug, posts: Array.from({ length: t.occupiable ? Math.max(plan.windows.length, 6) : 0 }, () => ({ up: 0, want: false, aim: 0, kick: 0, flash: 0 })), nests, first, cd: 0, look: 0, flag: dug ? 1 : 0, char: t.state === 'burning' || dust ? 1 : 0, busy: 2, flames: [], low: dust ? 0.5 : 1 };
            if (t.occupiable) first += MEN;
            return l;
        });
        return { list, n, men: Math.max(1, first) };
    }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
    const wave = useMemo(flagMaterial, []);
    useEffect(() => () => { for (const b of made.list) b.flames.forEach(f => f.out()); }, [made]);
    useEffect(() => { for (const b of made.list) for (const o of b.bits) { o.shown = -1; show(mesh[o.p.shape].current, o, b.t.x, b.y, b.t.y); } for (const m of [west, east, shots, cloth]) for (let i = 0; i < m.current.instanceMatrix.count; i++) { m.current.setMatrixAt(i, HIDE); m.current.instanceMatrix.needsUpdate = true; } }, [made, fx]); // eslint-disable-line react-hooks/exhaustive-deps

    useFrame((_, delta) => {
        const dt = Math.min(0.05, delta), g = mapType === MapType.MOON ? 14 : 78;
        FLAG_TIME.value += dt;
        blasts.hear(live.current.particles, dt, p => { // the panes near it burst
            for (const b of made.list) if (Math.abs(p.x - b.t.x) < (b.t.width || 57) / 2 + p.r * 1.5 + 8 && Math.abs(p.y - b.t.y) < (b.t.height || 44) / 2 + p.r * 1.5 + 8) for (const o of b.bits) {
                if (o.p.pane === undefined || o.mode !== HOME || Math.hypot(b.t.x + o.p.at[0] - p.x, b.t.y + o.p.at[2] - p.y, o.p.at[1] * 0.7) > p.r * 1.5 + 8) continue;
                b.plan.out.add(o.p); hurl(o, o.p.at[0], o.p.at[2], 0.5, Math.random() * 0.15); b.busy = 3;
            }
        });
        let manned = 0; // nobody in any house: nobody to draw
        made.list.forEach((b, nr) => {
            const { t, plan, bits } = b, w = (t.width || 57) / 2, d = (t.height || 44) / 2, dust = !!t.occupiable && t.state === 'burnt', ruin = t.state === 'burnt' || !!t.isRubble, held = t.occupant ?? null;
            const heap = (x: number, z: number) => Math.max(0, 1 - Math.max(Math.abs(x) / (w + 4), Math.abs(z) / (d + 4)) ** 2) * plan.mound;
            if (ruin && !b.ruin) { // it comes down, the roof first, and what it leaves is a heap
                for (const o of bits) {
                    const [x, y, z] = o.p.at;
                    if (o.p.heap) { o.mode = COMING; o.wait = 0.25 + Math.random() * 0.35; o.age = 0; o.size = 1; o.from.set(x, y - 9, z); o.fromQ.copy(o.home); }
                    else if (isThere(o) && !o.p.firm && !o.p.stub) hurl(o, x + (Math.random() - 0.5) * 20, z + (Math.random() - 0.5) * 20, 0.12 + Math.random() * 0.45, Math.max(0, 0.42 * (1 - y / plan.high)) + Math.random() * 0.12);
                }
                b.busy = 4; b.dug = false;
            } else if (dust && !b.dust) { for (const o of bits) if (o.p.stub && isThere(o) || o.p.gear && isThere(o)) hurl(o, o.p.at[0], o.p.at[2], 0.4); b.busy = 4; }
            b.ruin = ruin; b.dust = dust;
            const low = dust ? 0.5 : 1; if (b.low !== low) { b.low += Math.sign(low - b.low) * Math.min(Math.abs(low - b.low), dt * 0.7); b.busy = Math.max(b.busy, 0.5); }

            // As many stones as it has health, and those that go are the ones that were hit
            if (!ruin) {
                const there = bits.reduce((s, o) => s + (o.p.skin && isThere(o) ? 1 : 0), 0), want = standing(b.skin, t);
                if (there > want) {
                    const near = blasts.age < 0.6 && Math.abs(blasts.x - t.x) < w + blasts.r + 12 && Math.abs(blasts.y - t.y) < d + blasts.r + 12, x = (near ? blasts.x : t.hit?.x ?? t.x) - t.x, z = (near ? blasts.y : t.hit?.y ?? t.y) - t.y, y = near ? plan.high * 0.55 : 6 + Math.random() * plan.high * 0.6;
                    const far = (o: Bit<HousePiece>) => Math.hypot(o.p.at[0] - x, (o.p.at[1] - y) * 0.7, o.p.at[2] - z) + Math.random() * 9;
                    for (const [, o] of bits.filter(o => o.p.skin && o.mode === HOME).map(o => [far(o), o] as const).sort((p, q) => p[0] - q[0]).slice(0, there - want)) hurl(o, o.p.at[0] - x * 0.4, o.p.at[2] - z * 0.4, near ? 0.75 : 0.35);
                    for (const o of bits) if ((o.p.pane !== undefined || o.p.gear) && o.mode === HOME && far(o) < (near ? blasts.r + 6 : 9)) { plan.out.add(o.p); hurl(o, o.p.at[0], o.p.at[2], 0.5); }
                    b.busy = 3;
                }
            }
            if (t.occupiable) {
                // They move in: out with the glass, up with the bags
                if (held !== null && !b.dug && !ruin) { b.dug = true; b.busy = 3; const bags = bits.filter(o => o.p.gear && !isThere(o)); bags.forEach((o, k) => { plan.out.delete(o.p); recall(o, 0.2 + 1.5 * k / bags.length); }); }

                // ── The men ──
                const spots = ruin ? b.nests : plan.windows, count = held === null || dust ? 0 : Math.min(t.garrisonUnits?.length ?? 0, MEN, spots.length), man = held === Team.EAST ? men.E : men.W;
                b.look -= dt;
                if (b.look <= 0) {
                    b.look = 0.3;
                    let best = BUILDING_FIRE_RANGE + 40, foe: Unit | null = null;
                    if (count) for (const u of live.current.units) { if (u.team === held || u.health <= 0 || (UNIT_CONFIG[u.type] as any).isFlying || u.type === UnitType.MINE_PERSONAL || u.type === UnitType.MINE_TANK || u.type === UnitType.NAPALM) continue; const r = Math.hypot(u.position.x - t.x, u.position.y - t.y); if (r < best) { best = r; foe = u; } }
                    const f = foe as Unit | null, to = f ? Math.atan2(f.position.y - t.y, f.position.x - t.x) : held === Team.EAST ? Math.PI : 0;
                    const rank = spots.map((s, i) => [Math.cos(to - s.out) * (f ? 1.6 : 0.7) + ((i * 0.618) % 1) * 0.8, i] as const).sort((p, q) => q[0] - p[0]);
                    b.posts.forEach(p => { p.want = false; });
                    for (const [, i] of rank.slice(0, count)) {
                        const p = b.posts[i], s = spots[i], a = f ? Math.atan2(f.position.y - t.y - s.z, f.position.x - t.x - s.x) : s.out;
                        let off = a - s.out; off = Math.atan2(Math.sin(off), Math.cos(off)); p.want = true; p.aim = s.out + Math.max(-0.95, Math.min(0.95, off));
                    }
                }
                const cd = t.fireCooldown ?? 0;
                if (cd > b.cd + 3 && count) { let n = Math.min(count, BUILDING_MAX_GUNS); for (const p of b.posts) if (p.want && p.up > 0.7 && n-- > 0) { p.kick = 1; p.flash = 0.06 + Math.random() * 0.05; } }
                b.cd = cd;
                let k = 0;
                for (let i = 0; i < spots.length && k < MEN; i++) {
                    const p = b.posts[i], s = spots[i];
                    p.up += ((p.want ? 1 : 0) - p.up) * Math.min(1, dt * 7); p.kick = Math.max(0, p.kick - dt * 6); p.flash -= dt;
                    if (p.up < 0.04) continue;
                    if (!ruin && p.want) for (const o of bits) if (o.p.pane === i && o.mode === HOME) { plan.out.add(o.p); hurl(o, Math.cos(s.out), Math.sin(s.out), 0.5); b.busy = 3; }
                    // His rifle over the sill, the rest of him behind the wall; when he moves on he ducks first
                    const back = 0.8 + p.kick * 1.3 + (1 - p.up) * 2.5, high = b.y + s.y + 5.6 - man.muzzle[1] * scale - (1 - p.up) * 11, cx = Math.cos(p.aim), cz = Math.sin(p.aim), reach = man.muzzle[2] * scale, ax = Math.cos(s.out), az = Math.sin(s.out);
                    POS.set(t.x + s.x - ax * (back + 3) - cx * 2, high, t.y + s.z - az * (back + 3) - cz * 2); ROT.setFromAxisAngle(UP, Math.PI / 2 - p.aim);
                    MATRIX.compose(POS, ROT, SCALE.setScalar(scale));
                    (held === Team.EAST ? east : west).current.setMatrixAt(b.first + k, MATRIX); (held === Team.EAST ? west : east).current.setMatrixAt(b.first + k, HIDE);
                    if (p.flash > 0) { POS.set(POS.x + cx * reach, high + man.muzzle[1] * scale, POS.z + cz * reach); ROT.setFromAxisAngle(UP, -p.aim); shots.current.setMatrixAt(b.first + k, MATRIX.compose(POS, ROT, SCALE.setScalar(0.9 + Math.random() * 0.5))); } else shots.current.setMatrixAt(b.first + k, HIDE);
                    k++; manned = b.first + k;
                }
                for (; k < MEN; k++) for (const m of [west, east, shots]) m.current.setMatrixAt(b.first + k, HIDE);

                // ── The flag ──
                b.flag += Math.sign((held !== null ? 1 : 0) - b.flag) * Math.min(Math.abs((held !== null ? 1 : 0) - b.flag), dt * (held !== null ? 0.9 : 2));
                const pole = bits[bits.length - 1], px = ruin ? w * 0.36 : plan.pole[0], pz = ruin ? d * 0.2 : plan.pole[2], py = ruin ? plan.mound * 0.5 * b.low : plan.pole[1];
                if (dust ? pole.mode !== 4 : pole.p.at[0] !== px) { pole.p.at = [px, py + 9, pz]; pole.pos.set(px, py + 9, pz); pole.mode = dust ? 4 : HOME; pole.size = dust ? 0 : 1; pole.q.copy(pole.home); b.busy = Math.max(b.busy, 0.5); }
                if (b.flag > 0.02 && !dust) { cloth.current.setMatrixAt(nr, MATRIX.compose(POS.set(t.x + px + 0.3, b.y + py + 2 + 12.6 * b.flag, t.y + pz), ROT.identity(), SCALE.setScalar(1))); if (held !== null) { cloth.current.setColorAt(nr, TINT.set(paint(held))); cloth.current.instanceColor!.needsUpdate = true; } } else cloth.current.setMatrixAt(nr, HIDE);

                // ── The fire ──
                const hot = t.state === 'burning' ? 1 : 0;
                if (hot && !b.flames.length) {
                    for (const [fx, fz, size] of [[-0.5, 0.2, 17], [0.42, -0.3, 19], [0.05, 0.45, 14], [-0.1, -0.35, 16], [0.7, 0.3, 12]]) {
                        const x = fx * w, z = fz * d; let top = 0; // on whatever is left standing there
                        for (const o of bits) if (isThere(o) && !o.p.gear && !o.p.heap && Math.abs(o.p.at[0] - x) < 6 && Math.abs(o.p.at[2] - z) < 6) top = Math.max(top, o.p.at[1]);
                        const obj = new THREE.Object3D(); obj.position.set(t.x + x, 0, t.y + z); obj.userData.y = top - 1; obj.userData.heat = 0; group.current.add(obj); b.flames.push({ obj, out: burnAt(obj, size) });
                    }
                    for (const s of plan.windows.filter((_, i) => i % 3 === seedOf(t) % 3).slice(0, 4)) { const obj = new THREE.Object3D(); obj.position.set(t.x + s.x, 0, t.y + s.z); obj.userData.y = s.y + 1; obj.userData.heat = 0; group.current.add(obj); b.flames.push({ obj, out: burnAt(obj, 8) }); }
                }
                let glow = 0;
                for (const f of b.flames) { const u = f.obj.userData; u.heat += (hot * (ruin ? 0.7 : 1) - u.heat) * Math.min(1, dt * (hot ? 0.9 : 0.35)); glow = Math.max(glow, u.heat); f.obj.position.y = b.y + (ruin ? Math.min(u.y, plan.mound * 0.6 * b.low) : u.y); f.obj.updateMatrixWorld(true); }
                if (b.flames.length && !hot && glow < 0.03) { b.flames.forEach(f => { f.out(); group.current.remove(f.obj); }); b.flames = []; }
                const char = Math.max(b.char, Math.min(1, b.char + (hot ? dt * 0.16 : dust ? dt * 0.5 : 0))), blacker = Math.floor(char * 12) !== Math.floor(b.char * 12); b.char = char;
                if (blacker) { for (const o of bits) o.dark = Math.min(1, char * o.p.soot); b.busy = Math.max(b.busy, 0.1); }
            }

            // ── The pieces ──
            if (b.busy <= 0) return;
            b.busy -= dt;
            for (const o of bits) {
                if (o.mode === AIR) {
                    b.busy = Math.max(b.busy, 0.6);
                    const floor = thick(o) + (ruin ? heap(o.pos.x, o.pos.z) * (0.35 + 0.65 * ((o.i * 0.618) % 1)) : 0);
                    if (fly(o, dt, g, floor)) { o.pos.y = floor; o.mode = LIES; o.vel.y = floor; }
                } else if (o.mode === LIES) { if (o.age < 0.6) { settle(o, dt); b.busy = Math.max(b.busy, 0.3); } if (b.low < 1) o.pos.y = thick(o) + (o.vel.y - thick(o)) * b.low; }
                else if (o.mode === COMING) { b.busy = Math.max(b.busy, 0.6); if (carry(o, dt) && b.char) o.dark = b.char * o.p.soot; }
                else if (o.mode === HOME && o.p.heap && b.low < 1) o.pos.y = o.p.at[1] * b.low - (1 - b.low);
                show(mesh[o.p.shape].current, o, t.x, b.y, t.y);
            }
        });
        for (const m of [west, east, shots]) { m.current.count = manned; if (manned) m.current.instanceMatrix.needsUpdate = true; }
        cloth.current.instanceMatrix.needsUpdate = true;
    });
    return <group ref={group} name="houses" userData={{ houses: made.list }}>
        {(['box', 'log', 'bag', 'bay', 'shop'] as const).map(s => (made.n[s] > 0 || s === 'box') && <instancedMesh key={s + key} ref={mesh[s]} args={[GEO[s], undefined as any, Math.max(1, made.n[s])]} frustumCulled={false} raycast={() => {}} castShadow receiveShadow customDepthMaterial={DEPTH.tinted}>
            <meshStandardMaterial roughness={0.92} vertexColors={s === 'bay' || s === 'shop'} />
        </instancedMesh>)}
        <instancedMesh key={'w' + key} ref={west} name="garrison:WEST" args={[men.W.geometry, men.W.material, made.men]} frustumCulled={false} raycast={() => {}} dispose={null} />
        <instancedMesh key={'e' + key} ref={east} name="garrison:EAST" args={[men.E.geometry, men.E.material, made.men]} frustumCulled={false} raycast={() => {}} dispose={null} />
        <instancedMesh key={'s' + key} ref={shots} args={[flash.geometry, flash.material, made.men]} frustumCulled={false} raycast={() => {}} dispose={null} />
        <instancedMesh key={'c' + key} ref={cloth} args={[FLAG, wave, Math.max(1, made.list.length)]} frustumCulled={false} raycast={() => {}} castShadow dispose={null} />
    </group>;
};
