// @lat: [[lat.md/scenery#Scenery#The flags]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CANVAS_HEIGHT, CANVAS_WIDTH, getMoveClass, HORIZON_Y, UNIT_CONFIG } from '../constants';
import { railX } from '../goldTrain';
import { CapturePoint, MapType, Particle, Team, TerrainObject, Unit, UnitType } from '../types';
import { clothGeometry, clothMaterial, downwind, ragged, steer } from './cloth';
import { lcg } from './groundTexture';
import { AIR, Bit, bitOf, Blasts, carry, COMING, fly, GEO, GONE, HOME, hurl, LIES, lost, Piece, recall, seedOf, settle, show, thick } from './loose';
import { DEPTH, Kit, type V3 } from './kit';
import { stamp } from './Meadow';
import { Machinery, mine } from './Mines';
import { cutByPits } from './pits';

// ── The flags one fights over ───────────────────────────────────────────────
// The rules know a circle and how far it has changed hands. The flag shows just that: the old
// one comes down as far as it has been won back, then the new one goes up, hand over hand, and
// whoever's is at the top holds the place. At its foot somebody has dug in, with what the
// country has to offer. Shells throw that about, hulls drive over it, the pole bends and the
// cloth gets holes; whoever holds the place stacks it up again, and a new flag is a whole one.
// Where its foot is, is a matter for the eye only: on free ground in that circle.

// ── Where it stands ─────────────────────────────────────────────────────────

export interface Spot { x: number; z: number; how: 'free' | 'tight' | 'bed' | 'water' | 'none' }
const ROOM = { big: 16, small: 12 }; // what its works need, from the pole
const SITES = new WeakMap<TerrainObject[], string>();
// The lie of the land, which stays the same for a whole battle
const siteOf = (terrain: TerrainObject[]) => {
    let s = SITES.get(terrain);
    if (s === undefined) SITES.set(terrain, s = terrain.filter(t => t.type === 'rail' || t.type === 'hill' || t.type === 'river' || t.type === 'bed').map(t => `${Math.round(t.x)},${Math.round(t.y)}`).join(' '));
    return s;
};
const SPOTS = new WeakMap<CapturePoint, { site: string; spot: Spot }>();
export interface Taken { x: number; y: number; r: number }
/** Whether something stands within `r` of a place: a house, a rock, the rails, the river unless one may wade */
export const standing = (terrain: TerrainObject[], avoid: Taken[]) => {
    const rail = terrain.find(t => t.type === 'rail')?.rail;
    return (x: number, z: number, r: number, wade: boolean) => x < 24 || x > CANVAS_WIDTH - 24 || z < HORIZON_Y + 6 || z > CANVAS_HEIGHT - 6
        || !!rail && Math.abs(x - railX(rail, z)) < 12 + r || avoid.some(o => Math.hypot(o.x - x, o.y - z) < o.r + r)
        || terrain.some(t => {
            const dx = Math.abs(t.x - x), dz = Math.abs(t.y - z);
            if (t.type === 'building' || t.landmark) return dx < (t.width || t.size * 2.6) / 2 + r && dz < (t.height || t.size * 2) / 2 + r;
            if (t.type === 'bridge') return dx < (t.width || 85) / 2 + r && dz < (t.height || 40) / 2 + r;
            if (t.type === 'river' || t.type === 'bed') return dx < (t.width || 52) / 2 + 3 + r && dz < 12 && (!wade || !!t.chasm);
            return Math.hypot(dx, dz) < (t.type === 'rock' ? 16 : t.type === 'tree' ? 9 : t.type === 'crater' ? t.size : t.type === 'crate' || t.type === 'barrel' ? 8 : -99) + r;
        });
};
/** Free ground near the middle of its circle: not in a house, not on the rails, not in the river if it can be helped */
export const spotOf = (cap: CapturePoint, big: boolean, map: MapType, terrain: TerrainObject[], avoid: Taken[]): Spot => {
    const site = siteOf(terrain), had = SPOTS.get(cap);
    if (had && had.site === site) return had.spot;
    const room = big ? ROOM.big : ROOM.small, blocked = standing(terrain, avoid);
    let best: Spot | null = null, least = 1e9;
    const river = terrain.find(t => t.type === 'river' || t.type === 'bed'), dry = river?.type === 'bed' || map === MapType.DESERT; // the wadi
    for (const [how, r] of [['free', room], ['tight', room * 0.55], [dry ? 'bed' : 'water', room * 0.55]] as const) {
        if (best) break;
        for (let d = 0; d <= cap.radius - 8; d += 4) for (let k = 0; k < (d ? 18 : 1); k++) {
            const a = k / 18 * Math.PI * 2, x = cap.x + Math.cos(a) * d, z = cap.y + Math.sin(a) * d;
            if (blocked(x, z, r, how === 'bed' || how === 'water')) continue;
            // A house in front of it, and nobody sees the flag
            const hidden = terrain.some(t => t.type === 'building' && t.y > z && t.y - z < 75 && Math.abs(t.x - x) < (t.width || t.size * 2.6) / 2 + 4);
            // And where the goods of a depot will lie, straight behind it, there is no room for both
            const cost = d + (hidden ? 40 : 0) + (Math.abs(x - cap.x) > 9 && Math.abs(z - cap.y) < 26 ? 14 : 0);
            if (cost < least) { least = cost; best = { x, z, how }; }
        }
    }
    const spot = best ?? { x: cap.x, z: cap.y, how: 'none' };
    SPOTS.set(cap, { site, spot });
    return spot;
};

