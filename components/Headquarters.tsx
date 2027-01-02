// @lat: [[lat.md/scenery#Scenery#Headquarters]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, Team, UnitType, type Particle, type Unit } from '../types';
import { CANVAS_WIDTH, HQ_OUT, HQ_Y, getMoveClass } from '../constants';
import { airless } from '../lunar';
import { clothGeometry, clothMaterial, downwind } from './cloth';
import { Flame } from './FireFx';
import { DEPTH, Kit, type V3 } from './kit';
import { Blasts, COMING, HOME, LIES, carry, hurl, isThere, lost, recall } from './loose';
import { Works, luck, over, strew, wear, type Bits, type Block } from './Works';

// ── The headquarters ────────────────────────────────────────────────────────
// What stands behind each side's edge, and what the points are about. Loose pieces (Works.tsx):
// every breakthrough knocks some out of it, on the side where the enemy came through (`share`),
// every quarter of a win takes a part of it down (`stage`, hqStage), and the side that loses sees
// all of it go. Scenery only: units pass it by, nothing in the sim asks about it. The engine
// supplies the big blasts (`hqBlast`).
//
// Built facing +x, the enemy; East's is turned round.

const LOOKS: Record<MapType, { wall: string; dark: string; roof: string; pad: string; hut: string; bag: string }> = {
    [MapType.COUNTRYSIDE]: { wall: '#a3a294', dark: '#6d6d62', roof: '#7f8275', pad: '#7b7a70', hut: '#66705a', bag: '#a89468' },
    [MapType.URBAN]: { wall: '#8b8f96', dark: '#5d6168', roof: '#74787f', pad: '#565a61', hut: '#6a7078', bag: '#8f8772' },
    [MapType.DESERT]: { wall: '#c9a877', dark: '#957448', roof: '#b8935f', pad: '#a88557', hut: '#a58a5c', bag: '#b99a63' },
    [MapType.ARCHIPELAGO]: { wall: '#b9b39d', dark: '#7d7a69', roof: '#99957f', pad: '#8f8b79', hut: '#6d7c68', bag: '#b6a276' },
    [MapType.WINTER]: { wall: '#9aa4af', dark: '#66717d', roof: '#eef3f8', pad: '#8b97a4', hut: '#dfe7ef', bag: '#97917f' },
    [MapType.VOLCANO]: { wall: '#8d8682', dark: '#524c4a', roof: '#6d6663', pad: '#55504d', hut: '#615c54', bag: '#94836a' },
    [MapType.MOON]: { wall: '#c9ccd3', dark: '#7b818c', roof: '#dfe1e6', pad: '#85888f', hut: '#b7bbc4', bag: '#9a9ba0' },
};
const PIT = '#12161b', IRON = '#3a4048', RUST = '#5b4a3f', SOOT = '#2a2624', HUT_Z = 37, PAD = 0.6;
const MAST: V3 = [-25, 0, 24], MAST_H = 66, DISH: V3 = [-10, 36.5, -4];
const shade = (c: string, k: number) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
const Q = new THREE.Quaternion(), E = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3();

