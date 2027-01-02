// @lat: [[lat.md/scenery#Scenery#Crates and barrels]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { UNIT_CONFIG, getMoveClass } from '../constants';
import { MapType, type Particle, type TerrainObject, type Unit } from '../types';
import { burnAt } from './FireFx';
import { lcg } from './groundTexture';
import { DEPTH, Kit, type V3 } from './kit';
import { AIR, Blasts, GEO, GONE, LIES, bitOf, fly, hurl, lost, seedOf, settle, show, thick, type Bit, type Piece } from './loose';

// ── Crates and barrels ──────────────────────────────────────────────────────
// What an army leaves lying about. The rules know two things of them: a crate goes to pieces
// when a hull rolls over it or something bursts beside it, and so does a barrel, but that one
// goes up, burns whoever is near and takes the next barrel along. So a crate is boards with
// something in it, and both fly the way they were pushed; a barrel jumps on its fuse, shoots
// up in flames, comes down, bounces, rolls and lies there burst. Pieces stay where they fell,
// long after the rules have forgotten them.

type Bin = 'box' | 'log' | 'bag' | 'drum' | 'husk';
interface Part extends Piece { bin: Bin; goods?: boolean }
interface Prop { t: TerrainObject; parts: Bit<Part>[]; drum?: Bit<Part>; y: number; broken: boolean }
interface Burning { obj: THREE.Object3D; on: Bit<Part> | null; age: number; life: number }
interface Store { map: MapType; seen: WeakSet<TerrainObject>; props: Map<TerrainObject, Prop>; bits: Record<Bin, Bit<Part>[]>; next: Record<Bin, number> }
const CAP: Record<Bin, number> = { box: 700, log: 120, bag: 70, drum: 48, husk: 48 }, BINS = Object.keys(CAP) as Bin[], FIRES = 16;
const Q = new THREE.Quaternion(), T = new THREE.Quaternion(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), AXIS = new THREE.Vector3(), X = new THREE.Vector3(), M = new THREE.Matrix4();

// ── What they are made of ───────────────────────────────────────────────────
const DRUMS = new Map<string, THREE.BufferGeometry>();
/** A drum with hoops, a lid and a bung, one high and one across. Red wherever fuel is red */
const drumOf = (map: MapType) => {
    const key = map === MapType.MOON ? 'moon' : 'red', [body, hoop, band] = key === 'moon' ? ['#c3c7ce', '#9da2ab', '#b91c1c'] : ['#a81f1a', '#7e1512', '#e9e1cf'];
    let g = DRUMS.get(key); if (g) return g;
    const k = new Kit().post(0.465, 0.465, 0.96, body, [0, 0, 0], 16).post(0.472, 0.472, 0.2, band, [0, 0, 0], 16);
    for (const y of [-0.475, -0.17, 0.17, 0.475]) k.post(0.5, 0.5, 0.04, hoop, [0, y, 0], 16);
    k.post(0.43, 0.43, 0.012, hoop, [0, 0.494, 0], 16).post(0.075, 0.075, 0.04, '#2b2b2b', [0.24, 0.51, 0], 8).post(0.04, 0.04, 0.03, '#2b2b2b', [-0.26, 0.505, 0.05], 6);
    for (const s of [-1, 1]) k.box(0.2, 0.15, 0.02, '#f2b20c', [0, 0, s * 0.475], [0, 0, Math.PI / 4]);
    g = k.done(); g.dispose = () => {}; DRUMS.set(key, g); return g;
};
/** What is left of one: bellied, black, the lid torn open in strips */
const HUSK = (() => {
    const g = new THREE.CylinderGeometry(0.47, 0.47, 0.96, 20, 6, true).toNonIndexed(), p = g.getAttribute('position'), col = new Float32Array(p.count * 3), c = new THREE.Color(), rust = new THREE.Color('#6a3a22'), soot = new THREE.Color('#1d1815'), red = new THREE.Color('#4a1a14');
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), strip = 0.5 + 0.5 * Math.sin(a * 5 + 1), top = Math.max(0, (y - 0.2) / 0.28), r = 0.47 * (1 + 0.13 * Math.cos(y * 3) + 0.05 * Math.sin(a * 3 + y * 6)) + top * top * strip * 0.3;
        p.setXYZ(i, Math.cos(a) * r, y - top * top * strip * 0.16 - top * (1 - strip) * 0.12, Math.sin(a) * r);
        c.copy(soot).lerp(rust, Math.max(0, Math.sin(a * 2 + y * 5) * Math.sin(a * 7 - y * 9)) * 0.9).lerp(red, y < -0.1 ? 0.55 : 0); col.set([c.r, c.g, c.b], i * 3);
    }
    g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const k = new Kit().post(0.45, 0.45, 0.03, '#2a1a15', [0, -0.47, 0], 14).add(new THREE.TorusGeometry(0.52, 0.025, 4, 18), '#241c18', [0, -0.17, 0], [Math.PI / 2, 0, 0]);
    k.parts.push(g); const all = k.done(); all.dispose = () => {}; return all; // R3F lets go of whatever hangs on a mesh that leaves
})();