// ── What stands round it ────────────────────────────────────────────────────

type Put = (shape: Piece['shape'], size: V3, at: V3, color: string, rot?: V3, firm?: boolean, skin?: boolean) => void;
export interface Works { put: Put; rnd: () => number; R: number; big: boolean; pick: (l: string[]) => string; round: (n: number, r: number, each: (a: number, i: number, x: number, z: number, yaw: number) => void, shift?: number) => void }

const sacks = (w: Works, tones: string[], rows: number, from = 0, r = w.R) => {
    for (let k = 0; k < rows; k++) w.round(Math.round(r * 2.2 / 5.1) - (k % 2), r - k * 0.25, (a, i, x, z, yaw) => w.put('bag', [5.6, 2.9, 3.7], [x, from + 1.2 + k * 2.25, z], w.pick(tones), [0, yaw + (w.rnd() - 0.5) * 0.16, (w.rnd() - 0.5) * 0.08]));
};
const box = (w: Works, x: number, z: number, yaw: number, color: string, band: string, size: V3 = [5.4, 3, 3.4], y = 0) => {
    w.put('box', size, [x, y + size[1] / 2, z], color, [0, yaw, 0]); w.put('box', [size[0] + 0.25, 0.6, size[2] + 0.25], [x, y + size[1] * 0.72, z], band, [0, yaw, 0]);
};
// A set to call for more with, and the boxes that come with it
const signals = (w: Works, green: string, wood: string) => {
    const r = w.R * 0.52;
    box(w, -r, -r * 0.5, 0.5, wood, '#3c3226'); w.put('box', [3.4, 2.8, 2.2], [-r, 4.4, -r * 0.5], green, [0, 0.5, 0]); w.put('log', [0.22, 15, 0.22], [-r - 1.1, 12.5, -r * 0.5 - 0.4], '#23251f', [0, 0, 0.06]);
    box(w, r * 0.9, r * 0.35, -0.7, wood, '#3c3226');
    if (w.big) { box(w, r * 1.05, -r * 0.7, 0.3, green, '#2b2f22'); box(w, r, -r * 0.65, -0.25, wood, '#3c3226', [4.6, 2.6, 3.2], 3); }
};
const EARTH = ['#a08a5e', '#8f7a52', '#ab9468', '#99855c'];
const STYLE: Record<MapType, { pole: string; foot: string; build: (w: Works) => void }> = {
    [MapType.COUNTRYSIDE]: { pole: '#a98a5c', foot: '#8d8a80', build: w => { sacks(w, EARTH, w.big ? 3 : 2); signals(w, '#56613d', '#8a7048'); } },
    // What they block roads with, and a row of bags on it to lean on
    [MapType.URBAN]: { pole: '#c3c9cf', foot: '#8b9096', build: w => {
        w.round(w.big ? 3 : 2, w.R, (a, i, x, z, yaw) => { const l = w.big ? 11 : 12.5; w.put('box', [l, 2.2, 4.6], [x, 1.1, z], '#9a9ea3', [0, yaw, 0]); w.put('box', [l, 3.6, 2.2], [x, 4, z], i % 2 ? '#a6aaaf' : '#b0b4b8', [0, yaw, 0]); w.put('box', [l * 0.9, 0.9, 2.3], [x, 4.6, z], i % 2 ? '#d8a51d' : '#c8432f', [0, yaw, 0]); });
        if (w.big) sacks(w, ['#7d8189', '#8a8d92', '#73777e'], 1, 5.6);
        signals(w, '#4f5a63', '#7f6a4a');
    } },
    // Baskets of wire and cloth, filled with what there is most of
    [MapType.DESERT]: { pole: '#b59a6c', foot: '#b98a55', build: w => {
        w.round(w.big ? 5 : 4, w.R, (a, i, x, z, yaw) => { const h = 6.2 + w.rnd() * 0.5; w.put('box', [6.8, h, 5.4], [x, h / 2, z], w.pick(['#c2a271', '#b99763', '#caab7b']), [0, yaw, 0]); w.put('box', [6, 0.7, 4.6], [x, h + 0.1, z], '#a9713c', [0, yaw, 0]); for (const k of [-1, 1]) w.put('box', [0.3, h + 0.3, 5.7], [x - Math.sin(a) * 3.3 * k, h / 2, z + Math.cos(a) * 3.3 * k], '#6e6250', [0, yaw, 0]); });
        if (w.big) sacks(w, ['#cdb184', '#c0a273', '#d4ba8e'], 1, 6.4);
        signals(w, '#a08a58', '#a98652');
    } },
    // Bamboo, driven into the ground and tied together
    [MapType.ARCHIPELAGO]: { pole: '#cbb26e', foot: '#8f897c', build: w => {
        w.round(Math.round(w.R * 1.15), w.R, (a, i, x, z) => { const h = 7 + w.rnd() * 2.6; w.put('log', [1.9, h, 1.9], [x, h / 2 - 0.5, z], w.pick(['#c6ab62', '#b89a52', '#d2ba78', '#a89055']), [0, a, (w.rnd() - 0.5) * 0.1]); });
        for (const y of [2.6, 5.6]) w.round(w.big ? 5 : 4, w.R + 1.1, (a, i, x, z, yaw) => w.put('log', [0.9, w.R * 2.1 / (w.big ? 5 : 4), 0.9], [x, y, z], '#8a6f3e', [0, yaw, Math.PI / 2]));
        sacks(w, ['#b9a97e', '#ab9b70'], 1, 0, w.R - 3.6);
        signals(w, '#56663f', '#9a7c4c');
    } },
    // Logs, with the snow that has fallen on them since
    [MapType.WINTER]: { pole: '#8a6a48', foot: '#7f8a94', build: w => {
        const n = w.big ? 4 : 3, l = w.R * 2.35 / n;
        for (let k = 0; k < (w.big ? 3 : 2); k++) w.round(n, w.R, (a, i, x, z, yaw) => w.put('log', [2.7, l + 1.6, 2.7], [x, 1.2 + k * 2.3, z], w.pick(['#6b4d33', '#5d422b', '#775739']), [0, yaw + (w.rnd() - 0.5) * 0.05, Math.PI / 2]));
        w.round(n, w.R, (a, i, x, z, yaw) => w.put('bag', [l * 0.95, 1.5, 3], [x, (w.big ? 3 : 2) * 2.3 + 0.5, z], '#eef3f8', [0, yaw, 0]));
        signals(w, '#7d8a84', '#84643c');
    } },
    // Basalt breaks into posts by itself
    [MapType.VOLCANO]: { pole: '#8b8580', foot: '#3a3230', build: w => {
        w.round(Math.round(w.R * 0.62), w.R, (a, i, x, z) => { const h = 4.5 + w.rnd() * 4; w.put('log', [4.6, h, 4.6], [x, h / 2 - 0.4, z], w.pick(['#3b3431', '#453d39', '#322b29']), [0, w.rnd(), 0]); });
        sacks(w, ['#6d625a', '#7a6e64', '#61574f'], 1, 0, w.R - 4.4);
        signals(w, '#5a4f48', '#7a5c40');
    } },
    // What came down with the lander
    [MapType.MOON]: { pole: '#dfe3e8', foot: '#b9bdc4', build: w => {
        w.round(w.big ? 4 : 3, w.R, (a, i, x, z, yaw) => { const h = i % 2 ? 4.4 : 6; w.put('box', [7.4, h, 5], [x, h / 2, z], '#e6e9ee', [0, yaw + (w.rnd() - 0.5) * 0.2, 0]); w.put('box', [7.6, 0.8, 5.2], [x, h * 0.55, z], i % 3 ? '#c9a227' : '#b6473a', [0, yaw, 0]); });
        const r = w.R * 0.55;
        w.put('log', [0.7, 8, 0.7], [-r, 4, -r * 0.5], '#aeb4bc'); for (const k of [-1, 1]) w.put('box', [6, 0.35, 4.6], [-r + k * 3.3, 8.2, -r * 0.5], '#27407c', [0, 0, 0.1], false);
        box(w, r * 0.9, r * 0.3, -0.6, '#d5d9df', '#8d939b'); w.put('box', [3, 2.4, 2], [r * 0.9, 4.2, r * 0.3], '#c9cdd4', [0, -0.6, 0]); w.put('log', [0.22, 12, 0.22], [r * 0.9, 10, r * 0.3], '#70767e');
    } },
};
const BESIDE: V3 = [-13.5, 0, 4]; // where the pole of a mine stands
const raise = (map: MapType, big: boolean, wet: boolean, dig: boolean, rnd: () => number): Piece[] => {
    const list: Piece[] = [], up = wet ? 4 : 0, gap = big ? 0.42 : 0.5;
    const put: Put = (shape, size, [x, y, z], color, rot = [0, 0, 0], firm, skin) => { list.push({ shape, size, at: [x, y + up, z], rot, color, firm, skin }); };
    const w: Works = { put, rnd, big, R: big ? 13 : 9.6, pick: l => l[Math.floor(rnd() * l.length)],
        // Two half rings: one gets in from the west and from the east
        round: (n, r, each) => { for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = s * (gap + (i + 0.5) / n * (Math.PI - 2 * gap)); each(a, i, Math.cos(a) * r, Math.sin(a) * r, -(a + Math.PI / 2)); } } };
    if (wet) { // on piles, with a deck
        const r = w.R + 4, hot = map === MapType.VOLCANO;
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.3; list.push({ shape: 'log', size: [2, 13, 2], at: [Math.cos(a) * (r - 2), -2.5, Math.sin(a) * (r - 2)], rot: [0, 0, 0], color: hot ? '#2f2827' : '#5f4630', firm: true }); }
        for (let i = 0; i < 9; i++) { const z = (i - 4) * r * 2 / 9; list.push({ shape: 'box', size: [Math.sqrt(Math.max(9, r * r - z * z)) * 2, 1, r * 2 / 9 - 0.3], at: [0, 3.6, z], rot: [0, 0, 0], color: w.pick(hot ? ['#4a423e', '#3f3835', '#544b46'] : ['#8a6a45', '#7c5e3c', '#94744d']), firm: true }); }
    }
    const [fx, , fz] = dig ? BESIDE : [0, 0, 0];
    put('box', [4.4, 1.8, 4.4], [fx, 0.9, fz], STYLE[map].foot, [0, 0.4, 0], true); put('box', [3, 1.4, 3], [fx, 2.3, fz], STYLE[map].foot, [0, 0.4, 0], true);
    if (dig) mine(map, w); else STYLE[map].build(w);
    return list;
};