/** All of it. `tag`: the part a piece belongs to, `skin`: what a breakthrough can knock out */
const planOf = (map: MapType, colour: string): Block[] => {
    const c = LOOKS[map], out: Block[] = [];
    const put = (tag: string, shape: Block['shape'], size: V3, at: V3, color: string, rot: V3 = [0, 0, 0], more: Partial<Block> = {}) => out.push({ tag, shape, size, at, color: shade(color, 0.86 + 0.26 * luck(out.length + 3)), rot, ...more });
    const firm = { firm: true }, skin = { skin: true };
    for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) put('pad', 'box', [13.7, 1.8, 13.9], [-29 + i * 13.9, PAD - 0.9 - 0.12 * luck(i * 9 + j), (j - 3.5) * 14.1], c.pad, [0, 0, 0], firm);

    // Walls in courses round a rectangle, stones of about `len`, every other course half a stone on
    const walls = (tag: string, cx: number, w: number, d: number, y0: number, rows: { h: number; slit?: boolean }[], len: number, front = true) => {
        let y = y0;
        rows.forEach((r, k) => {
            for (const [x0, z0, dx, dz, l] of [[cx - w / 2, -d / 2, 0, 1, d], [cx - w / 2, -d / 2, 1, 0, w], [cx - w / 2, d / 2, 1, 0, w], ...(front ? [[cx + w / 2, -d / 2, 0, 1, d]] : [])]) {
                const n = Math.round(l / len), s = l / n, half = k % 2 ? 0.5 : 0;
                for (let i = 0; i < n + (half ? 1 : 0); i++) {
                    if (r.slit && i % 3 !== (half ? 0 : 1) && i > 0 && i < n) continue; // pillars, and one looks out between them
                    const a = Math.max(0, (i - half) * s), b = Math.min(l, (i - half + 1) * s), m = (a + b) / 2;
                    put(tag, 'box', dx ? [b - a - 0.12, r.h - 0.1, 2.4] : [2.4, r.h - 0.1, b - a - 0.12], [x0 + dx * m, y + r.h / 2, z0 + dz * m], k === rows.length - 1 ? c.dark : c.wall, [0, 0, 0], { skin: true, firm: k === 0 && y0 < 2 && luck(out.length) < 0.6 });
                }
            }
            y += r.h;
        });
    };
    const plates = (tag: string, x0: number, x1: number, d: number, y: number, nx: number, nz: number) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) put(tag, 'box', [(x1 - x0) / nx - 0.15, 1.8, d / nz - 0.15], [x0 + (i + 0.5) * (x1 - x0) / nx, y, (j + 0.5 - nz / 2) * d / nz], c.roof); };
    // The ground floor: a dark room, walls on three sides, and a front that slopes, with a slit from end to end
    put('core', 'box', [29, 14, 40], [-8, 7.4, 0], PIT, [0, 0, 0]); put('core', 'box', [6, 13, 40], [8.6, 6.4, 0], PIT, [0, 0, 0.42]);
    walls('main', -8, 32, 44, PAD, [{ h: 5.2 }, { h: 3.6, slit: true }, { h: 5.8 }], 7, false);
    for (let i = 0; i < 8; i++) { const z = (i - 3.5) * 5.4; put('main', 'box', [2.6, 8.4, 5.25], [14.6, 4.3, z], c.wall, [0, 0, 0.42], { skin: true, firm: i % 3 === 0 }); put('main', 'box', [2.6, 4.6, 5.25], [10.9, 13, z], c.wall, [0, 0, 0.42], skin); }
    for (const z of [-22, -11, 0, 11, 22]) put('main', 'box', [5.4, 16.6, 2.5], [14, 6.6, z], c.dark, [0, 0, 0.42], { skin: true, firm: Math.abs(z) === 11 });
    plates('roof', -27, 11.5, 48, 16.2, 5, 5);
    for (let i = 0; i < 6; i++) put('roof', 'box', [0.9, 1.5, 7.8], [11.9, 16.2, (i - 2.5) * 8], colour, [0, 0, 0], skin);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) put('roof', 'box', [7.5, 1.5, 0.9], [-27 + (i + 0.5) * 7.7, 16.2, s * 24.3], colour, [0, 0, 0], skin);
    // The floor above it, from where they see the field
    put('core2', 'box', [20.5, 10.4, 24.5], [-9, 22.4, 0], PIT);
    walls('upper', -9, 23, 27, 17.1, [{ h: 3.8 }, { h: 3.2, slit: true }, { h: 4 }], 5.5);
    plates('top', -23, 4.6, 32, 28.9, 4, 4);
    for (let i = 0; i < 5; i++) put('top', 'box', [0.9, 1.4, 6.3], [5, 28.9, (i - 2) * 6.4], colour, [0, 0, 0], skin);
    put('top', 'box', [5, 4, 5], [-17, 31.8, 9], c.dark); put('top', 'box', [3.4, 2.6, 6], [-18, 31.1, -9], c.dark); put('top', 'log', [0.5, 15, 0.5], [-4, 37.3, 12], IRON); put('top', 'log', [0.5, 11, 0.5], [-7, 35.3, 13], IRON, [0.1, 0, 0]);
    // The dish: eight petals round a hub
    put('top', 'log', [2, 7, 2], [DISH[0], 33.2, DISH[2]], IRON);
    const petal = (at: V3, size: V3, color: string, turn: number, bend: number) => { P.set(...at).applyAxisAngle(new THREE.Vector3(0, 0, 1), 0.3); Q.setFromEuler(E.set(0, 0, 0.3)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(turn, 0, 0))).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, bend))); const e = new THREE.Euler().setFromQuaternion(Q, 'YXZ'); put('dish', size[0] === size[2] ? 'log' : 'box', size, [DISH[0] + P.x, DISH[1] + P.y, DISH[2] + P.z], color, [e.x, e.y, e.z]); };
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; petal([1.5, 4.7 * Math.cos(a), 4.7 * Math.sin(a)], [0.5, 6.2, 4.6], '#cdd2d8', a, -0.38); }
    petal([0.4, 0, 0], [0.9, 3.6, 3.7], '#aeb4bb', 0, 0); petal([4, 0, 0], [0.45, 7.4, 0.45], IRON, 0, Math.PI / 2); petal([7.8, 0, 0], [1.5, 1.4, 1.6], '#8d939a', 0, 0);

    // Two sheds of corrugated iron, one for each road home. Their doors open when something is delivered
    for (const s of [-1, 1]) {
        const tag = s < 0 ? 'hutN' : 'hutS', z0 = s * HUT_Z;
        put(tag, 'box', [31, 0.5, 18], [-6, PAD + 0.1, z0], SOOT, [0, 0, 0], firm);
        for (let i = 0; i < 4; i++) for (let k = 0; k < 7; k++) { const a = (k + 0.5) * Math.PI / 7, r = 10 + (i % 2) * 0.35; put(tag, 'box', [8.1, 0.6, 4.7], [-18 + i * 8, PAD + r * Math.sin(a), z0 + r * Math.cos(a)], c.hut, [Math.PI / 2 - a, 0, 0], { firm: k % 6 === 0 && i % 3 !== 1 }); }
        for (const k of [-1, 0, 1]) put(tag, 'box', [0.8, k ? 7 : 9.6, 6], [-21.6, PAD + (k ? 3.5 : 4.8), z0 + k * 6.1], c.dark);
        put(tag, 'box', [0.9, 1.9, 13], [9.8, PAD + 9, z0], c.dark); for (const k of [-1, 1]) put(tag, 'box', [0.9, 6.8, 2.8], [9.8, PAD + 3.4, z0 + k * 8], c.dark);
        for (const k of [-1, 1]) put('door' + (s < 0 ? 'N' : 'S'), 'box', [0.6, 8, 6.4], [10.3, PAD + 4.1, z0 + k * 3.25], shade(c.hut, 0.8));
        // Somebody's lorry
        put(tag, 'box', [11, 4.2, 6.4], [-9, PAD + 4.4, z0], c.hut); put(tag, 'box', [4, 4.6, 6], [-1.4, PAD + 3.9, z0], shade(c.hut, 0.75)); for (const x of [-12, -1.5]) put(tag, 'log', [3.4, 6.8, 3.4], [x, PAD + 1.8, z0], '#1b1c1e', [Math.PI / 2, 0, 0]);
    }
    // Fuel
    for (const z of [-23, -9]) { put('tank', 'log', [10, 11, 10], [-28, PAD + 5.5, z], c.hut); put('tank', 'log', [10.5, 1, 10.5], [-28, PAD + 11.3, z], c.dark); put('tank', 'log', [10.5, 0.8, 10.5], [-28, PAD + 3.6, z], c.dark); }
    put('tank', 'log', [1, 14, 1], [-23.4, PAD + 2.4, -16], IRON, [Math.PI / 2, 0, 0]);
    // The wireless mast
    for (let k = 0; k < 4; k++) { const w = (t: number) => 3.3 - 2.3 * t / 4, h = MAST_H / 4, a = (w(k) - w(k + 1)) / h; for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('mast', 'log', [0.95, h + 0.4, 0.95], [MAST[0] + sx * w(k + 0.5), (k + 0.5) * h, MAST[2] + sz * w(k + 0.5)], IRON, [-sz * a, 0, sx * a]); }
    for (let k = 0; k < 9; k++) { const y = 5 + k * 6.8, w = 3.3 - 2.3 * y / MAST_H; for (const s of [-1, 1]) { put('mast', 'box', [w * 2, 0.6, 0.6], [MAST[0], y, MAST[2] + s * w], k % 2 ? '#a8392c' : '#d9d6cf', [0, 0, (k % 2 ? 1 : -1) * 0.5 * s]); put('mast', 'box', [0.6, 0.6, w * 2], [MAST[0] + s * w, y, MAST[2]], k % 2 ? '#a8392c' : '#d9d6cf'); } }
    put('mast', 'box', [0.7, 0.7, 17], [MAST[0], MAST_H - 10, MAST[2]], IRON); put('mast', 'box', [0.7, 0.7, 12], [MAST[0], MAST_H - 4, MAST[2]], IRON); for (const s of [-1, 1]) put('mast', 'log', [0.5, 5, 0.5], [MAST[0], MAST_H - 8, MAST[2] + s * 8], IRON);

    // In front: sacks with a way through, tank traps, what was delivered last
    for (let row = 0; row < 3; row++) for (let i = 0; i < 15 - row; i++) { const z = (i - (14 - row) / 2) * 4.7; if (Math.abs(z) > 4.4) put('bag', 'bag', [4.4, 2.6, 5.2], [24 - 0.2 * row, PAD + 1.1 + row * 2, z], c.bag, [0, 0.3 * (luck(i * 5 + row) - 0.5), 0], skin); }
    for (const z of [-50, -43, 43, 50]) for (const r of [[0, 0, 0.8], [0.8, 0.4, 0], [-0.8, 0, 0.5]] as V3[]) put('trap', 'box', [1.3, 13, 1.3], [27, 4, z], RUST, r, firm);
    ([[6, 6, 6, 21, -31], [5, 5, 5, 20, 28], [5, 5, 7, 25, 32], [4, 4, 4, 20.5, 28]] as const).forEach(([x, y, z, px, pz], i) => put('crate', 'box', [x, y, z], [px, PAD + y / 2 + (i === 3 ? 5 : 0), pz], '#7a5a35', [0, luck(i) * 0.7, 0]));
    // What is left in the end: a heap, and the irons sticking out of it
    for (let i = 0; i < 54; i++) { const a = luck(i) * 6.283, r = Math.sqrt(luck(i + 60)), h = 8.5 * (1 - r) + 1.2; put('heap', i % 3 ? 'box' : 'stone', [4 + 7 * luck(i + 7), 1.6 + 3 * luck(i + 9), 4 + 6 * luck(i + 11)], [-7 + Math.cos(a) * r * 17, PAD + h * (0.35 + 0.65 * luck(i + 13)), Math.sin(a) * r * 22], i % 4 ? c.wall : SOOT, [luck(i + 2) * 0.9 - 0.45, luck(i + 4) * 3, luck(i + 6) * 0.9 - 0.45]); }
    for (let i = 0; i < 9; i++) put('heap', 'log', [0.9, 12 + 7 * luck(i), 0.9], [-22 + i * 3.8, 8, 30 * luck(i + 20) - 15], RUST, [luck(i + 3) - 0.5, 0, 1.2 * (luck(i + 8) - 0.5)]);
    return out;
};