const WOOD: Record<MapType, string[]> = { [MapType.COUNTRYSIDE]: ['#a07a48', '#8d6a3c', '#b08a55'], [MapType.URBAN]: ['#97754a', '#84643c', '#a5845a'], [MapType.DESERT]: ['#c2a06a', '#ad8b57', '#cfb07c'], [MapType.ARCHIPELAGO]: ['#a98455', '#94703f', '#b99565'], [MapType.WINTER]: ['#8d7a62', '#7b6a54', '#9b8970'], [MapType.VOLCANO]: ['#8c6b45', '#775936', '#9a7852'], [MapType.MOON]: ['#b9bdc4', '#a4a9b1', '#c6cad0'] };
const DRAB: Record<MapType, string> = { [MapType.COUNTRYSIDE]: '#5c6640', [MapType.URBAN]: '#4f5a63', [MapType.DESERT]: '#a08a58', [MapType.ARCHIPELAGO]: '#56663f', [MapType.WINTER]: '#7d8a84', [MapType.VOLCANO]: '#55563f', [MapType.MOON]: '#d3d6db' };

/** A slatted crate, w by h by d, and what is in it */
const slatted = (map: MapType, rnd: () => number, w: number, h: number, d: number): Part[] => {
    const out: Part[] = [], wood = WOOD[map], plank = (size: V3, at: V3, rot: V3 = [0, 0, 0]) => out.push({ bin: 'box', shape: 'box', size, at, rot: [rot[0] + (rnd() - 0.5) * 0.03, rot[1] + (rnd() - 0.5) * 0.03, rot[2] + (rnd() - 0.5) * 0.03], color: wood[Math.floor(rnd() * 3)] });
    const post = 0.9, slat = h * 0.25;
    plank([w * 0.94, 0.5, d * 0.94], [0, 0.4, 0]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) plank([post, h, post], [x * (w / 2 - post * 0.5), h / 2, z * (d / 2 - post * 0.5)]);
    for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) { const y = h * (0.17 + i * 0.33); plank([w, slat, 0.5], [0, y, s * d / 2]); plank([0.5, slat, d * 0.96], [s * w / 2, y, 0]); }
        plank([Math.hypot(w, h) * 0.82, slat * 0.7, 0.4], [0, h / 2, s * (d / 2 + 0.4)], [0, 0, s * Math.atan2(h, w)]);
    }
    for (let i = 0; i < 3; i++) plank([w * 1.03, 0.55, d * 0.31], [0, h + 0.25, (i - 1) * d * 0.345]);
    const put = (bin: 'log' | 'bag', size: V3, at: V3, rot: V3, color: string) => out.push({ bin, shape: bin, size, at, rot, color, goods: true });
    if (map === MapType.COUNTRYSIDE || map === MapType.ARCHIPELAGO) { // sacks, or fruit
        const fruit = map === MapType.ARCHIPELAGO ? ['#e8892b', '#f0a53a'] : ['#b3342a', '#8fae3c'];
        for (let i = 0; i < 7; i++) put('bag', [h * 0.27, h * 0.27, h * 0.27], [(i % 3 - 1) * w * 0.26, h * (0.25 + 0.3 * Math.floor(i / 3)), (i % 2 - 0.5) * d * 0.4], [rnd() * 3, rnd() * 3, 0], fruit[i % 2]);
    } else for (let i = 0; i < 6; i++) put('log', [h * 0.32, h * 0.38, h * 0.32], [(i % 3 - 1) * w * 0.27, h * 0.27 + (i > 3 ? h * 0.4 : 0), (i % 2 - 0.5) * d * 0.42], [0, rnd() * 3, 0], ['#b9bcc0', '#b9443a', '#d5b04a', '#5f8a57'][Math.floor(rnd() * 4)]);
    return out;
};
/** A chest with shells in it */
const chest = (map: MapType, rnd: () => number, w: number, h: number, d: number, y0 = 0): Part[] => {
    const out: Part[] = [], drab = DRAB[map], iron = '#33342f', box = (size: V3, at: V3, color = drab, rot: V3 = [0, 0, 0]) => out.push({ bin: 'box', shape: 'box', size, at: [at[0], at[1] + y0, at[2]], rot, color });
    box([w * 0.96, 0.6, d * 0.96], [0, 0.5, 0]); box([w * 1.03, 0.7, d * 1.05], [0, h + 0.35, 0]);
    for (const s of [-1, 1]) {
        box([w, h, 0.6], [0, h / 2 + 0.2, s * d / 2]); box([0.6, h, d], [s * w / 2, h / 2 + 0.2, 0]);
        box([0.8, 0.5, d * 1.1], [s * w * 0.32, h + 0.85, 0], iron); box([0.7, h * 0.26, d * 0.4], [s * (w / 2 + 0.5), h * 0.6, 0], '#8b7a52');
        box([w * 0.5, h * 0.24, 0.12], [0, h * 0.55, s * (d / 2 + 0.36)], map === MapType.MOON ? '#b91c1c' : '#e4d9a8'); box([1.1, 1.3, 0.4], [-w * 0.32, h * 0.86, s * (d / 2 + 0.4)], iron);
    }
    for (let i = 0; i < 4; i++) out.push({ bin: 'log', shape: 'log', size: [h * 0.34, w * 0.8, h * 0.34], at: [0, y0 + h * 0.45, (i - 1.5) * d * 0.21], rot: [0, 0, Math.PI / 2 + (rnd() - 0.5) * 0.02], color: map === MapType.MOON ? '#eceef0' : '#c39a3f', goods: true });
    return out;
};
/** A whole prop, around (0, 0, 0) */
const pack = (t: TerrainObject, map: MapType, rnd: () => number, dump: boolean): Part[] => {
    const s = t.size; let out: Part[];
    if (t.type === 'crate') {
        if (map !== MapType.MOON && rnd() < 0.55) out = slatted(map, rnd, s * 1.25, s * 0.95, s * 0.95);
        else { out = chest(map, rnd, s * 1.5, s * 0.6, s * 0.8); if (s > 7.5) { const top = chest(map, rnd, s * 1.3, s * 0.5, s * 0.72, s * 0.6 + 1.1), c = Math.cos(0.25), n = Math.sin(0.25); for (const p of top) { p.at = [p.at[0] * c + p.at[2] * n, p.at[1], -p.at[0] * n + p.at[2] * c]; p.rot = [p.rot[0], p.rot[1] + 0.25, p.rot[2]]; } out.push(...top); } }
    } else {
        const wide = s * 0.92, high = s * 1.4, y = dump ? 1.5 : 0; out = [];
        const box = (size: V3, at: V3, color: string, rot: V3 = [0, 0, 0]) => out.push({ bin: 'box', shape: 'box', size, at, rot, color });
        if (dump) { // on a pallet, with a can beside it
            const wood = WOOD[map]; for (const z of [-1, 1]) box([wide * 1.45, 0.9, 1.1], [0, 0.45, z * wide * 0.55], wood[1]); for (let i = 0; i < 4; i++) box([wide * 0.3, 0.5, wide * 1.45], [(i - 1.5) * wide * 0.38, 1.15, 0], wood[i % 3]);
            if (rnd() < 0.7) { const a = rnd() * 6.28, d = wide * 1.05, x = Math.cos(a) * d, z = Math.sin(a) * d, can = map === MapType.MOON ? '#9da2ab' : '#59633d'; box([3, 4, 1.5], [x, 2, z], can, [0, a, 0]); box([1.7, 0.45, 0.6], [x, 4.6, z], can, [0, a, 0]); }
        }
        out.push({ bin: 'drum', shape: 'log', size: [wide, high, wide], at: [0, y + high / 2, 0], rot: [0, 0, 0], color: '#ffffff' });
    }
    const yaw = rnd() * 6.283, c = Math.cos(yaw), n = Math.sin(yaw);
    for (const p of out) { p.at = [p.at[0] * c + p.at[2] * n, p.at[1], -p.at[0] * n + p.at[2] * c]; p.rot = [p.rot[0], p.rot[1] + yaw, p.rot[2]]; }
    return out;
};