// ── Who holds it, and what the war does to it ───────────────────────────────

const HIGH = 58, POLE = new Kit().post(0.52, 0.86, HIGH, '#ffffff', [0, HIGH / 2, 0], 9).ball(1.5, '#ffd873', [0, HIGH + 1, 0]).box(0.16, HIGH - 8, 0.16, '#d8d4c8', [1.15, HIGH / 2 + 2, 0]).box(0.16, HIGH - 8, 0.16, '#d8d4c8', [0.9, HIGH / 2 + 2, 0.7]).box(1, 2.2, 0.8, '#55524c', [0.9, 6, 0.2]).done();
const PULLS = 7, SEGS = 40, SMALL = 0.8;
const SHAPES = ['box', 'log', 'bag', 'stone'] as const;
export interface Site { cap: CapturePoint; spot: Spot; big: boolean; mine: boolean; foe: boolean; y: number; bits: Bit[]; s: number; sign: Team; torn: number; calm: number; px: number; pz: number; vx: number; vz: number; bx: number; bz: number; up: number; busy: boolean; dial: number; fight: number }
let kept: { key: string; list: Site[] } | null = null; // a switch of the effects builds the scene anew, and what lies about goes on lying there
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color(), D = new THREE.Color();
const LAID = new Set([UnitType.MINE_PERSONAL, UnitType.MINE_TANK, UnitType.NAPALM]); // nobody the rules would ask