/** Which parts a stage takes down: `hqStage` counts the quarters of a win the enemy has, 4 is the end */
const FALLS: ((o: Bits[number]) => boolean)[] = [
    () => false,
    o => o.p.tag === 'hutN' || o.p.tag === 'doorN',
    o => o.p.tag === 'tank' || (o.p.tag === 'mast' && luck(o.i) < 0.3),
    o => o.p.tag === 'hutS' || o.p.tag === 'doorS' || o.p.tag === 'dish' || ((o.p.tag === 'upper' || o.p.tag === 'top') && o.p.at[2] > -3 + 5 * luck(o.i)) || (o.p.tag === 'roof' && o.p.at[2] > 2 && luck(o.i) < 0.4),
    o => ['main', 'roof', 'upper', 'top', 'dish', 'core', 'core2', 'bag', 'crate'].includes(o.p.tag!) && (o.p.tag!.startsWith('core') || luck(o.i + 2) < (o.p.tag === 'main' ? 0.86 : 1)),
];
/** Where they stand on guard, and how many of them are left with each stage */
const POSTS: V3[] = [[4, 29.8, -7], [19.5, PAD, -14], [19.5, PAD, 12], [7, 17.1, 18], [14, PAD, -28], [8, 17.1, -19], [14, PAD, 46]], GUARDS = [7, 5, 4, 2, 0];
// What throws a man's shadow: himself it would be too many triangles for what one sees of it
const SHADE_OF_MAN = new THREE.CylinderGeometry(0.24, 0.16, 1.75, 6).translate(0, 0.875, 0), UNSEEN = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
export interface Guard { geometry: { calm: THREE.BufferGeometry; ready: THREE.BufferGeometry }; material: THREE.Material }
export interface Seen { units: Unit[]; particles: Particle[] }