let kept: Store | null = null; // a switch of the effects builds the scene anew, and what lies about goes on lying there

export const Stores = ({ terrain, units, particles, mapType, ground, seat }: { terrain: TerrainObject[], units: Unit[], particles: Particle[], mapType: MapType, ground: (x: number, z: number) => number, seat: (x: number, z: number, out: THREE.Quaternion) => THREE.Quaternion }) => {
    const live = useRef({ terrain, units, particles }); live.current = { terrain, units, particles };
    const mesh = useRef<Partial<Record<Bin, THREE.InstancedMesh | null>>>({}).current, blasts = useRef(new Blasts()).current, recent = useRef<{ x: number, y: number, r: number, age: number }[]>([]).current;
    const store = useMemo((): Store => {
        if (!kept || kept.map !== mapType || !terrain.some(t => kept!.seen.has(t))) kept = { map: mapType, seen: new WeakSet(terrain), props: new Map(), bits: { box: [], log: [], bag: [], drum: [], husk: [] }, next: { box: 0, log: 0, bag: 0, drum: 0, husk: 0 } };
        return kept;
    }, [mapType]); // eslint-disable-line react-hooks/exhaustive-deps
    const fires = useMemo((): Burning[] => Array.from({ length: FIRES }, () => { const obj = new THREE.Object3D(); obj.userData.heat = 0; return { obj, on: null, age: 9, life: 1 }; }), []);
    useEffect(() => { const out = fires.map((f, i) => burnAt(f.obj, i % 2 ? 11 : 15)); return () => out.forEach(f => f()); }, [fires]);

    const draw = (o: Bit<Part>) => { const m = mesh[o.p.bin]; if (!m) return; m.count = store.bits[o.p.bin].length; show(m, o, 0, 0, 0); };
    const add = (p: Part): Bit<Part> => { const i = store.next[p.bin]++ % CAP[p.bin], o = bitOf(p, i); store.bits[p.bin][i] = o; return o; };
    const torch = (at: THREE.Vector3, on: Bit<Part> | null, life: number) => {
        let f = fires[on ? 1 : 0]; for (let i = on ? 1 : 0; i < FIRES; i += 2) if (fires[i].age / fires[i].life > f.age / f.life) f = fires[i];
        f.on = on; f.age = 0; f.life = life; f.obj.position.copy(at); f.obj.userData.heat = 1;
    };
    const build = (t: TerrainObject) => {
        const old = t.state === 'broken', prop: Prop = { t, parts: [], y: ground(t.x, t.y), broken: old }; store.props.set(t, prop); if (old) return;
        const dump = t.type === 'barrel' && live.current.terrain.filter(o => o !== t && o.type === 'barrel' && Math.hypot(o.x - t.x, o.y - t.y) < 30).length > 1;
        seat(t.x, t.y, T);
        for (const p of pack(t, mapType, lcg(seedOf(t)), dump)) {
            V.set(...p.at).applyQuaternion(T); p.at = [t.x + V.x, prop.y + V.y, t.y + V.z];
            const o = add(p); o.home.premultiply(T); o.q.copy(o.home); prop.parts.push(o); if (p.bin === 'drum') prop.drum = o; draw(o);
        }
    };
    /** Who or what did it, and how hard: a blast, or else a hull */
    const burst = (prop: Prop) => {
        prop.broken = true; const { t } = prop, moon = mapType === MapType.MOON;
        let cx = t.x, cz = t.y, hard = 0.9, soot = 0, wx = 0, wz = 0, best = 1e9;
        for (const b of recent) { const d = Math.hypot(b.x - t.x, b.y - t.y); if (b.age < 0.5 && d < b.r * 2 + 34 && d < best) { best = d; cx = b.x; cz = b.y; hard = Math.min(1.25, 0.55 + b.r / (d + 14)); soot = Math.min(0.8, b.r / (d + 10)); } }
        if (best > 1e8) for (const u of live.current.units) { const d = Math.hypot(u.position.x - t.x, u.position.y - t.y); if (getMoveClass(u.type) !== 'foot' && !(UNIT_CONFIG[u.type] as { isFlying?: boolean }).isFlying && d < 60 && d < best) { best = d; const v = u.vel ?? { x: 0, y: 0 }, l = Math.hypot(v.x, v.y) || 1; wx = v.x / l; wz = v.y / l; } }
        if (moon) hard *= 0.6;
        for (const o of prop.parts) {
            if (o === prop.drum) continue;
            hurl(o, (o.pos.x - cx) * 0.5 + (o.pos.x - t.x) + wx * 7, (o.pos.z - cz) * 0.5 + (o.pos.z - t.y) + wz * 7, hard * (o.p.goods ? 0.8 : 1)); o.dark = soot * Math.random();
        }
        if (!prop.drum) return;
        const d = prop.drum, [wide, high] = d.p.size, husk = add({ ...d.p, bin: 'husk', size: [wide, high, wide], at: [d.pos.x, d.pos.y, d.pos.z] }), a = Math.random() * 6.283, k = moon ? 0.6 : 1, out = 9 + Math.random() * 13;
        lost(d); draw(d); husk.q.copy(d.q); husk.mode = AIR; husk.dip = 0;
        husk.vel.set(Math.cos(a) * out * k, (62 + Math.random() * 34) * k, Math.sin(a) * out * k); husk.spin.set(Math.sin(a) * 7, (Math.random() - 0.5) * 3, -Math.cos(a) * 7).multiplyScalar(0.7 + Math.random() * 0.7);
        draw(husk); torch(husk.pos, husk, 5.5); torch(V.set(t.x, prop.y + 1, t.y), null, 2.6);
    };
    /** A drum in the air, bouncing, rolling, and under a tank */
    const tumble = (o: Bit<Part>, dt: number, g: number) => {
        const r = o.p.size[0] / 2;
        if (o.mode === AIR) {
            o.age += dt; o.vel.y -= g * dt; o.pos.addScaledVector(o.vel, dt);
            const w = o.spin.length(); if (w > 0.01) o.q.premultiply(Q.setFromAxisAngle(AXIS.copy(o.spin).divideScalar(w), w * dt));
            const floor = ground(o.pos.x, o.pos.z) + r; if (o.pos.y > floor || o.vel.y > 0) return;
            o.pos.y = floor;
            if (o.vel.y < -16) { o.vel.y *= -0.34; o.vel.x *= 0.7; o.vel.z *= 0.7; o.spin.multiplyScalar(0.55); return; }
            const run = Math.hypot(o.vel.x, o.vel.z) || 1; o.vel.set(o.vel.x / run, 0, o.vel.z / run); o.dv = run * 0.9 + 3; // from here on `vel` is the way it rolls and `dv` how fast
            o.mode = LIES; o.age = 0; o.fromQ.copy(o.q); o.flat.setFromUnitVectors(UP, AXIS.set(o.vel.z, 0, -o.vel.x));
            return;
        }
        o.age += dt; o.dv *= Math.exp(-1.7 * dt); if (o.dv < 0.4) o.dv = 0;
        o.pos.addScaledVector(o.vel, o.dv * dt); o.pos.y = ground(o.pos.x, o.pos.z) + r;
        o.flat.premultiply(Q.setFromAxisAngle(AXIS.set(o.vel.z, 0, -o.vel.x), o.dv * dt / r)); o.q.copy(o.fromQ).slerp(o.flat, Math.min(1, o.age * 5));
    };
    const squash = (o: Bit<Part>) => { // a hull went over it
        const [d, h] = o.p.size; o.p.size = [d * 1.35, h, d * 0.2]; o.dv = 0; o.p.firm = true; AXIS.set(o.vel.z, 0, -o.vel.x).normalize(); X.crossVectors(AXIS, UP);
        o.q.setFromRotationMatrix(M.makeBasis(X, AXIS, UP)); o.pos.y = ground(o.pos.x, o.pos.z) + d * 0.1;
    };

    const muster = () => {
        const { terrain } = live.current;
        for (const t of terrain) if ((t.type === 'crate' || t.type === 'barrel') && !store.props.has(t)) { store.seen.add(t); build(t); }
        for (const p of store.props.values()) if (!terrain.includes(p.t)) { store.props.delete(p.t); if (!p.broken) for (const o of p.parts) { lost(o); draw(o); } } // cleared away whole; what broke stays where it lies
    };
    useEffect(() => { muster(); for (const b of BINS) for (const o of store.bits[b]) { o.shown = -1; draw(o); } }, [store]); // eslint-disable-line react-hooks/exhaustive-deps

    useFrame((_, delta) => {
        const dt = Math.min(0.05, delta), g = mapType === MapType.MOON ? 14 : 78;
        muster();
        for (const b of recent) b.age += dt;
        blasts.hear(live.current.particles, dt, b => { recent.unshift({ x: b.x, y: b.y, r: b.r, age: 0 }); if (recent.length > 12) recent.pop(); });
        for (const p of store.props.values()) {
            if (!p.broken && p.t.state === 'broken') burst(p);
            else if (p.drum && !p.broken && p.t.fuse) { p.drum.size = 1.03 + Math.random() * 0.07; p.drum.q.copy(p.drum.home).multiply(Q.setFromAxisAngle(AXIS.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), 0.12)); draw(p.drum); } // it is about to go
        }
        for (const b of ['box', 'log', 'bag'] as const) for (const o of store.bits[b]) {
            if (o.mode === AIR) { const floor = ground(o.pos.x, o.pos.z) + thick(o) * 0.8; if (fly(o, dt, g, floor)) { o.pos.y = floor; o.mode = LIES; } }
            else if (o.mode === LIES && o.age < 0.6) settle(o, dt);
            else continue;
            draw(o);
        }
        for (const o of store.bits.husk) {
            if (o.mode === GONE || o.p.firm) continue;
            const still = o.mode === LIES && o.dv === 0 && o.age > 0.4;
            if (!still) { tumble(o, dt, g); draw(o); }
            if (o.mode === LIES && o.age > 0.5) for (const u of live.current.units) if (getMoveClass(u.type) !== 'foot' && !(UNIT_CONFIG[u.type] as { isFlying?: boolean }).isFlying && Math.abs(u.position.x - o.pos.x) < u.width * 0.5 && Math.abs(u.position.y - o.pos.z) < u.height * 0.5) { squash(o); draw(o); break; }
        }
        for (const f of fires) {
            if (f.age >= f.life) { f.obj.userData.heat = 0; continue; }
            f.age += dt; const k = f.age / f.life; if (f.on) f.obj.position.copy(f.on.pos);
            f.obj.userData.heat = f.on ? (f.on.mode === AIR ? 1 : 0.85 * (1 - k)) : (1 - k) ** 0.7;
        }
    });
    return <group name="stores" userData={{ store, fires }}>
        {fires.map((f, i) => <primitive key={i} object={f.obj} />)}
        {BINS.map(b => <instancedMesh key={b} ref={m => { mesh[b] = m; if (m) m.count = store.bits[b].length; }} args={[b === 'drum' ? drumOf(mapType) : b === 'husk' ? HUSK : GEO[b], undefined as any, CAP[b]]} frustumCulled={false} raycast={() => {}} castShadow receiveShadow customDepthMaterial={DEPTH.tinted}>
            <meshStandardMaterial vertexColors={b === 'drum' || b === 'husk'} side={b === 'husk' ? THREE.DoubleSide : THREE.FrontSide} roughness={b === 'drum' ? 0.55 : 0.92} />
        </instancedMesh>)}
    </group>;
};