export const Flags = ({ caps, big, mines, max, terrain, avoid, units, particles, mapType, ground, paint }: {
    caps: CapturePoint[]; big?: CapturePoint; mines: CapturePoint[]; max: number; terrain: TerrainObject[]; avoid: { x: number; y: number; r: number }[]; units: Unit[]; particles: Particle[]; mapType: MapType; ground: (x: number, z: number) => number; paint: (team: Team) => string;
}) => {
    const live = useRef({ units, particles, paint }); live.current = { units, particles, paint };
    const tread = useRef(9);
    const mesh = { box: useRef<THREE.InstancedMesh>(null!), log: useRef<THREE.InstancedMesh>(null!), bag: useRef<THREE.InstancedMesh>(null!), stone: useRef<THREE.InstancedMesh>(null!) }, poles = useRef<THREE.InstancedMesh>(null!), cloth = useRef<THREE.InstancedMesh>(null!);
    const blasts = useRef(new Blasts()).current, stiff = mapType === MapType.MOON, n = caps.length;
    // A new list with every picture, mostly of the same flags
    const same = useRef(caps); if (same.current.length !== n || caps.some((c, i) => c !== same.current[i])) same.current = caps;
    caps = same.current;
    const key = mapType + siteOf(terrain) + caps.map(c => c.x + ',' + c.y).join();
    const made = useMemo(() => {
        const at = { box: 0, log: 0, bag: 0, stone: 0 } as Record<Piece['shape'], number>;
        const list = kept && kept.key === key && kept.list.every((l, i) => l.cap === caps[i]) ? kept.list : caps.map((cap): Site => {
            const mine = mines.includes(cap), spot = spotOf(cap, cap === big || mine, mapType, terrain, avoid), y = ground(spot.x, spot.z), wet = spot.how === 'water', s = cap.progress / max;
            const bits = raise(mapType, cap === big, wet, mine, lcg(seedOf(cap))).map(p => { if (!wet) p.at[1] += Math.max(-4, Math.min(4, ground(spot.x + p.at[0], spot.z + p.at[2]) - y)); return bitOf(p, at[p.shape]++); });
            return { cap, spot, big: cap === big, mine, foe: false, y, bits, s, sign: s < 0 ? Team.EAST : Team.WEST, torn: 0, calm: 99, px: 0, pz: 0, vx: 0, vz: 0, bx: 0, bz: 0, up: wet ? 4 : 0, busy: true, dial: 9, fight: 0 };
        });
        kept = { key, list };
        for (const l of list) for (const o of l.bits) at[o.p.shape] = Math.max(at[o.p.shape], o.i + 1);
        // All the dials in one: whose turn it is, and how far he has got
        const dial = new THREE.BufferGeometry(), pos = new Float32Array(Math.max(1, n) * SEGS * 12), idx: number[] = [];
        list.forEach((l, i) => { const r = l.mine ? 23 : l.big ? 20 : 15; for (let k = 0; k < SEGS; k++) { const v = (i * SEGS + k) * 4; [[0, r], [0, r + (l.big ? 5 : 4)], [1, r], [1, r + (l.big ? 5 : 4)]].forEach(([e, d], j) => { const a = -Math.PI / 2 - (k + e) / SEGS * Math.PI * 2, x = l.spot.x + Math.cos(a) * d, z = l.spot.z + Math.sin(a) * d; pos.set([x, ground(x, z) + 0.45, z], (v + j) * 3); }); idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } });
        dial.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dial.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Math.max(1, n) * SEGS * 16), 4)); dial.setIndex(idx);
        for (const l of list) { l.dial = 9; l.busy = true; }
        return { list, pits: list.filter(l => l.mine), at, dial, cloth: clothGeometry(1, Math.max(1, n)) };
    }, [key, caps, max]); // eslint-disable-line react-hooks/exhaustive-deps
    const wave = useMemo(() => clothMaterial(stiff), [stiff]);
    useEffect(() => () => { made.dial.dispose(); made.cloth.dispose(); }, [made]);
    useEffect(() => () => wave.dispose(), [wave]);
    useEffect(() => {
        for (const l of made.list) for (const o of l.bits) { o.shown = -1; show(mesh[o.p.shape as 'box'].current, o, l.spot.x, l.y, l.spot.z); }
        made.list.forEach((_, i) => { poles.current.setColorAt(i, C.set(STYLE[mapType].pole)); cloth.current.setColorAt(i, C.set('#ffffff')); });
    }, [made]); // eslint-disable-line react-hooks/exhaustive-deps

    useFrame((_, delta) => {
        const dt = Math.min(0.05, delta), g = stiff ? 14 : 78, { units, particles, paint } = live.current, leave = (l: Site, o: Bit, dx: number, dz: number, hard: number) => { if (o.p.firm || o.mode !== HOME && o.mode !== COMING) return; hurl(o, dx, dz, hard * (stiff ? 0.5 : 1)); l.busy = true; };
        steer(delta);
        // Where people come and go nothing stands up
        if ((tread.current += dt) > 2.5) { tread.current = 0; for (const l of made.list) stamp(l.spot.x, l.spot.z, l.mine ? 21 : l.big ? 17 : 13, 1, 0, 0, 1); }
        blasts.hear(particles, dt, b => {
            for (const l of made.list) {
                const dx = l.spot.x - b.x, dz = l.spot.z - b.y, d = Math.hypot(dx, dz), near = 1 - d / (b.r * 1.3 + 26);
                if (near <= 0) continue;
                l.calm = 0; l.vx += dx / (d + 1) * near * 2.6; l.vz += dz / (d + 1) * near * 2.6;
                if (d < b.r + 14) { l.torn = Math.min(1, l.torn + 0.1 + b.r / 90); const k = Math.min(0.2, b.r / 220) * near; l.bx += dx / (d + 1) * k; l.bz += dz / (d + 1) * k; }
                for (const o of l.bits) { const ox = dx + o.p.at[0], oz = dz + o.p.at[2]; if (Math.hypot(ox, oz) < b.r * 0.8 + 5) { o.dark = Math.max(o.dark, 0.3 * Math.random()); leave(l, o, ox, oz, 0.55 + b.r / 55); } }
            }
        });
        // A hull does not go round it
        for (const u of units) {
            if (getMoveClass(u.type) === 'foot' || (UNIT_CONFIG[u.type] as { isFlying?: boolean }).isFlying || u.boarded || LAID.has(u.type) || u.type === UnitType.BUNKER || u.type === UnitType.GUNBOAT) continue;
            for (const l of made.list) {
                const dx = l.spot.x - u.position.x, dz = l.spot.z - u.position.y; if (Math.abs(dx) > 34 || Math.abs(dz) > 34 || l.up) continue;
                const half = Math.max(8, Math.min(u.width, u.height) * 0.55), d = Math.hypot(dx, dz);
                for (const o of l.bits) if (o.p.at[1] < 16 && Math.hypot(dx + o.p.at[0], dz + o.p.at[2]) < half) leave(l, o, dx + o.p.at[0], dz + o.p.at[2], 0.28);
                l.calm = Math.min(l.calm, 4);
                if (d < half) { const k = 0.3 * (1 - d / half); l.bx += (dx / (d + 0.1) * k - l.bx) * Math.min(1, dt * 6); l.bz += (dz / (d + 0.1) * k - l.bz) * Math.min(1, dt * 6); }
            }
        }
        made.list.forEach((l, i) => {
            const { cap, spot, bits } = l, k = l.big ? 1 : SMALL, mx = spot.x + (l.mine ? BESIDE[0] : 0), mz = spot.z + (l.mine ? BESIDE[2] : 0);
            let west = false, east = false;
            for (const u of units) if (!u.boarded && (u.position.x - cap.x) ** 2 + (u.position.y - cap.y) ** 2 < cap.radius ** 2 && !(UNIT_CONFIG[u.type] as { isFlying?: boolean }).isFlying && !LAID.has(u.type)) { if (u.team === Team.WEST) west = true; else east = true; }
            const both = west && east;
            l.foe = cap.owner === Team.WEST ? east : west;
            l.calm += Math.min(0.25, delta); if (l.foe) l.calm = Math.min(l.calm, 5); // nobody stacks bags with the enemy among them
            // The flag: as far up as the place has been won
            const to = cap.progress / max; l.s += Math.max(-dt * 1.1, Math.min(dt * 1.1, to - l.s));
            const now = l.s < 0 ? Team.EAST : Team.WEST, far = Math.min(1, Math.abs(l.s));
            if (now !== l.sign) { l.sign = now; l.torn = 0; } // a new one
            const pull = far * PULLS, step = pull - Math.floor(pull), high = far > 0.995 ? 1 : (Math.floor(pull) + Math.min(1, step / 0.6) ** 2 * (3 - 2 * Math.min(1, step / 0.6))) / PULLS;
            // The pole: it sways and comes to rest, bent if it was bent. Whoever holds the place sets it up again
            if (l.calm > 7 && cap.owner && (l.bx || l.bz)) { const e = Math.exp(-dt * 1.6); l.bx = Math.abs(l.bx) < 0.002 ? 0 : l.bx * e; l.bz = Math.abs(l.bz) < 0.002 ? 0 : l.bz * e; }
            const bent = Math.hypot(l.bx, l.bz); if (bent > 0.32) { l.bx *= 0.32 / bent; l.bz *= 0.32 / bent; }
            l.vx += ((l.bx - l.px) * 95 - l.vx * 3.2) * dt; l.vz += ((l.bz - l.pz) * 95 - l.vz * 3.2) * dt; l.px += l.vx * dt; l.pz += l.vz * dt;
            Q.setFromEuler(E.set(l.pz, 0, -l.px)); const foot = l.y + l.up + 2;
            poles.current.setMatrixAt(i, M.compose(P.set(mx, foot, mz), Q, S.setScalar(k)));
            P.set(0.7, (11 + (HIGH - 16.5) * high) * k, 0).applyQuaternion(Q).add(S.set(mx, foot, mz));
            cloth.current.setMatrixAt(i, M.compose(P, Q.multiply(downwind(Q2, stiff)), S.setScalar(k * Math.min(1, far * 14))));
            cloth.current.setColorAt(i, C.set(paint(l.sign))); ragged(made.cloth, i, l.torn, l.sign);
            // The dial
            const full = Math.round(Math.min(1, Math.abs(to)) * SEGS), turn = (to < 0 ? -1 : 1) * full;
            if (turn !== l.dial || both || l.fight) {
                // Both are in it, and nobody gets on: the rest of it beats in the colour of the other one
                l.fight = both ? l.fight + dt : 0; const beat = both ? 0.35 + 0.3 * Math.sin(l.fight * 9) : 0; D.set(paint(to < 0 ? Team.WEST : Team.EAST));
                l.dial = turn; const col = made.dial.getAttribute('color') as THREE.BufferAttribute; C.set(paint(to < 0 ? Team.EAST : Team.WEST));
                for (let q = 0; q < SEGS; q++) for (let j = 0; j < 4; j++) { const v = (i * SEGS + q) * 4 + j; if (q < full) col.setXYZW(v, C.r, C.g, C.b, 0.95); else if (both) col.setXYZW(v, D.r, D.g, D.b, beat); else col.setXYZW(v, 0.003, 0.003, 0.003, 0.35); }
                col.needsUpdate = true;
            }
            // What lies about, and who stacks it up again
            if (cap.owner && l.calm > 7) { let wait = 0; for (const o of bits) if (o.mode === LIES || o.mode === GONE) { recall(o, (l.mine ? 0.09 : 0.15) * wait++); l.busy = true; } }
            if (!l.busy) return;
            l.busy = false;
            for (const o of bits) {
                if (o.mode === AIR) { const x = spot.x + o.pos.x, z = spot.z + o.pos.z, floor = ground(x, z) - l.y + thick(o); if (fly(o, dt, g, floor)) { o.pos.y = floor; o.mode = LIES; if (l.up && Math.hypot(o.pos.x, o.pos.z) > 15) lost(o); } l.busy = true; }
                else if (o.mode === LIES && o.age < 0.6) { settle(o, dt); l.busy = true; }
                else if (o.mode === COMING) { carry(o, dt); l.busy = true; }
                else if (o.shown === o.dark) continue;
                show(mesh[o.p.shape as 'box'].current, o, spot.x, l.y, spot.z);
            }
        });
        for (const m of [poles, cloth]) { m.current.instanceMatrix.needsUpdate = true; } if (cloth.current.instanceColor) cloth.current.instanceColor.needsUpdate = true;
    });
    return <group name="flags" userData={{ sites: made.list }}>
        {SHAPES.map(s => <instancedMesh key={s + key} name={s} ref={mesh[s]} args={[GEO[s], undefined as any, Math.max(1, made.at[s])]} count={made.at[s]} frustumCulled={false} raycast={() => {}} castShadow receiveShadow customDepthMaterial={DEPTH.tinted} dispose={null}>
            <meshStandardMaterial roughness={0.94} />
        </instancedMesh>)}
        <instancedMesh key={'p' + key} name="poles" ref={poles} args={[POLE, undefined as any, Math.max(1, n)]} count={n} frustumCulled={false} raycast={() => {}} castShadow customDepthMaterial={DEPTH.tinted} dispose={null}><meshStandardMaterial vertexColors roughness={0.6} /></instancedMesh>
        <instancedMesh key={'c' + key} name="cloth" ref={cloth} args={[made.cloth, wave, Math.max(1, n)]} count={n} frustumCulled={false} raycast={() => {}} castShadow customDepthMaterial={DEPTH.tinted} dispose={null} />
        <Machinery list={made.pits} mapType={mapType} ground={ground} />
        <mesh name="dial" geometry={made.dial} raycast={() => {}} renderOrder={1} visible={n > 0}><meshBasicMaterial vertexColors transparent depthWrite={false} toneMapped={false} onBeforeCompile={cutByPits} /></mesh>
    </group>;
};