const MAT_BEACON = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3020').multiplyScalar(3), toneMapped: false });
const GEO_BEACON = new THREE.SphereGeometry(1.3, 8, 6);
// The light in the slits, and over the doors of the sheds
const MAT_LIT = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc46b').multiplyScalar(0.95), toneMapped: false });
const strip = (...b: [number, number, number, number, number, number][]) => { const k = new Kit(); for (const [w, h, d, x, y, z] of b) k.box(w, h, d, '#ffffff', [x, y, z]); const g = k.done(); g.deleteAttribute('color'); return g; };
const LIT: Parameters<typeof strip> = [[21, 1.3, 25.2, -9, 22.6, 0], [1.2, 0.8, 2.4, 9.4, PAD + 11, HUT_Z], [1.2, 0.8, 2.4, 9.4, PAD + 11, -HUT_Z]];
const GEO_LIT = [strip(...LIT), strip(...LIT.slice(0, 2))]; // the second is without the northern shed, which goes first
const MAT_POLE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
const GEO_POLE = new Kit().post(0.7, 1.1, 62, '#c9ced4', [0, 31, 0]).ball(1.8, '#e0a93a', [0, 62.5, 0]).post(4, 5, 2.4, '#7b7a70', [0, 1.6, 0]).done();

/** The colours over the roof, twice as big as any on the field */
const Colours = ({ color, torn, team, stiff }: { color: string, torn: boolean, team: Team, stiff: boolean }) => {
    const ref = useRef<THREE.Mesh>(null!);
    const geo = useMemo(() => clothGeometry(2.2, 0, team, torn ? 0.85 : 0), [team, torn]), mat = useMemo(() => clothMaterial(stiff, color), [stiff, color]);
    useEffect(() => () => geo.dispose(), [geo]);
    useEffect(() => () => mat.dispose(), [mat]);
    useFrame(() => { downwind(ref.current.quaternion, stiff); if (team === Team.EAST) ref.current.quaternion.premultiply(ABOUT); });
    return <mesh ref={ref} geometry={geo} material={mat} castShadow />;
};
const ABOUT = new THREE.Quaternion(0, 1, 0, 0); // the East's stands the other way round, the wind does not
const O = new THREE.Object3D();

export const Headquarters = React.memo(({ team, stage, share, mapType, cb, seen, guard, scale, ground }: {
    team: Team; stage: number; share: number; /* of a win, that the enemy has */ mapType: MapType; cb: boolean; seen: React.MutableRefObject<Seen>; guard: Guard; scale: number; ground: (x: number, z: number) => number;
}) => {
    const west = team === Team.WEST, in_ = west ? 1 : -1, hx = west ? -HQ_OUT : CANVAS_WIDTH + HQ_OUT, stiff = airless(mapType), g = stiff ? 20 : 78;
    const color = west ? '#2f6fe0' : cb ? '#d98a06' : '#cf2f2f', plan = useMemo(() => planOf(mapType, color), [mapType, color]);
    const beacon = useRef<THREE.Mesh>(null!), lit = useRef<THREE.Mesh>(null!), pole = useRef<THREE.Group>(null!), flag = useRef<THREE.Group>(null!), calm = useRef<THREE.InstancedMesh>(null!), ready = useRef<THREE.InstancedMesh>(null!), shadow = useRef<THREE.InstancedMesh>(null!);
    const now = useRef({ stage, share }); now.current.stage = stage; now.current.share = share;
    const mem = useRef({ t: 0, was: -1, tilt: 0, fast: 0, yaw: 0, doors: { N: 0, S: 0 }, due: { N: 0, S: 0 }, known: null as Set<string> | null, hit: [18, 6, 0] as V3, blasts: new Blasts(), quiet: 99, down: 0, share: 0, faces: POSTS.map(() => 0) });
    const floor = (x: number, z: number) => Math.abs(x + 1) < 36 && Math.abs(z) < 57 ? PAD : Math.max(0, ground(hx + in_ * x, HQ_Y + in_ * z)) + 0.6;
    const shadows = useThree(s => s.gl.shadowMap.enabled);
    const think = (bits: Bits, dt: number) => {
        const m = mem.current, { stage, share } = now.current, { units, particles } = seen.current; m.t += dt; m.quiet += dt;
        const fresh = m.was < 0; if (fresh) for (const o of bits) if (o.p.tag === 'heap') lost(o);
        // A part of it goes. If the scene was built anew (the effects were switched) it has long been down
        while (m.was < stage) {
            const k = ++m.was; if (!k) continue;
            for (const o of bits) {
                if (o.p.tag === 'heap') { if (k === 4) recall(o, fresh ? 0 : 0.25 + 0.5 * luck(o.i)); continue; }
                if (o.p.tag !== 'pad' && o.p.tag !== 'trap' && k >= 3) o.dark = Math.max(o.dark, (k - 2) * 0.2 + 0.25 * luck(o.i + 5));
                if (o.p.firm && FALLS[k](o)) { o.dark = 0.6 + 0.3 * luck(o.i); if (k < 4 || o.p.tag !== 'main') continue; }
                if (!FALLS[k](o) || o.p.firm || !isThere(o)) continue;
                if (o.p.tag!.startsWith('core')) { lost(o); continue; }
                o.dark = 0.35 + 0.5 * luck(o.i); const [x, , z] = o.p.at, hut = o.p.tag === 'hutN' || o.p.tag === 'doorN' ? -HUT_Z : o.p.tag === 'hutS' || o.p.tag === 'doorS' ? HUT_Z : o.p.tag === 'tank' ? -16 : 0;
                if (fresh) strew(o, o.p.tag === 'tank' ? -28 : -7, hut, 0.35, floor); else hurl(o, x + 7 + 9 * (luck(o.i) - 0.5), z - hut + 9 * (luck(o.i + 1) - 0.5), k === 4 ? 1.25 : 0.95, 0.22 * luck(o.i + 4));
            }
        }
        // What a breakthrough does: stones out of the wall where he came from
        const edge = west ? 0 : CANVAS_WIDTH; let near = 46; for (const u of units) if (u.team !== team && Math.abs(u.position.x - edge) < near) { near = Math.abs(u.position.x - edge); m.hit = [18, 7, THREE.MathUtils.clamp(in_ * (u.position.y - HQ_Y), -30, 30)]; }
        const shell = stage < 4 && share > m.share ? bits.filter(o => o.p.skin && !o.p.firm) : null;
        if (shell) { m.share = share; m.down = Math.floor(Math.min(1, share) * 0.42 * shell.length); wear(shell, m.down, m.hit, o => { o.dark = 0.3; if (fresh) strew(o, 0, 0, 0.3, floor); else hurl(o, 14 + o.p.at[0], (o.p.at[2] - m.hit[2]) * 0.8, 0.85, 0.12 * luck(o.i)); }); }
        // A shell that falls short: whatever only stands about there flies, and is put back when it is quiet
        m.blasts.hear(particles, dt, b => { const bx = in_ * (b.x - hx), bz = in_ * (b.y - HQ_Y); for (const o of bits) if ((o.p.tag === 'bag' || o.p.tag === 'crate') && o.mode === HOME && Math.hypot(o.pos.x - bx, o.pos.z - bz) < b.r * 0.6 + 3) { m.quiet = 0; hurl(o, o.pos.x - bx, o.pos.z - bz, 0.9); } });
        if (m.quiet > 12 && stage < 3) { const out = bits.filter(o => (o.p.tag === 'bag' || o.p.tag === 'crate') && o.mode === LIES && o.age >= 0.9); let gone = 0; for (const o of bits) if (o.p.skin && !o.p.firm && !isThere(o)) gone++; out.filter(o => o.p.tag === 'crate' || gone-- > m.down).forEach((o, i) => recall(o, 0.07 * i)); }
        for (const o of bits) if (o.mode === COMING) carry(o, dt);

        // The mast goes over, towards the field
        if (stage >= 2 && m.tilt < 1.47) { m.fast += dt * (stiff ? 0.5 : 1.7); m.tilt = fresh ? 1.47 : Math.min(1.47, m.tilt + m.fast * dt); }
        // The dish turns, or holds on to whatever of the enemy's is in the air
        let prey: Unit | null = null, best = 1e9; for (const u of units) if (u.team !== team && (u.type === UnitType.HELICOPTER || u.type === UnitType.FIGHTER || u.type === UnitType.DRONE || u.type === UnitType.ZEPPELIN)) { const d = Math.abs(u.position.x - hx); if (d < best) { best = d; prey = u; } }
        if (prey) { const want = Math.atan2(-in_ * (prey.position.y - HQ_Y), in_ * (prey.position.x - hx)), d = Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw)); m.yaw += THREE.MathUtils.clamp(d, -dt * 2, dt * 2); } else m.yaw += dt * 0.7;
        // Something is delivered: the doors on that side open for a while
        const was = m.known; m.known = new Set(); for (const u of units) if (u.team === team) { m.known.add(u.id); if (was && !was.has(u.id) && getMoveClass(u.type) !== 'foot' && Math.abs(u.position.x - edge) < 90) m.due[in_ * (u.position.y - HQ_Y) < 0 ? 'N' : 'S'] = 2.6; }
        for (const s of ['N', 'S'] as const) { m.due[s] -= dt; m.doors[s] = THREE.MathUtils.clamp(m.doors[s] + (m.due[s] > 0 ? 2.2 : -1.1) * dt, 0, 1); }

        for (const o of bits) if (o.mode === HOME) {
            const tag = o.p.tag!;
            if (tag === 'dish') { Q.setFromAxisAngle(UP, m.yaw); o.pos.set(o.p.at[0] - DISH[0], o.p.at[1] - DISH[1], o.p.at[2] - DISH[2]).applyQuaternion(Q); o.pos.x += DISH[0]; o.pos.y += DISH[1]; o.pos.z += DISH[2]; o.q.copy(o.home).premultiply(Q); }
            else if (tag === 'mast') { if (m.tilt) over(o, MAST[0], MAST[1] + 1.5, MAST[2], 1, 0.16, m.tilt); }
            else if (tag.startsWith('door')) { const z0 = tag === 'doorN' ? -HUT_Z : HUT_Z, k = Math.sign(o.p.at[2] - z0), e = m.doors[tag[4] as 'N' | 'S'], a = -k * 1.75 * e * e * (3 - 2 * e), hinge = z0 + k * 6.45; Q.setFromAxisAngle(UP, a); P.set(0, 0, o.p.at[2] - hinge).applyQuaternion(Q); o.pos.set(o.p.at[0] + P.x, o.p.at[1], hinge + P.z); o.q.copy(o.home).premultiply(Q); }
        }

        // Those on guard look about, and aim at whoever comes near
        let foe: Unit | null = null; best = 190; for (const u of units) if (u.team !== team && !(u.type === UnitType.MINE_PERSONAL || u.type === UnitType.MINE_TANK)) { const d = Math.hypot(u.position.x - hx, (u.position.y - HQ_Y) * 0.7); if (d < best) { best = d; foe = u; } }
        POSTS.forEach((p, i) => {
            const at = foe ? Math.atan2(-in_ * (foe.position.y - HQ_Y) + p[2], in_ * (foe.position.x - hx) - p[0]) : 0.9 * Math.sin(m.t * 0.21 * (0.7 + 0.6 * luck(i)) + i * 2), d = Math.atan2(Math.sin(at - m.faces[i]), Math.cos(at - m.faces[i])); m.faces[i] += THREE.MathUtils.clamp(d, -dt * 3, dt * 3);
            O.position.set(...p); O.rotation.set(0, m.faces[i] + Math.PI / 2, 0); O.scale.setScalar(scale); O.updateMatrix(); for (const g of [calm, ready, shadow]) g.current?.setMatrixAt(i, O.matrix);
        });
        // A man is 5,400 triangles: whoever is not there is not drawn, and a post of 24 throws his shadow
        calm.current.count = foe ? 0 : GUARDS[stage]; ready.current.count = foe ? GUARDS[stage] : 0; if (shadow.current) shadow.current.count = GUARDS[stage];
        for (const g of [calm, ready, shadow]) if (g.current) g.current.instanceMatrix.needsUpdate = true;

        beacon.current.visible = stage < 2 && m.t % 1.6 < 0.8; lit.current.visible = stage < 3; lit.current.geometry = GEO_LIT[stage ? 1 : 0];
        // The colours come down with what they fly over, and with the pole in the end
        flag.current.position.y += ((stage >= 4 ? 51 : 51 - 20 * Math.min(1, share) ** 2) - flag.current.position.y) * Math.min(1, dt * 1.5);
        if (stage >= 4) { const k = pole.current.userData; k.v = (k.v ?? 0) + dt * 1.9; k.k = fresh ? 1 : Math.min(1, (k.k ?? 0) + k.v * dt); pole.current.rotation.set(1.2 * k.k, 0, 0.5 * k.k); }
    };
    return (
        <group name={`hq:${team}`} userData={{ stage, mem: mem.current }} position={[hx, -0.6, HQ_Y]} rotation={[0, west ? 0 : Math.PI, 0]}>
            <Works name="hq-works" plan={plan} x={0} z={0} floor={floor} think={think} g={g} />
            <mesh ref={lit} geometry={GEO_LIT[0]} material={MAT_LIT} />
            <mesh ref={beacon} geometry={GEO_BEACON} material={MAT_BEACON} position={[MAST[0], MAST_H + 1, MAST[2]]} />
            <instancedMesh ref={calm} name="guards" args={[guard.geometry.calm, guard.material, POSTS.length]} frustumCulled={false} raycast={() => {}} dispose={null} />
            <instancedMesh ref={ready} name="guards-ready" args={[guard.geometry.ready, guard.material, POSTS.length]} frustumCulled={false} raycast={() => {}} dispose={null} />
            {shadows && <instancedMesh ref={shadow} args={[SHADE_OF_MAN, UNSEEN, POSTS.length]} frustumCulled={false} castShadow customDepthMaterial={DEPTH.instanced} raycast={() => {}} dispose={null} />}
            <group ref={pole} position={[20, 0, -14]}>
                <mesh geometry={GEO_POLE} material={MAT_POLE} castShadow />
                <group ref={flag} position={[0.8, 51, 0]}><Colours color={color} torn={stage >= 3} team={team} stiff={stiff} /></group>
            </group>
            {stage >= 1 && <><Flame size={17} position={[-10, 3, -HUT_Z]} /><Flame size={11} position={[4, 2, -HUT_Z + 3]} /></>}
            {stage >= 2 && <><Flame size={26} position={[-28, 4, -20]} /><Flame size={15} position={[-27, 4, -9]} /></>}
            {stage >= 3 && <><Flame size={28} position={[-8, 18, 7]} /><Flame size={16} position={[2, 17, 12]} /><Flame size={18} position={[-8, 3, HUT_Z]} /></>}
            {stage >= 4 && <><Flame size={46} position={[-8, 6, -4]} /><Flame size={34} position={[4, 5, 12]} /><Flame size={26} position={[10, 4, -13]} /></>}
        </group>
    );
});
